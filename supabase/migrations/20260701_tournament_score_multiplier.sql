-- =============================================================================
-- Tournament round score multiplier
--
-- SAPS scoring rule: mid-year tournaments count 2× toward the handicap index,
-- year-end tournaments count 3×. This is implemented by repeating the round's
-- differential N times in the pool that feeds compute_player_tournament_index.
--
-- Design choice: the multiplier lives on tournament_rounds (same level as
-- exclude_from_index) so per-round overrides are possible. Setting the same
-- value on every round of a tournament is the common case.
--
-- The last_m / best_n selection still operates on distinct rounds (1 slot each).
-- Only the final averaging step sees the expanded rows, so a 2× score doesn't
-- unfairly "crowd out" other rounds during pool selection.
-- =============================================================================

-- ── 1. Schema ─────────────────────────────────────────────────────────────────

ALTER TABLE public.tournament_rounds
  ADD COLUMN IF NOT EXISTS score_multiplier integer NOT NULL DEFAULT 1
  CONSTRAINT tournament_rounds_score_multiplier_check
    CHECK (score_multiplier IN (1, 2, 3));

COMMENT ON COLUMN public.tournament_rounds.score_multiplier IS
  'How many times this round counts in the handicap-index average. '
  '1 = normal, 2 = mid-year tournament, 3 = year-end tournament. '
  'Ignored when exclude_from_index = true.';


