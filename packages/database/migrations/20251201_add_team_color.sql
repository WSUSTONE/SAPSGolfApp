-- Migration: Add color column to tournament_teams
-- Date: 2025-12-01
-- Description: Allows teams to have a custom color for display in scorecards and standings

ALTER TABLE tournament_teams
ADD COLUMN IF NOT EXISTS color text DEFAULT NULL;

COMMENT ON COLUMN tournament_teams.color IS 'Hex color code for team display (e.g., #1976d2 for blue)';

-- RPC function to get team colors for a session match
CREATE OR REPLACE FUNCTION public.get_session_match_team_colors(p_session_match_id uuid)
RETURNS TABLE (
  home_team_id uuid,
  home_team_name text,
  home_team_color text,
  away_team_id uuid,
  away_team_name text,
  away_team_color text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    sm.home_team_id,
    ht.name::text AS home_team_name,
    COALESCE(ht.color, '#1976d2')::text AS home_team_color,
    sm.away_team_id,
    at.name::text AS away_team_name,
    COALESCE(at.color, '#9c27b0')::text AS away_team_color
  FROM tournament_session_matches sm
  LEFT JOIN tournament_teams ht ON ht.id = sm.home_team_id
  LEFT JOIN tournament_teams at ON at.id = sm.away_team_id
  WHERE sm.id = p_session_match_id;
END;
$$;

COMMENT ON FUNCTION public.get_session_match_team_colors IS 'Returns team IDs, names, and colors for a session match. Uses default colors if not set.';

-- RPC function to update team color (admin only)
CREATE OR REPLACE FUNCTION public.update_tournament_team_color(
  p_team_id uuid,
  p_color text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
  v_updated_team record;
BEGIN
  -- Check if user is admin via player_auth_mappings
  SELECT EXISTS (
    SELECT 1 
    FROM player_auth_mappings pam
    JOIN players p ON p.id = pam.player_id
    WHERE pam.auth_user_id = auth.uid()
    AND p.role IN ('admin', 'super_admin')
  ) INTO v_is_admin;
  
  IF NOT v_is_admin THEN
    RETURN json_build_object('success', false, 'error', 'Unauthorized: Admin access required');
  END IF;
  
  -- Update the team color
  UPDATE tournament_teams
  SET color = p_color, updated_at = now()
  WHERE id = p_team_id
  RETURNING id, name, color INTO v_updated_team;
  
  IF v_updated_team IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Team not found');
  END IF;
  
  RETURN json_build_object(
    'success', true,
    'team_id', v_updated_team.id,
    'name', v_updated_team.name,
    'color', v_updated_team.color
  );
END;
$$;

COMMENT ON FUNCTION public.update_tournament_team_color IS 'Updates the color for a tournament team. Admin only.';
