-- =============================================================================
-- Ghost Player Support for Best Ball Tournaments
--
-- A "ghost" player has a primary team (team_id) and a secondary team
-- (ghost_for_team_id). Their scores count for BOTH teams in the best-ball
-- leaderboard, but are only recorded once for handicap index purposes.
-- =============================================================================

-- 1. Add ghost_for_team_id column to tournament_players
ALTER TABLE public.tournament_players
  ADD COLUMN IF NOT EXISTS ghost_for_team_id uuid REFERENCES public.tournament_teams(id) ON DELETE SET NULL;

-- 2. Update update_tournament_player_details to support ghost_for_team_id
CREATE OR REPLACE FUNCTION public.update_tournament_player_details(
  p_tournament_player_id uuid,
  p_tournament_id        uuid,
  p_team_id              uuid        DEFAULT NULL,
  p_index_override       numeric     DEFAULT NULL,
  p_position             integer     DEFAULT NULL,
  p_is_active            boolean     DEFAULT NULL,
  p_tee_id               uuid        DEFAULT NULL,
  p_ghost_for_team_id    uuid        DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_result   jsonb;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.player_auth_mappings pam
    JOIN public.admins a ON a.player_id = pam.player_id
    WHERE pam.auth_user_id = auth.uid()
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    RAISE EXCEPTION 'Only admins can update tournament player details';
  END IF;

  UPDATE public.tournament_players
  SET
    team_id             = COALESCE(p_team_id,           team_id),
    index_override      = p_index_override,
    position            = COALESCE(p_position,          position),
    is_active           = COALESCE(p_is_active,         is_active),
    tee_id              = p_tee_id,
    ghost_for_team_id   = p_ghost_for_team_id,
    updated_at          = now()
  WHERE id            = p_tournament_player_id
    AND tournament_id = p_tournament_id;

  SELECT jsonb_build_object(
    'id',                 tp.id,
    'tournament_id',      tp.tournament_id,
    'player_id',          tp.player_id,
    'team_id',            tp.team_id,
    'index_override',     tp.index_override,
    'position',           tp.position,
    'is_active',          tp.is_active,
    'tee_id',             tp.tee_id,
    'ghost_for_team_id',  tp.ghost_for_team_id,
    'updated_at',         tp.updated_at
  ) INTO v_result
  FROM public.tournament_players tp
  WHERE tp.id = p_tournament_player_id;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_tournament_player_details(uuid,uuid,uuid,numeric,integer,boolean,uuid,uuid) TO authenticated;

-- 3. Update get_best_ball_leaderboard to double-count ghost scores
--    Ghost player appears in player_info with their primary team_id AND also
--    in ghost_info with their ghost_for_team_id. Both rows feed into
--    hole_scores so team_best_per_hole picks up the ghost for both teams.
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
      COALESCE(tp.index_override, p.handicap_index) AS index_used,
      tp.tee_id,
      t.slope,
      t.rating,
      t.par_total,
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
        + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
      )::integer AS full_course_handicap,
      ROUND(
        ROUND(
          (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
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
      COALESCE(tp.index_override, p.handicap_index) AS index_used,
      tp.tee_id,
      t.slope,
      t.rating,
      t.par_total,
      ROUND(
        (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
        + (COALESCE(t.rating, 72) - COALESCE(t.par_total, 72))
      )::integer AS full_course_handicap,
      ROUND(
        ROUND(
          (COALESCE(tp.index_override, p.handicap_index, 0) * 2 * COALESCE(t.slope, 113)) / 113.0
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

-- 4. Update get_playing_group_scorecard to include ghost_for_team_id / ghost_for_team_name
--    so the live scorecard can show ghost rows for the secondary team.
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
        'handicap_index',      COALESCE(tp.index_override, p.handicap_index),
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
