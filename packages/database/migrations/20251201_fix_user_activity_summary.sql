-- Migration: Fix user activity summary counts
-- Date: 2025-12-01
-- Description: Treat NULL auth.sessions.not_after as active for online/active counts.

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
    (SELECT COUNT(DISTINCT user_id)
       FROM auth.sessions
       WHERE (not_after IS NULL OR not_after > NOW())) AS total_users,
    (SELECT COUNT(DISTINCT user_id)
       FROM auth.sessions
       WHERE created_at > NOW() - INTERVAL '30 minutes'
         AND (not_after IS NULL OR not_after > NOW())) AS users_online_now,
    (SELECT COUNT(DISTINCT user_id)
       FROM auth.sessions
       WHERE created_at > NOW() - INTERVAL '24 hours'
         AND (not_after IS NULL OR not_after > NOW())) AS users_active_today,
    (SELECT COUNT(DISTINCT user_id)
       FROM auth.sessions
       WHERE created_at > NOW() - INTERVAL '7 days'
         AND (not_after IS NULL OR not_after > NOW())) AS users_active_this_week;
END;
$$;

COMMENT ON FUNCTION public.get_user_activity_summary IS 'Returns summary counts of user activity (online now, today, this week).';
