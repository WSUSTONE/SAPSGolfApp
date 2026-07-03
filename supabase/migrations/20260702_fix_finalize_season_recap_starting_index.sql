-- =============================================================================
-- Fix finalize_season_recap: starting_index was hardcoded to NULL in the
-- player_season_recap INSERT, for every player, in every season, always --
-- this is the actual root cause of "we never seeded a starting index."
--
-- Replaced with a real calculation via compute_player_combined_index_as_of,
-- using each player's own cutoff date (GREATEST(season.start_date, Jan 1 of
-- year_joined) -- same logic used everywhere else in this pipeline), falling
-- back to players.manual_starting_index only if that calculation finds
-- nothing before the cutoff. Everything else in this function is reproduced
-- verbatim from the live definition -- only the starting_index expression
-- changed.
--
-- This also means player_season_recap.starting_index no longer needs a
-- separate pre-seed step: it's computed correctly every time finalize runs,
-- for this season and every future one.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.finalize_season_recap(
  p_season_id uuid,
  p_overwrite boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_start date;
  v_perf_c       numeric;  -- seasons.index_performance_constant (see 20260702_index_performance_ratio.sql)
BEGIN
  -- NOTE: index_performance_constant is added by 20260702_index_performance_ratio.sql.
  -- That migration must be applied before (re-)running this function.
  SELECT s.start_date, s.index_performance_constant
    INTO v_season_start, v_perf_c
    FROM public.seasons s WHERE s.id = p_season_id;

  -- Overwrite existing snapshots for the season if requested
  IF p_overwrite THEN
    DELETE FROM public.team_season_recap WHERE season_id = p_season_id;
    DELETE FROM public.player_season_recap WHERE season_id = p_season_id;
  END IF;

  -- Insert team recaps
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
      -- matches_played: weeks where this team has a non-zero score recorded
      COUNT(m.id) FILTER (
        WHERE (m.home_team_id = t.id AND COALESCE(m.home_team_score,0) > 0)
           OR (m.away_team_id = t.id AND COALESCE(m.away_team_score,0) > 0)
      ) AS matches_played,
      -- total points from the perspective of this team
      SUM(
        CASE WHEN m.home_team_id = t.id THEN COALESCE(m.home_team_score,0)
             WHEN m.away_team_id = t.id THEN COALESCE(m.away_team_score,0)
             ELSE 0 END
      ) AS total_points,
      -- points_for/against (optional fields)
      SUM(
        CASE WHEN m.home_team_id = t.id THEN COALESCE(m.home_team_score,0)
             ELSE COALESCE(m.away_team_score,0) END
      ) AS points_for,
      SUM(
        CASE WHEN m.home_team_id = t.id THEN COALESCE(m.away_team_score,0)
             ELSE COALESCE(m.home_team_score,0) END
      ) AS points_against,
      -- matches_won: team score > opponent score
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
  LEFT JOIN team_metrics tm ON tm.team_id = tr.team_id;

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

  -- Player recap: restrict aggregations to the provided season
  -- Precompute last20 per player within season using windowing
  WITH player_rows AS (
    SELECT
      pm.player_id,
      m.date AS played_at,
      pm.gross_score,
      pm.net_score,
      pm.points,
      ROW_NUMBER() OVER (PARTITION BY pm.player_id ORDER BY m.date DESC, pm.id DESC) AS rn
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
      AND pm.gross_score IS NOT NULL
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
    FROM player_rows
    WHERE rn <= 20
    GROUP BY player_id
  ), player_base AS (
    -- Base set of players for the season: roster members OR anyone with a match in the season
    SELECT DISTINCT p.id AS player_id,
           t.id AS team_id,
           t.name AS team_name,
           tp.position
    FROM public.team_players tp
    JOIN public.teams t ON t.id = tp.team_id AND t.season_id = p_season_id
    JOIN public.players p ON p.id = tp.player_id
    UNION
    SELECT DISTINCT pm.player_id,
           t.id AS team_id,
           t.name AS team_name,
           tp.position
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id AND m.season_id = p_season_id
    LEFT JOIN public.team_players tp ON tp.player_id = pm.player_id
    LEFT JOIN public.teams t ON t.id = tp.team_id AND t.season_id = p_season_id
  ), player_matches_in_season AS (
    SELECT pm.*
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
    WHERE m.season_id = p_season_id
  ), player_metrics AS (
    SELECT
      pb.player_id,
      pb.team_id,
      pb.team_name,
      pb.position,
      COUNT(ps.id) FILTER (WHERE ps.gross_score IS NOT NULL) AS matches_played,
      SUM(CASE WHEN ps.points IS NOT NULL AND ps.opponent_points IS NOT NULL AND ps.points > ps.opponent_points THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN ps.points IS NOT NULL AND ps.opponent_points IS NOT NULL AND ps.points < ps.opponent_points THEN 1 ELSE 0 END) AS losses,
      SUM(CASE WHEN ps.points IS NOT NULL AND ps.opponent_points IS NOT NULL AND ps.points = ps.opponent_points THEN 1 ELSE 0 END) AS ties,
      SUM(ps.points) AS total_points,
      MIN(ps.gross_score) AS low_gross,
      MIN(ps.net_score) AS low_net,
      AVG(ps.gross_score)::numeric(6,3) AS avg_gross,
      AVG(ps.net_score)::numeric(6,3) AS avg_net,
      MAX(ps.points) AS high_points_in_match
    FROM player_base pb
    LEFT JOIN player_matches_in_season ps ON ps.player_id = pb.player_id
    GROUP BY pb.player_id, pb.team_id, pb.team_name, pb.position
  )
  INSERT INTO public.player_season_recap (
    season_id, player_id, player_name, team_id, team_name, position,
    matches_played, wins, losses, ties, total_points, points_per_match,
    starting_index, ending_index, final_rank_overall, final_rank_by_position,
    low_gross, low_net, avg_gross, avg_net, high_points_in_match,
    last20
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
    pl.index::numeric(5,2) AS ending_index,
    NULL::int AS final_rank_overall,
    NULL::int AS final_rank_by_position,
    pm.low_gross,
    pm.low_net,
    pm.avg_gross,
    pm.avg_net,
    pm.high_points_in_match,
    l20.last20
  FROM player_base pb
  JOIN public.players pl ON pl.id = pb.player_id
  LEFT JOIN player_metrics pm ON pm.player_id = pb.player_id
  LEFT JOIN last20 l20 ON l20.player_id = pb.player_id;

  -- Compute player ranks overall and by position (season-scoped)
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

  -- Index performance ratio: (starting_index + C) / (ending_index + C).
  -- Done as a trailing UPDATE (rather than inline in the INSERT) so it reads
  -- the already-stored starting_index/ending_index instead of recomputing the
  -- large starting_index expression. NULL-guarded if either endpoint is null
  -- or the denominator is <= 0 (only at ~+11 handicap, effectively never).
  UPDATE public.player_season_recap p
     SET index_performance_ratio = CASE
       WHEN p.starting_index IS NULL OR p.ending_index IS NULL THEN NULL
       WHEN (p.ending_index + v_perf_c) <= 0 THEN NULL
       ELSE ROUND((p.starting_index + v_perf_c) / (p.ending_index + v_perf_c), 4)
     END
   WHERE p.season_id = p_season_id;

END;
$$;

-- GRANT intentionally omitted here -- CREATE OR REPLACE FUNCTION does not
-- change existing grants, so whatever is currently granted on this function
-- stays as-is. Confirm separately whether it should have an admin check
-- added (see note above the function).
