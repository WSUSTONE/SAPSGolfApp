-- Read RPCs for Best 3 of 4 Best Ball: scorecard, team scorecard, leaderboard

-- ─── get_playing_group_scorecard ─────────────────────────────────────────────
-- Returns the group's players and scores.
-- Privacy gate: hole-by-hole only visible to group members before submission.
-- After submission, full hole-by-hole is public.

CREATE OR REPLACE FUNCTION public.get_playing_group_scorecard(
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
  v_caller_in_group  boolean;
  v_show_holes       boolean;
  v_result           jsonb;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  SELECT g.tournament_id, g.round_id, g.is_submitted
    INTO v_tournament_id, v_round_id, v_is_submitted
    FROM public.tournament_playing_groups g
   WHERE g.id = p_group_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Playing group not found');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  SELECT EXISTS (
    SELECT 1 FROM public.tournament_playing_group_players pgp
     WHERE pgp.group_id = p_group_id AND pgp.player_id = v_caller_player_id
  ) INTO v_caller_in_group;

  -- Show hole-by-hole if: submitted, OR caller is in group, OR caller is admin
  v_show_holes := v_is_submitted OR v_caller_in_group OR v_is_admin;

  SELECT jsonb_build_object(
    'group_id',      p_group_id,
    'is_submitted',  v_is_submitted,
    'players', jsonb_agg(
      jsonb_build_object(
        'player_id',        pgp.player_id,
        'player_name',      p.name,
        'team_id',          pgp.team_id,
        'team_name',        tt.name,
        'handicap_index',   COALESCE(tp.index_override, p.handicap_index),
        'best_ball_team_id',tp.best_ball_team_id,
        'tee_id',           tp.tee_id,
        'tee_slope',        t.slope,
        'tee_rating',       t.rating,
        'tee_par_total',    t.par_total,
        'tee_name',         COALESCE(tp.tee_assignment, t.name),
        'tee_color',        t.color,
        'gross_score',      ts.gross_score,
        'net_score',        ts.net_score,
        'hole_scores',      CASE WHEN v_show_holes THEN ts.hole_scores ELSE NULL END
      )
      ORDER BY p.name
    )
  )
  INTO v_result
  FROM public.tournament_playing_group_players pgp
  JOIN public.players p ON p.id = pgp.player_id
  LEFT JOIN public.tournament_teams tt ON tt.id = pgp.team_id
  LEFT JOIN public.tournament_players tp
    ON tp.tournament_id = v_tournament_id AND tp.player_id = pgp.player_id
  LEFT JOIN public.tees t ON t.id = tp.tee_id
  LEFT JOIN public.tournament_scores ts
    ON ts.round_id = v_round_id
   AND ts.player_id = pgp.player_id
   AND ts.playing_group_id = p_group_id
  WHERE pgp.group_id = p_group_id;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_playing_group_scorecard(uuid) TO authenticated;

-- ─── get_team_scorecard_b3o4 ─────────────────────────────────────────────────
-- Returns all 4 team members with per-hole nets and the throw-out flag per hole.
-- Only submitted players' hole scores are included; unsubmitted show status = "in_play".
-- Net per hole = gross − strokes given (computed here from course handicap + stroke index).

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
  v_players       jsonb;
  v_holes         jsonb;
  v_result        jsonb;
BEGIN
  -- Resolve tournament and course from the round
  SELECT r.tournament_id, COALESCE(r.course_id, t.course_id), COALESCE(t.hole_count, 18)
    INTO v_tournament_id, v_course_id, v_hole_count
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = p_round_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Round not found');
  END IF;

  -- Build per-player data with per-hole net scores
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
      COALESCE(tp.index_override, p.handicap_index, 0)::integer AS course_handicap,
      ts.gross_score,
      ts.net_score,
      ts.hole_scores,
      ts.is_submitted,
      g.id AS group_id
    FROM public.tournament_players tp
    JOIN public.players p ON p.id = tp.player_id
    LEFT JOIN public.tournament_scores ts
      ON ts.round_id = p_round_id
     AND ts.player_id = tp.player_id
    LEFT JOIN public.tournament_playing_groups g
      ON g.id = ts.playing_group_id
   WHERE tp.tournament_id = v_tournament_id
     AND tp.team_id = p_team_id
     AND tp.is_active = true
  ),
  -- Compute per-hole net for each submitted player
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
    -- Per-hole team score: sum of best 3 nets (drop worst), only when enough players submitted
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
    -- Throw-out player per hole (highest net — higher handicap player if tied)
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
  -- (aggregation happens in subqueries above; this FROM is just to execute the CTE)
  LIMIT 1;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_scorecard_b3o4(uuid, uuid) TO authenticated;

-- ─── get_b3o4_leaderboard ────────────────────────────────────────────────────
-- Returns team standings sorted by team_score (sum of best-3-of-4 net per hole).
-- In-progress teams show live gross/net but are marked as in_progress.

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
      COALESCE(tp.index_override, p.handicap_index, 0)::integer AS course_handicap,
      ts.gross_score,
      ts.net_score,
      ts.hole_scores,
      ts.is_submitted
    FROM public.tournament_players tp
    JOIN public.players p ON p.id = tp.player_id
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
    -- Complete teams sorted by team_score; in-progress/not-started after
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
