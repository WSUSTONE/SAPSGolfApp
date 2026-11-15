-- League settings, shaped like GolfLeague's public.leagues so SAPS can move
-- over as its row there. Functions read rules via league_setting_*(); each
-- call passes the value that was previously hard-coded as its default, so a
-- database with no league row behaves exactly as before.

CREATE TABLE IF NOT EXISTS public.leagues (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text        NOT NULL,
  slug       text        NOT NULL UNIQUE,
  config     jsonb       NOT NULL DEFAULT '{}'::jsonb,
  branding   jsonb       NOT NULL DEFAULT '{}'::jsonb,
  is_active  boolean     NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One database = one league until the move to GolfLeague.
CREATE UNIQUE INDEX IF NOT EXISTS leagues_single_active
  ON public.leagues ((true)) WHERE is_active;

ALTER TABLE public.leagues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can read leagues"
  ON public.leagues FOR SELECT TO authenticated USING (true);

CREATE POLICY "Admins can manage leagues"
  ON public.leagues FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.player_auth_mappings pam
                  WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.player_auth_mappings pam
                  WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)));

REVOKE ALL ON TABLE public.leagues FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.leagues TO authenticated;
GRANT ALL ON TABLE public.leagues TO service_role;

CREATE OR REPLACE TRIGGER trg_leagues_updated_at
  BEFORE UPDATE ON public.leagues
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Returns the active league's config value at p_path, or p_default when the
-- key is absent. A JSON null at the path yields SQL NULL (e.g. "no cap").
CREATE OR REPLACE FUNCTION public.league_setting(p_path text[], p_default jsonb)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT l.config #> p_path FROM public.leagues l WHERE l.is_active LIMIT 1),
    p_default
  );
$$;

