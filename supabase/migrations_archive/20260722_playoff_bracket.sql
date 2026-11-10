-- =============================================================================
-- Playoff bracket (auto-derived, 2 weeks).
--
-- Eight teams qualify from the half-season standings (team_leaderboard_view
-- already exposes first_half_rank / second_half_rank). They split into two
-- 4-team brackets, cross-paired so a half winner faces the other half's
-- runner-up:
--
--   Championship (places 1-4)      Consolation (places 5-8)
--     Semi A: 1H-1 vs 2H-2           Semi C: 1H-3 vs 2H-4
--     Semi B: 2H-1 vs 1H-2           Semi D: 2H-3 vs 1H-4
--   Week 2: semi winners -> title match; semi losers -> lower-placing match.
--
-- Playoff-week matches are ordinary team matches (scored top-4 player points,
-- most points that week wins) so the bracket is derived live from scheduled
-- matches — no bracket tables to maintain. The admin only schedules the
-- week-N / week-N+1 matches between the seeded teams.
--
-- Deferred: when one team places top-4 in BOTH halves it occupies two slots;
-- a tie-breaker/backfill is needed. This assumes 8 distinct qualifiers.
-- =============================================================================


-- ── Team's score in a single match: sum of its best-4 player points ───────────
-- Mirrors team_leaderboard_view's per-match team scoring (rn <= 4). A team's
-- players sit in either the player_id or opponent_id column of that match's
-- player_matches rows, depending on home/away.

CREATE OR REPLACE FUNCTION public._playoff_team_match_score(p_match_id uuid, p_team_id uuid)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH pts AS (
    SELECT pm.points AS p
      FROM public.player_matches pm
     WHERE pm.match_id = p_match_id AND pm.points IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.team_players tp
                    WHERE tp.player_id = pm.player_id AND tp.team_id = p_team_id)
    UNION ALL
    SELECT pm.opponent_points AS p
      FROM public.player_matches pm
     WHERE pm.match_id = p_match_id AND pm.opponent_points IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.team_players tp
                    WHERE tp.player_id = pm.opponent_id AND tp.team_id = p_team_id)
  )
  SELECT COALESCE(SUM(p), 0) FROM (SELECT p FROM pts ORDER BY p DESC LIMIT 4) top4;
$$;

GRANT EXECUTE ON FUNCTION public._playoff_team_match_score(uuid, uuid) TO authenticated;


