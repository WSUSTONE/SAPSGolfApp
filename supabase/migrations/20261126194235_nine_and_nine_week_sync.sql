-- 2027 "9 and 9": build a week's player_round_entries from its match rows.
-- Division = the match row's position (locked once the week's matches exist).
-- Forfeit = the player was absent; solo = the opponent was absent.
-- Net = player_matches net score; Game 1 points = player_matches points, which
-- in nine_and_nine seasons are hole points only (written by the scoring flow).
-- Re-syncing a week clears its finalized results so it can be finalized again.

CREATE OR REPLACE FUNCTION public.sync_nine_and_nine_week(
  p_season_id uuid,
  p_week_number integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version   text;
  v_divisions integer := public.league_setting_int(ARRAY['scoring','divisionCount'], 6);
  v_count     integer;
BEGIN
  IF NOT public.is_app_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT scoring_version INTO v_version FROM public.seasons WHERE id = p_season_id;
  IF v_version IS NULL THEN
    RAISE EXCEPTION 'Season % not found', p_season_id;
  END IF;
  IF v_version <> 'nine_and_nine' THEN
    RAISE EXCEPTION 'Season % uses % scoring; sync only runs on nine_and_nine seasons', p_season_id, v_version
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO public.season_divisions (season_id, division_number)
  SELECT p_season_id, d FROM generate_series(1, v_divisions) d
  ON CONFLICT (season_id, division_number) DO NOTHING;

  WITH sides AS (
    -- Player side of each match row.
    SELECT m.id AS match_id, pm.id AS player_match_id, m.date AS played_on, pm.position,
           pm.player_id, pm.opponent_id,
           pm.player_absent AS absent, pm.opponent_absent AS other_absent,
           pm.player_tee_id AS tee_id, pm.gross_score AS gross, pm.net_score AS net,
           pm.player_handicap AS handicap, pm.points AS points
      FROM public.player_matches pm
      JOIN public.matches m ON m.id = pm.match_id
     WHERE m.season_id = p_season_id AND m.week_number = p_week_number AND NOT m.is_playoff
       AND pm.player_id IS NOT NULL
    UNION ALL
    -- Opponent side of the same row.
    SELECT m.id, pm.id, m.date, pm.position,
           pm.opponent_id, pm.player_id,
           pm.opponent_absent, pm.player_absent,
           COALESCE(pm.opponent_tee_id, pm.player_tee_id), pm.opponent_gross_score, pm.opponent_net_score,
           pm.opponent_handicap, pm.opponent_points
      FROM public.player_matches pm
      JOIN public.matches m ON m.id = pm.match_id
     WHERE m.season_id = p_season_id AND m.week_number = p_week_number AND NOT m.is_playoff
       AND pm.opponent_id IS NOT NULL
  ),
  entries AS (
    -- One entry per player; if a player is on two rows, keep the one they played.
    SELECT DISTINCT ON (s.player_id) s.*,
           d.id AS division_id,
           CASE WHEN s.absent THEN 'forfeit' WHEN s.other_absent THEN 'solo' ELSE 'played' END AS status
      FROM sides s
      LEFT JOIN public.season_divisions d
        ON d.season_id = p_season_id AND d.division_number = s.position
     ORDER BY s.player_id, s.absent, s.played_on
  )
  INSERT INTO public.player_round_entries AS e (
    season_id, week_number, player_id, division_id, match_id, player_match_id, opponent_id,
    status, played_on, tee_id, gross_score, net_score, handicap_used, match_points,
    division_place, division_points, weekly_score, finalized_at
  )
  SELECT p_season_id, p_week_number, x.player_id, x.division_id, x.match_id, x.player_match_id,
         CASE WHEN x.status = 'played' THEN x.opponent_id END,
         x.status, x.played_on,
         CASE WHEN x.status <> 'forfeit' THEN x.tee_id END,
         -- Absent players are stored with 0 scores; unentered scores are 0 too.
         CASE WHEN x.status <> 'forfeit' THEN NULLIF(x.gross, 0) END,
         CASE WHEN x.status <> 'forfeit' THEN NULLIF(x.net, 0) END,
         CASE WHEN x.status <> 'forfeit' THEN x.handicap END,
         -- Played matches keep the scoring flow's points; finalize sets solo/forfeit.
         CASE WHEN x.status = 'played' AND NULLIF(x.gross, 0) IS NOT NULL THEN x.points END,
         NULL, NULL, NULL, NULL
    FROM entries x
  ON CONFLICT (season_id, week_number, player_id) DO UPDATE SET
    division_id     = EXCLUDED.division_id,
    match_id        = EXCLUDED.match_id,
    player_match_id = EXCLUDED.player_match_id,
    opponent_id     = EXCLUDED.opponent_id,
    status          = EXCLUDED.status,
    played_on       = EXCLUDED.played_on,
    tee_id          = EXCLUDED.tee_id,
    gross_score     = EXCLUDED.gross_score,
    net_score       = EXCLUDED.net_score,
    handicap_used   = EXCLUDED.handicap_used,
    match_points    = EXCLUDED.match_points,
    division_place  = NULL,
    division_points = NULL,
    weekly_score    = NULL,
    finalized_at    = NULL;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.sync_nine_and_nine_week(uuid, integer) TO authenticated;
