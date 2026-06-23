-- =============================================================================
-- Mobile app update notifications
--
-- The SAPS mobile app polls this table on launch / foreground to decide
-- whether to show an "update available" banner. Per-platform because iOS
-- and Android can be out of sync during a staggered rollout (iOS sits in
-- App Review while Android is already in production).
--
-- The release scripts (scripts/bump-version.js / scripts/release.sh) should
-- update the row for the appropriate platform once a store build is live.
-- For now the row is hand-maintained — UPDATE the latest_version after each
-- release goes live in the store.
--
-- Idempotent — safe to re-run.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.app_releases (
  platform        text         PRIMARY KEY
                                CHECK (platform IN ('ios', 'android')),
  latest_version  text         NOT NULL,
  release_notes   text,
  updated_at      timestamptz  NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.app_releases IS
  'Tracks the latest mobile app version live in each store. Polled by the app on launch to surface an update banner.';
COMMENT ON COLUMN public.app_releases.latest_version IS
  'Semver string (e.g. "1.4.12"). The banner shows when the installed app is below this.';
COMMENT ON COLUMN public.app_releases.release_notes IS
  'Optional short note shown beneath the banner. Plain text, one or two sentences.';

ALTER TABLE public.app_releases ENABLE ROW LEVEL SECURITY;

-- Read-only to everyone — the update prompt has to work pre-login as well.
DROP POLICY IF EXISTS app_releases_read ON public.app_releases;
CREATE POLICY app_releases_read
  ON public.app_releases
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Writes only via service_role / admin tooling. No INSERT/UPDATE policy
-- for client users; admins maintain rows from the Supabase dashboard or
-- via a future admin RPC.

CREATE TRIGGER trg_app_releases_updated_at
  BEFORE UPDATE ON public.app_releases
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Seed with the version that is live as of this migration. Replace these
-- numbers as new builds reach the stores.
INSERT INTO public.app_releases (platform, latest_version, release_notes)
VALUES
  ('ios',     '1.4.12', NULL),
  ('android', '1.4.12', NULL)
ON CONFLICT (platform) DO NOTHING;