CREATE OR REPLACE FUNCTION public.league_setting_text(p_path text[], p_default text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT public.league_setting(p_path, to_jsonb(p_default)) #>> '{}'; $$;

CREATE OR REPLACE FUNCTION public.league_setting_numeric(p_path text[], p_default numeric)
RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT (public.league_setting(p_path, to_jsonb(p_default)) #>> '{}')::numeric; $$;

CREATE OR REPLACE FUNCTION public.league_setting_int(p_path text[], p_default integer)
RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT (public.league_setting(p_path, to_jsonb(p_default)) #>> '{}')::integer; $$;

GRANT EXECUTE ON FUNCTION public.league_setting(text[], jsonb) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.league_setting_text(text[], text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.league_setting_numeric(text[], numeric) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.league_setting_int(text[], integer) TO authenticated, service_role;

-- Functions below are the production definitions with the hard-coded SAPS
-- rules replaced by league settings (defaults = previous constants).


CREATE OR REPLACE FUNCTION "public"."compute_player_index_from_gross"("p_player_id" "uuid") RETURNS numeric
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_year_joined   bigint;
  v_is_first_year boolean := false;
  v_raw_count     bigint  := 0;
  v_multiplier    integer := 1;
  v_result        numeric;
  v_pool_size     integer := public.league_setting_int(ARRAY['handicap', 'matchIndex', 'poolSize'], 20);
  v_best_n        integer := public.league_setting_int(ARRAY['handicap', 'matchIndex', 'bestN'], 8);
  v_index_mult    numeric := public.league_setting_numeric(ARRAY['handicap', 'matchIndex', 'multiplier'], 0.96);
  v_first_year_x  integer := public.league_setting_int(ARRAY['handicap', 'matchIndex', 'firstYearRepeat'], 3);
BEGIN
  -- 1. Is this a first-year player?
  SELECT p.year_joined
    INTO v_year_joined
    FROM public.players p
   WHERE p.id = p_player_id;

  v_is_first_year := (
    v_year_joined IS NOT NULL
    AND v_year_joined = EXTRACT(YEAR FROM CURRENT_DATE)::bigint
  );

  -- 2. How many valid differentials do they have?
  SELECT COUNT(*)
    INTO v_raw_count
    FROM public.get_player_9h_differentials(p_player_id) d
   WHERE d.differential IS NOT NULL;

  IF v_raw_count = 0 THEN
    RETURN NULL;   -- no scores at all
  END IF;

  -- 3. Choose repetition multiplier:
  --    • First-year players with < 20 rounds: each round counts 3×
  --    • Everyone else: fill to a virtual pool of 20 using CEIL(20/n)
  IF v_is_first_year AND v_raw_count < v_pool_size THEN
    v_multiplier := v_first_year_x;
  ELSE
    v_multiplier := GREATEST(1, CEIL(v_pool_size::numeric / v_raw_count)::integer);
  END IF;

  -- 4. Build the padded pool, take the best 8, compute average × 0.96
  --    v_multiplier is a plpgsql variable and is substituted into the query.
  SELECT ROUND(AVG(best.differential) * v_index_mult, 1)
    INTO v_result
    FROM (
      -- Best 8 from the padded pool
      SELECT padded.differential
        FROM (
          -- Pad: repeat each differential v_multiplier times, cap at 20
          SELECT raw.differential
            FROM (
              SELECT d.differential
                FROM public.get_player_9h_differentials(p_player_id) d
               WHERE d.differential IS NOT NULL
            ) raw
            CROSS JOIN generate_series(1, v_multiplier) gs
           ORDER BY raw.differential ASC
           LIMIT v_pool_size
        ) padded
       ORDER BY padded.differential ASC
       LIMIT v_best_n
    ) best;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."compute_player_index_from_gross_as_of"("p_player_id" "uuid", "p_as_of_date" "date") RETURNS numeric
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_year_joined   bigint;
  v_is_first_year boolean := false;
  v_raw_count     bigint  := 0;
  v_multiplier    integer := 1;
  v_result        numeric;
  v_pool_size     integer := public.league_setting_int(ARRAY['handicap', 'matchIndex', 'poolSize'], 20);
  v_best_n        integer := public.league_setting_int(ARRAY['handicap', 'matchIndex', 'bestN'], 8);
  v_index_mult    numeric := public.league_setting_numeric(ARRAY['handicap', 'matchIndex', 'multiplier'], 0.96);
  v_first_year_x  integer := public.league_setting_int(ARRAY['handicap', 'matchIndex', 'firstYearRepeat'], 3);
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

  IF v_is_first_year AND v_raw_count < v_pool_size THEN
    v_multiplier := v_first_year_x;
  ELSE
    v_multiplier := GREATEST(1, CEIL(v_pool_size::numeric / v_raw_count)::integer);
  END IF;

  SELECT ROUND(AVG(best.differential) * v_index_mult, 1)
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
           LIMIT v_pool_size
        ) padded
       ORDER BY padded.differential ASC
       LIMIT v_best_n
    ) best;

  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."compute_player_tournament_index"("p_player_id" "uuid", "p_season_id" "uuid") RETURNS numeric
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_best_n integer;
  v_index_mult numeric := public.league_setting_numeric(ARRAY['handicap', 'tournamentIndex', 'multiplier'], 0.96);
BEGIN
  SELECT COALESCE(s.handicap_tournament_best_n, public.league_setting_int(ARRAY['handicap', 'tournamentIndex', 'bestN'], 8))
    INTO v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := public.league_setting_int(ARRAY['handicap', 'tournamentIndex', 'bestN'], 8); END IF;

  RETURN (
    WITH raw AS (
      SELECT d.differential_9h_eq
      FROM public.get_player_tournament_differentials(p_player_id, p_season_id) d
      WHERE d.differential_9h_eq IS NOT NULL
    ),
    raw_count AS (
      SELECT COUNT(*) AS n FROM raw
    ),
    padded AS (
      SELECT r.differential_9h_eq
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
        ELSE ROUND(AVG(p.differential_9h_eq) * v_index_mult, 1)
      END
    FROM padded p
  );
END;
$$;

CREATE OR REPLACE FUNCTION "public"."compute_player_tournament_index_as_of"("p_player_id" "uuid", "p_season_id" "uuid", "p_as_of_date" "date") RETURNS numeric
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_best_n integer;
  v_index_mult numeric := public.league_setting_numeric(ARRAY['handicap', 'tournamentIndex', 'multiplier'], 0.96);
BEGIN
  SELECT COALESCE(s.handicap_tournament_best_n, public.league_setting_int(ARRAY['handicap', 'tournamentIndex', 'bestN'], 8))
    INTO v_best_n
    FROM public.seasons s
   WHERE s.id = p_season_id;

  IF v_best_n IS NULL THEN v_best_n := public.league_setting_int(ARRAY['handicap', 'tournamentIndex', 'bestN'], 8); END IF;

  RETURN (
    WITH raw AS (
      SELECT d.differential_9h_eq
      FROM public.get_player_tournament_differentials_as_of(p_player_id, p_season_id, p_as_of_date) d
      WHERE d.differential_9h_eq IS NOT NULL
    ),
    raw_count AS (
      SELECT COUNT(*) AS n FROM raw
    ),
    padded AS (
      SELECT r.differential_9h_eq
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
        ELSE ROUND(AVG(p.differential_9h_eq) * v_index_mult, 1)
      END
    FROM padded p
  );
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_player_last_20_gross"("p_player_id" "uuid") RETURNS TABLE("match_id" "uuid", "round_date" "date", "course_id" "uuid", "course_name" "text", "tee_id" "uuid", "tee_name" "text", "nine_played" "text", "gross_total" integer, "adjusted_gross_total" integer, "is_historical" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  -- Player-side: this player is listed as player_id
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

  UNION ALL

  -- Opponent-side: single-row-per-pair model stores opponent score here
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

  UNION ALL

  -- Historical scorecard records (imported past-season data)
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
  WHERE hs.player_id = p_player_id

  ORDER BY 2 DESC
  LIMIT public.league_setting_int(ARRAY['handicap', 'matchIndex', 'poolSize'], 20);
$$;

CREATE OR REPLACE FUNCTION "public"."get_player_last_20_gross_as_of"("p_player_id" "uuid", "p_as_of_date" "date") RETURNS TABLE("match_id" "uuid", "round_date" "date", "course_id" "uuid", "course_name" "text", "tee_id" "uuid", "tee_name" "text", "nine_played" "text", "gross_total" integer, "adjusted_gross_total" integer, "is_historical" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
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
  LIMIT public.league_setting_int(ARRAY['handicap', 'matchIndex', 'poolSize'], 20);
$$;

CREATE OR REPLACE FUNCTION "public"."recalculate_player_match_handicaps"("p_match_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_rows              integer := 0;
  rec                 record;
  v_player_hcp        numeric;
  v_opponent_hcp      numeric;
  v_player_slope      integer;
  v_opponent_slope    integer;
  v_player_rating     numeric;
  v_opponent_rating   numeric;
  v_player_par        integer;
  v_opponent_par      integer;
  v_player_index      numeric;
  v_opponent_index    numeric;
  v_match_status      text;
  v_hcp_cap           numeric := public.league_setting_numeric(ARRAY['handicap', 'nineHoleCourseHandicapCap'], 20);
BEGIN
  -- Do not touch handicaps for a completed match — the values recorded at
  -- start_week time are the authoritative snapshot used for scoring.
  SELECT status INTO v_match_status
  FROM public.matches
  WHERE id = p_match_id;

  IF v_match_status = 'completed' THEN
    RETURN jsonb_build_object('rows_updated', 0, 'skipped', 'match already completed');
  END IF;

  FOR rec IN
    SELECT
      pm.id,
      pm.player_id,
      pm.opponent_id,
      pm.player_tee_id,
      pm.opponent_tee_id,
      pm.nine_played,
      pm.status AS pm_status
    FROM public.player_matches pm
    WHERE pm.match_id = p_match_id
      AND COALESCE(pm.status, '') <> 'completed'   -- skip individually completed rows too
  LOOP
    SELECT COALESCE(p.index, 0) INTO v_player_index
      FROM public.players p WHERE p.id = rec.player_id;

    SELECT COALESCE(p.index, 0) INTO v_opponent_index
      FROM public.players p WHERE p.id = rec.opponent_id;

    -- Player tee: slope, rating, par for the nine being played
    SELECT
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
          WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
          ELSE NULL
        END,
        113
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_rating IS NOT NULL THEN t.front_nine_rating
          WHEN rec.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL THEN t.back_nine_rating
          ELSE t.rating / 2.0
        END,
        0
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.par_front IS NOT NULL THEN t.par_front
          WHEN rec.nine_played = 'back'  AND t.par_back  IS NOT NULL THEN t.par_back
          ELSE 36
        END,
        36
      )
      INTO v_player_slope, v_player_rating, v_player_par
      FROM public.tees t WHERE t.id = rec.player_tee_id;

    IF v_player_slope IS NULL THEN v_player_slope := 113; END IF;

    -- Opponent tee: slope, rating, par (falls back to player tee if no opponent tee set)
    SELECT
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_slope IS NOT NULL THEN t.front_nine_slope
          WHEN rec.nine_played = 'back'  AND t.back_nine_slope  IS NOT NULL THEN t.back_nine_slope
          ELSE NULL
        END,
        113
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.front_nine_rating IS NOT NULL THEN t.front_nine_rating
          WHEN rec.nine_played = 'back'  AND t.back_nine_rating  IS NOT NULL THEN t.back_nine_rating
          ELSE t.rating / 2.0
        END,
        0
      ),
      COALESCE(
        CASE
          WHEN rec.nine_played = 'front' AND t.par_front IS NOT NULL THEN t.par_front
          WHEN rec.nine_played = 'back'  AND t.par_back  IS NOT NULL THEN t.par_back
          ELSE 36
        END,
        36
      )
      INTO v_opponent_slope, v_opponent_rating, v_opponent_par
      FROM public.tees t
     WHERE t.id = COALESCE(rec.opponent_tee_id, rec.player_tee_id);

    IF v_opponent_slope IS NULL THEN v_opponent_slope := 113; END IF;

    -- 9-hole course handicap (WHS formula), capped by league setting (NULL = no cap).
    v_player_hcp   := LEAST(ROUND((v_player_index   * v_player_slope   / 113.0) + (v_player_rating   - v_player_par)),   v_hcp_cap);
    v_opponent_hcp := LEAST(ROUND((v_opponent_index * v_opponent_slope / 113.0) + (v_opponent_rating - v_opponent_par)), v_hcp_cap);

    UPDATE public.player_matches
       SET player_handicap   = v_player_hcp,
           opponent_handicap = v_opponent_hcp,
           updated_at        = NOW()
     WHERE id = rec.id;

    v_rows := v_rows + 1;
  END LOOP;

  RETURN jsonb_build_object('rows_updated', v_rows);
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_player_tournament_differentials"("p_player_id" "uuid", "p_season_id" "uuid") RETURNS TABLE("tournament_score_id" "uuid", "tournament_name" "text", "round_date" "date", "gross_total" integer, "rating" numeric, "slope" integer, "differential_18h" numeric, "differential_9h_eq" numeric, "score_multiplier" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
#variable_conflict use_column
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
      AND (t.end_date IS NULL
           OR t.end_date < (now() AT TIME ZONE public.league_setting_text(ARRAY['timezone'], 'America/New_York'))::date)

    UNION ALL

    -- Historical differentials (always 9h-equivalent, always 1×)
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
  expanded AS (
    SELECT ar.tournament_score_id, ar.tournament_name, ar.round_date,
           ar.gross_total, ar.rating, ar.slope, ar.diff_18h, ar.diff_9h_eq
    FROM all_rounds ar
    CROSS JOIN generate_series(1, GREATEST(1, COALESCE(ar.score_multiplier, 1))) g
  ),
  last_m_pool AS (
    SELECT *
      FROM expanded
     ORDER BY round_date DESC, tournament_score_id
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
    1             AS score_multiplier
  FROM best_n_pool b;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_player_tournament_handicap_card"("p_player_id" "uuid", "p_season_id" "uuid" DEFAULT NULL::"uuid") RETURNS TABLE("row_id" "uuid", "source" "text", "tournament_name" "text", "round_date" "date", "course_nickname" "text", "gross_score" integer, "rating" numeric, "slope" integer, "differential_9h" numeric, "is_used" boolean, "times_counted" integer, "total_copies" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
#variable_conflict use_column
DECLARE
  v_season_id uuid;
  v_last_m    integer;
BEGIN
  IF p_season_id IS NOT NULL THEN
    v_season_id := p_season_id;
  ELSE
    SELECT s.id INTO v_season_id FROM public.seasons s WHERE s.is_active = TRUE LIMIT 1;
  END IF;

  IF v_season_id IS NULL THEN RETURN; END IF;

  SELECT s.handicap_tournament_last_m INTO v_last_m
    FROM public.seasons s WHERE s.id = v_season_id;

  RETURN QUERY
  WITH all_rounds AS (
    SELECT
      rr.id                  AS id,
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
      END                    AS differential_9h,
      GREATEST(1, COALESCE(tr.score_multiplier, 1)) AS mult
    FROM public.tournament_round_results rr
    JOIN public.tournaments t        ON t.id  = rr.tournament_id
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    WHERE rr.player_id       = p_player_id
      AND rr.season_id       = v_season_id
      AND rr.holes_completed IN (9, 18)
      AND rr.differential    IS NOT NULL
      AND (t.end_date IS NULL
           OR t.end_date < (now() AT TIME ZONE public.league_setting_text(ARRAY['timezone'], 'America/New_York'))::date)

    UNION ALL

    SELECT
      hs.id                                   AS id,
      'historical'::text                      AS source,
      ('Historical: ' || hs.course_nickname)  AS tournament_name,
      ('2025-01-01'::date - hs.round_number)  AS round_date,
      hs.course_nickname                      AS course_nickname,
      hs.gross_score                          AS gross_score,
      hs.rating                               AS rating,
      hs.slope                                AS slope,
      hs.differential                         AS differential_9h,
      1                                        AS mult
    FROM public.historical_tournament_scores hs
    WHERE hs.player_id  = p_player_id
      AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
      AND hs.differential IS NOT NULL
  ),
  expanded AS (
    SELECT ar.id, ar.source, ar.tournament_name, ar.round_date, ar.course_nickname,
           ar.gross_score, ar.rating, ar.slope, ar.differential_9h
    FROM all_rounds ar
    CROSS JOIN generate_series(1, ar.mult) g
  ),
  window_pool AS (
    SELECT *
      FROM expanded
     ORDER BY round_date DESC, id
     LIMIT CASE WHEN v_last_m IS NOT NULL THEN v_last_m ELSE 2147483647 END
  ),
  window_by_nine AS (
    SELECT id, source, tournament_name, round_date, course_nickname,
           gross_score, rating, slope, differential_9h,
           COUNT(*)::int AS total_copies
    FROM window_pool
    GROUP BY id, source, tournament_name, round_date, course_nickname,
             gross_score, rating, slope, differential_9h
  ),
  used_rows AS (
    SELECT d.tournament_score_id AS id, COUNT(*)::int AS used_count
      FROM public.get_player_tournament_differentials(p_player_id, v_season_id) d
     GROUP BY d.tournament_score_id
  )
  SELECT
    w.id                              AS row_id,
    w.source,
    w.tournament_name,
    w.round_date,
    w.course_nickname,
    w.gross_score,
    w.rating,
    w.slope,
    w.differential_9h,
    (COALESCE(u.used_count, 0) > 0)   AS is_used,
    COALESCE(u.used_count, 0)::int    AS times_counted,
    w.total_copies
  FROM window_by_nine w
  LEFT JOIN used_rows u ON u.id = w.id
  ORDER BY w.round_date DESC;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_course_tees"("p_course_id" "uuid", "p_gender" "text" DEFAULT public.league_setting_text(ARRAY['defaultTeeGender'], 'men')) RETURNS TABLE("id" "uuid", "name" "text", "slope" integer, "rating" numeric, "course_id" "uuid", "back_nine_rating" numeric, "back_nine_slope" integer, "front_nine_rating" numeric, "front_nine_slope" integer, "par_back" integer, "par_front" integer, "par_total" integer, "created_at" timestamp with time zone, "updated_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT
    t.id,
    t.name,
    t.slope,
    t.rating::numeric,
    t.course_id,
    t.back_nine_rating::numeric,
    t.back_nine_slope,
    t.front_nine_rating::numeric,
    t.front_nine_slope,
    t.par_back,
    t.par_front,
    t.par_total,
    t.created_at,
    t.updated_at
  FROM public.tees t
  WHERE t.course_id = p_course_id
    AND (p_gender IS NULL OR t.gender = p_gender)
  ORDER BY t.name;
$$;
