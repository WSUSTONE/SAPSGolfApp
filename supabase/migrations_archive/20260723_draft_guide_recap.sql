-- =============================================================================
-- Draft Guide support: add forfeits + tournament stats to player_season_recap,
-- and create refresh_player_season_recap RPC for mid-season upserts.
--
-- The existing finalize_season_recap() does a DELETE + INSERT which blows away
-- any rows and is intended for season-end snapshots. The new
-- refresh_player_season_recap() uses INSERT ... ON CONFLICT DO UPDATE so it
-- can be run at any point during the season without losing data.
--
-- New columns:
--   forfeits                    int     DEFAULT 0  — count of player_matches where player_absent = true
--   tournament_rounds_played    int     DEFAULT 0  — count of tournament_round_results with a differential
--   tournament_avg_gross        numeric(6,3)        — average gross_total across tournament rounds
--   tournament_low_gross         int                 — lowest gross_total from tournament rounds
--   tournament_avg_net           numeric(6,3)        — average net_score across tournament rounds
--   tournament_low_net           int                 — lowest net_score from tournament rounds
--   tournament_best_diff        numeric(6,2)        — lowest (best) differential from tournament rounds
--   tournament_index            numeric(5,2)        — computed tournament-only index via compute_player_tournament_index
-- =============================================================================

ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS forfeits int NOT NULL DEFAULT 0;
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_rounds_played int NOT NULL DEFAULT 0;
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_avg_gross numeric(6,3);
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_low_gross int;
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_avg_net numeric(6,3);
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_low_net int;
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_best_diff numeric(6,2);
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_index numeric(5,2);
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS last_tournament_scores jsonb;
ALTER TABLE public.player_season_recap
  ADD COLUMN IF NOT EXISTS tournament_season_scores jsonb;

COMMENT ON COLUMN public.player_season_recap.forfeits IS 'Number of matches where the player was marked absent (forfeit) in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_rounds_played IS 'Number of tournament rounds with a computed differential in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_avg_gross IS 'Average gross score across tournament rounds in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_low_gross IS 'Lowest gross score from tournament rounds in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_avg_net IS 'Average net score across tournament rounds in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_low_net IS 'Lowest net score from tournament rounds in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_best_diff IS 'Best (lowest) differential from tournament rounds in this season';
COMMENT ON COLUMN public.player_season_recap.tournament_index IS 'Tournament-only index computed by compute_player_tournament_index for this season';
COMMENT ON COLUMN public.player_season_recap.last_tournament_scores IS 'JSON array of recent tournament rounds (last 3 years) with date, name, gross, net, diff';
COMMENT ON COLUMN public.player_season_recap.tournament_season_scores IS 'JSON array of THIS season''s tournament rounds, read directly from tournament_round_results: date, name, gross, diff (9h-equiv), mult (round score_multiplier 1/2/3). One row per stored round (18h split into front/back 9h rows); no index-pool padding.';

