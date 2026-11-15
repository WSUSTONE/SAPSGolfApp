-- =============================================================================
-- Recreate update_player_score and get_player_match_scores with SECURITY
-- DEFINER and proper GRANTs.
--
-- The function bodies match what is already in the database. The original
-- definitions were missing SECURITY DEFINER, which caused RLS on the scores
-- table to block authenticated players from writing their own scores.
-- =============================================================================


-- =============================================================================
-- update_player_score
-- Upserts a single positional hole score (p_hole1..9 or o_hole1..9).
-- INSERT ... ON CONFLICT ensures the row is created on the first call.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_player_score(
  p_player_match_id uuid,
  p_hole_number     int,
  p_score           int,
  p_is_player       boolean
)
RETURNS TABLE (
  id          uuid,
  hole_number int,
  score       int,
  updated_at  timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_column_name text;
  v_sql         text;
BEGIN
  IF p_hole_number < 1 OR p_hole_number > 9 THEN
    RAISE EXCEPTION 'Invalid hole number: %. Must be between 1 and 9.', p_hole_number;
  END IF;

  IF p_is_player THEN
    v_column_name := 'p_hole' || p_hole_number;
  ELSE
    v_column_name := 'o_hole' || p_hole_number;
  END IF;

  v_sql := format(
    'INSERT INTO scores (id, %I, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (id) DO UPDATE SET %I = EXCLUDED.%I, updated_at = NOW()',
    v_column_name, v_column_name, v_column_name
  );

  EXECUTE v_sql USING p_player_match_id, p_score;

  RETURN QUERY
    SELECT p_player_match_id, p_hole_number, p_score, NOW()::timestamptz;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_player_score(uuid, int, int, boolean) TO authenticated;

COMMENT ON FUNCTION public.update_player_score(uuid, int, int, boolean) IS
  'Upserts a single positional hole score into the scores table. '
  'Creates the row on first call. Returns {id, hole_number, score, updated_at}.';


-- =============================================================================
-- get_player_match_scores
-- Returns the full scores row for a player match.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.get_player_match_scores(
  p_player_match_id uuid
)
RETURNS TABLE (
  id         uuid,
  p_hole1    integer,
  p_hole2    integer,
  p_hole3    integer,
  p_hole4    integer,
  p_hole5    integer,
  p_hole6    integer,
  p_hole7    integer,
  p_hole8    integer,
  p_hole9    integer,
  o_hole1    integer,
  o_hole2    integer,
  o_hole3    integer,
  o_hole4    integer,
  o_hole5    integer,
  o_hole6    integer,
  o_hole7    integer,
  o_hole8    integer,
  o_hole9    integer,
  updated_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    sc.id,
    sc.p_hole1, sc.p_hole2, sc.p_hole3, sc.p_hole4, sc.p_hole5,
    sc.p_hole6, sc.p_hole7, sc.p_hole8, sc.p_hole9,
    sc.o_hole1, sc.o_hole2, sc.o_hole3, sc.o_hole4, sc.o_hole5,
    sc.o_hole6, sc.o_hole7, sc.o_hole8, sc.o_hole9,
    sc.updated_at
  FROM scores sc
  WHERE sc.id = p_player_match_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_match_scores(uuid) TO authenticated;

COMMENT ON FUNCTION public.get_player_match_scores(uuid) IS
  'Returns all positional hole scores for a player match. '
  'Used by web and mobile scorecards to populate the score grid on load.';
