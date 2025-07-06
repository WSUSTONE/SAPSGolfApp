-- This migration creates a view that joins teams with their players and player details.
-- This avoids the N+1 query problem on the Teams page by fetching all necessary data in a single query.

CREATE OR REPLACE VIEW public.teams_with_players_view AS
SELECT
    t.id AS team_id,
    t.name AS team_name,
    tp.player_id,
    p.name AS player_name,
    p.index AS player_index,
    tp.position,
    tp.id AS team_player_id -- a unique id for each team/player relationship for React keys
FROM
    public.teams t
JOIN
    public.team_players tp ON t.id = tp.team_id
JOIN
    public.players p ON tp.player_id = p.id
ORDER BY
    t.name, tp.position;