-- ── One matchup: find the scheduled match between two teams in a given week,
--    compute both team scores, and (once completed) the winner/loser ──────────
-- Either team may be NULL (a final whose feeding semis aren't decided yet);
-- that yields a 'pending' matchup with no scores.

CREATE OR REPLACE FUNCTION public._playoff_matchup(
  p_season_id uuid,
  p_week      integer,
  p_home      uuid,
  p_away      uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_match_id   uuid;
  v_status     text;
  v_home_score numeric;
  v_away_score numeric;
  v_winner     uuid;
  v_loser      uuid;
  v_home_name  text;
  v_away_name  text;
BEGIN
  SELECT name INTO v_home_name FROM public.teams WHERE id = p_home;
  SELECT name INTO v_away_name FROM public.teams WHERE id = p_away;

  IF p_home IS NOT NULL AND p_away IS NOT NULL THEN
    SELECT id, status INTO v_match_id, v_status
      FROM public.matches
     WHERE season_id = p_season_id AND week_number = p_week
       AND ((home_team_id = p_home AND away_team_id = p_away)
         OR (home_team_id = p_away AND away_team_id = p_home))
     ORDER BY (status = 'completed') DESC
     LIMIT 1;

    IF v_match_id IS NOT NULL THEN
      v_home_score := public._playoff_team_match_score(v_match_id, p_home);
      v_away_score := public._playoff_team_match_score(v_match_id, p_away);
      IF v_status = 'completed' THEN
        IF v_home_score > v_away_score THEN
          v_winner := p_home; v_loser := p_away;
        ELSIF v_away_score > v_home_score THEN
          v_winner := p_away; v_loser := p_home;
        END IF;  -- exact tie: winner left NULL (deferred tie-break)
      END IF;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'home_team_id',   p_home, 'home_team_name', v_home_name, 'home_score', v_home_score,
    'away_team_id',   p_away, 'away_team_name', v_away_name, 'away_score', v_away_score,
    'match_id',       v_match_id,
    'match_status',   COALESCE(v_status,
                        CASE WHEN p_home IS NULL OR p_away IS NULL THEN 'pending' ELSE 'unscheduled' END),
    'winner_team_id', v_winner,
    'loser_team_id',  v_loser
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public._playoff_matchup(uuid, integer, uuid, uuid) TO authenticated;


-- ── Full bracket for a season (defaults to the active season) ─────────────────

CREATE OR REPLACE FUNCTION public.get_playoff_bracket(p_season_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_season uuid;
  v_w1     integer;
  v_w2     integer;
  c1 uuid; c2 uuid; c3 uuid; c4 uuid;   -- champ: 1H-1, 1H-2, 2H-1, 2H-2
  n1 uuid; n2 uuid; n3 uuid; n4 uuid;   -- cons:  1H-3, 1H-4, 2H-3, 2H-4
  semiA jsonb; semiB jsonb; semiC jsonb; semiD jsonb;
  finalCh jsonb; thirdCh jsonb; fifthCo jsonb; seventhCo jsonb;
BEGIN
  v_season := COALESCE(p_season_id, (SELECT id FROM public.seasons WHERE is_active = true LIMIT 1));
  IF v_season IS NULL THEN
    RETURN jsonb_build_object('exists', false, 'reason', 'No active season');
  END IF;

  SELECT playoff_start_week INTO v_w1 FROM public.seasons WHERE id = v_season;
  IF v_w1 IS NULL THEN
    RETURN jsonb_build_object('exists', false, 'reason', 'No playoff_start_week set for this season');
  END IF;
  v_w2 := v_w1 + 1;

  -- Qualifiers by half-season rank.
  SELECT team_id INTO c1 FROM public.team_leaderboard_view WHERE season_id = v_season AND first_half_rank  = 1 LIMIT 1;
  SELECT team_id INTO c2 FROM public.team_leaderboard_view WHERE season_id = v_season AND first_half_rank  = 2 LIMIT 1;
  SELECT team_id INTO c3 FROM public.team_leaderboard_view WHERE season_id = v_season AND second_half_rank = 1 LIMIT 1;
  SELECT team_id INTO c4 FROM public.team_leaderboard_view WHERE season_id = v_season AND second_half_rank = 2 LIMIT 1;
  SELECT team_id INTO n1 FROM public.team_leaderboard_view WHERE season_id = v_season AND first_half_rank  = 3 LIMIT 1;
  SELECT team_id INTO n2 FROM public.team_leaderboard_view WHERE season_id = v_season AND first_half_rank  = 4 LIMIT 1;
  SELECT team_id INTO n3 FROM public.team_leaderboard_view WHERE season_id = v_season AND second_half_rank = 3 LIMIT 1;
  SELECT team_id INTO n4 FROM public.team_leaderboard_view WHERE season_id = v_season AND second_half_rank = 4 LIMIT 1;

  -- Week-1 semis: half winner vs other half's runner-up.
  semiA := public._playoff_matchup(v_season, v_w1, c1, c4);  -- 1H-1 vs 2H-2
  semiB := public._playoff_matchup(v_season, v_w1, c3, c2);  -- 2H-1 vs 1H-2
  semiC := public._playoff_matchup(v_season, v_w1, n1, n4);  -- 1H-3 vs 2H-4
  semiD := public._playoff_matchup(v_season, v_w1, n3, n2);  -- 2H-3 vs 1H-4

  -- Week-2 finals: winners play up, losers play for the lower placing.
  finalCh   := public._playoff_matchup(v_season, v_w2, (semiA->>'winner_team_id')::uuid, (semiB->>'winner_team_id')::uuid);
  thirdCh   := public._playoff_matchup(v_season, v_w2, (semiA->>'loser_team_id')::uuid,  (semiB->>'loser_team_id')::uuid);
  fifthCo   := public._playoff_matchup(v_season, v_w2, (semiC->>'winner_team_id')::uuid, (semiD->>'winner_team_id')::uuid);
  seventhCo := public._playoff_matchup(v_season, v_w2, (semiC->>'loser_team_id')::uuid,  (semiD->>'loser_team_id')::uuid);

  RETURN jsonb_build_object(
    'exists', true,
    'season_id', v_season,
    'week_one', v_w1,
    'week_two', v_w2,
    'championship', jsonb_build_object(
      'semis', jsonb_build_array(
        semiA || jsonb_build_object('label', 'Semifinal 1', 'places_at_stake', '1-4'),
        semiB || jsonb_build_object('label', 'Semifinal 2', 'places_at_stake', '1-4')
      ),
      'final',       finalCh || jsonb_build_object('label', 'Championship', 'places_at_stake', '1st / 2nd'),
      'third_place', thirdCh || jsonb_build_object('label', 'Third Place',  'places_at_stake', '3rd / 4th')
    ),
    'consolation', jsonb_build_object(
      'semis', jsonb_build_array(
        semiC || jsonb_build_object('label', 'Semifinal 1', 'places_at_stake', '5-8'),
        semiD || jsonb_build_object('label', 'Semifinal 2', 'places_at_stake', '5-8')
      ),
      'fifth_place',   fifthCo   || jsonb_build_object('label', 'Fifth Place',   'places_at_stake', '5th / 6th'),
      'seventh_place', seventhCo || jsonb_build_object('label', 'Seventh Place', 'places_at_stake', '7th / 8th')
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_playoff_bracket(uuid) TO authenticated;
