-- =============================================================================
-- Best ball as a match FORMAT (not a separate system).
--
-- A non-playoff best-ball game is a normal team match: a matches row with 6
-- positional player_matches (so it lives in the schedule, on dashboards, gets
-- tee times, and is scored through the standard scorecard). The ONLY difference
-- is how points are counted — the 6 players group into 3 best-ball pairs
-- (1&6, 2&5, 3&4 wk1; 1&4, 2&5, 3&6 wk2) and each pair earns points from its
-- best net, i.e. 3 pair results instead of 6 individual results.
--
-- This adds the is_best_ball flag and a generator that turns the existing
-- best_ball_matchups schedule (who plays whom) into real matches + pairings.
-- Scoring/leaderboard read those real matches (separate best_ball_scores is
-- retired).
-- =============================================================================

ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS is_best_ball boolean NOT NULL DEFAULT false;


-- ── Turn the best-ball schedule for a week into real matches ──────────────────

CREATE OR REPLACE FUNCTION public.admin_generate_best_ball_matches(
  p_season_id  uuid,
  p_week       integer,
  p_course_id  uuid,
  p_match_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_season   uuid;
  v_nine     text;
  v_bm       record;
  v_match_id uuid;
  v_created  integer := 0;
  v_skipped  integer := 0;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN RAISE EXCEPTION 'Admin access required'; END IF;
  IF p_course_id IS NULL OR p_match_date IS NULL THEN RAISE EXCEPTION 'Course and date are required'; END IF;

  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));

  -- Best-ball pairs (1&6, 2&5, 3&4) must all play the SAME nine, so force a
  -- uniform nine for the whole match (from the week's other matches, else front).
  SELECT pm.nine_played INTO v_nine
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
   WHERE m.season_id = v_season AND m.week_number = p_week AND pm.nine_played IS NOT NULL
   LIMIT 1;
  v_nine := COALESCE(v_nine, 'front');

  FOR v_bm IN
    SELECT * FROM public.best_ball_matchups
     WHERE season_id = v_season AND week_number = p_week
  LOOP
    IF EXISTS (
      SELECT 1 FROM public.matches
       WHERE season_id = v_season AND week_number = p_week
         AND ((home_team_id = v_bm.home_team_id AND away_team_id = v_bm.away_team_id)
           OR (home_team_id = v_bm.away_team_id AND away_team_id = v_bm.home_team_id))
    ) THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    INSERT INTO public.matches (season_id, week_number, home_team_id, away_team_id, course_id, date, is_best_ball, status)
    VALUES (v_season, p_week, v_bm.home_team_id, v_bm.away_team_id, p_course_id, p_match_date, true, 'scheduled')
    RETURNING id INTO v_match_id;

    BEGIN
      PERFORM public.populate_player_matches_for_match(v_match_id, v_nine);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;

    v_created := v_created + 1;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'week', p_week, 'created', v_created, 'skipped', v_skipped);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_generate_best_ball_matches(uuid, integer, uuid, date) TO authenticated;
