-- =============================================================================
-- Best-ball scoring: rank holes per each pair's OWN nine.
--
-- A best-ball TEAM MATCH spans both nines: the three pairs can be sent to
-- different nines, but the four players of a single pairing (both teams'
-- positions) always play the SAME nine.
--
-- The prior get_best_ball_match_result picked one nine for the whole match
-- (nine_played ... LIMIT 1) and applied that nine's stroke-index ranking to
-- every position, so a pair on the "other" nine was netted with the wrong
-- stroke indexes.
--
-- Fix: rank the 9 positional holes for BOTH nines and net each position row with
-- its OWN nine_played. All four players of a pair share a nine, so a slot's two
-- rows rank identically and the best-net-per-hole comparison stays consistent. A
-- uniform-nine match is unchanged (every row uses the same side). Rows with a
-- NULL nine fall back to the match's nine, as before.
--
-- Everything else (6-row read of p_hole/o_hole, slot pairing by set, +3 low-net
-- bonus, team totals) is identical to 20260723_best_ball_scoring_6row_fix.sql.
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

  -- Fallback nine for any row that never had one set.
  SELECT nine_played INTO v_nine
    FROM public.player_matches WHERE match_id = p_match_id AND nine_played IS NOT NULL LIMIT 1;
  v_nine := COALESCE(v_nine, 'front');

  WITH nine_rank AS (
    -- Stroke-index rank of each positional hole (1..9) for BOTH nines.
    SELECT nine, pos_hole, rank() OVER (PARTITION BY nine ORDER BY stroke_index) AS si_rank
      FROM (
        SELECT 'front'::text AS nine,
               row_number() OVER (ORDER BY gh.hole_number) AS pos_hole,
               gh.stroke_index
          FROM public.get_course_holes(v_course, NULL) gh
         WHERE gh.hole_number <= 9
        UNION ALL
        SELECT 'back'::text AS nine,
               row_number() OVER (ORDER BY gh.hole_number) AS pos_hole,
               gh.stroke_index
          FROM public.get_course_holes(v_course, NULL) gh
         WHERE gh.hole_number > 9
      ) x
  ),
  pm_rows AS (
    SELECT position, id AS pm_id,
           COALESCE(nine_played, v_nine)  AS nine,
           COALESCE(player_handicap, 0)   AS home_hcp,
           COALESCE(opponent_handicap, 0) AS away_hcp,
           CASE WHEN v_set = 1
                THEN (CASE position WHEN 1 THEN 1 WHEN 6 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 4 THEN 3 END)
                ELSE (CASE position WHEN 1 THEN 1 WHEN 4 THEN 1 WHEN 2 THEN 2 WHEN 5 THEN 2 WHEN 3 THEN 3 WHEN 6 THEN 3 END)
           END AS slot
      FROM public.player_matches WHERE match_id = p_match_id
  ),
  per_hole AS (
    SELECT r.slot, hr.pos_hole,
           CASE WHEN g.home_gross > 0
                THEN g.home_gross - ((CASE WHEN hr.si_rank <= r.home_hcp THEN 1 ELSE 0 END)
                                   + (CASE WHEN hr.si_rank <= r.home_hcp - 9 THEN 1 ELSE 0 END))
                ELSE NULL END AS home_net,
           CASE WHEN g.away_gross > 0
                THEN g.away_gross - ((CASE WHEN hr.si_rank <= r.away_hcp THEN 1 ELSE 0 END)
                                   + (CASE WHEN hr.si_rank <= r.away_hcp - 9 THEN 1 ELSE 0 END))
                ELSE NULL END AS away_net
      FROM pm_rows r
      JOIN nine_rank hr ON hr.nine = r.nine       -- each row nets on its OWN nine
      JOIN LATERAL (
        SELECT
          CASE hr.pos_hole WHEN 1 THEN s.p_hole1 WHEN 2 THEN s.p_hole2 WHEN 3 THEN s.p_hole3
                           WHEN 4 THEN s.p_hole4 WHEN 5 THEN s.p_hole5 WHEN 6 THEN s.p_hole6
                           WHEN 7 THEN s.p_hole7 WHEN 8 THEN s.p_hole8 WHEN 9 THEN s.p_hole9 END AS home_gross,
          CASE hr.pos_hole WHEN 1 THEN s.o_hole1 WHEN 2 THEN s.o_hole2 WHEN 3 THEN s.o_hole3
                           WHEN 4 THEN s.o_hole4 WHEN 5 THEN s.o_hole5 WHEN 6 THEN s.o_hole6
                           WHEN 7 THEN s.o_hole7 WHEN 8 THEN s.o_hole8 WHEN 9 THEN s.o_hole9 END AS away_gross
          FROM public.scores s WHERE s.id = r.pm_id
      ) g ON true
  ),
  pair_best AS (
    SELECT slot, pos_hole, MIN(home_net) AS home_net, MIN(away_net) AS away_net
      FROM per_hole GROUP BY slot, pos_hole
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
      FROM pair_best GROUP BY slot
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