-- ── 2. Admin RPC ──────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.admin_set_tournament_round_score_multiplier(
  p_round_id   uuid,
  p_multiplier integer   -- must be 1, 2, or 3
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin      boolean;
  v_tournament_id uuid;
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
      JOIN public.admins a ON a.player_id = pam.player_id
     WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_multiplier NOT IN (1, 2, 3) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Multiplier must be 1, 2, or 3');
  END IF;

  UPDATE public.tournament_rounds
     SET score_multiplier = p_multiplier,
         updated_at       = now()
   WHERE id = p_round_id
   RETURNING tournament_id INTO v_tournament_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Round not found');
  END IF;

  RETURN jsonb_build_object(
    'success',          true,
    'round_id',         p_round_id,
    'tournament_id',    v_tournament_id,
    'score_multiplier', p_multiplier
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_tournament_round_score_multiplier(uuid, integer)
  TO authenticated;


-- ── 3. Update get_player_tournament_differentials ─────────────────────────────
--
-- Rebuilt on top of the 20260629_split_18h_into_two_9h.sql version (which
-- unions real + historical rounds unconditionally and splits 18h rounds into
-- front/back 9h rows) rather than an older "real rounds, else historical
-- fallback" structure.
--
-- score_multiplier is returned as a plain output column, NOT expanded into
-- duplicate rows. Reason: compute_player_tournament_index pads a player's
-- differential pool up to best_n by proportionally repeating whatever rounds
-- are available (so an early-season player with only 2-3 real rounds still
-- gets a full best_n-sized sample). If we pre-duplicated rows here by
-- multiplier, that padding step would repeat the already-duplicated rows
-- again, compounding the two effects and skewing the weighting away from the
-- intended ratio (worked example: a 2x round and a 1x round, best_n=8, only
-- those 2 rounds played -> pre-expanding here yields 3 raw rows before
-- padding, whose proportions get distorted once padded/truncated to 8; not
-- expanding here and instead weighting AFTER padding, in
-- compute_player_tournament_index, preserves the true 2:1 ratio regardless
-- of how many samples padding needed to add). The row selection here
-- (last_m / best_n) stays based on distinct rounds, unaffected by multiplier.
-- Historical rows are always 1x (no tournament_rounds row to carry one).

DROP FUNCTION IF EXISTS public.get_player_tournament_differentials(uuid, uuid);

CREATE OR REPLACE FUNCTION public.get_player_tournament_differentials(
  p_player_id uuid,
  p_season_id uuid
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
    -- Real tournament rounds (9h rows and split 18h rows)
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
      -- All rows now represent 9h rounds; normalise to 18h-eq and 9h-eq pair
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

    UNION ALL

    -- Historical differentials (always 9h-equivalent, always 1x)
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
  ),
  -- last_m: most recent M rounds across combined pool
  last_m_pool AS (
    SELECT *
      FROM all_rounds
     ORDER BY round_date DESC
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  -- best_n: lowest N differentials from that pool (each round is 1 slot,
  -- regardless of multiplier)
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

GRANT EXECUTE ON FUNCTION public.get_player_tournament_differentials(uuid, uuid) TO authenticated;


-- ── 4. Update get_player_tournament_handicap_card ──────────────────────────────
--
-- Players should see a weighted round as multiple entries on their card (a 2x
-- mid-year round reads as "2 scores", not 1 score with a hidden multiplier).
-- Adds times_counted: 0 for an unused round, else the number of times it's
-- averaged in (1 for a normal used round, 2/3 for a weighted one). The column
-- list changed, so the function must be dropped before recreating.

DROP FUNCTION IF EXISTS public.get_player_tournament_handicap_card(uuid, uuid);

CREATE OR REPLACE FUNCTION public.get_player_tournament_handicap_card(
  p_player_id uuid,
  p_season_id uuid DEFAULT NULL
)
RETURNS TABLE(
  row_id             uuid,
  source             text,
  tournament_name    text,
  round_date         date,
  course_nickname    text,
  gross_score        integer,
  rating             numeric,
  slope              integer,
  differential_9h    numeric,
  is_used            boolean,
  times_counted      integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_id uuid;
BEGIN
  IF p_season_id IS NOT NULL THEN
    v_season_id := p_season_id;
  ELSE
    SELECT s.id INTO v_season_id
      FROM public.seasons s
     WHERE s.is_active = TRUE
     LIMIT 1;
  END IF;

  IF v_season_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
  WITH used_rows AS (
    -- One row per used round; its own score_multiplier is how many times it
    -- counts toward the index average (see compute_player_tournament_index).
    SELECT DISTINCT d.tournament_score_id AS id, d.score_multiplier AS times_counted
      FROM public.get_player_tournament_differentials(p_player_id, v_season_id) d
  ),
  all_rows AS (
    -- Real tournament rounds (9h rows and split 18h rows)
    SELECT
      rr.id                  AS row_id,
      'real'::text           AS source,
      CASE
        WHEN rr.nine = 'front' THEN t.name || ' (Front 9)'
        WHEN rr.nine = 'back'  THEN t.name || ' (Back 9)'
        ELSE t.name
      END                    AS tournament_name,
      tr.date                AS round_date,
      ''::text               AS course_nickname,
      rr.gross_total         AS gross_score,
      rr.tee_rating          AS rating,
      rr.tee_slope           AS slope,
      CASE WHEN rr.holes_completed = 18
           THEN ROUND(rr.differential / 2.0, 2)
           ELSE rr.differential
      END                    AS differential_9h
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = v_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential    IS NOT NULL

    UNION ALL

    -- Historical rounds (always 9h-equivalent)
    SELECT
      hs.id                                   AS row_id,
      'historical'::text                      AS source,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.course_nickname                      AS course_nickname,
      hs.gross_score                          AS gross_score,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      hs.differential                         AS differential_9h
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
  )
  SELECT
    a.row_id,
    a.source,
    a.tournament_name,
    a.round_date,
    a.course_nickname,
    a.gross_score,
    a.rating,
    a.slope,
    a.differential_9h,
    (u.times_counted IS NOT NULL)     AS is_used,
    COALESCE(u.times_counted, 0)::int AS times_counted
  FROM all_rows a
  LEFT JOIN used_rows u ON u.id = a.row_id
  ORDER BY a.round_date DESC;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_tournament_handicap_card(uuid, uuid) TO authenticated;


-- ── 5. Update compute_player_tournament_index ──────────────────────────────────
--
-- Rebuilt from 20260319_pad_scores_for_index_calculation.sql. That version
-- pads a player's differential pool up to best_n by repeating whatever
-- distinct rounds are available (CEIL(best_n/n) copies each, then truncated
-- to best_n) -- this logic is UNCHANGED here and still runs on the distinct
-- round count, so a scarce-rounds player pads exactly as before regardless
-- of multiplier. score_multiplier now travels alongside each padded copy and
-- is used only in the final step: a weighted average
-- (SUM(diff*mult)/SUM(mult)) instead of a plain AVG(), so a 2x/3x round
-- pulls proportionally more weight without changing which rounds got
-- selected or how many copies scarcity-padding created.

CREATE OR REPLACE FUNCTION public.compute_player_tournament_index(
  p_player_id uuid,
  p_season_id uuid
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
      -- get_player_tournament_differentials already applies last_m and
      -- best_n selection on distinct rounds; score_multiplier comes along
      -- for weighting only, not selection.
      SELECT d.differential_9h_eq, COALESCE(d.score_multiplier, 1) AS score_multiplier
      FROM public.get_player_tournament_differentials(p_player_id, p_season_id) d
      WHERE d.differential_9h_eq IS NOT NULL
    ),
    raw_count AS (
      SELECT COUNT(*) AS n FROM raw
    ),
    padded AS (
      -- Repeat each distinct round CEIL(best_n / n) times (scarcity padding,
      -- unaffected by score_multiplier), slice to best_n rows.
      -- score_multiplier travels with each padded copy so it can weight the
      -- final average without disturbing which rounds get selected/padded.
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
        WHEN (SELECT n FROM raw_count) = 0 THEN NULL   -- no tournament rounds -> no contribution
        ELSE ROUND(
          (SUM(p.differential_9h_eq * p.score_multiplier) / NULLIF(SUM(p.score_multiplier), 0)) * 0.96,
          1
        )
      END
    FROM padded p
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_tournament_index(uuid, uuid) TO authenticated;
