-- Migration: cascade delete for tournaments
create or replace function delete_tournament_cascade(p_tournament_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- remove match results tied to session matches first
  delete from tournament_match_results
  where tournament_id = p_tournament_id
     or session_match_id in (
       select id from tournament_session_matches where tournament_id = p_tournament_id
     );

  delete from tournament_hole_scores
  where tournament_id = p_tournament_id
     or session_match_id in (
       select id from tournament_session_matches where tournament_id = p_tournament_id
     );

  delete from tournament_player_match_scores
  where tournament_id = p_tournament_id
     or session_match_id in (
       select id from tournament_session_matches where tournament_id = p_tournament_id
     );

  delete from tournament_player_points
  where tournament_id = p_tournament_id;

  delete from tournament_session_matches
  where tournament_id = p_tournament_id;

  delete from tournament_sessions
  where tournament_day_id in (
    select id from tournament_days where tournament_id = p_tournament_id
  );

  delete from tournament_days
  where tournament_id = p_tournament_id;

  delete from tournament_rounds
  where tournament_id = p_tournament_id;

  delete from tournament_players
  where tournament_id = p_tournament_id;

  delete from tournament_teams
  where tournament_id = p_tournament_id;

  delete from tournaments
  where id = p_tournament_id;
end;
$$;
