-- Migration: Fix get_active_users RPC
-- Date: 2025-12-01
-- Description: Fixes column reference error - team_players doesn't have is_active column.
--              The team assignment is valid if the row exists (no need for is_active filter).

CREATE OR REPLACE FUNCTION public.get_active_users(
  p_hours_ago integer DEFAULT 24
)
RETURNS TABLE (
  user_id uuid,
  player_id uuid,
  player_name text,
  email text,
  team_name text,
  last_sign_in_at timestamptz,
  session_created_at timestamptz,
  is_online boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  RETURN QUERY
  SELECT DISTINCT ON (au.id)
    au.id as user_id,
    p.id as player_id,
    p.name::text as player_name,
    au.email::text,
    t.name::text as team_name,
    au.last_sign_in_at,
    s.created_at as session_created_at,
    -- Consider "online" if session created in last 30 minutes
    (s.created_at > NOW() - INTERVAL '30 minutes') as is_online
  FROM auth.users au
  INNER JOIN auth.sessions s ON s.user_id = au.id
  LEFT JOIN public.player_auth_mappings pam ON pam.auth_user_id = au.id
  LEFT JOIN public.players p ON p.id = pam.player_id
  -- Join to team_players without is_active filter (column doesn't exist)
  -- Get the most recent team assignment by joining through teams to current season
  LEFT JOIN public.team_players tp ON tp.player_id = p.id
  LEFT JOIN public.teams t ON t.id = tp.team_id
  LEFT JOIN public.seasons seas ON seas.id = t.season_id AND seas.is_active = true
  WHERE 
    -- Session is not expired (Supabase returns NULL for not_after on some clients)
    (s.not_after IS NULL OR s.not_after > NOW())
    -- And user was active within the specified hours
    AND (
      au.last_sign_in_at > NOW() - (p_hours_ago || ' hours')::interval
      OR s.created_at > NOW() - (p_hours_ago || ' hours')::interval
    )
  ORDER BY au.id, s.created_at DESC;
END;
$$;

COMMENT ON FUNCTION public.get_active_users IS 'Returns users with active sessions, joined with player info. Use p_hours_ago to filter by recent activity.';
