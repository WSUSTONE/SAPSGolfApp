-- Fix: submit_playing_group() was computing v_course_handicap as the raw
-- handicap index (COALESCE(tp.index_override, p.handicap_index, 0)) with no
-- SAPS 9-hole doubling and no tee slope/rating/par conversion, unlike every
-- other course-handicap calculation in the codebase (mobile courseHandicap()
-- in PlayingGroupScorecardScreen.js, get_round_field_scores, get_best_ball_leaderboard).
-- This meant the FINAL, LOCKED net_score written on scorecard submission used
-- the wrong strokes-given count for every individual round (net/gross scoring
-- type, e.g. a practice round nested in a team tournament) and any other
-- scoring type that reaches this RPC — even though the live on-screen stroke
-- badges during entry were already correct (client-side courseHandicap()).
--
-- Fix: convert the index the same way everywhere else does —
-- round(index * 2 * slope / 113 + (rating - par)) — using the player's own
-- tee (tp.tee_id) when set, and reading players.index (the live, actively
-- maintained 9-hole index) rather than players.handicap_index (a legacy
-- compat column — see 20260812_use_live_player_index_for_course_handicap.sql
-- for the same fix applied to every other course-handicap RPC).

CREATE OR REPLACE FUNCTION public.submit_playing_group(
  p_group_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_player_id uuid;
  v_is_admin         boolean;
  v_tournament_id    uuid;
  v_round_id         uuid;
  v_is_submitted     boolean;
  v_hole_count       integer;
  v_course_id        uuid;
  v_player           RECORD;
  v_holes_entered    integer;
  v_course_handicap  integer;
  v_strokes_given    integer;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  IF v_caller_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player profile not found');
  END IF;

  SELECT g.tournament_id, g.round_id, g.is_submitted
    INTO v_tournament_id, v_round_id, v_is_submitted
    FROM public.tournament_playing_groups g
   WHERE g.id = p_group_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Playing group not found');
  END IF;

  -- Idempotent
  IF v_is_submitted THEN
    RETURN jsonb_build_object('success', true, 'message', 'Already submitted');
  END IF;

  -- Caller must be in the group or an admin
  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  IF NOT v_is_admin THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.tournament_playing_group_players pgp
       WHERE pgp.group_id = p_group_id AND pgp.player_id = v_caller_player_id
    ) THEN
      RETURN jsonb_build_object('success', false, 'message', 'Not a member of this group');
    END IF;
  END IF;

  -- Get hole count and course for the round
  SELECT COALESCE(t.hole_count, 18), COALESCE(r.course_id, t.course_id)
    INTO v_hole_count, v_course_id
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = v_round_id;

  -- Validate all players have all holes scored
  FOR v_player IN
    SELECT pgp.player_id
      FROM public.tournament_playing_group_players pgp
     WHERE pgp.group_id = p_group_id
  LOOP
    SELECT COALESCE(jsonb_object_length(ts.hole_scores), 0)
      INTO v_holes_entered
      FROM public.tournament_scores ts
     WHERE ts.round_id         = v_round_id
       AND ts.player_id        = v_player.player_id
       AND ts.playing_group_id = p_group_id;

    IF COALESCE(v_holes_entered, 0) < v_hole_count THEN
      RETURN jsonb_build_object(
        'success',        false,
        'message',        'Not all holes are scored for all players',
        'player_id',      v_player.player_id,
        'holes_entered',  COALESCE(v_holes_entered, 0),
        'holes_required', v_hole_count
      );
    END IF;
  END LOOP;

  -- Finalize each player's net_score
  FOR v_player IN
    SELECT pgp.player_id
      FROM public.tournament_playing_group_players pgp
     WHERE pgp.group_id = p_group_id
  LOOP
    -- Course handicap: tournament override index if set, otherwise the
    -- player's own LIVE index (players.index — not the legacy
    -- players.handicap_index compat column), doubled to the 18-hole SAPS
    -- convention and converted via the player's tee slope/rating/par —
    -- matching get_round_field_scores / mobile courseHandicap().
    SELECT ROUND(
             (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
             + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
           )::integer
      INTO v_course_handicap
      FROM public.players p
      LEFT JOIN public.tournament_players tp
        ON tp.tournament_id = v_tournament_id AND tp.player_id = v_player.player_id
      LEFT JOIN public.tees t ON t.id = tp.tee_id
     WHERE p.id = v_player.player_id
     LIMIT 1;

    -- Total strokes given across all holes based on stroke index
    SELECT COALESCE(SUM(
      FLOOR(v_course_handicap::numeric / 18)::integer
      + CASE WHEN cd.stroke_index <= (v_course_handicap % 18) THEN 1 ELSE 0 END
    ), 0)
      INTO v_strokes_given
      FROM public.course_data cd
     WHERE cd.course_id   = v_course_id
       AND cd.hole_number BETWEEN 1 AND v_hole_count;

    UPDATE public.tournament_scores
       SET is_submitted = true,
           net_score    = gross_score - v_strokes_given,
           updated_at   = now()
     WHERE round_id         = v_round_id
       AND player_id        = v_player.player_id
       AND playing_group_id = p_group_id;
  END LOOP;

  -- Mark group submitted
  UPDATE public.tournament_playing_groups
     SET is_submitted = true,
         submitted_at = now(),
         submitted_by = v_caller_player_id
   WHERE id = p_group_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_playing_group(uuid) TO authenticated;