-- =============================================================================
-- refresh_player_season_recap(p_season_id uuid)
--
-- Upserts player_season_recap rows for the given season from live
-- player_matches data. Safe to run mid-season or at season end. Does NOT
-- delete rows for players who left the roster — use finalize_season_recap
-- with p_overwrite = true for a clean rebuild.
--
-- Computes:
--   - matches_played, wins, losses, ties, total_points (from player_matches)
--   - avg_gross, avg_net, low_gross, low_net, high_points_in_match
--   - points_per_match = total_points / matches_played
--   - starting_index (via compute_player_combined_index_as_of)
--   - ending_index (from players.index)
--   - forfeits (count of player_absent = true rows)
--   - tournament_rounds_played, tournament_avg_gross, tournament_low_gross,
--     tournament_avg_net, tournament_low_net, tournament_best_diff
--   - tournament_index (via compute_player_tournament_index)
--   - last20 (recent 20 rounds JSON)
--   - last_tournament_scores (last 3 seasons of tournament rounds JSON: date, name, gross, net, diff)
--   - final_rank_overall, final_rank_by_position (recomputed)
--   - index_performance_ratio
-- =============================================================================
CREATE OR REPLACE FUNCTION public.refresh_player_season_recap(
  p_season_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season_start date;
  v_perf_c       numeric;
  v_season_ids   uuid[];
  v_is_admin     boolean;
BEGIN
  -- Admin-only: this rewrites every player's recap row for the season.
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

  -- Upsert player recap rows
  WITH player_rows AS (
    -- Player-side rows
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
    UNION ALL
    -- Opponent-side rows (single-row-per-pair model)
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
    -- One row per player across both branches (roster + match players)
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
    -- Include every completed round (9 or 18 holes) using the real gross_total.
    -- differential is only computed for 18-hole rounds with a resolved tee, so
    -- requiring it here would silently drop all 9-hole rounds. best_diff below
    -- still reflects only rounds that HAVE a differential (via MIN ignoring NULLs).
    WHERE rr.season_id = p_season_id
      AND rr.holes_completed IN (9, 18)
    GROUP BY rr.player_id
  ), tourn_scores AS (
    -- Real tournament rounds from last 3 seasons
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
    -- Real per-round scores: include every completed round, differential or not,
    -- so 9-hole rounds (and 18-hole rounds with an unresolved tee) still appear.
    WHERE rr.holes_completed IN (9, 18)
      AND rr.season_id = ANY(v_season_ids)
    UNION ALL
    -- Historical tournament scores (pre-2026, no net available)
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
    -- This season's tournament scores, read straight from the stored
    -- tournament_round_results table -- no recompute, no HCP-pool padding or
    -- best_n weighting (which is what surfaced a round 8x when we read the index
    -- functions). One row per stored round; an 18h round is already split into
    -- front/back 9h rows in this table, so each shows separately. mult = the
    -- round's stored score_multiplier (1/2/3) for reference; diff is normalised
    -- to a 9h-equivalent so 9h and 18h rounds are comparable.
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
      -- Count matches where this player participated on either side
      COUNT(ps.id) AS matches_played,
      -- Wins: player-side win OR opponent-side win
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
      -- Points: pick the right column depending on which side the player is on
      SUM(CASE
        WHEN ps.player_id = pb.player_id THEN ps.points
        WHEN ps.opponent_id = pb.player_id THEN ps.opponent_points
        ELSE 0 END) AS total_points,
      -- Gross/net: only from non-absent rounds
      MIN(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false THEN ps.gross_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false THEN ps.opponent_gross_score
           ELSE NULL END) AS low_gross,
      MIN(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false THEN ps.net_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false THEN ps.opponent_net_score
           ELSE NULL END) AS low_net,
      AVG(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false THEN ps.gross_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false THEN ps.opponent_gross_score
           ELSE NULL END)::numeric(6,3) AS avg_gross,
      AVG(CASE WHEN ps.player_id = pb.player_id AND ps.player_absent = false THEN ps.net_score
           WHEN ps.opponent_id = pb.player_id AND ps.opponent_absent = false THEN ps.opponent_net_score
           ELSE NULL END)::numeric(6,3) AS avg_net,
      MAX(CASE WHEN ps.player_id = pb.player_id THEN ps.points
           WHEN ps.opponent_id = pb.player_id THEN ps.opponent_points
           ELSE NULL END) AS high_points_in_match,
      -- Forfeits: count absences on either side
      COUNT(ps.id) FILTER (WHERE
        (ps.player_id = pb.player_id AND ps.player_absent = true) OR
        (ps.opponent_id = pb.player_id AND ps.opponent_absent = true)
      ) AS forfeits
    FROM player_base pb
    LEFT JOIN player_matches_in_season ps ON (ps.player_id = pb.player_id OR ps.opponent_id = pb.player_id)
    GROUP BY pb.player_id, pb.team_id, pb.team_name, pb.position
  )  INSERT INTO public.player_season_recap (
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
    -- Read the season's starting index straight from index_change_leaderboard
    -- (earliest weekly player_index_history row). Fall back to the _as_of
    -- computation / manual override only when the player has no index history.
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
    -- Current index: the season-scoped latest weekly index (index_change_leaderboard
    -- .current_index), NOT players.index -- that column is a cross-season cache that
    -- drifts. Fall back to players.index only if the player has no index history yet.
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

  -- Recompute player ranks overall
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

  -- Recompute player ranks by position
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

GRANT EXECUTE ON FUNCTION public.refresh_player_season_recap(uuid) TO authenticated;
