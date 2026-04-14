-- =============================================================================
-- Helper function: calculate_stroke_allocation
-- Determines if a player gets a stroke on a specific hole
-- Returns true if player_handicap >= stroke_index within the differential
-- =============================================================================

CREATE OR REPLACE FUNCTION public.calculate_stroke_allocation(
  p_player_handicap int,
  p_opponent_handicap int,
  p_hole_stroke_index int
)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
AS $$
DECLARE
  v_diff int;
BEGIN
  -- Calculate handicap differential (how many strokes different from opponent)
  v_diff := p_player_handicap - p_opponent_handicap;

  -- If player has higher or equal handicap, they may get strokes
  IF v_diff <= 0 THEN
    RETURN false;
  END IF;

  -- Player gets a stroke if the hole's stroke index is <= their advantage
  -- For 9-hole matches, stroke indexes are typically 1-9 or adjusted
  RETURN p_hole_stroke_index <= v_diff;
END;
$$;

GRANT EXECUTE ON FUNCTION public.calculate_stroke_allocation(int, int, int) TO authenticated, anon;

-- =============================================================================
-- RPC: get_player_match_scorecard
-- Returns complete scorecard data for admin score entry including:
-- - Match details (player, opponent, course, etc.)
-- - Hole data with par, yardage, stroke index, and stroke allocation
-- - Existing scores if any have been entered
--
-- Returns jsonb (not a table) so the Supabase client receives a plain object,
-- not an array. The frontend accesses result.data.holes directly.
--
-- existing_scores keys use actual course hole numbers (1-9 for front, 10-18
-- for back) so the frontend can look them up by hole.hole_number without any
-- offset arithmetic.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_player_match_scorecard(
  p_player_match_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_record record;
  v_course_id uuid;
  v_player_tee_id uuid;
  v_opponent_tee_id uuid;
  v_nine_played text;
  v_holes jsonb;
  v_existing_scores jsonb;
  v_match_scores record;
BEGIN
  -- Get the player match record
  SELECT
    pm.id,
    pm.match_id,
    pm.player_id,
    p_player.name AS player_name,
    pm.player_handicap,
    pm.opponent_id,
    p_opp.name AS opponent_name,
    pm.opponent_handicap,
    pm.nine_played,
    m.course_id,
    c.name AS course_name,
    m.date AS match_date,
    m.week_number,
    COALESCE(pm.status, m.status) AS status,
    pm.player_tee_id,
    pm.opponent_tee_id
  INTO v_match_record
  FROM public.player_matches pm
  JOIN public.matches m ON m.id = pm.match_id
  JOIN public.courses c ON c.id = m.course_id
  JOIN public.players p_player ON p_player.id = pm.player_id
  LEFT JOIN public.players p_opp ON p_opp.id = pm.opponent_id
  WHERE pm.id = p_player_match_id;

  IF v_match_record IS NULL THEN
    RETURN NULL;
  END IF;

  v_course_id := v_match_record.course_id;
  v_player_tee_id := v_match_record.player_tee_id;
  v_opponent_tee_id := v_match_record.opponent_tee_id;
  v_nine_played := v_match_record.nine_played;

  -- Build holes data with stroke allocation.
  -- Try the player tee first, fall back to opponent tee, then any tee for the
  -- course (par and stroke_index are the same across tees; only yardage differs).
  SELECT jsonb_agg(
    jsonb_build_object(
      'hole_number', cd.hole_number,
      'par', cd.par,
      'yardage', COALESCE(cd.yardage, 0),
      'stroke_index', COALESCE(cd.stroke_index, 18),
      'player_gets_stroke',
        CASE WHEN v_match_record.player_handicap IS NOT NULL AND v_match_record.opponent_handicap IS NOT NULL
          THEN public.calculate_stroke_allocation(
            v_match_record.player_handicap::int,
            v_match_record.opponent_handicap::int,
            COALESCE(cd.stroke_index, 18)
          )
          ELSE false
        END,
      'opponent_gets_stroke',
        CASE WHEN v_match_record.player_handicap IS NOT NULL AND v_match_record.opponent_handicap IS NOT NULL
          THEN public.calculate_stroke_allocation(
            v_match_record.opponent_handicap::int,
            v_match_record.player_handicap::int,
            COALESCE(cd.stroke_index, 18)
          )
          ELSE false
        END
    ) ORDER BY cd.hole_number
  )
  INTO v_holes
  FROM public.course_data cd
  WHERE cd.course_id = v_course_id
    AND cd.tee_id = COALESCE(
      -- Try player's tee first
      (SELECT cd1.tee_id FROM public.course_data cd1
       WHERE cd1.course_id = v_course_id AND cd1.tee_id = v_player_tee_id LIMIT 1),
      -- Fall back to opponent's tee
      (SELECT cd2.tee_id FROM public.course_data cd2
       WHERE cd2.course_id = v_course_id AND cd2.tee_id = v_opponent_tee_id LIMIT 1),
      -- Fall back to any tee with data for this course
      (SELECT cd3.tee_id FROM public.course_data cd3
       WHERE cd3.course_id = v_course_id LIMIT 1)
    )
    AND (
      v_nine_played IS NULL
      OR v_nine_played = ''
      OR (v_nine_played = 'front' AND cd.hole_number <= 9)
      OR (v_nine_played = 'back' AND cd.hole_number > 9)
    );

  -- Get existing scores from scores table (p_hole1-9 and o_hole1-9 columns).
  -- The scores table always uses positional columns 1-9: for a back nine match,
  -- p_hole1 holds the score for course hole 10, p_hole2 for hole 11, etc.
  SELECT
    s.id, s.p_hole1, s.p_hole2, s.p_hole3, s.p_hole4, s.p_hole5,
    s.p_hole6, s.p_hole7, s.p_hole8, s.p_hole9,
    s.o_hole1, s.o_hole2, s.o_hole3, s.o_hole4, s.o_hole5,
    s.o_hole6, s.o_hole7, s.o_hole8, s.o_hole9
  INTO v_match_scores
  FROM public.scores s
  WHERE s.id = p_player_match_id
  LIMIT 1;

  -- Build existing_scores JSON keyed by ACTUAL course hole number so the
  -- frontend can look up scores using hole.hole_number directly.
  -- Front nine: key = position (1-9).
  -- Back nine:  key = position + 9 (10-18).
  IF v_match_scores IS NOT NULL THEN
    SELECT jsonb_object_agg(
      (CASE WHEN v_nine_played = 'back' THEN hole_pos + 9 ELSE hole_pos END)::text,
      jsonb_build_object(
        'player_gross', CASE
          WHEN hole_pos = 1 THEN v_match_scores.p_hole1
          WHEN hole_pos = 2 THEN v_match_scores.p_hole2
          WHEN hole_pos = 3 THEN v_match_scores.p_hole3
          WHEN hole_pos = 4 THEN v_match_scores.p_hole4
          WHEN hole_pos = 5 THEN v_match_scores.p_hole5
          WHEN hole_pos = 6 THEN v_match_scores.p_hole6
          WHEN hole_pos = 7 THEN v_match_scores.p_hole7
          WHEN hole_pos = 8 THEN v_match_scores.p_hole8
          WHEN hole_pos = 9 THEN v_match_scores.p_hole9
        END,
        'opponent_gross', CASE
          WHEN hole_pos = 1 THEN v_match_scores.o_hole1
          WHEN hole_pos = 2 THEN v_match_scores.o_hole2
          WHEN hole_pos = 3 THEN v_match_scores.o_hole3
          WHEN hole_pos = 4 THEN v_match_scores.o_hole4
          WHEN hole_pos = 5 THEN v_match_scores.o_hole5
          WHEN hole_pos = 6 THEN v_match_scores.o_hole6
          WHEN hole_pos = 7 THEN v_match_scores.o_hole7
          WHEN hole_pos = 8 THEN v_match_scores.o_hole8
          WHEN hole_pos = 9 THEN v_match_scores.o_hole9
        END
      )
    )
    INTO v_existing_scores
    FROM generate_series(1, 9) AS hole_pos
    WHERE CASE
      WHEN hole_pos = 1 THEN v_match_scores.p_hole1 IS NOT NULL OR v_match_scores.o_hole1 IS NOT NULL
      WHEN hole_pos = 2 THEN v_match_scores.p_hole2 IS NOT NULL OR v_match_scores.o_hole2 IS NOT NULL
      WHEN hole_pos = 3 THEN v_match_scores.p_hole3 IS NOT NULL OR v_match_scores.o_hole3 IS NOT NULL
      WHEN hole_pos = 4 THEN v_match_scores.p_hole4 IS NOT NULL OR v_match_scores.o_hole4 IS NOT NULL
      WHEN hole_pos = 5 THEN v_match_scores.p_hole5 IS NOT NULL OR v_match_scores.o_hole5 IS NOT NULL
      WHEN hole_pos = 6 THEN v_match_scores.p_hole6 IS NOT NULL OR v_match_scores.o_hole6 IS NOT NULL
      WHEN hole_pos = 7 THEN v_match_scores.p_hole7 IS NOT NULL OR v_match_scores.o_hole7 IS NOT NULL
      WHEN hole_pos = 8 THEN v_match_scores.p_hole8 IS NOT NULL OR v_match_scores.o_hole8 IS NOT NULL
      WHEN hole_pos = 9 THEN v_match_scores.p_hole9 IS NOT NULL OR v_match_scores.o_hole9 IS NOT NULL
    END;
  END IF;

  -- Return a single JSON object. RETURNS jsonb (not RETURNS TABLE) so the
  -- Supabase client delivers this as a plain object, not a one-row array.
  RETURN jsonb_build_object(
    'player_match_id',  v_match_record.id,
    'match_id',         v_match_record.match_id,
    'player_id',        v_match_record.player_id,
    'player_name',      v_match_record.player_name,
    'player_handicap',  v_match_record.player_handicap,
    'opponent_id',      v_match_record.opponent_id,
    'opponent_name',    v_match_record.opponent_name,
    'opponent_handicap',v_match_record.opponent_handicap,
    'nine_played',      v_match_record.nine_played,
    'course_id',        v_course_id,
    'course_name',      v_match_record.course_name,
    'match_date',       v_match_record.match_date,
    'week_number',      v_match_record.week_number,
    'status',           v_match_record.status,
    'player_tee_id',    v_match_record.player_tee_id,
    'opponent_tee_id',  v_match_record.opponent_tee_id,
    'holes',            COALESCE(v_holes, '[]'::jsonb),
    'existing_scores',  COALESCE(v_existing_scores, '{}'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_player_match_scorecard(uuid) TO authenticated, anon;

COMMENT ON FUNCTION public.get_player_match_scorecard(uuid) IS
  'Returns complete scorecard data for admin score entry including match details, hole data with stroke allocations, and existing scores from scores table. Returns jsonb so the Supabase client gets a plain object (not an array). existing_scores is keyed by actual course hole number (1-9 front, 10-18 back).';
