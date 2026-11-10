-- =============================================================================
-- get_best_ball_scorecard: everything the 4-player group scorecard needs.
--
-- Resolves the week's course (from that week's scheduled matches) and nine,
-- returns the 9 holes (positional 1-9 with stroke index + par), and each player
-- paired up with their resolved 9-hole course handicap:
--   course_hcp = LEAST(ROUND(index × nine_slope / 113), 20)
-- (nine_slope from the player's resolved tee; same formula/cap as regular
-- matches — see recalculate_player_match_handicaps + cap_9hole_handicap_at_20).
-- The client turns course_hcp + hole stroke indexes into per-hole strokes with
-- the existing core helper and stores net = gross − strokes.
-- =============================================================================

CREATE OR REPLACE FUNCTION public._best_ball_pairs_hcp(
  p_team uuid, p_set integer, p_season uuid, p_course uuid, p_nine text
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pd(slot, pa, pb) AS (
    VALUES
      (1, 1, CASE WHEN p_set = 1 THEN 6 ELSE 4 END),
      (2, 2, 5),
      (3, 3, CASE WHEN p_set = 1 THEN 4 ELSE 6 END)
  ),
  roster AS (
    SELECT tp.position AS pos, tp.player_id, pl.name, COALESCE(pl.index, 0) AS idx,
           CASE WHEN p_course IS NULL THEN NULL
                ELSE public.get_player_tee_for_match(tp.player_id, p_season, p_course, tp.position) END AS tee_id
      FROM public.team_players tp
      JOIN public.players pl ON pl.id = tp.player_id
     WHERE tp.team_id = p_team
  ),
  hcp AS (
    SELECT r.*,
           CASE WHEN p_course IS NULL THEN NULL
                ELSE LEAST(ROUND(r.idx * COALESCE(
                       CASE WHEN p_nine = 'front' THEN t.front_nine_slope ELSE t.back_nine_slope END, 113) / 113.0), 20)
           END AS course_hcp
      FROM roster r
      LEFT JOIN public.tees t ON t.id = r.tee_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'slot', d.slot, 'label', d.pa || ' & ' || d.pb,
           'players', jsonb_build_array(
             jsonb_build_object('position', d.pa, 'player_id', ha.player_id, 'name', ha.name, 'course_handicap', ha.course_hcp),
             jsonb_build_object('position', d.pb, 'player_id', hb.player_id, 'name', hb.name, 'course_handicap', hb.course_hcp)
           )
         ) ORDER BY d.slot), '[]'::jsonb)
    FROM pd d
    LEFT JOIN hcp ha ON ha.pos = d.pa
    LEFT JOIN hcp hb ON hb.pos = d.pb;
$$;

GRANT EXECUTE ON FUNCTION public._best_ball_pairs_hcp(uuid, integer, uuid, uuid, text) TO authenticated;


CREATE OR REPLACE FUNCTION public.get_best_ball_scorecard(p_matchup_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid; v_week integer; v_w1 integer; v_set integer;
  v_home uuid; v_away uuid; v_home_name text; v_away_name text;
  v_course uuid; v_nine text;
  v_holes jsonb; v_scores jsonb;
BEGIN
  SELECT bm.season_id, bm.week_number, bm.home_team_id, bm.away_team_id, ht.name, at.name
    INTO v_season, v_week, v_home, v_away, v_home_name, v_away_name
    FROM public.best_ball_matchups bm
    JOIN public.teams ht ON ht.id = bm.home_team_id
    JOIN public.teams at ON at.id = bm.away_team_id
   WHERE bm.id = p_matchup_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('exists', false); END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  v_set := CASE WHEN v_week <= v_w1 THEN 1 ELSE 2 END;

  -- Course + nine for the week are shared by all of that week's matches.
  SELECT course_id INTO v_course
    FROM public.matches
   WHERE season_id = v_season AND week_number = v_week AND course_id IS NOT NULL
   LIMIT 1;

  SELECT pm.nine_played INTO v_nine
    FROM public.player_matches pm
    JOIN public.matches m ON m.id = pm.match_id
   WHERE m.season_id = v_season AND m.week_number = v_week AND pm.nine_played IS NOT NULL
   LIMIT 1;
  v_nine := COALESCE(v_nine, 'front');

  IF v_course IS NOT NULL THEN
    SELECT jsonb_agg(jsonb_build_object(
             'hole', h.ord, 'course_hole', h.hole_number, 'par', h.par, 'stroke_index', h.stroke_index
           ) ORDER BY h.ord)
      INTO v_holes
      FROM (
        SELECT gh.hole_number, gh.par, gh.stroke_index,
               row_number() OVER (ORDER BY gh.hole_number) AS ord
          FROM public.get_course_holes(v_course, NULL) gh
         WHERE (v_nine = 'front' AND gh.hole_number <= 9)
            OR (v_nine = 'back'  AND gh.hole_number >  9)
      ) h;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'player_id', s.player_id, 'hole', s.hole, 'gross', s.gross, 'net', s.net)), '[]'::jsonb)
    INTO v_scores
    FROM public.best_ball_scores s
   WHERE s.matchup_id = p_matchup_id;

  RETURN jsonb_build_object(
    'exists', true,
    'ready', v_course IS NOT NULL,
    'reason', CASE WHEN v_course IS NULL THEN 'No course scheduled for this week yet' ELSE NULL END,
    'matchup_id', p_matchup_id, 'week', v_week, 'pairing_set', v_set, 'nine', v_nine,
    'home_team_id', v_home, 'home_team_name', v_home_name,
    'away_team_id', v_away, 'away_team_name', v_away_name,
    'holes', COALESCE(v_holes, '[]'::jsonb),
    'home_pairs', public._best_ball_pairs_hcp(v_home, v_set, v_season, v_course, v_nine),
    'away_pairs', public._best_ball_pairs_hcp(v_away, v_set, v_season, v_course, v_nine),
    'scores', v_scores
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_best_ball_scorecard(uuid) TO authenticated;
