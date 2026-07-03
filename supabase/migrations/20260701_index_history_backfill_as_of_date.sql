-- =============================================================================
-- Index history backfill: calculate a real "as of date" starting index
-- instead of stamping every player's CURRENT index as their season start.
--
-- record_player_starting_index previously just copied players.index at the
-- moment the admin clicked the backfill button -- meaningless as a "starting"
-- value since it's identical to "current" on day one. This migration adds:
--
--   1. players.manual_starting_index -- admin-entered override, used only
--      when there's no match/tournament history before the cutoff date to
--      calculate a real one from (e.g. a brand-new transfer player).
--   2. A parallel "_as_of" function chain that mirrors the live
--      get_player_last_20_gross / get_player_9h_differentials /
--      compute_player_index_from_gross / get_player_tournament_differentials /
--      compute_player_tournament_index pipeline, but bounded by a cutoff
--      date. Kept entirely separate from the live functions -- this is
--      backfill-only tooling, and duplicating the logic here means zero risk
--      to the index calculation every player depends on today.
--   3. record_player_starting_index rewritten to compute the cutoff date per
--      player (GREATEST(season.start_date, Jan 1 of year_joined)), calculate
--      from history first, and only fall back to manual_starting_index when
--      the calculation comes up empty (no rounds before the cutoff).
-- =============================================================================


-- ── 1. Manual override column ────────────────────────────────────────────────

ALTER TABLE public.players
  ADD COLUMN IF NOT EXISTS manual_starting_index numeric(5,2);

COMMENT ON COLUMN public.players.manual_starting_index IS
  'Admin-entered fallback starting index, used by the index-history backfill '
  'only when there is no match/tournament history before the season-start '
  'cutoff to calculate a real one from (e.g. a brand-new transfer player).';


-- ── 2a. get_player_last_20_gross_as_of ───────────────────────────────────────
-- Same 3-way union (player-side matches, opponent-side matches, historical
-- scorecards) as get_player_last_20_gross, with each branch bounded to rounds
-- dated on-or-before p_as_of_date.

