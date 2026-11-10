-- Migration: Fix course-handicap calculation in B3O4 / playing-group RPCs.
--
-- Two distinct bugs were present in these RPCs:
--   1. get_team_scorecard_b3o4, get_b3o4_leaderboard, submit_playing_group all
--      used the player's HANDICAP INDEX directly as their COURSE HANDICAP.
--      They skipped the WHS slope/rating/par adjustment AND skipped the
--      9→18 hole doubling that SAPS indexes require.
--   2. get_best_ball_leaderboard already doubled the index, so no behavioral
--      change there — it's restated here only because all four read paths
--      should share the same formula shape.
--
-- All four functions now:
--   • Double the stored 9-hole index for 18-hole CH math.
--   • Join the player's tee (tournament_players.tee_id) for slope/rating/par.
--   • Compute course handicap as:
--       ROUND((index × 2 × slope) / 113 + (rating - par))
--   • Fall back to slope=113, rating=72, par=72 when tee data is missing.

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. get_team_scorecard_b3o4 — adds tees join + proper course handicap
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_team_scorecard_b3o4(
  p_team_id  uuid,
  p_round_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament_id uuid;
  v_course_id     uuid;
  v_hole_count    integer;
  v_result        jsonb;
BEGIN
  SELECT r.tournament_id, COALESCE(r.course_id, t.course_id), COALESCE(t.hole_count, 18)
    INTO v_tournament_id, v_course_id, v_hole_count
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = p_round_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Round not found');
  END IF;

  WITH course_holes AS (
    SELECT cd.hole_number, cd.stroke_index
      FROM public.course_data cd
     WHERE cd.course_id = v_course_id
       AND cd.hole_number BETWEEN 1 AND v_hole_count
  ),
  team_members AS (
    SELECT
      tp.player_id,
      p.name AS player_name,
      -- Proper course handicap. SAPS indexes are 9-hole so we double before
      -- the WHS formula. Falls back to 113/72/72 when the player has no tee.
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
        + (COALESCE(tee.rating, 72) - COALESCE(tee.par_total, 72))
      )::integer AS course_handicap,
      ts.gross_score,
      ts.net_score,
      ts.hole_scores,
      ts.is_submitted,
      g.id AS group_id
    FROM public.tournament_players tp
    JOIN public.players p ON p.id = tp.player_id
    LEFT JOIN public.tees tee ON tee.id = tp.tee_id
    LEFT JOIN public.tournament_scores ts
      ON ts.round_id = p_round_id
     AND ts.player_id = tp.player_id
    LEFT JOIN public.tournament_playing_groups g
      ON g.id = ts.playing_group_id
   WHERE tp.tournament_id = v_tournament_id
     AND tp.team_id = p_team_id
     AND tp.is_active = true
  ),
  player_hole_nets AS (
    SELECT
      tm.player_id,
      tm.player_name,
      tm.course_handicap,
      tm.gross_score,
      tm.net_score,
      tm.is_submitted,
      ch.hole_number,
      CASE WHEN tm.is_submitted AND tm.hole_scores IS NOT NULL THEN
        (tm.hole_scores ->> ch.hole_number::text)::integer
        - (
            FLOOR(tm.course_handicap::numeric / 18)::integer
            + CASE WHEN ch.stroke_index <= (tm.course_handicap % 18) THEN 1 ELSE 0 END
          )
      ELSE NULL END AS net_on_hole
    FROM team_members tm
    CROSS JOIN course_holes ch
  )
  SELECT jsonb_build_object(
    'team_id',    p_team_id,
    'round_id',   p_round_id,
    'players', (
      SELECT jsonb_agg(player_obj ORDER BY player_name)
      FROM (
        SELECT
          player_id,
          player_name,
          course_handicap,
          gross_score,
          net_score,
          is_submitted,
          CASE WHEN is_submitted THEN
            (SELECT jsonb_object_agg(hole_number::text, net_on_hole)
               FROM player_hole_nets phn2
              WHERE phn2.player_id = phn.player_id)
          ELSE NULL END AS hole_nets,
          CASE WHEN NOT COALESCE(is_submitted, false) THEN 'in_play' ELSE 'submitted' END AS status
        FROM player_hole_nets phn
        GROUP BY player_id, player_name, course_handicap, gross_score, net_score, is_submitted
      ) player_obj
    ),
    'hole_totals', (
      SELECT jsonb_object_agg(hole_number::text, hole_team_score)
      FROM (
        SELECT
          ch.hole_number,
          CASE WHEN COUNT(phn.net_on_hole) < 2 THEN NULL
               ELSE SUM(phn.net_on_hole) - MAX(phn.net_on_hole)
          END AS hole_team_score
        FROM course_holes ch
        LEFT JOIN player_hole_nets phn ON phn.hole_number = ch.hole_number
          AND phn.net_on_hole IS NOT NULL
        GROUP BY ch.hole_number
      ) ht
    ),
    'throw_outs', (
      SELECT jsonb_object_agg(hole_number::text, throw_out_player_id)
      FROM (
        SELECT
          ch.hole_number,
          CASE WHEN COUNT(phn.net_on_hole) >= 2 THEN
            (SELECT phn2.player_id
               FROM player_hole_nets phn2
              WHERE phn2.hole_number = ch.hole_number
                AND phn2.net_on_hole IS NOT NULL
              ORDER BY phn2.net_on_hole DESC, phn2.course_handicap DESC
              LIMIT 1)
          ELSE NULL END AS throw_out_player_id
        FROM course_holes ch
        LEFT JOIN player_hole_nets phn ON phn.hole_number = ch.hole_number
          AND phn.net_on_hole IS NOT NULL
        GROUP BY ch.hole_number
      ) to_
    )
  ) INTO v_result
  FROM player_hole_nets phn
  LIMIT 1;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_scorecard_b3o4(uuid, uuid) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. get_b3o4_leaderboard — same fix (proper course handicap with tee data)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_b3o4_leaderboard(
  p_tournament_id uuid,
  p_round_id      uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_course_id  uuid;
  v_hole_count integer;
  v_result     jsonb;
BEGIN
  SELECT COALESCE(r.course_id, t.course_id), COALESCE(t.hole_count, 18)
    INTO v_course_id, v_hole_count
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = p_round_id
     AND r.tournament_id = p_tournament_id;

  IF v_course_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Round not found');
  END IF;

  WITH course_holes AS (
    SELECT cd.hole_number, cd.stroke_index
      FROM public.course_data cd
     WHERE cd.course_id = v_course_id
       AND cd.hole_number BETWEEN 1 AND v_hole_count
  ),
  team_member_scores AS (
    SELECT
      tp.team_id,
      tp.player_id,
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
        + (COALESCE(tee.rating, 72) - COALESCE(tee.par_total, 72))
      )::integer AS course_handicap,
      ts.gross_score,
      ts.net_score,
      ts.hole_scores,
      ts.is_submitted
    FROM public.tournament_players tp
    JOIN public.players p ON p.id = tp.player_id
    LEFT JOIN public.tees tee ON tee.id = tp.tee_id
    LEFT JOIN public.tournament_scores ts
      ON ts.round_id = p_round_id
     AND ts.player_id = tp.player_id
   WHERE tp.tournament_id = p_tournament_id
     AND tp.is_active = true
     AND tp.team_id IS NOT NULL
  ),
  player_hole_nets AS (
    SELECT
      tms.team_id,
      tms.player_id,
      tms.course_handicap,
      tms.gross_score,
      tms.net_score,
      tms.is_submitted,
      ch.hole_number,
      CASE WHEN tms.is_submitted AND tms.hole_scores IS NOT NULL THEN
        (tms.hole_scores ->> ch.hole_number::text)::integer
        - (
            FLOOR(tms.course_handicap::numeric / 18)::integer
            + CASE WHEN ch.stroke_index <= (tms.course_handicap % 18) THEN 1 ELSE 0 END
          )
      ELSE NULL END AS net_on_hole
    FROM team_member_scores tms
    CROSS JOIN course_holes ch
  ),
  team_hole_scores AS (
    SELECT
      team_id,
      hole_number,
      CASE WHEN COUNT(net_on_hole) < 2 THEN NULL
           ELSE SUM(net_on_hole) - MAX(net_on_hole)
      END AS hole_team_score
    FROM player_hole_nets
    WHERE net_on_hole IS NOT NULL
    GROUP BY team_id, hole_number
  ),
  team_totals AS (
    SELECT
      tms.team_id,
      COUNT(DISTINCT CASE WHEN tms.is_submitted THEN tms.player_id END) AS players_submitted,
      SUM(DISTINCT CASE WHEN tms.is_submitted THEN tms.gross_score ELSE 0 END) AS gross_total,
      SUM(DISTINCT CASE WHEN tms.is_submitted THEN tms.net_score ELSE 0 END) AS net_total,
      SUM(ths.hole_team_score) AS team_score,
      COUNT(DISTINCT ths.hole_number) AS holes_complete
    FROM team_member_scores tms
    LEFT JOIN team_hole_scores ths ON ths.team_id = tms.team_id
    GROUP BY tms.team_id
  )
  SELECT jsonb_agg(
    jsonb_build_object(
      'team_id',           tt.id,
      'team_name',         tt.name,
      'players_submitted', COALESCE(tot.players_submitted, 0),
      'gross_total',       COALESCE(tot.gross_total, 0),
      'net_total',         COALESCE(tot.net_total, 0),
      'team_score',        tot.team_score,
      'holes_complete',    COALESCE(tot.holes_complete, 0),
      'status',            CASE
                             WHEN COALESCE(tot.players_submitted, 0) = 0 THEN 'not_started'
                             WHEN COALESCE(tot.players_submitted, 0) = 4 THEN 'complete'
                             ELSE 'in_progress'
                           END
    )
    ORDER BY
      CASE WHEN COALESCE(tot.players_submitted, 0) = 4 THEN 0 ELSE 1 END,
      tot.team_score NULLS LAST,
      tt.name
  )
  INTO v_result
  FROM public.tournament_teams tt
  LEFT JOIN team_totals tot ON tot.team_id = tt.id
  WHERE tt.tournament_id = p_tournament_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_b3o4_leaderboard(uuid, uuid) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. submit_playing_group — fix the v_course_handicap calculation that
--    previously used the raw index. Slope/rating/par now pulled from the
--    player's tee; index is doubled for 18-hole math.
-- ─────────────────────────────────────────────────────────────────────────────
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
    -- Proper course handicap: SAPS 9-hole index doubled, WHS slope/rating
    -- formula applied. Previously this just integer-truncated the index.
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
