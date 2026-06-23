#!/usr/bin/env node

/**
 * sync-app-releases — refresh the public.app_releases rows so the in-app
 * update banner stops nagging users once a new build is live in the stores.
 *
 * Run this AFTER App Review approves and the build is "Ready for Sale" /
 * available in Play production. The script:
 *   • Hits the public iTunes Search API to get the iOS version live in the
 *     App Store (authoritative, no auth required).
 *   • Reads packages/mobile/package.json for the Android version, since
 *     Play Console rollouts complete quickly enough that we trust local.
 *   • UPSERTs both rows in app_releases via the service-role key.
 *
 * Usage:
 *   SUPABASE_URL=...  SUPABASE_SERVICE_ROLE_KEY=...  node scripts/sync-app-releases.js
 *
 * Or set those in a .env file at the repo root — the script will pick them
 * up via process.env automatically when run through `npm run release:notify`.
 */

const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// Load env from the first .env we find. Order is intentional:
//   1. packages/mobile/.env  — preferred home for Node-script secrets
//   2. <repo-root>/.env      — fallback for shared dev setup
// packages/web/.env is intentionally skipped — that file is read by the
// web build and we don't want the service-role key to live in the same
// place that ships frontend env to clients.
for (const candidate of [
  path.join(__dirname, '..', '.env'),
  path.join(__dirname, '..', '..', '..', '.env'),
]) {
  if (fs.existsSync(candidate)) {
    require('dotenv').config({ path: candidate });
    break;
  }
}

const APP_STORE_ID = '6747824510'; // iTunes Connect appId for SAPS Golf

function readPackageVersion() {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8')
  );
  return pkg.version;
}

async function fetchAppStoreVersion() {
  const url = `https://itunes.apple.com/lookup?id=${APP_STORE_ID}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`iTunes Search API responded ${res.status}`);
  }
  const json = await res.json();
  const result = (json.results || [])[0];
  if (!result || !result.version) {
    throw new Error('iTunes Search API returned no version — App Store listing not found?');
  }
  return result.version;
}

async function upsertRelease(supabase, platform, version) {
  const { error } = await supabase
    .from('app_releases')
    .upsert(
      { platform, latest_version: version, updated_at: new Date().toISOString() },
      { onConflict: 'platform' }
    );
  if (error) {
    throw new Error(`Failed to upsert ${platform}: ${error.message}`);
  }
}

async function main() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.EXPO_PUBLIC_SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) {
    console.error(
      'Missing Supabase URL. Set SUPABASE_URL (or VITE_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_URL) in your .env file.'
    );
    process.exit(1);
  }
  if (!key) {
    console.error(
      'Missing SUPABASE_SERVICE_ROLE_KEY. The anon key cannot write to app_releases — ' +
      'RLS only allows service-role writes. Grab the service_role key from ' +
      'Supabase dashboard → Project Settings → API → service_role (secret) ' +
      'and add it to your .env.'
    );
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const androidVersion = readPackageVersion();
  console.log(`Android (from package.json): ${androidVersion}`);

  let iosVersion;
  try {
    iosVersion = await fetchAppStoreVersion();
    console.log(`iOS     (from App Store)  : ${iosVersion}`);
  } catch (err) {
    console.error(`Could not fetch iOS version: ${err.message}`);
    console.error('Aborting — fix the lookup error and retry, or run again later.');
    process.exit(1);
  }

  await upsertRelease(supabase, 'android', androidVersion);
  console.log(`✓ app_releases.android → ${androidVersion}`);
  await upsertRelease(supabase, 'ios', iosVersion);
  console.log(`✓ app_releases.ios     → ${iosVersion}`);
  console.log('Done.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
