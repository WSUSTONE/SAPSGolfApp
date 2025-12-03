BEGIN;

ALTER TABLE public.tournament_session_matches
  DROP CONSTRAINT IF EXISTS tournament_session_matches_home_team_id_fkey;

ALTER TABLE public.tournament_session_matches
  DROP CONSTRAINT IF EXISTS tournament_session_matches_away_team_id_fkey;

ALTER TABLE public.tournament_session_matches
  ADD CONSTRAINT tournament_session_matches_home_team_id_fkey
  FOREIGN KEY (home_team_id)
  REFERENCES public.tournament_teams(id)
  ON DELETE CASCADE;

ALTER TABLE public.tournament_session_matches
  ADD CONSTRAINT tournament_session_matches_away_team_id_fkey
  FOREIGN KEY (away_team_id)
  REFERENCES public.tournament_teams(id)
  ON DELETE CASCADE;

COMMIT;
