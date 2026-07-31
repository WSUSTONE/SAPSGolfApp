-- =============================================================================
-- Ghost player support for Best 3 of 4 (B3O4) RPCs.
--
-- 20260624_ghost_player.sql added ghost_for_team_id support to
-- get_best_ball_leaderboard, but the Best 3 of 4 tournament format uses a
-- separate pair of RPCs (get_b3o4_leaderboard, get_team_scorecard_b3o4) that
-- were never updated. A ghost player's score would count for their primary
-- team only, not their ghost_for_team_id team, leaving that team perpetually
-- short a player and unable to reach "complete" status.
--
-- Fix: mirror the same UNION ALL pattern used in get_best_ball_leaderboard —
-- a ghost player's single scorecard is read twice: once under their primary
-- team_id, once under their ghost_for_team_id.
-- =============================================================================

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. get_b3o4_leaderboard — add ghost membership branch
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_b3o4_leaderboard(
  p_tournament_id uuid,
  p_round_id      uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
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
    -- Primary team membership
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

    UNION ALL

    -- Ghost secondary team membership — same scorecard, counted for a
    -- second team via ghost_for_team_id.
    SELECT
      tp.ghost_for_team_id AS team_id,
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
     AND tp.ghost_for_team_id IS NOT NULL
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
-- 2. get_team_scorecard_b3o4 — add ghost membership branch
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_team_scorecard_b3o4(
  p_team_id  uuid,
  p_round_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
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
    -- Primary team membership
    SELECT
      tp.player_id,
      p.name AS player_name,
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
        + (COALESCE(tee.rating, 72) - COALESCE(tee.par_total, 72))
      )::integer AS course_handicap,
      ts.gross_score,
      ts.net_score,
      ts.hole_scores,
      ts.is_submitted,
      g.id AS group_id,
      false AS is_ghost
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

    UNION ALL

    -- Ghost secondary team membership — same scorecard, shown on this team too.
    SELECT
      tp.player_id,
      p.name AS player_name,
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
        + (COALESCE(tee.rating, 72) - COALESCE(tee.par_total, 72))
      )::integer AS course_handicap,
      ts.gross_score,
      ts.net_score,
      ts.hole_scores,
      ts.is_submitted,
      g.id AS group_id,
      true AS is_ghost
    FROM public.tournament_players tp
    JOIN public.players p ON p.id = tp.player_id
    LEFT JOIN public.tees tee ON tee.id = tp.tee_id
    LEFT JOIN public.tournament_scores ts
      ON ts.round_id = p_round_id
     AND ts.player_id = tp.player_id
    LEFT JOIN public.tournament_playing_groups g
      ON g.id = ts.playing_group_id
   WHERE tp.tournament_id = v_tournament_id
     AND tp.ghost_for_team_id = p_team_id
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
      tm.is_ghost,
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
          is_ghost,
          CASE WHEN is_submitted THEN
            (SELECT jsonb_object_agg(hole_number::text, net_on_hole)
               FROM player_hole_nets phn2
              WHERE phn2.player_id = phn.player_id)
          ELSE NULL END AS hole_nets,
          CASE WHEN NOT COALESCE(is_submitted, false) THEN 'in_play' ELSE 'submitted' END AS status
        FROM player_hole_nets phn
        GROUP BY player_id, player_name, course_handicap, gross_score, net_score, is_submitted, is_ghost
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
