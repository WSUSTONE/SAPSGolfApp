-- =============================================================================
-- Force-update support + admin management for app_releases.
--
-- Adds min_version: the lowest app version still allowed to run. When the
-- installed version is below min_version, the mobile app shows a blocking,
-- non-dismissible "must update" gate (distinct from the soft, dismissible
-- "update available" banner driven by latest_version).
--
-- min_version is nullable and defaults to nothing, so force-update is OFF
-- unless an admin explicitly sets it. Keep it well below latest_version --
-- only raise it when an old build is genuinely broken/incompatible, since
-- setting it too high locks everyone out until the row is corrected.
--
-- Also adds an admin-gated upsert RPC so releases can be managed from the web
-- admin UI instead of hand-editing rows in the Supabase dashboard.
--
-- Idempotent — safe to re-run.
-- =============================================================================

ALTER TABLE public.app_releases
  ADD COLUMN IF NOT EXISTS min_version text;

COMMENT ON COLUMN public.app_releases.min_version IS
  'Semver floor (e.g. "1.3.0"). Installed versions below this are force-blocked '
  'with a non-dismissible update gate. NULL = no forced update for this platform.';


-- ── Admin upsert RPC ──────────────────────────────────────────────────────────
-- SECURITY DEFINER bypasses the table''s write restriction (only service_role
-- can write directly), so it must gate on admin status itself.

CREATE OR REPLACE FUNCTION public.admin_upsert_app_release(
  p_platform       text,
  p_latest_version text,
  p_min_version    text DEFAULT NULL,
  p_release_notes  text DEFAULT NULL
)
RETURNS public.app_releases
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin   boolean;
  v_row        public.app_releases;
  v_latest     text := btrim(p_latest_version);
  v_min        text := NULLIF(btrim(COALESCE(p_min_version, '')), '');
  v_comparable boolean := true;
  v_min_arr    int[];
  v_latest_arr int[];
BEGIN
  SELECT EXISTS (
    SELECT 1
      FROM public.player_auth_mappings pam
     WHERE pam.auth_user_id = auth.uid()
       AND public.is_admin(pam.player_id)
  ) INTO v_is_admin;

  IF NOT COALESCE(v_is_admin, false) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  IF p_platform NOT IN ('ios', 'android') THEN
    RAISE EXCEPTION 'platform must be ios or android';
  END IF;

  IF v_latest IS NULL OR v_latest = '' THEN
    RAISE EXCEPTION 'latest_version is required';
  END IF;

  -- Guard: min_version must not exceed latest_version, or every user would be
  -- force-blocked with no store build to update to. Compare as int arrays
  -- (Postgres compares element-wise); if either isn't clean numeric semver,
  -- skip the numeric check rather than block a valid save on a parse error.
  IF v_min IS NOT NULL THEN
    BEGIN
      v_min_arr    := string_to_array(v_min, '.')::int[];
      v_latest_arr := string_to_array(v_latest, '.')::int[];
    EXCEPTION WHEN OTHERS THEN
      v_comparable := false;
    END;

    IF v_comparable AND v_min_arr > v_latest_arr THEN
      RAISE EXCEPTION
        'min_version (%) cannot be greater than latest_version (%) - that would lock out every user',
        v_min, v_latest;
    END IF;
  END IF;

  INSERT INTO public.app_releases (platform, latest_version, min_version, release_notes)
  VALUES (
    p_platform,
    v_latest,
    v_min,
    NULLIF(btrim(COALESCE(p_release_notes, '')), '')
  )
  ON CONFLICT (platform) DO UPDATE SET
    latest_version = EXCLUDED.latest_version,
    min_version    = EXCLUDED.min_version,
    release_notes  = EXCLUDED.release_notes,
    updated_at     = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_app_release(text, text, text, text) TO authenticated;
