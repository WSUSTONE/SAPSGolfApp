-- Fixes the Supabase security advisor findings:
--   rls_disabled_in_public, security_definer_view, anon_security_definer_function_executable,
--   function_search_path_mutable, materialized_view_in_api.

-- 1. Row-level security on tees and season_tee_mappings.
--    tees already has tees_public_read (anon, authenticated); admins write directly
--    from the course import. season_tee_mappings is written through admin RPCs.
ALTER TABLE public.tees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tees_admin_write ON public.tees;
CREATE POLICY tees_admin_write ON public.tees
  FOR ALL TO authenticated
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

ALTER TABLE public.season_tee_mappings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS season_tee_mappings_read ON public.season_tee_mappings;
CREATE POLICY season_tee_mappings_read ON public.season_tee_mappings
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS season_tee_mappings_admin_write ON public.season_tee_mappings;
CREATE POLICY season_tee_mappings_admin_write ON public.season_tee_mappings
  FOR ALL TO authenticated
  USING (public.is_app_admin())
  WITH CHECK (public.is_app_admin());

-- 2. Views run with the caller's permissions, so RLS on the underlying tables applies.
ALTER VIEW public.active_matches_only      SET (security_invoker = on);
ALTER VIEW public.index_change_leaderboard SET (security_invoker = on);
ALTER VIEW public.nine_side_tee_time_view  SET (security_invoker = on);
ALTER VIEW public.player_matches_extended  SET (security_invoker = on);
ALTER VIEW public.team_leaderboard         SET (security_invoker = on);
ALTER VIEW public.team_leaderboard_view    SET (security_invoker = on);

REVOKE ALL ON public.simplified_leaderboard_view FROM anon;

-- 3. Logged-out callers may only execute the functions the login, signup, password reset
--    and public pages use, plus the helpers RLS policies call. Signed-in users keep
--    every function they could call before.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated, service_role;

DO $$
DECLARE
  f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname IN (
        -- login / signup / password reset
        'check_email_auth_status',
        'check_auth_email_exists',
        'create_player_for_signup',
        'link_player_to_auth',
        -- public pages
        'get_active_banner',
        'get_latest_document',
        -- called inside RLS policies that apply to anon
        'is_admin',
        'is_app_admin',
        'is_auth_admin',
        'current_player_id'
      )
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon', f);
  END LOOP;
END
$$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO authenticated, service_role;

-- 4. Pin search_path on every function that doesn't set one. The value matches the
--    database default ("$user", public, extensions), so name resolution is unchanged.
DO $$
DECLARE
  f regprocedure;
BEGIN
  FOR f IN
    SELECT p.oid::regprocedure
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prokind IN ('f', 'p')
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        WHERE d.objid = p.oid AND d.deptype = 'e'
      )
      AND NOT EXISTS (
        SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c
        WHERE c LIKE 'search_path=%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public, extensions', f);
  END LOOP;
END
$$;
