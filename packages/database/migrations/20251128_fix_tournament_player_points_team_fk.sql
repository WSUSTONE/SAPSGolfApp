-- Fix foreign key on tournament_player_points.team_id to reference tournament_teams

ALTER TABLE public.tournament_player_points
  DROP CONSTRAINT IF EXISTS tournament_player_points_team_id_fkey;

ALTER TABLE public.tournament_player_points
  ADD CONSTRAINT tournament_player_points_team_id_fkey
  FOREIGN KEY (team_id)
  REFERENCES public.tournament_teams(id)
  ON DELETE SET NULL;
