-- Two fixes:
--
-- 1. upsert_b3o4_hole_score: remove the "group already submitted" guard so
--    scores can always be corrected without unsubmitting. The B3O4 leaderboard
--    RPC recomputes per-hole net fresh from hole_scores, so updating a submitted
--    row's hole_scores is safe and immediately reflected in the leaderboard.
--
-- 2. submit_playing_group: fix t.hole_count reference (column does not exist).
--    Replace with MAX(hole_number) from course_data, matching the pattern used
--    in the fixed B3O4 leaderboard and scorecard RPCs.

-- ─── 1. upsert_b3o4_hole_score ───────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.upsert_b3o4_hole_score(
  p_group_id  uuid,
  p_player_id uuid,
  p_hole      integer,
  p_gross     integer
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
  v_team_id          uuid;
  v_score_id         uuid;
  v_existing_holes   jsonb;
  v_new_holes        jsonb;
  v_gross_total      integer;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  IF v_caller_player_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Player profile not found');
  END IF;

  SELECT g.tournament_id, g.round_id
    INTO v_tournament_id, v_round_id
    FROM public.tournament_playing_groups g
   WHERE g.id = p_group_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Playing group not found');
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

  IF NOT EXISTS (
    SELECT 1 FROM public.tournament_playing_group_players pgp
     WHERE pgp.group_id = p_group_id AND pgp.player_id = p_player_id
  ) THEN
    RETURN jsonb_build_object('success', false, 'message', 'Target player is not in this group');
  END IF;

  SELECT pgp.team_id INTO v_team_id
    FROM public.tournament_playing_group_players pgp
   WHERE pgp.group_id = p_group_id AND pgp.player_id = p_player_id;

  SELECT ts.id, ts.hole_scores
    INTO v_score_id, v_existing_holes
    FROM public.tournament_scores ts
   WHERE ts.round_id         = v_round_id
     AND ts.player_id        = p_player_id
     AND ts.playing_group_id = p_group_id
   LIMIT 1;

  v_new_holes := COALESCE(v_existing_holes, '{}'::jsonb) || jsonb_build_object(p_hole::text, p_gross);

  SELECT COALESCE(SUM(value::integer), 0)
    INTO v_gross_total
    FROM jsonb_each_text(v_new_holes);

  IF v_score_id IS NOT NULL THEN
    UPDATE public.tournament_scores
       SET hole_scores = v_new_holes,
           gross_score = v_gross_total,
           updated_at  = now()
     WHERE id = v_score_id;
  ELSE
    INSERT INTO public.tournament_scores
      (tournament_id, round_id, player_id, team_id, playing_group_id, hole_scores, gross_score, is_submitted)
    VALUES
      (v_tournament_id, v_round_id, p_player_id, v_team_id, p_group_id, v_new_holes, v_gross_total, false)
    RETURNING id INTO v_score_id;
  END IF;

  RETURN jsonb_build_object('success', true, 'score_id', v_score_id, 'gross_total', v_gross_total);
END;
$$;

GRANT EXECUTE ON FUNCTION public.upsert_b3o4_hole_score(uuid, uuid, integer, integer) TO authenticated;


-- ─── 2. submit_playing_group ──────────────────────────────────────────────────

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

  IF v_is_submitted THEN
    RETURN jsonb_build_object('success', true, 'message', 'Already submitted');
  END IF;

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

  -- Resolve course and hole count (fixed: was t.hole_count which doesn't exist)
  SELECT COALESCE(r.course_id, t.course_id)
    INTO v_course_id
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = v_round_id;

  SELECT COALESCE(MAX(cd.hole_number), 18)
    INTO v_hole_count
    FROM public.course_data cd
   WHERE cd.course_id = v_course_id;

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
    SELECT ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
        + (COALESCE(tee.rating, 72) - COALESCE(tee.par_total, 72))
      )::integer
      INTO v_course_handicap
      FROM public.players p
      LEFT JOIN public.tournament_players tp
        ON tp.tournament_id = v_tournament_id AND tp.player_id = v_player.player_id
      LEFT JOIN public.tees tee ON tee.id = tp.tee_id
     WHERE p.id = v_player.player_id
     LIMIT 1;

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

  UPDATE public.tournament_playing_groups
     SET is_submitted = true,
         submitted_at = now(),
         submitted_by = v_caller_player_id
   WHERE id = p_group_id;

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_playing_group(uuid) TO authenticated;
