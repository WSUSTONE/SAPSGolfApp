-- =============================================================================
-- Best-ball scoring + 2-week money leaderboard (non-playoff teams).
--
-- Each of the 4 players in a pair-vs-pair group enters gross + net per hole
-- (net computed at entry from course handicap, same as regular scoring). A pair
-- match then scores exactly like a singles match, but each side's hole score is
-- the pair's BEST net: 1 pt per hole to the lower net (½ on ties) + 3 pts for the
-- lower total net = 12 pts max. A team's week score = sum of its 3 pair matches
-- (max 36); the leaderboard sums both playoff weeks.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.best_ball_scores (
  matchup_id uuid NOT NULL REFERENCES public.best_ball_matchups(id) ON DELETE CASCADE,
  player_id  uuid NOT NULL REFERENCES public.players(id) ON DELETE CASCADE,
  hole       integer NOT NULL CHECK (hole BETWEEN 1 AND 9),
  gross      integer,
  net        numeric,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (matchup_id, player_id, hole)
);

ALTER TABLE public.best_ball_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS best_ball_scores_read ON public.best_ball_scores;
CREATE POLICY best_ball_scores_read ON public.best_ball_scores
  FOR SELECT TO authenticated USING (true);


-- ── A team's 3 pairs as player ids (for scoring joins) ────────────────────────

CREATE OR REPLACE FUNCTION public._best_ball_pair_players(p_team_id uuid, p_set integer)
RETURNS TABLE(slot integer, player_a uuid, player_b uuid)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pairdef(slot, pa, pb) AS (
    VALUES
      (1, 1, CASE WHEN p_set = 1 THEN 6 ELSE 4 END),
      (2, 2, 5),
      (3, 3, CASE WHEN p_set = 1 THEN 4 ELSE 6 END)
  ),
  roster AS (
    SELECT tp.position AS pos, tp.player_id
      FROM public.team_players tp
     WHERE tp.team_id = p_team_id
  )
  SELECT d.slot, ra.player_id, rb.player_id
    FROM pairdef d
    LEFT JOIN roster ra ON ra.pos = d.pa
    LEFT JOIN roster rb ON rb.pos = d.pb;
$$;

GRANT EXECUTE ON FUNCTION public._best_ball_pair_players(uuid, integer) TO authenticated;


-- ── save_best_ball_score: upsert one player's hole (admin or a group member) ───

