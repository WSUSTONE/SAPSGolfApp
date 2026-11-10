-- =============================================================================
-- First-year player 3× round multiplier in compute_player_index_from_gross
-- Date: 2026-04-15
--
-- Rule (per league rules):
--   Players in their first year (players.year_joined == current calendar year)
--   have each match play round counted 3× in the differential pool instead of
--   the normal CEIL(20 / n) padding.  This applies until they accumulate 20
--   actual rounds, at which point CEIL(20/20) = 1 and 3× is never less, so the
--   two formulas converge and no explicit cutoff is needed.
--
-- Effect by round count (first-year vs normal):
--   n = 1:  first-year → 3 pool entries  | normal → 20 entries
--   n = 5:  first-year → 15 pool entries | normal → 20 entries
--   n = 7:  first-year → 21 → cap 20    | normal → 20 entries (same from here)
--   n = 20: both → 20 entries
--
-- Detection: year_joined = EXTRACT(YEAR FROM CURRENT_DATE)::bigint
-- =============================================================================


-- =============================================================================
-- compute_player_index_from_gross
--   Rewritten in plpgsql so we can read year_joined and pass the computed
--   multiplier into the SQL query as a variable.
--   (CTEs cannot be embedded inside a CASE expression in PostgreSQL SQL
--    functions, so the multiplier must be determined first in plpgsql.)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.compute_player_index_from_gross(p_player_id uuid)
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
  IF v_is_first_year AND v_raw_count < 20 THEN
    v_multiplier := 3;
  ELSE
    v_multiplier := GREATEST(1, CEIL(20.0 / v_raw_count)::integer);
  END IF;

  -- 4. Build the padded pool, take the best 8, compute average × 0.96
  --    v_multiplier is a plpgsql variable and is substituted into the query.
  SELECT ROUND(AVG(best.differential) * 0.96, 1)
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
           LIMIT 20
        ) padded
       ORDER BY padded.differential ASC
       LIMIT 8
    ) best;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.compute_player_index_from_gross(uuid) TO authenticated;


-- =============================================================================
-- get_player_index_breakdown
--   Adds is_first_year to the returned JSON so the UI can display a badge.
--   Internally calls compute_player_index_from_gross which already applies 3×.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_index_breakdown(p_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_index         numeric;
  v_tournament_index    numeric;
  v_season_id           uuid;
  v_season_name         text;
  v_match_weight        numeric;
  v_tournament_weight   numeric;
  v_combined_raw        numeric;
  v_stored_index        numeric;
  v_tournament_source   text;
  v_tournament_count    integer;
  v_real_count          integer;
  v_hist_count          integer;
  v_year_joined         bigint;
  v_is_first_year       boolean := false;
BEGIN
  -- First-year detection (same logic as compute_player_index_from_gross)
  SELECT p.year_joined INTO v_year_joined
    FROM public.players p WHERE p.id = p_player_id;
  v_is_first_year := (
    v_year_joined IS NOT NULL
    AND v_year_joined = EXTRACT(YEAR FROM CURRENT_DATE)::bigint
  );

  -- Match-play index (3× rule already applied inside this function)
  v_match_index := public.compute_player_index_from_gross(p_player_id);

  -- Active season + weights
  SELECT s.id, s.name, s.handicap_match_weight, s.handicap_tournament_weight
    INTO v_season_id, v_season_name, v_match_weight, v_tournament_weight
    FROM public.seasons s
   WHERE s.is_active = TRUE
   LIMIT 1;

  -- Tournament index
  IF v_season_id IS NOT NULL THEN
    v_tournament_index := public.compute_player_tournament_index(p_player_id, v_season_id);

    SELECT COUNT(*)
      INTO v_real_count
      FROM public.tournament_round_results rr
     WHERE rr.player_id       = p_player_id
       AND rr.season_id       = v_season_id
       AND rr.holes_completed = 9
       AND rr.differential    IS NOT NULL;

    IF v_real_count > 0 THEN
      v_tournament_source := 'real';
      v_tournament_count  := v_real_count;
    ELSE
      SELECT COUNT(*)
        INTO v_hist_count
        FROM public.historical_tournament_scores hs
       WHERE hs.player_id = p_player_id
         AND (hs.season_id = v_season_id OR hs.season_id IS NULL)
         AND hs.differential IS NOT NULL;

      IF v_hist_count > 0 THEN
        v_tournament_source := 'historical';
        v_tournament_count  := v_hist_count;
      ELSE
        v_tournament_source := 'none';
        v_tournament_count  := 0;
      END IF;
    END IF;
  ELSE
    v_tournament_source := 'none';
    v_tournament_count  := 0;
  END IF;

  -- Combined raw
  IF v_match_index IS NULL AND v_tournament_index IS NULL THEN
    v_combined_raw := NULL;
  ELSIF v_tournament_index IS NULL THEN
    v_combined_raw := v_match_index;
  ELSIF v_match_index IS NULL THEN
    v_combined_raw := v_tournament_index;
  ELSE
    v_combined_raw := ROUND(
      v_match_index      * COALESCE(v_match_weight,      0.660)
    + v_tournament_index * COALESCE(v_tournament_weight, 0.340),
      1
    );
  END IF;

  -- Current stored index
  SELECT p.index INTO v_stored_index
    FROM public.players p WHERE p.id = p_player_id;

  RETURN jsonb_build_object(
    'match_index',        v_match_index,
    'tournament_index',   v_tournament_index,
    'tournament_source',  v_tournament_source,
    'tournament_count',   v_tournament_count,
    'match_weight',       COALESCE(v_match_weight, 0.660),
    'tournament_weight',  COALESCE(v_tournament_weight, 0.340),
    'combined_raw',       v_combined_raw,
    'stored_index',       v_stored_index,
    'season_id',          v_season_id,
    'season_name',        v_season_name,
    'is_first_year',      v_is_first_year
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_index_breakdown(uuid) TO authenticated;
