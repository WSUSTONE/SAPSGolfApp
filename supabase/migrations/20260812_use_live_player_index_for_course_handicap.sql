-- Fix: every tournament course-handicap RPC fell back to players.handicap_index
-- when a player had no tournament index_override, instead of players.index.
--
-- players.handicap_index is a legacy compatibility column added in
-- 20260321_fix_merge_players_handicap_index_compat.sql "for legacy
-- merge_players implementations that still reference players.handicap_index
-- instead of players.index" and kept in sync by a BEFORE INSERT/UPDATE
-- trigger on the players row itself. players.index is the live, actively
-- maintained 9-hole SAPS index (updated after every league match / tournament
-- round). If a player's row hasn't been touched by that trigger since their
-- index last changed (or the sync trigger is disabled/removed later), the two
-- columns drift apart and every course-handicap calc that reads
-- handicap_index silently uses a stale value instead of the player's real,
-- current index — exactly what a locked tournament index_override is
-- *supposed* to do intentionally, but handicap_index does by accident.
--
-- Fix: read players.index directly everywhere a course handicap or index
-- fallback is computed for a tournament round. tp.index_override (the
-- intentional, documented "locked at registration" override) still takes
-- precedence when set — only the fallback source changes.
--
-- Redefines (all via CREATE OR REPLACE, reproducing each function's latest
-- definition unchanged except for the handicap_index -> index fallback):
--   get_playing_group_scorecard, get_playing_groups, get_team_live_scorecard,
--   get_team_scorecard_b3o4, get_b3o4_leaderboard, get_best_ball_leaderboard,
--   get_round_field_scores

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. get_playing_group_scorecard
-- ─────────────────────────────────────────────────────────────────────────────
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
        'player_id',           pgp.player_id,
        'player_name',         p.name,
        'team_id',             pgp.team_id,
        'team_name',           tt.name,
        'ghost_for_team_id',   tp.ghost_for_team_id,
        'ghost_for_team_name', tt_ghost.name,
        'handicap_index',      COALESCE(tp.index_override, p.index),
        'best_ball_team_id',   tp.best_ball_team_id,
        'tee_id',              tp.tee_id,
        'tee_slope',           t.slope,
        'tee_rating',          t.rating,
        'tee_par_total',       t.par_total,
        'tee_name',            t.name,
        'gross_score',         ts.gross_score,
        'net_score',           ts.net_score,
        'hole_scores',         CASE WHEN v_show_holes THEN ts.hole_scores ELSE NULL END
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
  LEFT JOIN public.tournament_teams tt_ghost ON tt_ghost.id = tp.ghost_for_team_id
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

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. get_playing_groups
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_playing_groups(
  p_tournament_id uuid,
  p_round_id      uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result jsonb;
BEGIN
  SELECT jsonb_agg(
    jsonb_build_object(
      'group_id',       g.id,
      'tee_time',       g.tee_time,
      'starting_hole',  g.starting_hole,
      'is_submitted',   g.is_submitted,
      'submitted_at',   g.submitted_at,
      'players',        COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'player_id',   pgp.player_id,
            'player_name', p.name,
            'team_id',     pgp.team_id,
            'team_name',   tt.name,
            'handicap_index', COALESCE(tp.index_override, p.index)
          )
          ORDER BY p.name
        )
        FROM public.tournament_playing_group_players pgp
        JOIN public.players p ON p.id = pgp.player_id
        LEFT JOIN public.tournament_teams tt ON tt.id = pgp.team_id
        LEFT JOIN public.tournament_players tp
          ON tp.tournament_id = p_tournament_id AND tp.player_id = pgp.player_id
       WHERE pgp.group_id = g.id
      ), '[]'::jsonb)
    )
    ORDER BY g.tee_time NULLS LAST, g.starting_hole
  )
  INTO v_result
  FROM public.tournament_playing_groups g
  WHERE g.tournament_id = p_tournament_id
    AND g.round_id = p_round_id;

  RETURN COALESCE(v_result, '[]'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_playing_groups(uuid, uuid) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. get_team_live_scorecard
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_team_live_scorecard(
  p_team_id  uuid,
  p_round_id uuid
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
  v_caller_on_team   boolean;
  v_result           jsonb;
BEGIN
  SELECT pam.player_id INTO v_caller_player_id
    FROM public.player_auth_mappings pam
   WHERE pam.auth_user_id = auth.uid()
   LIMIT 1;

  -- Resolve tournament from the team
  SELECT tt.tournament_id INTO v_tournament_id
    FROM public.tournament_teams tt
   WHERE tt.id = p_team_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Team not found');
  END IF;

  SELECT EXISTS (SELECT 1 FROM public.admins WHERE player_id = v_caller_player_id)
    INTO v_is_admin;

  -- Caller must be on this team (or an admin)
  SELECT EXISTS (
    SELECT 1 FROM public.tournament_players tp
     WHERE tp.tournament_id = v_tournament_id
       AND tp.team_id       = p_team_id
       AND tp.player_id     = v_caller_player_id
  ) INTO v_caller_on_team;

  IF NOT v_caller_on_team AND NOT v_is_admin THEN
    RETURN jsonb_build_object('error', 'Not authorized for this team');
  END IF;

  SELECT jsonb_build_object(
    'team_id',  p_team_id,
    'round_id', p_round_id,
    'players', COALESCE(jsonb_agg(
      jsonb_build_object(
        'player_id',        tp.player_id,
        'player_name',      p.name,
        'team_id',          tp.team_id,
        'team_name',        tt.name,
        'handicap_index',   COALESCE(tp.index_override, p.index),
        'tee_id',           tp.tee_id,
        'tee_slope',        t.slope,
        'tee_rating',       t.rating,
        'tee_par_total',    t.par_total,
        'tee_name',         t.name,
        'gross_score',      ts.gross_score,
        'net_score',        ts.net_score,
        'hole_scores',      ts.hole_scores,
        'playing_group_id', ts.playing_group_id,
        'is_submitted',     COALESCE(ts.is_submitted, false)
      )
      ORDER BY p.name
    ), '[]'::jsonb)
  )
  INTO v_result
  FROM public.tournament_players tp
  JOIN public.players p          ON p.id = tp.player_id
  JOIN public.tournament_teams tt ON tt.id = tp.team_id
  LEFT JOIN public.tees t        ON t.id = tp.tee_id
  -- One score row per player per round (UNIQUE round_id/player_id upstream);
  -- not filtered by playing_group_id so a partner in another group is included.
  LEFT JOIN public.tournament_scores ts
    ON ts.round_id  = p_round_id
   AND ts.player_id = tp.player_id
  WHERE tp.tournament_id = v_tournament_id
    AND tp.team_id       = p_team_id
    AND tp.is_active     = true;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_team_live_scorecard(uuid, uuid) TO authenticated;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. get_team_scorecard_b3o4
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
        (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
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
        (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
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

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. get_b3o4_leaderboard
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
        (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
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
        (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(tee.slope, 113)) / 113.0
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
-- 6. get_best_ball_leaderboard(uuid, uuid)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_best_ball_leaderboard(
  p_tournament_id uuid,
  p_round_id      uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_round_id   uuid;
  v_course_id  uuid;
  v_result     jsonb;
BEGIN
  IF p_round_id IS NOT NULL THEN
    v_round_id := p_round_id;
  ELSE
    SELECT id INTO v_round_id
    FROM public.tournament_rounds
    WHERE tournament_id = p_tournament_id
    ORDER BY round_number DESC
    LIMIT 1;
  END IF;

  IF v_round_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'No rounds found for tournament');
  END IF;

  SELECT COALESCE(tr.course_id, t.course_id)
    INTO v_course_id
  FROM public.tournament_rounds tr
  JOIN public.tournaments t ON t.id = tr.tournament_id
  WHERE tr.id = v_round_id;

  WITH player_info AS (
    -- Primary team membership (all active rostered players)
    SELECT
      tp.player_id,
      tp.team_id,
      tt.name  AS team_name,
      COALESCE(tp.index_override, p.index) AS index_used,
      tp.tee_id,
      t.slope,
      t.rating,
      t.par_total,
      ROUND(
        (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
        + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
      )::integer AS full_course_handicap,
      ROUND(
        ROUND(
          (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
          + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
        ) * 0.85
      )::integer AS course_handicap,
      false AS is_ghost_entry
    FROM public.tournament_players tp
    JOIN public.tournament_teams tt ON tt.id = tp.team_id
    JOIN public.players p ON p.id = tp.player_id
    LEFT JOIN public.tees t ON t.id = tp.tee_id
    WHERE tp.tournament_id = p_tournament_id
      AND tp.team_id IS NOT NULL
      AND tp.is_active = true

    UNION ALL

    -- Ghost secondary team membership
    SELECT
      tp.player_id,
      tp.ghost_for_team_id AS team_id,
      tt_ghost.name        AS team_name,
      COALESCE(tp.index_override, p.index) AS index_used,
      tp.tee_id,
      t.slope,
      t.rating,
      t.par_total,
      ROUND(
        (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
        + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
      )::integer AS full_course_handicap,
      ROUND(
        ROUND(
          (COALESCE(tp.index_override, p.index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
          + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
        ) * 0.85
      )::integer AS course_handicap,
      true AS is_ghost_entry
    FROM public.tournament_players tp
    JOIN public.tournament_teams tt_ghost ON tt_ghost.id = tp.ghost_for_team_id
    JOIN public.players p ON p.id = tp.player_id
    LEFT JOIN public.tees t ON t.id = tp.tee_id
    WHERE tp.tournament_id = p_tournament_id
      AND tp.ghost_for_team_id IS NOT NULL
      AND tp.is_active = true
  ),
  player_names AS (
    SELECT id AS player_id, name AS player_name
    FROM public.players
    WHERE id IN (SELECT player_id FROM player_info)
  ),
  hole_scores AS (
    SELECT
      ts.player_id,
      pi.team_id,
      (kv.key)::integer   AS hole_number,
      (kv.value)::integer AS gross_score,
      cd.par,
      cd.stroke_index,
      pi.course_handicap,
      (pi.course_handicap / 18)
      + CASE WHEN cd.stroke_index <= (pi.course_handicap % 18) THEN 1 ELSE 0 END
        AS strokes_on_hole
    FROM public.tournament_scores ts
    JOIN player_info pi ON pi.player_id = ts.player_id
    CROSS JOIN LATERAL jsonb_each_text(ts.hole_scores) AS kv(key, value)
    JOIN public.course_data cd
      ON  cd.course_id   = v_course_id
      AND cd.tee_id      = COALESCE(pi.tee_id, (
            SELECT id FROM public.tees
            WHERE course_id = v_course_id ORDER BY slope ASC LIMIT 1
          ))
      AND cd.hole_number = (kv.key)::integer
    WHERE ts.round_id = v_round_id
      AND ts.hole_scores IS NOT NULL
      AND kv.value IS NOT NULL
  ),
  hole_net AS (
    SELECT player_id, team_id, hole_number, par, gross_score,
           gross_score - strokes_on_hole AS net_score
    FROM hole_scores
  ),
  team_best_per_hole AS (
    SELECT team_id, hole_number, par,
           MIN(net_score)   AS best_net,
           MIN(gross_score) AS best_gross
    FROM hole_net
    GROUP BY team_id, hole_number, par
  ),
  team_totals AS (
    SELECT team_id,
           SUM(best_net)    AS team_net_total,
           SUM(best_gross)  AS team_gross_total,
           SUM(par)         AS total_par,
           COUNT(*)         AS holes_completed,
           MAX(hole_number) AS thru
    FROM team_best_per_hole
    GROUP BY team_id
  ),
  -- team_players only includes primary-team members (not ghost duplicates) for display
  team_players AS (
    SELECT pi.team_id,
           jsonb_agg(
             jsonb_build_object(
               'player_id',            pi.player_id,
               'player_name',          pn.player_name,
               'index',                pi.index_used,
               'full_course_handicap', pi.full_course_handicap,
               'course_handicap',      pi.course_handicap,
               'is_ghost',             pi.is_ghost_entry
             ) ORDER BY pi.index_used ASC NULLS LAST
           ) AS players
    FROM player_info pi
    JOIN player_names pn ON pn.player_id = pi.player_id
    GROUP BY pi.team_id
  ),
  -- Individual stats use only the primary team entry (no ghost duplication)
  primary_player_info AS (
    SELECT * FROM player_info WHERE is_ghost_entry = false
  ),
  primary_hole_net AS (
    SELECT hn.player_id, hn.hole_number, hn.par, hn.gross_score, hn.net_score
    FROM hole_net hn
    JOIN primary_player_info ppi
      ON ppi.player_id = hn.player_id AND ppi.team_id = hn.team_id
  )
  SELECT jsonb_build_object(
    'success', true,
    'round_id', v_round_id,
    'teams', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'team_id',         tt_info.id,
          'team_name',       tt_info.name,
          'players',         COALESCE(tp.players, '[]'::jsonb),
          'holes_completed', COALESCE(ttot.holes_completed, 0),
          'thru',            ttot.thru,
          'team_gross',      ttot.team_gross_total,
          'team_net',        ttot.team_net_total,
          'total_par',       ttot.total_par,
          'score_to_par',    ttot.team_net_total - ttot.total_par
        )
        ORDER BY
          COALESCE(ttot.holes_completed, 0) DESC,
          ttot.team_net_total ASC NULLS LAST,
          ttot.team_gross_total ASC NULLS LAST
      )
      FROM public.tournament_teams tt_info
      LEFT JOIN team_totals ttot ON ttot.team_id = tt_info.id
      LEFT JOIN team_players tp  ON tp.team_id   = tt_info.id
      WHERE tt_info.tournament_id = p_tournament_id
    ), '[]'::jsonb),
    'individuals', COALESCE((
      SELECT jsonb_agg(
        jsonb_build_object(
          'player_id',             ppi.player_id,
          'player_name',           pn.player_name,
          'team_name',             ppi.team_name,
          'index',                 ppi.index_used,
          'full_course_handicap',  ppi.full_course_handicap,
          'course_handicap',       ppi.course_handicap,
          'holes_completed', COALESCE(ind.holes_completed, 0),
          'gross_total',     COALESCE(ind.gross_total, 0),
          'net_total',       COALESCE(ind.net_total, 0),
          'total_par',       COALESCE(ind.total_par, 0),
          'gross_to_par',    COALESCE(ind.gross_total, 0) - COALESCE(ind.total_par, 0),
          'net_to_par',      COALESCE(ind.net_total, 0) - COALESCE(ind.total_par, 0)
        )
        ORDER BY
          COALESCE(ind.holes_completed, 0) DESC,
          COALESCE(ind.net_total, 0) - COALESCE(ind.total_par, 0) ASC,
          COALESCE(ind.gross_total, 0) ASC
      )
      FROM primary_player_info ppi
      JOIN player_names pn ON pn.player_id = ppi.player_id
      LEFT JOIN (
        SELECT phn.player_id,
               COUNT(*)             AS holes_completed,
               SUM(phn.gross_score) AS gross_total,
               SUM(phn.net_score)   AS net_total,
               SUM(phn.par)         AS total_par
        FROM primary_hole_net phn
        GROUP BY phn.player_id
      ) ind ON ind.player_id = ppi.player_id
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid, uuid) TO anon;
GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid, uuid) TO service_role;

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. get_round_field_scores
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_round_field_scores(p_round_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_tournament_id uuid;
  v_course_id     uuid;
  v_tee_id        uuid;
  v_dt_slope      numeric;
  v_dt_rating     numeric;
  v_dt_par        numeric;
  v_played        int[];
  v_holes         jsonb;
  v_players       jsonb;
BEGIN
  SELECT r.tournament_id, COALESCE(r.course_id, t.course_id)
    INTO v_tournament_id, v_course_id
    FROM public.tournament_rounds r
    JOIN public.tournaments t ON t.id = r.tournament_id
   WHERE r.id = p_round_id;

  IF v_tournament_id IS NULL THEN
    RETURN jsonb_build_object('error', 'Round not found');
  END IF;

  -- Pick the tee with the most course_data rows for this course (par/SI are
  -- tee-independent, but course_data is stored per tee) and use it for holes
  -- and the default slope/rating/par fallback.
  SELECT cd.tee_id INTO v_tee_id
    FROM public.course_data cd
   WHERE cd.course_id = v_course_id
   GROUP BY cd.tee_id
   ORDER BY COUNT(*) DESC
   LIMIT 1;

  SELECT te.slope, te.rating, te.par_total
    INTO v_dt_slope, v_dt_rating, v_dt_par
    FROM public.tees te WHERE te.id = v_tee_id;

  -- Holes actually played in this round (distinct keys across all score rows);
  -- null when nobody has scored yet -> fall back to every hole on the tee.
  SELECT array_agg(DISTINCT k::int)
    INTO v_played
    FROM public.tournament_scores ts
   CROSS JOIN LATERAL jsonb_object_keys(ts.hole_scores) AS k
   WHERE ts.round_id = p_round_id
     AND ts.hole_scores IS NOT NULL
     AND jsonb_typeof(ts.hole_scores) = 'object';

  SELECT jsonb_agg(
           jsonb_build_object('hole_number', cd.hole_number, 'par', cd.par, 'stroke_index', cd.stroke_index)
           ORDER BY cd.hole_number
         )
    INTO v_holes
    FROM public.course_data cd
   WHERE cd.course_id = v_course_id
     AND cd.tee_id = v_tee_id
     AND (v_played IS NULL OR cd.hole_number = ANY(v_played));

  SELECT jsonb_agg(pl ORDER BY pl->>'player_name')
    INTO v_players
    FROM (
      SELECT DISTINCT ON (pgp.player_id)
        jsonb_build_object(
          'player_id',       pgp.player_id,
          'player_name',     p.name,
          'team_id',         pgp.team_id,
          'team_name',       tt.name,
          'handicap_index',  COALESCE(tp.index_override, p.index),
          'course_handicap', ROUND(
                               (COALESCE(tp.index_override, p.index, 0) * 2
                                 * COALESCE(t.slope, v_dt_slope, 113)) / 113.0
                               + (COALESCE(t.rating, v_dt_rating, 72) - COALESCE(t.par_total, v_dt_par, 72))
                             ),
          'hole_scores',     COALESCE(ts.hole_scores, '{}'::jsonb)
        ) AS pl,
        p.name AS player_name
      FROM public.tournament_playing_group_players pgp
      JOIN public.players p ON p.id = pgp.player_id
      LEFT JOIN public.tournament_teams tt ON tt.id = pgp.team_id
      LEFT JOIN public.tournament_players tp
        ON tp.tournament_id = v_tournament_id AND tp.player_id = pgp.player_id
      LEFT JOIN public.tees t ON t.id = tp.tee_id
      -- Pick the player's best score row for this round: prefer a populated
      -- hole_scores summary, then the row matching their current group, then the
      -- most recently touched. Robust to group regeneration / legacy rows.
      LEFT JOIN LATERAL (
        SELECT s.hole_scores
          FROM public.tournament_scores s
         WHERE s.round_id = p_round_id
           AND s.player_id = pgp.player_id
         ORDER BY (s.hole_scores IS NOT NULL AND s.hole_scores <> '{}'::jsonb) DESC,
                  (s.playing_group_id = pgp.group_id) DESC,
                  s.updated_at DESC NULLS LAST
         LIMIT 1
      ) ts ON true
      WHERE pgp.round_id = p_round_id
      ORDER BY pgp.player_id
    ) q;

  RETURN jsonb_build_object(
    'round_id',  p_round_id,
    'course_id', v_course_id,
    'holes',     COALESCE(v_holes, '[]'::jsonb),
    'players',   COALESCE(v_players, '[]'::jsonb)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_round_field_scores(uuid) TO authenticated;
