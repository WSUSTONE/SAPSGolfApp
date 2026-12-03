-- Removes the 9 and 9 test data created by 20261202_nine_and_nine_test_data.sql:
-- TEST teams in the SAPS 2027 season, their matches and scores, their weekly
-- entries, and the TEST players (emails nn-test-*@saps.invalid).
-- Leaves the season's scoring_version and season_divisions as they are.
-- Part of the April cutover (#182).

BEGIN;

CREATE TEMP TABLE nn_test_players ON COMMIT DROP AS
  SELECT id FROM public.players WHERE email LIKE 'nn-test-%@saps.invalid';

CREATE TEMP TABLE nn_test_teams ON COMMIT DROP AS
  SELECT t.id FROM public.teams t
    JOIN public.seasons s ON s.id = t.season_id AND s.name = 'SAPS 2027 Regular Season'
   WHERE t.name LIKE 'TEST %';

CREATE TEMP TABLE nn_test_matches ON COMMIT DROP AS
  SELECT m.id FROM public.matches m
   WHERE m.home_team_id IN (SELECT id FROM nn_test_teams)
      OR m.away_team_id IN (SELECT id FROM nn_test_teams);

-- Refuse if a test match somehow includes a real player.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.player_matches pm
     WHERE pm.match_id IN (SELECT id FROM nn_test_matches)
       AND (pm.player_id NOT IN (SELECT id FROM nn_test_players)
            OR pm.opponent_id NOT IN (SELECT id FROM nn_test_players))
  ) THEN
    RAISE EXCEPTION 'A TEST match includes a non-test player; not deleting anything';
  END IF;
END $$;

DELETE FROM public.player_round_entries WHERE player_id IN (SELECT id FROM nn_test_players);
DELETE FROM public.scores WHERE match_id IN (SELECT id FROM nn_test_matches)
   OR id IN (SELECT pm.id FROM public.player_matches pm WHERE pm.match_id IN (SELECT id FROM nn_test_matches));
DELETE FROM public.match_edit_log WHERE match_id IN (SELECT id FROM nn_test_matches);
DELETE FROM public.player_matches WHERE match_id IN (SELECT id FROM nn_test_matches);
DELETE FROM public.matches WHERE id IN (SELECT id FROM nn_test_matches);
DELETE FROM public.player_season_statistics
 WHERE team_id IN (SELECT id FROM nn_test_teams) OR player_id IN (SELECT id FROM nn_test_players);
DELETE FROM public.team_players WHERE team_id IN (SELECT id FROM nn_test_teams);
DELETE FROM public.teams WHERE id IN (SELECT id FROM nn_test_teams);
DELETE FROM public.players WHERE id IN (SELECT id FROM nn_test_players);

SELECT
  (SELECT count(*) FROM public.players WHERE email LIKE 'nn-test-%@saps.invalid') AS test_players_left,
  (SELECT count(*) FROM public.teams t JOIN public.seasons s ON s.id = t.season_id
     WHERE s.name = 'SAPS 2027 Regular Season' AND t.name LIKE 'TEST %') AS test_teams_left;

COMMIT;
