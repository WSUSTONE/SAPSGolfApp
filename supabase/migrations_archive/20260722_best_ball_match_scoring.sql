-- =============================================================================
-- Best-ball scoring off REAL matches (players score via the normal scorecard).
--
-- get_best_ball_match_result reads a best-ball match's 6 per-player scores from
-- the positional `scores` table, groups them into the 3 pairs by lineup
-- position (1&6/2&5/3&4 wk1, 1&4/2&5/3&6 wk2), and runs each pair as a net
-- best-ball match: best pair net per hole wins the hole (½ on ties) + 3 pts for
-- the lower total net = 12 pts/pair, so 3 pair results decide the team match.
--
-- Net uses each player's stored 9-hole course handicap (player_matches
-- .player_handicap) allocated across the nine by stroke index.
-- get_best_ball_leaderboard is redefined to read these real matches.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_best_ball_match_result(p_match_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid; v_week integer; v_w1 integer; v_set integer;
  v_home uuid; v_away uuid; v_course uuid; v_nine text;
  v_pairs jsonb; v_home_total numeric; v_away_total numeric;
BEGIN
  SELECT season_id, week_number, home_team_id, away_team_id, course_id
    INTO v_season, v_week, v_home, v_away, v_course
    FROM public.matches WHERE id = p_match_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('exists', false); END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  v_set := CASE WHEN v_week <= COALESCE(v_w1, v_week) THEN 1 ELSE 2 END;

  SELECT nine_played INTO v_nine
    FROM public.player_matches WHERE match_id = p_match_id AND nine_played IS NOT NULL LIMIT 1;
  v_nine := COALESCE(v_nine, 'front');

  WITH hole_rank AS (
    SELECT pos_hole, rank() OVER (ORDER BY stroke_index) AS si_rank
      FROM (
        SELECT row_number() OVER (ORDER BY gh.hole_number) AS pos_hole, gh.stroke_index
          FROM public.get_course_holes(v_course, NULL) gh
         WHERE (v_nine = 'front' AND gh.hole_number <= 9)
            OR (v_nine = 'back'  AND gh.hole_number >  9)
      ) x
  ),
  roster AS (
    SELECT tp.player_id, tp.team_id, tp.position, pm.player_handicap, pm.id AS pm_id,
           CASE WHEN v_set = 1
                THEN (CASE tp.position WHEN 1 THEN 1 WHEN 6 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END)
                ELSE (CASE tp.position WHEN 1 THEN 1 WHEN 4 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 6 THEN 3 END)
           END AS slot
      FROM public.team_players tp
      JOIN public.player_matches pm ON pm.player_id = tp.player_id AND pm.match_id = p_match_id
     WHERE tp.team_id IN (v_home, v_away)
  ),
  player_net AS (
    SELECT r.team_id, r.slot, hr.pos_hole,
           CASE WHEN g.gross > 0
                THEN g.gross - ((CASE WHEN hr.si_rank <= r.player_handicap THEN 1 ELSE 0 END)
                              + (CASE WHEN hr.si_rank <= r.player_handicap - 9 THEN 1 ELSE 0 END))
                ELSE NULL END AS net
      FROM roster r
      CROSS JOIN hole_rank hr
      JOIN LATERAL (
        SELECT CASE hr.pos_hole
                 WHEN 1 THEN s.p_hole1 WHEN 2 THEN s.p_hole2 WHEN 3 THEN s.p_hole3
                 WHEN 4 THEN s.p_hole4 WHEN 5 THEN s.p_hole5 WHEN 6 THEN s.p_hole6
                 WHEN 7 THEN s.p_hole7 WHEN 8 THEN s.p_hole8 WHEN 9 THEN s.p_hole9 END AS gross
          FROM public.scores s WHERE s.id = r.pm_id
      ) g ON true
  ),
  pair_best AS (
    SELECT team_id, slot, pos_hole, MIN(net) AS best_net
      FROM player_net GROUP BY team_id, slot, pos_hole
  ),
  hole_cmp AS (
    SELECT h.slot, h.pos_hole, h.best_net AS home_net, a.best_net AS away_net
      FROM pair_best h
      JOIN pair_best a ON a.slot = h.slot AND a.pos_hole = h.pos_hole AND a.team_id = v_away
     WHERE h.team_id = v_home
  ),
  slot_agg AS (
    SELECT slot,
           COUNT(*) FILTER (WHERE home_net IS NOT NULL AND away_net IS NOT NULL) AS played,
           SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND home_net < away_net THEN 1
                    WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND home_net = away_net THEN 0.5 ELSE 0 END) AS home_hole,
           SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND away_net < home_net THEN 1
                    WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND home_net = away_net THEN 0.5 ELSE 0 END) AS away_hole,
           SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL THEN home_net ELSE 0 END) AS home_nettot,
           SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL THEN away_net ELSE 0 END) AS away_nettot
      FROM hole_cmp GROUP BY slot
  ),
  pair_pts AS (
    SELECT slot, played,
           home_hole + CASE WHEN played > 0 AND home_nettot < away_nettot THEN 3
                            WHEN played > 0 AND home_nettot = away_nettot THEN 1.5 ELSE 0 END AS home_pts,
           away_hole + CASE WHEN played > 0 AND away_nettot < home_nettot THEN 3
                            WHEN played > 0 AND home_nettot = away_nettot THEN 1.5 ELSE 0 END AS away_pts
      FROM slot_agg
  )
  SELECT jsonb_agg(jsonb_build_object('slot', slot, 'holes_played', played,
                                      'home_points', home_pts, 'away_points', away_pts) ORDER BY slot),
         COALESCE(SUM(home_pts), 0), COALESCE(SUM(away_pts), 0)
    INTO v_pairs, v_home_total, v_away_total
    FROM pair_pts;

  RETURN jsonb_build_object(
    'exists', true, 'match_id', p_match_id, 'week', v_week, 'pairing_set', v_set,
    'home_team_id', v_home, 'away_team_id', v_away,
    'pairs', COALESCE(v_pairs, '[]'::jsonb),
    'home_total', v_home_total, 'away_total', v_away_total,
    'winner_team_id', CASE WHEN v_home_total > v_away_total THEN v_home
                           WHEN v_away_total > v_home_total THEN v_away END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_match_result(uuid) TO authenticated;


-- ── Money leaderboard, now sourced from real is_best_ball matches ─────────────

CREATE OR REPLACE FUNCTION public.get_best_ball_leaderboard(p_season_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid; v_w1 integer; v_result jsonb;
BEGIN
  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  IF v_season IS NULL THEN RETURN jsonb_build_object('exists', false, 'reason', 'No active season'); END IF;
  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;

  WITH results AS (
    SELECT m.week_number, m.home_team_id, m.away_team_id,
           public.get_best_ball_match_result(m.id) AS r
      FROM public.matches m
     WHERE m.season_id = v_season AND m.is_best_ball = true
  ),
  team_pts AS (
    SELECT home_team_id AS team_id, week_number, (r->>'home_total')::numeric AS pts FROM results
    UNION ALL
    SELECT away_team_id AS team_id, week_number, (r->>'away_total')::numeric AS pts FROM results
  ),
  totals AS (
    SELECT team_id,
           COALESCE(SUM(pts), 0) AS total,
           COALESCE(SUM(pts) FILTER (WHERE week_number = v_w1), 0) AS week_one_pts,
           COALESCE(SUM(pts) FILTER (WHERE week_number = v_w1 + 1), 0) AS week_two_pts
      FROM team_pts GROUP BY team_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'team_id', tt.team_id, 'team_name', t.name,
           'total', tt.total, 'week_one', tt.week_one_pts, 'week_two', tt.week_two_pts,
           'rank', rank() OVER (ORDER BY tt.total DESC)
         ) ORDER BY tt.total DESC, t.name), '[]'::jsonb)
    INTO v_result
    FROM totals tt JOIN public.teams t ON t.id = tt.team_id;

  RETURN jsonb_build_object('exists', true, 'season_id', v_season,
    'week_one', v_w1, 'week_two', v_w1 + 1, 'standings', v_result);
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_leaderboard(uuid) TO authenticated;
