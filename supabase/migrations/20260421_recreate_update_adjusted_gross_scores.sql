-- =============================================================================
-- Recreate update_adjusted_gross_scores with proper course_data fallback.
--
-- Root cause of adj_gross = 0:
--   The live function returns early when player_tee_id has no course_data rows,
--   leaving adjusted_gross_score at 0. This version falls back to any tee for
--   the same course (par and stroke_index are identical across tees; only
--   yardage differs, which we don't need for adjusted score).
--
-- Also recreates the two trigger wrapper functions that call this core function,
-- and backfills all rows where gross_score > 0 but adjusted_gross_score = 0.
-- =============================================================================


-- =============================================================================
-- Core function: compute WHS net-double-bogey adjusted gross for both players
-- =============================================================================
CREATE OR REPLACE FUNCTION public.update_adjusted_gross_scores(
  p_player_match_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pm          record;
  v_scores      record;
  v_tee_id      uuid;
  v_player_adj  integer := 0;
  v_opp_adj     integer := 0;
  v_hole_pos    integer;
  v_course_hole integer;
  v_si          integer;
  v_par         integer;
  v_is_odd_si   boolean;
  v_use_hole    boolean;
  v_eff_si      integer;
  v_p_strokes   integer;
  v_o_strokes   integer;
  v_p_max       integer;
  v_o_max       integer;
  v_p_score     integer;
  v_o_score     integer;
  v_p_hcp       integer;
  v_o_hcp       integer;
BEGIN
  -- Load player_match + course
  SELECT
    pm.nine_played,
    pm.player_tee_id,
    pm.opponent_tee_id,
    pm.player_handicap,
    pm.opponent_handicap,
    m.course_id
  INTO v_pm
  FROM public.player_matches pm
  JOIN public.matches m ON m.id = pm.match_id
  WHERE pm.id = p_player_match_id;

  IF NOT FOUND THEN RETURN; END IF;

  -- Load per-hole scores (positional 1-9)
  SELECT * INTO v_scores
  FROM public.scores
  WHERE id = p_player_match_id;

  IF NOT FOUND THEN RETURN; END IF;

  -- Resolve tee for hole par/SI lookup.
  -- Par and stroke_index are identical across tees; only yardage differs.
  -- Try player tee → opponent tee → any tee for this course.
  v_tee_id := COALESCE(
    (SELECT cd.tee_id FROM public.course_data cd
     WHERE cd.course_id = v_pm.course_id AND cd.tee_id = v_pm.player_tee_id LIMIT 1),
    (SELECT cd.tee_id FROM public.course_data cd
     WHERE cd.course_id = v_pm.course_id AND cd.tee_id = v_pm.opponent_tee_id LIMIT 1),
    (SELECT cd.tee_id FROM public.course_data cd
     WHERE cd.course_id = v_pm.course_id LIMIT 1)
  );

  IF v_tee_id IS NULL THEN RETURN; END IF;

  v_p_hcp := COALESCE(v_pm.player_handicap, 0);
  v_o_hcp := COALESCE(v_pm.opponent_handicap, 0);

  FOR v_hole_pos IN 1..9 LOOP
    -- Map positional slot to actual course hole number
    v_course_hole := CASE WHEN v_pm.nine_played = 'back' THEN v_hole_pos + 9 ELSE v_hole_pos END;

    SELECT cd.par, cd.stroke_index
    INTO v_par, v_si
    FROM public.course_data cd
    WHERE cd.course_id = v_pm.course_id
      AND cd.tee_id = v_tee_id
      AND cd.hole_number = v_course_hole;

    IF NOT FOUND THEN CONTINUE; END IF;

    -- Determine whether this hole is played by the active nine.
    -- Front nine uses odd-SI holes; back nine uses even-SI holes.
    -- When nine_played is NULL/empty, treat all holes as active.
    v_is_odd_si := (v_si % 2 = 1);
    v_use_hole :=
      (v_pm.nine_played = 'front' AND v_is_odd_si) OR
      (v_pm.nine_played = 'back'  AND NOT v_is_odd_si) OR
      (v_pm.nine_played IS NULL OR v_pm.nine_played = '');

    -- Effective 9-hole stroke index: ceil(18-hole SI / 2) → maps to 1-9
    v_eff_si := CEIL(v_si::numeric / 2)::integer;

    -- Strokes received per hole based on full 9-hole playing handicap
    IF v_use_hole THEN
      v_p_strokes := CASE
        WHEN v_p_hcp >= 9 + v_eff_si THEN 2
        WHEN v_p_hcp >= v_eff_si     THEN 1
        ELSE 0
      END;
      v_o_strokes := CASE
        WHEN v_o_hcp >= 9 + v_eff_si THEN 2
        WHEN v_o_hcp >= v_eff_si     THEN 1
        ELSE 0
      END;
    ELSE
      v_p_strokes := 0;
      v_o_strokes := 0;
    END IF;

    v_p_max := v_par + 2 + v_p_strokes;
    v_o_max := v_par + 2 + v_o_strokes;

    -- Retrieve positional hole score
    v_p_score := CASE v_hole_pos
      WHEN 1 THEN v_scores.p_hole1 WHEN 2 THEN v_scores.p_hole2 WHEN 3 THEN v_scores.p_hole3
      WHEN 4 THEN v_scores.p_hole4 WHEN 5 THEN v_scores.p_hole5 WHEN 6 THEN v_scores.p_hole6
      WHEN 7 THEN v_scores.p_hole7 WHEN 8 THEN v_scores.p_hole8 WHEN 9 THEN v_scores.p_hole9
    END;
    v_o_score := CASE v_hole_pos
      WHEN 1 THEN v_scores.o_hole1 WHEN 2 THEN v_scores.o_hole2 WHEN 3 THEN v_scores.o_hole3
      WHEN 4 THEN v_scores.o_hole4 WHEN 5 THEN v_scores.o_hole5 WHEN 6 THEN v_scores.o_hole6
      WHEN 7 THEN v_scores.o_hole7 WHEN 8 THEN v_scores.o_hole8 WHEN 9 THEN v_scores.o_hole9
    END;

    IF v_p_score IS NOT NULL AND v_p_score > 0 THEN
      v_player_adj := v_player_adj + LEAST(v_p_score, v_p_max);
    END IF;
    IF v_o_score IS NOT NULL AND v_o_score > 0 THEN
      v_opp_adj := v_opp_adj + LEAST(v_o_score, v_o_max);
    END IF;
  END LOOP;

  -- Write results only when scores were actually accumulated
  UPDATE public.player_matches
  SET
    adjusted_gross_score =
      CASE WHEN v_player_adj > 0 THEN v_player_adj
           ELSE adjusted_gross_score END,
    opponent_adjusted_gross_score =
      CASE WHEN v_opp_adj > 0 THEN v_opp_adj
           ELSE opponent_adjusted_gross_score END,
    updated_at = now()
  WHERE id = p_player_match_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_adjusted_gross_scores(uuid) TO authenticated;


-- =============================================================================
-- Trigger wrapper: fires when opponent holes are written (o_hole1..9)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.trigger_update_adjusted_gross_scores()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.update_adjusted_gross_scores(NEW.id);
  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.trigger_update_adjusted_gross_scores() TO authenticated;


-- =============================================================================
-- Trigger wrapper: fires when only player holes are written (p_hole1..9)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.trigger_update_adjusted_gross_score()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.update_adjusted_gross_scores(NEW.id);
  RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION public.trigger_update_adjusted_gross_score() TO authenticated;


-- =============================================================================
-- Backfill: recompute adjusted_gross_score for all completed rows where
-- per-hole scores exist but adjusted_gross_score is 0 or NULL.
-- Then recalculate handicap indexes for any affected players.
-- =============================================================================
DO $$
DECLARE
  v_row    record;
  v_player record;
BEGIN
  -- Backfill adjusted scores
  FOR v_row IN
    SELECT pm.id
    FROM public.player_matches pm
    JOIN public.scores s ON s.id = pm.id
    WHERE pm.gross_score IS NOT NULL
      AND pm.gross_score > 0
      AND (pm.adjusted_gross_score IS NULL OR pm.adjusted_gross_score = 0)
  LOOP
    PERFORM public.update_adjusted_gross_scores(v_row.id);
  END LOOP;

  -- Recalculate indexes for all active players so differentials use corrected values
  FOR v_player IN
    SELECT id FROM public.players WHERE is_active = TRUE
  LOOP
    PERFORM public.update_player_index_combined(v_player.id);
  END LOOP;
END;
$$;