CREATE OR REPLACE FUNCTION public.save_best_ball_score(
  p_matchup_id uuid,
  p_player_id  uuid,
  p_hole       integer,
  p_gross      integer,
  p_net        numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid;
  v_is_admin boolean := false;
  v_allowed boolean;
BEGIN
  SELECT player_id INTO v_caller FROM public.player_auth_mappings WHERE auth_user_id = auth.uid() LIMIT 1;
  IF v_caller IS NOT NULL THEN SELECT public.is_admin(v_caller) INTO v_is_admin; END IF;

  -- A member of either team in this matchup may keep score for the group.
  SELECT v_is_admin OR EXISTS (
    SELECT 1 FROM public.best_ball_matchups bm
      JOIN public.team_players tp
        ON tp.team_id IN (bm.home_team_id, bm.away_team_id)
     WHERE bm.id = p_matchup_id AND tp.player_id = v_caller
  ) INTO v_allowed;
  IF NOT COALESCE(v_allowed, false) THEN RAISE EXCEPTION 'Not authorized to score this matchup'; END IF;

  INSERT INTO public.best_ball_scores (matchup_id, player_id, hole, gross, net, updated_at)
  VALUES (p_matchup_id, p_player_id, p_hole, p_gross, p_net, now())
  ON CONFLICT (matchup_id, player_id, hole)
  DO UPDATE SET gross = EXCLUDED.gross, net = EXCLUDED.net, updated_at = now();

  RETURN jsonb_build_object('success', true);
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_best_ball_score(uuid, uuid, integer, integer, numeric) TO authenticated;


-- ── get_best_ball_matchup_result: pair-by-pair best-net match play ────────────

CREATE OR REPLACE FUNCTION public.get_best_ball_matchup_result(p_matchup_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid; v_week integer; v_w1 integer; v_set integer;
  v_home uuid; v_away uuid;
  v_pairs jsonb; v_home_total numeric; v_away_total numeric;
BEGIN
  SELECT season_id, week_number, home_team_id, away_team_id
    INTO v_season, v_week, v_home, v_away
    FROM public.best_ball_matchups WHERE id = p_matchup_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('exists', false); END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  v_set := CASE WHEN v_week <= v_w1 THEN 1 ELSE 2 END;

  WITH hp AS (SELECT * FROM public._best_ball_pair_players(v_home, v_set)),
       ap AS (SELECT * FROM public._best_ball_pair_players(v_away, v_set)),
       holes AS (SELECT generate_series(1, 9) AS hole),
       per_hole AS (
         SELECT hp.slot, h.hole,
                LEAST(hsa.net, hsb.net) AS home_net,
                LEAST(asa.net, asb.net) AS away_net
           FROM hp
           JOIN ap ON ap.slot = hp.slot
           CROSS JOIN holes h
           LEFT JOIN public.best_ball_scores hsa ON hsa.matchup_id = p_matchup_id AND hsa.player_id = hp.player_a AND hsa.hole = h.hole
           LEFT JOIN public.best_ball_scores hsb ON hsb.matchup_id = p_matchup_id AND hsb.player_id = hp.player_b AND hsb.hole = h.hole
           LEFT JOIN public.best_ball_scores asa ON asa.matchup_id = p_matchup_id AND asa.player_id = ap.player_a AND asa.hole = h.hole
           LEFT JOIN public.best_ball_scores asb ON asb.matchup_id = p_matchup_id AND asb.player_id = ap.player_b AND asb.hole = h.hole
       ),
       agg AS (
         SELECT slot,
                COUNT(*) FILTER (WHERE home_net IS NOT NULL AND away_net IS NOT NULL) AS played,
                SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND home_net < away_net THEN 1
                         WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND home_net = away_net THEN 0.5 ELSE 0 END) AS home_hole,
                SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND away_net < home_net THEN 1
                         WHEN home_net IS NOT NULL AND away_net IS NOT NULL AND home_net = away_net THEN 0.5 ELSE 0 END) AS away_hole,
                SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL THEN home_net ELSE 0 END) AS home_nettot,
                SUM(CASE WHEN home_net IS NOT NULL AND away_net IS NOT NULL THEN away_net ELSE 0 END) AS away_nettot
           FROM per_hole GROUP BY slot
       ),
       pair_pts AS (
         SELECT slot, played,
                home_hole + CASE WHEN played > 0 AND home_nettot < away_nettot THEN 3
                                 WHEN played > 0 AND home_nettot = away_nettot THEN 1.5 ELSE 0 END AS home_pts,
                away_hole + CASE WHEN played > 0 AND away_nettot < home_nettot THEN 3
                                 WHEN played > 0 AND home_nettot = away_nettot THEN 1.5 ELSE 0 END AS away_pts
           FROM agg
       )
  SELECT jsonb_agg(jsonb_build_object('slot', slot, 'holes_played', played,
                                      'home_points', home_pts, 'away_points', away_pts) ORDER BY slot),
         COALESCE(SUM(home_pts), 0), COALESCE(SUM(away_pts), 0)
    INTO v_pairs, v_home_total, v_away_total
    FROM pair_pts;

  RETURN jsonb_build_object(
    'exists', true, 'matchup_id', p_matchup_id, 'week', v_week, 'pairing_set', v_set,
    'home_team_id', v_home, 'away_team_id', v_away,
    'pairs', COALESCE(v_pairs, '[]'::jsonb),
    'home_total', v_home_total, 'away_total', v_away_total,
    'winner_team_id', CASE WHEN v_home_total > v_away_total THEN v_home
                           WHEN v_away_total > v_home_total THEN v_away END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_matchup_result(uuid) TO authenticated;


-- ── get_best_ball_leaderboard: 2-week team money board ────────────────────────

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
    SELECT bm.week_number, bm.home_team_id, bm.away_team_id,
           public.get_best_ball_matchup_result(bm.id) AS r
      FROM public.best_ball_matchups bm
     WHERE bm.season_id = v_season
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
