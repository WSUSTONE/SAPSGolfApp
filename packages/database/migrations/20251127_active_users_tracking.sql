-- Migration: Active Users Tracking
-- Allows admins to see which users are currently logged in

-- ============================================================================
-- 1. Function to get active users with sessions
-- ============================================================================
-- Returns users who have active (non-expired) sessions, joined with player info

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
    p.name as player_name,
    au.email,
    t.name as team_name,
    au.last_sign_in_at,
    s.created_at as session_created_at,
    -- Consider "online" if session created in last 30 minutes
    (s.created_at > NOW() - INTERVAL '30 minutes') as is_online
  FROM auth.users au
  INNER JOIN auth.sessions s ON s.user_id = au.id
  LEFT JOIN public.player_auth_mappings pam ON pam.auth_user_id = au.id
  LEFT JOIN public.players p ON p.id = pam.player_id
  LEFT JOIN public.team_players tp ON tp.player_id = p.id AND tp.is_active = true
  LEFT JOIN public.teams t ON t.id = tp.team_id
  WHERE 
    -- Session is not expired (Supabase sessions typically last 1 week)
    s.not_after > NOW()
    -- And user was active within the specified hours
    AND (
      au.last_sign_in_at > NOW() - (p_hours_ago || ' hours')::interval
      OR s.created_at > NOW() - (p_hours_ago || ' hours')::interval
    )
  ORDER BY au.id, s.created_at DESC;
END;
$$;

-- Grant execute to authenticated (will be filtered by admin check in app)
GRANT EXECUTE ON FUNCTION public.get_active_users(integer) TO authenticated;

-- ============================================================================
-- 2. Function to get user activity summary
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_user_activity_summary()
RETURNS TABLE (
  total_users bigint,
  users_online_now bigint,
  users_active_today bigint,
  users_active_this_week bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  RETURN QUERY
  SELECT
    (SELECT COUNT(DISTINCT user_id) FROM auth.sessions WHERE not_after > NOW()) as total_users,
    (SELECT COUNT(DISTINCT user_id) FROM auth.sessions WHERE created_at > NOW() - INTERVAL '30 minutes' AND not_after > NOW()) as users_online_now,
    (SELECT COUNT(DISTINCT user_id) FROM auth.sessions WHERE created_at > NOW() - INTERVAL '24 hours' AND not_after > NOW()) as users_active_today,
    (SELECT COUNT(DISTINCT user_id) FROM auth.sessions WHERE created_at > NOW() - INTERVAL '7 days' AND not_after > NOW()) as users_active_this_week;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_user_activity_summary() TO authenticated;

COMMENT ON FUNCTION public.get_active_users IS 'Returns users with active sessions, joined with player info. Use p_hours_ago to filter by recent activity.';
COMMENT ON FUNCTION public.get_user_activity_summary IS 'Returns summary counts of user activity (online now, today, this week).';