CREATE OR REPLACE FUNCTION public.get_player_last_20_gross_as_of(
  p_player_id  uuid,
  p_as_of_date date
)
RETURNS TABLE(
  match_id             uuid,
  round_date           date,
  course_id            uuid,
  course_name          text,
  tee_id               uuid,
  tee_name             text,
  nine_played          text,
  gross_total          integer,
  adjusted_gross_total integer,
  is_historical        boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    pm.player_tee_id                                           AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.gross_score                                             AS gross_total,
    pm.adjusted_gross_score                                    AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = pm.player_tee_id
  WHERE pm.player_id       = p_player_id
    AND pm.gross_score     IS NOT NULL
    AND pm.player_absent   = FALSE
    AND pm.opponent_absent = FALSE
    AND m.date            <= p_as_of_date

  UNION ALL

  SELECT
    pm.id                                                      AS match_id,
    m.date                                                     AS round_date,
    m.course_id                                                AS course_id,
    c.name                                                     AS course_name,
    COALESCE(pm.opponent_tee_id, pm.player_tee_id)             AS tee_id,
    t.name                                                     AS tee_name,
    pm.nine_played                                             AS nine_played,
    pm.opponent_gross_score                                    AS gross_total,
    pm.opponent_adjusted_gross_score                           AS adjusted_gross_total,
    FALSE                                                      AS is_historical
  FROM public.player_matches pm
  JOIN public.matches m   ON m.id = pm.match_id
  JOIN public.courses c   ON c.id = m.course_id
  LEFT JOIN public.tees t ON t.id = COALESCE(pm.opponent_tee_id, pm.player_tee_id)
  WHERE pm.opponent_id         = p_player_id
    AND pm.opponent_gross_score IS NOT NULL
    AND pm.opponent_absent     = FALSE
    AND pm.player_absent       = FALSE
    AND m.date                <= p_as_of_date

  UNION ALL

  SELECT
    hs.id                                                      AS match_id,
    hs.round_date                                              AS round_date,
    hs.course_id                                               AS course_id,
    c.name                                                     AS course_name,
    hs.tee_id                                                  AS tee_id,
    t.name                                                     AS tee_name,
    hs.nine_played                                             AS nine_played,
    hs.gross_score                                             AS gross_total,
    hs.adjusted_gross_score                                    AS adjusted_gross_total,
    TRUE                                                       AS is_historical
  FROM public.historical_scorecards hs
  JOIN public.courses c   ON c.id = hs.course_id
  LEFT JOIN public.tees t ON t.id = hs.tee_id
  WHERE hs.player_id  = p_player_id
    AND hs.round_date <= p_as_of_date

  ORDER BY 2 DESC
  LIMIT 20;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_last_20_gross_as_of(uuid, date) TO authenticated;


-- ── 2b. get_player_9h_differentials_as_of ────────────────────────────────────
-- Same differential math as get_player_9h_differentials, sourced from the
-- as-of version of the last-20 fetch.

CREATE OR REPLACE FUNCTION public.get_player_9h_differentials_as_of(
  p_player_id  uuid,
  p_as_of_date date
)
RETURNS TABLE(
  match_id             uuid,
  round_date           date,
  course_name          text,
  tee_name             text,
  nine_played          text,
  gross_total          integer,
  adjusted_gross_total integer,
  rating               numeric,
  slope                integer,
  differential         numeric,
  is_historical        boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.match_id,
    r.round_date,
    r.course_name,
    r.tee_name,
    r.nine_played,
    r.gross_total,
    r.adjusted_gross_total,
    CASE
      WHEN r.nine_played = 'front' AND t.front_nine_rating IS NOT NULL
        THEN t.front_nine_rating
      WHEN r.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL
        THEN t.back_nine_rating
      ELSE ROUND(t.rating / 2.0, 1)
    END                                AS rating,
    CASE
      WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL
        THEN t.front_nine_slope
      WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL
        THEN t.back_nine_slope
      ELSE t.slope
    END                                AS slope,
    CASE
      WHEN t.id IS NULL THEN NULL
      WHEN (
        CASE
          WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
          WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
          ELSE t.slope
        END
      ) <= 0 THEN NULL
      ELSE ROUND(
        (
          COALESCE(r.adjusted_gross_total, r.gross_total)
          - CASE
              WHEN r.nine_played = 'front' AND t.front_nine_rating IS NOT NULL THEN t.front_nine_rating
              WHEN r.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL THEN t.back_nine_rating
              ELSE ROUND(t.rating / 2.0, 1)
            END
        )
        * 113.0
        / CASE
            WHEN r.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
            WHEN r.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
            ELSE t.slope
          END,
        2
      )
    END                                AS differential,
    r.is_historical
  FROM public.get_player_last_20_gross_as_of(p_player_id, p_as_of_date) r
  LEFT JOIN public.tees t ON t.id = r.tee_id;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_9h_differentials_as_of(uuid, date) TO authenticated;


-- ── 2c. compute_player_index_from_gross_as_of ────────────────────────────────
-- Mirrors compute_player_index_from_gross's padding + first-year 3x logic,
-- but first-year detection uses p_as_of_date's year instead of CURRENT_DATE
-- (a player is "first year" relative to the point in time being reconstructed,
-- not relative to today).

CREATE OR REPLACE FUNCTION public.compute_player_index_from_gross_as_of(
  p_player_id  uuid,
  p_as_of_date date
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year_joined   bigint;
  v_is_first_year boolean := false;
  v_raw_count     bigint  := 0;
  v_multiplier    integer := 1;
  v_result        numeric;
BEGIN
  SELECT p.year_joined
    INTO v_year_joined
    FROM public.players p
   WHERE p.id = p_player_id;

  v_is_first_year := (
    v_year_joined IS NOT NULL
    AND v_year_joined = EXTRACT(YEAR FROM p_as_of_date)::bigint
  );

  SELECT COUNT(*)
    INTO v_raw_count
    FROM public.get_player_9h_differentials_as_of(p_player_id, p_as_of_date) d
   WHERE d.differential IS NOT NULL;

  IF v_raw_count = 0 THEN
    RETURN NULL;
  END IF;

  IF v_is_first_year AND v_raw_count < 20 THEN
    v_multiplier := 3;
  ELSE
    v_multiplier := GREATEST(1, CEIL(20.0 / v_raw_count)::integer);
  END IF;

  SELECT ROUND(AVG(best.differential) * 0.96, 1)
    INTO v_result
    FROM (
      SELECT padded.differential
        FROM (
          SELECT raw.differential
            FROM (
              SELECT d.differential
                FROM public.get_player_9h_differentials_as_of(p_player_id, p_as_of_date) d
               WHERE d.differential IS NOT NULL
            ) raw
            CROSS JOIN generate_series(1, v_multiplier) gs
           ORDER BY raw.differential ASC
           LIMIT 20
        ) padded
       ORDER BY padded.differential ASC
       LIMIT 8
    ) best;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_index_from_gross_as_of(uuid, date) TO authenticated;


-- ── 2d. get_player_tournament_differentials_as_of ────────────────────────────
-- Mirrors the current get_player_tournament_differentials (union of real +
-- historical rounds, front/back-9 split, score_multiplier column), bounded to
-- rounds dated on-or-before p_as_of_date. Selection (last_m/best_n) and the
-- score_multiplier column both work exactly as in the live function --
-- weighting is applied later in compute_player_tournament_index_as_of.

CREATE OR REPLACE FUNCTION public.get_player_tournament_differentials_as_of(
  p_player_id  uuid,
  p_season_id  uuid,
  p_as_of_date date
)
RETURNS TABLE(
  tournament_score_id  uuid,
  tournament_name      text,
  round_date           date,
  gross_total          integer,
  rating               numeric,
  slope                integer,
  differential_18h     numeric,
  differential_9h_eq   numeric,
  score_multiplier     integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_m  integer;
  v_best_n  integer;
BEGIN
  SELECT s.handicap_tournament_last_m,
         COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_last_m, v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN QUERY
  WITH all_rounds AS (
    SELECT
      rr.id                AS tournament_score_id,
      CASE
        WHEN rr.nine = 'front' THEN t.name || ' (Front 9)'
        WHEN rr.nine = 'back'  THEN t.name || ' (Back 9)'
        ELSE t.name
      END                  AS tournament_name,
      tr.date              AS round_date,
      rr.gross_total       AS gross_total,
      rr.tee_rating        AS rating,
      rr.tee_slope         AS slope,
      COALESCE(tr.score_multiplier, 1) AS score_multiplier,
      CASE WHEN rr.holes_completed = 18
           THEN rr.differential
           ELSE ROUND(rr.differential * 2.0, 2)
      END                  AS diff_18h,
      CASE WHEN rr.holes_completed = 18
           THEN ROUND(rr.differential / 2.0, 2)
           ELSE rr.differential
      END                  AS diff_9h_eq
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = p_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential    IS NOT NULL
      AND tr.date            <= p_as_of_date

    UNION ALL

    SELECT
      hs.id                                   AS tournament_score_id,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.gross_score                          AS gross_total,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      1                                        AS score_multiplier,
      ROUND(hs.differential * 2.0, 2)         AS diff_18h,
      hs.differential                         AS diff_9h_eq
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = p_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
      AND ('2025-01-01'::date - hs.round_number) <= p_as_of_date
  ),
  last_m_pool AS (
    SELECT *
      FROM all_rounds
     ORDER BY round_date DESC
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  best_n_pool AS (
    SELECT *
      FROM last_m_pool
     ORDER BY diff_9h_eq ASC
     LIMIT v_best_n
  )
  SELECT
    b.tournament_score_id,
    b.tournament_name,
    b.round_date,
    b.gross_total,
    b.rating,
    b.slope,
    b.diff_18h    AS differential_18h,
    b.diff_9h_eq  AS differential_9h_eq,
    b.score_multiplier
  FROM best_n_pool b;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials_as_of(uuid, uuid, date) TO authenticated;


-- ── 2e. compute_player_tournament_index_as_of ────────────────────────────────
-- Mirrors compute_player_tournament_index's scarcity-padding-then-weighted-
-- average logic, sourced from the as-of differentials function.

CREATE OR REPLACE FUNCTION public.compute_player_tournament_index_as_of(
  p_player_id  uuid,
  p_season_id  uuid,
  p_as_of_date date
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_best_n integer;
BEGIN
  SELECT COALESCE(s.handicap_tournament_best_n, 8)
    INTO v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := 8; END IF;

  RETURN (
    WITH raw AS (
      SELECT d.differential_9h_eq, COALESCE(d.score_multiplier, 1) AS score_multiplier
      FROM public.get_player_tournament_differentials_as_of(p_player_id, p_season_id, p_as_of_date) d
      WHERE d.differential_9h_eq IS NOT NULL
    ),
    raw_count AS (
      SELECT COUNT(*) AS n FROM raw
    ),
    padded AS (
      SELECT r.differential_9h_eq, r.score_multiplier
      FROM raw r
      CROSS JOIN generate_series(
        1,
        GREATEST(1, CEIL(v_best_n::float / NULLIF((SELECT n FROM raw_count), 0))::integer)
      ) gs
      ORDER BY r.differential_9h_eq ASC
      LIMIT v_best_n
    )
    SELECT
      CASE
        WHEN (SELECT n FROM raw_count) = 0 THEN NULL
        ELSE ROUND(
          (SUM(p.differential_9h_eq * p.score_multiplier) / NULLIF(SUM(p.score_multiplier), 0)) * 0.96,
          1
        )
      END
    FROM padded p
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_tournament_index_as_of(uuid, uuid, date) TO authenticated;


-- ── 2f. compute_player_combined_index_as_of ──────────────────────────────────
-- Blends the two as-of streams using the season's handicap weights, mirroring
-- get_player_index_breakdown's combined_raw logic exactly.

CREATE OR REPLACE FUNCTION public.compute_player_combined_index_as_of(
  p_player_id  uuid,
  p_season_id  uuid,
  p_as_of_date date
)
RETURNS numeric
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_index       numeric;
  v_tournament_index  numeric;
  v_match_weight      numeric;
  v_tournament_weight numeric;
BEGIN
  v_match_index      := public.compute_player_index_from_gross_as_of(p_player_id, p_as_of_date);
  v_tournament_index := public.compute_player_tournament_index_as_of(p_player_id, p_season_id, p_as_of_date);

  SELECT s.handicap_match_weight, s.handicap_tournament_weight
    INTO v_match_weight, v_tournament_weight
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_match_index IS NULL AND v_tournament_index IS NULL THEN
    RETURN NULL;
  ELSIF v_tournament_index IS NULL THEN
    RETURN v_match_index;
  ELSIF v_match_index IS NULL THEN
    RETURN v_tournament_index;
  ELSE
    RETURN ROUND(
      v_match_index      * COALESCE(v_match_weight,      0.660)
    + v_tournament_index * COALESCE(v_tournament_weight, 0.340),
      1
    );
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_combined_index_as_of(uuid, uuid, date) TO authenticated;


-- ── 3. record_player_starting_index rewritten ────────────────────────────────
-- Cutoff date per player = GREATEST(season.start_date, Jan 1 of year_joined).
-- year_joined is only a calendar year (no day precision available), so Jan 1
-- is a deliberately conservative lower bound: it can only make the cutoff
-- looser (earlier) than a player's real join date, never tighter, so it can't
-- accidentally exclude real data -- their actual match/tournament rows
-- naturally can't predate when they really joined regardless.
--
-- Calculates first; only falls back to manual_starting_index when the
-- calculation finds nothing before the cutoff. If neither produces a value,
-- no row is written for that player (nothing meaningful to seed yet).

CREATE OR REPLACE FUNCTION public.record_player_starting_index(
  p_player_id uuid,
  p_season_id uuid,
  p_source    text DEFAULT 'season_start'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin      boolean;
  v_season_start  date;
  v_year_joined   bigint;
  v_manual        numeric;
  v_cutoff        date;
  v_calculated    numeric;
  v_final         numeric;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT s.start_date INTO v_season_start FROM public.seasons s WHERE s.id = p_season_id;
  IF v_season_start IS NULL THEN
    RAISE EXCEPTION 'Season not found: %', p_season_id;
  END IF;

  SELECT p.year_joined, p.manual_starting_index
    INTO v_year_joined, v_manual
    FROM public.players p
   WHERE p.id = p_player_id;

  v_cutoff := GREATEST(
    v_season_start,
    CASE WHEN v_year_joined IS NOT NULL THEN make_date(v_year_joined::int, 1, 1) ELSE v_season_start END
  );

  v_calculated := public.compute_player_combined_index_as_of(p_player_id, p_season_id, v_cutoff);
  v_final := COALESCE(v_calculated, v_manual);

  IF v_final IS NULL THEN
    RETURN; -- no history before cutoff and no manual override -- nothing to seed
  END IF;

  INSERT INTO public.player_index_history (player_id, season_id, index_value, source)
  VALUES (p_player_id, p_season_id, v_final, p_source)
  ON CONFLICT (player_id, season_id) DO NOTHING;
END;
$$;

GRANT EXECUTE ON FUNCTION public.record_player_starting_index(uuid, uuid, text) TO authenticated;


-- ── 4. admin_set_player_manual_starting_index ────────────────────────────────
-- Lets an admin set the manual_starting_index fallback for any player (this
-- is not the player's own profile edit -- update_own_profile only ever
-- touches the caller's own row via player_auth_mappings).

CREATE OR REPLACE FUNCTION public.admin_set_player_manual_starting_index(
  p_player_id uuid,
  p_value     numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  UPDATE public.players
     SET manual_starting_index = p_value,
         updated_at            = now()
   WHERE id = p_player_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player not found');
  END IF;

  RETURN jsonb_build_object('success', true, 'player_id', p_player_id, 'manual_starting_index', p_value);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_player_manual_starting_index(uuid, numeric) TO authenticated;
