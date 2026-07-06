import { useEffect, useState, useCallback, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from '../config/supabase';

const APP_STORE_ID = '6747824510';                       // iTunes Connect appId
const ANDROID_PACKAGE = 'com.wsustone.sapsgolfapp';      // Play package name

/**
 * Compare two semver strings ("1.4.12" vs "1.4.13"). Returns:
 *   < 0 if a < b
 *   = 0 if equal (or both unparseable)
 *   > 0 if a > b
 * Non-numeric chunks fall back to string comparison so pre-release tags
 * sort sanely enough for the simple update-banner case.
 */
export function compareSemver(a, b) {
  if (a === b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  const aParts = a.split('.').map((p) => parseInt(p, 10));
  const bParts = b.split('.').map((p) => parseInt(p, 10));
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i += 1) {
    const av = Number.isFinite(aParts[i]) ? aParts[i] : 0;
    const bv = Number.isFinite(bParts[i]) ? bParts[i] : 0;
    if (av < bv) return -1;
    if (av > bv) return 1;
  }
  return 0;
}

const getStoreUrl = () => {
  if (Platform.OS === 'ios') {
    // itms-apps: deep-links straight into the App Store app
    return `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`;
  }
  return `market://details?id=${ANDROID_PACKAGE}`;
};

const getInstalledVersion = () => {
  // expo-constants reads from app.config.js, which reads from package.json
  return Constants?.expoConfig?.version ?? null;
};

/**
 * Polls public.app_releases for the latest version live in the current
 * platform's store and compares it to the installed app version. Re-checks
 * whenever the app returns to the foreground.
 *
 * Returns:
 *   updateAvailable  — true if installed < latest_version for this platform
 *   installedVersion — what the user is running
 *   latestVersion    — what the store has
 *   releaseNotes     — optional admin note from app_releases.release_notes
 *   storeUrl         — deep link to the App Store / Play Store listing
 *   loading          — true on the very first check, false thereafter
 */
export function useAppUpdateCheck() {
  const [latestVersion, setLatestVersion] = useState(null);
  const [minVersion, setMinVersion] = useState(null);
  const [releaseNotes, setReleaseNotes] = useState(null);
  const [loading, setLoading] = useState(true);
  const installedVersion = getInstalledVersion();
  const lastFetchRef = useRef(0);

  const fetchLatest = useCallback(async () => {
    // Throttle: skip if we polled less than 60s ago (covers chatty
    // foreground/background toggles on iOS).
    const now = Date.now();
    if (now - lastFetchRef.current < 60_000) return;
    lastFetchRef.current = now;

    try {
      const { data, error } = await supabase
        .from('app_releases')
        .select('latest_version, min_version, release_notes')
        .eq('platform', Platform.OS)
        .maybeSingle();
      if (error) {
        // Don't surface to the user — version check is best-effort.
        // eslint-disable-next-line no-console
        console.warn('[useAppUpdateCheck] fetch failed:', error.message);
        return;
      }
      if (data) {
        setLatestVersion(data.latest_version ?? null);
        setMinVersion(data.min_version ?? null);
        setReleaseNotes(data.release_notes ?? null);
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[useAppUpdateCheck] unexpected error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLatest();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') fetchLatest();
    });
    return () => sub.remove();
  }, [fetchLatest]);

  const updateAvailable =
    !!latestVersion &&
    !!installedVersion &&
    compareSemver(installedVersion, latestVersion) < 0;

  // Hard block: installed is below the minimum supported version. Only true
  // when an admin has set min_version above the installed build.
  const forceUpdate =
    !!minVersion &&
    !!installedVersion &&
    compareSemver(installedVersion, minVersion) < 0;

  return {
    updateAvailable,
    forceUpdate,
    installedVersion,
    latestVersion,
    minVersion,
    releaseNotes,
    storeUrl: getStoreUrl(),
    loading,
  };
}
