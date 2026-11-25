-- One-off: add 2026 tournament tables to the archive_2026 snapshot, before
-- re-tagging Year End results. Safe to re-run: keeps the first copy.

CREATE SCHEMA IF NOT EXISTS archive_2026;

CREATE TABLE IF NOT EXISTS archive_2026.tournaments AS
  SELECT t.* FROM public.tournaments t
  JOIN public.seasons s ON s.id = t.season_id WHERE s.name = '2026';

CREATE TABLE IF NOT EXISTS archive_2026.tournament_rounds AS
  SELECT r.* FROM public.tournament_rounds r
  JOIN archive_2026.tournaments t ON t.id = r.tournament_id;

CREATE TABLE IF NOT EXISTS archive_2026.tournament_players AS
  SELECT p.* FROM public.tournament_players p
  JOIN archive_2026.tournaments t ON t.id = p.tournament_id;

CREATE TABLE IF NOT EXISTS archive_2026.tournament_scores AS
  SELECT ts.* FROM public.tournament_scores ts
  JOIN archive_2026.tournaments t ON t.id = ts.tournament_id;

CREATE TABLE IF NOT EXISTS archive_2026.tournament_round_results AS
  SELECT rr.* FROM public.tournament_round_results rr
  JOIN archive_2026.tournaments t ON t.id = rr.tournament_id;

REVOKE ALL ON ALL TABLES IN SCHEMA archive_2026 FROM anon, authenticated;

SELECT 'tournaments' AS table_name, count(*) FROM archive_2026.tournaments
UNION ALL SELECT 'tournament_rounds', count(*) FROM archive_2026.tournament_rounds
UNION ALL SELECT 'tournament_players', count(*) FROM archive_2026.tournament_players
UNION ALL SELECT 'tournament_scores', count(*) FROM archive_2026.tournament_scores
UNION ALL SELECT 'tournament_round_results', count(*) FROM archive_2026.tournament_round_results;
