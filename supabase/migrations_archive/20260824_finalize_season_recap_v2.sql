-- =============================================================================
-- Upgrade finalize_season_recap to include tournament stats columns and
-- admin guard, matching refresh_player_season_recap's capabilities.
--
-- Changes from the previous version:
--   1. Admin guard (SECURITY DEFINER + is_admin check)
--   2. Tournament stats columns (forfeits, tournament_rounds_played,
--      tournament_avg_gross, tournament_low_gross, tournament_avg_net,
--      tournament_low_net, tournament_best_diff, tournament_index,
--      last_tournament_scores, tournament_season_scores)
--   3. Uses index_change_leaderboard for starting/ending index (more accurate
--      than the old compute_player_combined_index_as_of-only approach)
--   4. Player matches use the single-row-per-pair model (both player_id and
--      opponent_id sides) like refresh_player_season_recap
--   5. Only counts completed matches (m.status = 'completed')
-- =============================================================================

CREATE OR REPLACE FUNCTION public.finalize_season_recap(
  p_season_id uuid,
  p_overwrite boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET statement_timeout = '600s'
AS $$
DECLARE
  v_season_start date;
  v_perf_c       numeric;
  v_season_ids   uuid[];
  v_is_admin     boolean;
BEGIN
  -- Admin-only: this rewrites every player/team's recap rows for the season.
  SELECT EXISTS (
    SELECT 1 FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid() AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;
  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT s.start_date, s.index_performance_constant
    INTO v_season_start, v_perf_c
    FROM public.seasons s WHERE s.id = p_season_id;

  IF v_season_start IS NULL THEN
    RAISE EXCEPTION 'Season % not found', p_season_id;
  END IF;

  v_season_ids := ARRAY(
    SELECT s.id FROM public.seasons s
    WHERE s.start_date <= v_season_start
    ORDER BY s.start_date DESC
    LIMIT 3
  );

  -- Overwrite existing snapshots for the season if requested
  IF p_overwrite THEN
    DELETE FROM public.team_season_recap WHERE season_id = p_season_id;
    DELETE FROM public.player_season_recap WHERE season_id = p_season_id;
  END IF;

  -- ── Team recaps ──────────────────────────────────────────────────────────
  WITH team_roster AS (
    SELECT
      t.id AS team_id,
      t.name AS team_name,
      t.season_id,
      jsonb_agg(
        jsonb_build_object(
          'player_id', tp.player_id,
          'player_name', p.name,
          'position', tp.position
        )
        ORDER BY tp.position
      ) AS roster
    FROM public.teams t
    LEFT JOIN public.team_players tp ON tp.team_id = t.id
    LEFT JOIN public.players p ON p.id = tp.player_id
    WHERE t.season_id = p_season_id
    GROUP BY t.id, t.name, t.season_id
  ), team_metrics AS (
    SELECT
      t.id AS team_id,
      t.season_id,
      COUNT(m.id) FILTER (
        WHERE (m.home_team_id = t.id AND COALESCE(m.home_team_score,0) > 0)
           OR (m.away_team_id = t.id AND COALESCE(m.away_team_score,0) > 0)
      ) AS matches_played,
      SUM(
        CASE WHEN m.home_team_id = t.id THEN COALESCE(m.home_team_score,0)
             WHEN m.away_team_id = t.id THEN COALESCE(m.away_team_score,0)
             ELSE 0 END
      ) AS total_points,
      SUM(
        CASE WHEN m.home_team_id = t.id THEN COALESCE(m.home_team_score,0)
             ELSE COALESCE(m.away_team_score,0) END
      ) AS points_for,
      SUM(
        CASE WHEN m.home_team_id = t.id THEN COALESCE(m.away_team_score,0)
             ELSE COALESCE(m.home_team_score,0) END
      ) AS points_against,
      SUM(
        CASE
          WHEN m.home_team_id = t.id AND COALESCE(m.home_team_score,0) > COALESCE(m.away_team_score,0) THEN 1
          WHEN m.away_team_id = t.id AND COALESCE(m.away_team_score,0) > COALESCE(m.home_team_score,0) THEN 1
          ELSE 0 END
      ) AS matches_won
    FROM public.teams t
    LEFT JOIN public.matches m
      ON m.season_id = t.season_id
     AND (m.home_team_id = t.id OR m.away_team_id = t.id)
    WHERE t.season_id = p_season_id
    GROUP BY t.id, t.season_id
  )
  INSERT INTO public.team_season_recap (
    season_id, team_id, team_name, roster,
    matches_played, matches_won, total_points,
    points_for, points_against, average_points, final_rank
  )
  SELECT
    tr.season_id,
    tr.team_id,
    tr.team_name,
    COALESCE(tr.roster, '[]'::jsonb) AS roster,
    COALESCE(tm.matches_played,0) AS matches_played,
    COALESCE(tm.matches_won,0) AS matches_won,
    COALESCE(tm.total_points,0) AS total_points,
    COALESCE(tm.points_for,0) AS points_for,
    COALESCE(tm.points_against,0) AS points_against,
    CASE WHEN COALESCE(tm.matches_played,0) > 0
         THEN ROUND((tm.total_points::numeric / tm.matches_played)::numeric, 3)
         ELSE NULL END AS average_points,
    NULL::int AS final_rank
  FROM team_roster tr
  LEFT JOIN team_metrics tm ON tm.team_id = tr.team_id
  ON CONFLICT (season_id, team_id) DO UPDATE SET
    team_name      = EXCLUDED.team_name,
    roster         = EXCLUDED.roster,
    matches_played = EXCLUDED.matches_played,
    matches_won    = EXCLUDED.matches_won,
    total_points   = EXCLUDED.total_points,
    points_for     = EXCLUDED.points_for,
    points_against = EXCLUDED.points_against,
    average_points = EXCLUDED.average_points,
    updated_at     = now();

  -- Rank teams by total_points desc, then matches_won desc, then points_for desc
  WITH ranked AS (
    SELECT id, RANK() OVER (
      ORDER BY total_points DESC, matches_won DESC, points_for DESC
    ) AS rnk
    FROM public.team_season_recap
    WHERE season_id = p_season_id
  )
  UPDATE public.team_season_recap t
     SET final_rank = r.rnk
    FROM ranked r
   WHERE t.id = r.id;

  -- ── Player recaps ─────────────────────────────────────────────────────────
  WITH player_rows AS (
    SELECT
      pm.player_id,
      m.date AS played_at,
      pm.gross_score,
      pm.net_score,
      pm.points,
      pm.id
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
      AND m.status = 'completed'
      AND pm.gross_score IS NOT NULL
      AND pm.gross_score > 0
    UNION ALL
    SELECT
      pm.opponent_id AS player_id,
      m.date AS played_at,
      pm.opponent_gross_score AS gross_score,
      pm.opponent_net_score AS net_score,
      pm.opponent_points AS points,
      pm.id
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
      AND m.status = 'completed'
      AND pm.opponent_gross_score IS NOT NULL
      AND pm.opponent_gross_score > 0
  ), last20 AS (
    SELECT
      player_id,
      jsonb_agg(
        jsonb_build_object(
          'date', played_at,
          'gross', gross_score,
          'net', net_score,
          'points', points
        )
        ORDER BY played_at DESC
      ) AS last20
    FROM (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY played_at DESC, id DESC) AS rn
      FROM player_rows
    ) ranked
    WHERE rn <= 20
    GROUP BY player_id
  ), player_base AS (
    SELECT DISTINCT ON (player_id) player_id, team_id, team_name, position
    FROM (
      SELECT p.id AS player_id,
             t.id AS team_id,
             t.name AS team_name,
             tp.position,
             1 AS src_priority
      FROM public.team_players tp
      JOIN public.teams t ON t.id = tp.team_id AND t.season_id = p_season_id
      JOIN public.players p ON p.id = tp.player_id
      UNION
      SELECT pm.player_id,
             t.id AS team_id,
             t.name AS team_name,
             tp.position,
             2 AS src_priority
      FROM public.player_matches pm
      JOIN public.matches m ON m.id = pm.match_id AND m.season_id = p_season_id AND m.status = 'completed'
      LEFT JOIN public.team_players tp ON tp.player_id = pm.player_id
      LEFT JOIN public.teams t ON t.id = tp.team_id AND t.season_id = p_season_id
      WHERE pm.player_id IS NOT NULL
      UNION
      SELECT pm.opponent_id AS player_id,
             t.id AS team_id,
             t.name AS team_name,
             tp.position,
             3 AS src_priority
      FROM public.player_matches pm
      JOIN public.matches m ON m.id = pm.match_id AND m.season_id = p_season_id AND m.status = 'completed'
      LEFT JOIN public.team_players tp ON tp.player_id = pm.opponent_id
      LEFT JOIN public.teams t ON t.id = tp.team_id AND t.season_id = p_season_id
      WHERE pm.opponent_id IS NOT NULL
    ) combined
    ORDER BY player_id, src_priority
  ), tournament_stats AS (
    SELECT
      rr.player_id,
      COUNT(*) AS tournament_rounds_played,
      AVG(rr.gross_total)::numeric(6,3) AS tournament_avg_gross,
      MIN(rr.gross_total) AS tournament_low_gross,
      AVG(ts.net_score)::numeric(6,3) AS tournament_avg_net,
      MIN(ts.net_score) AS tournament_low_net,
      MIN(rr.differential)::numeric(6,2) AS tournament_best_diff
    FROM public.tournament_round_results rr
    LEFT JOIN public.tournament_scores ts
      ON ts.round_id = rr.round_id
     AND ts.player_id = rr.player_id
     AND ts.hole_number IS NULL
    WHERE rr.season_id = p_season_id
      AND rr.holes_completed IN (9, 18)
    GROUP BY rr.player_id
  ), tourn_scores AS (
    SELECT
      rr.player_id,
      tr.date AS played_at,
      t.name AS tournament_name,
      rr.gross_total,
      ts.net_score AS net_total,
      rr.differential
    FROM public.tournament_round_results rr
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    JOIN public.tournaments t ON t.id = rr.tournament_id
    LEFT JOIN public.tournament_scores ts
      ON ts.round_id = rr.round_id
     AND ts.player_id = rr.player_id
     AND ts.hole_number IS NULL
    WHERE rr.holes_completed IN (9, 18)
      AND rr.season_id = ANY(v_season_ids)
    UNION ALL
    SELECT
      hs.player_id,
      NULL::date AS played_at,
      hs.course_nickname AS tournament_name,
      hs.gross_score,
      NULL::integer AS net_total,
      hs.differential
    FROM public.historical_tournament_scores hs
    WHERE hs.season_id = ANY(v_season_ids)
  ), last_tourn AS (
    SELECT
      player_id,
      jsonb_agg(
        jsonb_build_object(
          'date', played_at,
          'name', tournament_name,
          'gross', gross_total,
          'net', net_total,
          'diff', differential
        )
        ORDER BY played_at DESC NULLS LAST
      ) AS last_tournament_scores
    FROM (
      SELECT *, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY played_at DESC NULLS LAST) AS rn
      FROM tourn_scores
    ) ranked
    WHERE rn <= 20
    GROUP BY player_id
  ), season_tourn AS (
    SELECT
      rr.player_id,
      jsonb_agg(
        jsonb_build_object(
          'date',  tr.date,
          'name',  t.name,
          'gross', rr.gross_total,
          'diff',  CASE WHEN rr.holes_completed = 18
                        THEN ROUND(rr.differential / 2.0, 2)
                        ELSE rr.differential END,
          'mult',  COALESCE(tr.score_multiplier, 1)
        )
        ORDER BY tr.date DESC NULLS LAST
      ) AS tournament_season_scores
    FROM public.tournament_round_results rr
    JOIN public.tournament_rounds tr ON tr.id = rr.round_id
    JOIN public.tournaments t ON t.id = rr.tournament_id
    WHERE rr.season_id = p_season_id
      AND rr.holes_completed IN (9, 18)
    GROUP BY rr.player_id
  ), player_matches_in_season AS (
    SELECT pm.*
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
      AND m.status = 'completed'
  ), player_metrics AS (
    SELECT
      pb.player_id,
      pb.team_id,
      pb.team_name,
      pb.position,
      COUNT(ps.id) AS matches_played,
      COUNT(ps.id) FILTER (WHERE
        (ps.player_id = pb.player_id AND ps.points > COALESCE(ps.opponent_points, 0)) OR
        (ps.opponent_id = pb.player_id AND ps.opponent_points > COALESCE(ps.points, 0))
      ) AS wins,
      COUNT(ps.id) FILTER (WHERE
        (ps.player_id = pb.player_id AND ps.points < COALESCE(ps.opponent_points, 0)) OR
        (ps.opponent_id = pb.player_id AND ps.opponent_points < COALESCE(ps.points, 0))
      ) AS losses,
      COUNT(ps.id) FILTER (WHERE
        (ps.player_id = pb.player_id AND ps.points = COALESCE(ps.opponent_points, 0)) OR
        (ps.opponent_id = pb.player_id AND ps.opponent_points = COALESCE(ps.points, 0))
      ) AS ties,
      SUM(CASE
        WHEN ps.player_id = pb.player_id THEN ps.points
        WHEN ps.opponent_id = pb.player_id THEN ps.opponent_points
        ELSE 0 END) AS total_points,
      MIN(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false AND COALESCE(ps.gross_score, 0) > 0 THEN ps.gross_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false AND COALESCE(ps.opponent_gross_score, 0) > 0 THEN ps.opponent_gross_score
           ELSE NULL END) AS low_gross,
      MIN(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false AND COALESCE(ps.gross_score, 0) > 0 THEN ps.net_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false AND COALESCE(ps.opponent_gross_score, 0) > 0 THEN ps.opponent_net_score
           ELSE NULL END) AS low_net,
      AVG(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false AND COALESCE(ps.gross_score, 0) > 0 THEN ps.gross_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false AND COALESCE(ps.opponent_gross_score, 0) > 0 THEN ps.opponent_gross_score
           ELSE NULL END)::numeric(6,3) AS avg_gross,
      AVG(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false AND COALESCE(ps.gross_score, 0) > 0 THEN ps.net_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false AND COALESCE(ps.opponent_gross_score, 0) > 0 THEN ps.opponent_net_score
           ELSE NULL END)::numeric(6,3) AS avg_net,
      MAX(CASE WHEN ps.player_id = pb.player_id THEN ps.points
           WHEN ps.opponent_id = pb.player_id THEN ps.opponent_points
           ELSE NULL END) AS high_points_in_match,
      COUNT(ps.id) FILTER (WHERE
        (ps.player_id = pb.player_id AND ps.player_absent = true) OR
        (ps.opponent_id = pb.player_id AND ps.opponent_absent = true)
      ) AS forfeits
    FROM player_base pb
    LEFT JOIN player_matches_in_season ps ON (ps.player_id = pb.player_id OR ps.opponent_id = pb.player_id)
    GROUP BY pb.player_id, pb.team_id, pb.team_name, pb.position
  )
  INSERT INTO public.player_season_recap (
    season_id, player_id, player_name, team_id, team_name, position,
    matches_played, wins, losses, ties, total_points, points_per_match,
    starting_index, ending_index, final_rank_overall, final_rank_by_position,
    low_gross, low_net, avg_gross, avg_net, high_points_in_match,
    last20, forfeits,
    tournament_rounds_played, tournament_avg_gross, tournament_low_gross,
    tournament_avg_net, tournament_low_net, tournament_best_diff, tournament_index,
    last_tournament_scores, tournament_season_scores
  )
  SELECT
    p_season_id,
    pb.player_id,
    pl.name AS player_name,
    pb.team_id,
    pb.team_name,
    pb.position,
    COALESCE(pm.matches_played,0) AS matches_played,
    COALESCE(pm.wins,0) AS wins,
    COALESCE(pm.losses,0) AS losses,
    COALESCE(pm.ties,0) AS ties,
    COALESCE(pm.total_points,0) AS total_points,
    CASE WHEN COALESCE(pm.matches_played,0) > 0
         THEN ROUND((pm.total_points::numeric / pm.matches_played)::numeric, 3)
         ELSE NULL END AS points_per_match,
    COALESCE(
      icl.starting_index,
      public.compute_player_combined_index_as_of(
        pb.player_id,
        p_season_id,
        GREATEST(
          v_season_start,
          CASE WHEN pl.year_joined IS NOT NULL THEN make_date(pl.year_joined::int, 1, 1) ELSE v_season_start END
        )
      ),
      pl.manual_starting_index
    )::numeric(5,2) AS starting_index,
    COALESCE(icl.current_index, pl.index)::numeric(5,2) AS ending_index,
    NULL::int AS final_rank_overall,
    NULL::int AS final_rank_by_position,
    pm.low_gross,
    pm.low_net,
    pm.avg_gross,
    pm.avg_net,
    pm.high_points_in_match,
    l20.last20,
    COALESCE(pm.forfeits, 0) AS forfeits,
    COALESCE(ts.tournament_rounds_played, 0) AS tournament_rounds_played,
    ts.tournament_avg_gross,
    ts.tournament_low_gross,
    ts.tournament_avg_net,
    ts.tournament_low_net,
    ts.tournament_best_diff,
    public.compute_player_tournament_index(pb.player_id, p_season_id)::numeric(5,2) AS tournament_index,
    lt.last_tournament_scores,
    st.tournament_season_scores
  FROM player_base pb
  JOIN public.players pl ON pl.id = pb.player_id
  LEFT JOIN player_metrics pm ON pm.player_id = pb.player_id
  LEFT JOIN last20 l20 ON l20.player_id = pb.player_id
  LEFT JOIN tournament_stats ts ON ts.player_id = pb.player_id
  LEFT JOIN last_tourn lt ON lt.player_id = pb.player_id
  LEFT JOIN season_tourn st ON st.player_id = pb.player_id
  LEFT JOIN public.index_change_leaderboard icl
         ON icl.player_id = pb.player_id AND icl.season_id = p_season_id
  ON CONFLICT (season_id, player_id) DO UPDATE SET
    player_name        = EXCLUDED.player_name,
    team_id            = EXCLUDED.team_id,
    team_name          = EXCLUDED.team_name,
    position           = EXCLUDED.position,
    matches_played     = EXCLUDED.matches_played,
    wins               = EXCLUDED.wins,
    losses             = EXCLUDED.losses,
    ties               = EXCLUDED.ties,
    total_points       = EXCLUDED.total_points,
    points_per_match   = EXCLUDED.points_per_match,
    starting_index     = EXCLUDED.starting_index,
    ending_index       = EXCLUDED.ending_index,
    low_gross          = EXCLUDED.low_gross,
    low_net            = EXCLUDED.low_net,
    avg_gross          = EXCLUDED.avg_gross,
    avg_net            = EXCLUDED.avg_net,
    high_points_in_match = EXCLUDED.high_points_in_match,
    last20             = EXCLUDED.last20,
    forfeits           = EXCLUDED.forfeits,
    tournament_rounds_played = EXCLUDED.tournament_rounds_played,
    tournament_avg_gross     = EXCLUDED.tournament_avg_gross,
    tournament_low_gross     = EXCLUDED.tournament_low_gross,
    tournament_avg_net       = EXCLUDED.tournament_avg_net,
    tournament_low_net       = EXCLUDED.tournament_low_net,
    tournament_best_diff     = EXCLUDED.tournament_best_diff,
    tournament_index         = EXCLUDED.tournament_index,
    last_tournament_scores   = EXCLUDED.last_tournament_scores,
    tournament_season_scores = EXCLUDED.tournament_season_scores,
    updated_at         = now();

  -- Compute player ranks overall
  WITH ranked AS (
    SELECT id,
           RANK() OVER (
             ORDER BY total_points DESC, wins DESC, low_net ASC NULLS LAST
           ) AS rnk
    FROM public.player_season_recap
    WHERE season_id = p_season_id
  )
  UPDATE public.player_season_recap p
     SET final_rank_overall = r.rnk
    FROM ranked r
   WHERE p.id = r.id;

  -- Compute player ranks by position
  WITH ranked_pos AS (
    SELECT id,
           RANK() OVER (
             PARTITION BY position
             ORDER BY total_points DESC, wins DESC, low_net ASC NULLS LAST
           ) AS rnk
    FROM public.player_season_recap
    WHERE season_id = p_season_id
  )
  UPDATE public.player_season_recap p
     SET final_rank_by_position = r.rnk
    FROM ranked_pos r
   WHERE p.id = r.id;

  -- Index performance ratio
  UPDATE public.player_season_recap p
     SET index_performance_ratio = CASE
       WHEN p.starting_index IS NULL OR p.ending_index IS NULL THEN NULL
       WHEN (p.ending_index + v_perf_c) <= 0 THEN NULL
       ELSE ROUND((p.starting_index + v_perf_c) / (p.ending_index + v_perf_c), 4)
     END
   WHERE p.season_id = p_season_id;

END;
$$;

GRANT EXECUTE ON FUNCTION public.finalize_season_recap(uuid, boolean) TO authenticated;
