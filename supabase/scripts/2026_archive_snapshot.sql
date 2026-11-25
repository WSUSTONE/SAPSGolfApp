-- One-off snapshot of the 2026 season into the archive_2026 schema.
-- Run by hand against production (supabase db query --linked -f), once.
-- Safe to re-run: CREATE TABLE IF NOT EXISTS keeps the first copy.
-- Reads from public only; public 2026 rows are not changed.

CREATE SCHEMA IF NOT EXISTS archive_2026;

CREATE TABLE IF NOT EXISTS archive_2026.seasons AS
  SELECT * FROM public.seasons WHERE name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.matches AS
  SELECT m.* FROM public.matches m
  JOIN public.seasons s ON s.id = m.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.player_matches AS
  SELECT pm.* FROM public.player_matches pm
  JOIN public.matches m ON m.id = pm.match_id
  JOIN public.seasons s ON s.id = m.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.scores AS
  SELECT sc.* FROM public.scores sc
  JOIN public.matches m ON m.id = sc.match_id
  JOIN public.seasons s ON s.id = m.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.teams AS
  SELECT t.* FROM public.teams t
  JOIN public.seasons s ON s.id = t.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.team_players AS
  SELECT tp.* FROM public.team_players tp
  JOIN public.teams t ON t.id = tp.team_id
  JOIN public.seasons s ON s.id = t.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.player_season_recap AS
  SELECT r.* FROM public.player_season_recap r
  JOIN public.seasons s ON s.id = r.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.team_season_recap AS
  SELECT r.* FROM public.team_season_recap r
  JOIN public.seasons s ON s.id = r.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.player_season_statistics AS
  SELECT r.* FROM public.player_season_statistics r
  JOIN public.seasons s ON s.id = r.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.player_index_history AS
  SELECT h.* FROM public.player_index_history h
  JOIN public.seasons s ON s.id = h.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.season_tee_mappings AS
  SELECT t.* FROM public.season_tee_mappings t
  JOIN public.seasons s ON s.id = t.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.season_signups AS
  SELECT g.* FROM public.season_signups g
  JOIN public.seasons s ON s.id = g.season_id WHERE s.name = '2026';

-- Keep the archive out of the API: no access for anon or authenticated.
REVOKE ALL ON SCHEMA archive_2026 FROM anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA archive_2026 FROM anon, authenticated;

-- Verification: archive counts should match the public counts listed in the
-- snapshot report (matches 146, player_matches 864, scores 35, teams 18,
-- team_players 108, player_season_recap 112, team_season_recap 18,
-- player_season_statistics 112, player_index_history 1985,
-- season_tee_mappings 6, season_signups 69).
SELECT 'matches' AS table_name, count(*) FROM archive_2026.matches
UNION ALL SELECT 'player_matches', count(*) FROM archive_2026.player_matches
UNION ALL SELECT 'scores', count(*) FROM archive_2026.scores
UNION ALL SELECT 'teams', count(*) FROM archive_2026.teams
UNION ALL SELECT 'team_players', count(*) FROM archive_2026.team_players
UNION ALL SELECT 'player_season_recap', count(*) FROM archive_2026.player_season_recap
UNION ALL SELECT 'team_season_recap', count(*) FROM archive_2026.team_season_recap
UNION ALL SELECT 'player_season_statistics', count(*) FROM archive_2026.player_season_statistics
UNION ALL SELECT 'player_index_history', count(*) FROM archive_2026.player_index_history
UNION ALL SELECT 'season_tee_mappings', count(*) FROM archive_2026.season_tee_mappings
UNION ALL SELECT 'season_signups', count(*) FROM archive_2026.season_signups;
