-- This migration formally defines the player_matches_extended view and removes season_id and season_name
-- to align with the underlying table structure and simplify the data model.
-- It also fixes a data duplication bug by using LATERAL JOINs to correctly scope team lookups.

-- Step 1: Drop dependent functions to allow the view to be dropped.
DROP FUNCTION IF EXISTS get_team_matches_by_status(UUID, TEXT);
DROP FUNCTION IF EXISTS get_player_matches_by_status(UUID, TEXT[]);

-- Step 2: Drop the existing view to avoid conflicts with column changes.
DROP VIEW IF EXISTS public.player_matches_extended;

-- Step 3: Recreate the view with the corrected schema using LATERAL JOINs to prevent duplicate rows.
CREATE VIEW public.player_matches_extended AS
SELECT
    pm.id,
    pm.match_id,
    pm.player_id,
    pm.opponent_id,
    pm.tee_time,
    pm.tee_id,
    pm.position,
    pm.nine_played,
    pm.gross_score,
    pm.net_score,
    pm.points,
    pm.opponent_gross_score,
    pm.opponent_net_score,
    pm.opponent_points,
    pm.created_at,
    pm.updated_at,
    m.date,
    m.week_number,
    m.status,
    m.course_id,
    c.name AS course_name,
    p.name AS player_name,
    p.index AS player_handicap,
    o.name AS opponent_name,
    o.index AS opponent_handicap,
    pt.team_id,
    pt.team_name,
    ot.team_id AS opponent_team_id,
    ot.team_name AS opponent_team_name,
    CASE
        WHEN m.home_team_id = pt.team_id THEN m.away_team_id
        ELSE m.home_team_id
    END AS opponent_actual_team_id,
    CASE
        WHEN m.home_team_id = pt.team_id THEN away_teams.name
        ELSE home_teams.name
    END AS opponent_actual_team_name
FROM
    public.player_matches pm
    JOIN public.matches m ON pm.match_id = m.id
    JOIN public.players p ON pm.player_id = p.id
    LEFT JOIN public.players o ON pm.opponent_id = o.id
    JOIN public.courses c ON m.course_id = c.id
    LEFT JOIN public.teams home_teams ON m.home_team_id = home_teams.id
    LEFT JOIN public.teams away_teams ON m.away_team_id = away_teams.id
    -- Use LATERAL JOIN to get the correct team for the player in the context of this specific match.
    -- This prevents duplicate rows if a player has been on multiple teams.
    LEFT JOIN LATERAL (
        SELECT tp.team_id, t.name AS team_name
        FROM public.team_players tp
        JOIN public.teams t ON tp.team_id = t.id
        WHERE tp.player_id = p.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
        LIMIT 1
    ) pt ON true
    -- Use LATERAL JOIN for the opponent as well.
    LEFT JOIN LATERAL (
        SELECT tp.team_id, t.name AS team_name
        FROM public.team_players tp
        JOIN public.teams t ON tp.team_id = t.id
        WHERE tp.player_id = o.id AND (tp.team_id = m.home_team_id OR tp.team_id = m.away_team_id)
        LIMIT 1
    ) ot ON true;

-- Step 4: Recreate the functions to use the updated view.
-- This ensures the function's return type matches the view's structure.

CREATE OR REPLACE FUNCTION get_player_matches_by_status(p_player_id UUID, p_statuses TEXT[])
RETURNS SETOF public.player_matches_extended
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    RETURN QUERY
    SELECT *
    FROM public.player_matches_extended
    WHERE player_matches_extended.player_id = p_player_id
      AND player_matches_extended.status = ANY(p_statuses);
END;
$$;

CREATE OR REPLACE FUNCTION get_team_matches_by_status(p_team_id UUID, p_status TEXT)
RETURNS SETOF public.player_matches_extended
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT *
  FROM public.player_matches_extended pme
  WHERE pme.status = p_status
    AND pme.team_id = p_team_id;
END;
$$;
