// Integration test helpers: a real local Supabase (supabase start), real users
// signed in with passwords, and the same core services the apps use.
//
// Env (from `supabase status -o env`, see integration/README.md):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
//
// The service-role client is for test SETUP only (creating users, reference
// rows). Everything under test runs as a signed-in admin or member.

import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL || '';
const anonKey = process.env.SUPABASE_ANON_KEY || '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

if (!url || !anonKey || !serviceKey) {
  throw new Error(
    'Integration tests need SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY ' +
    '(a local `supabase start`). See packages/core/integration/README.md.'
  );
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?/.test(url)) {
  // These tests deactivate every player and create seasons; never against a real project.
  throw new Error(`Integration tests only run against a local Supabase, not ${url}`);
}

const PASSWORD = 'integration-test-password';
const RUN = Math.random().toString(36).slice(2, 8);

export type Client = SupabaseClient<any, 'public', any>;

export const service: Client = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export function anon(): Client {
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface TestUser {
  playerId: string;
  authId: string;
  name: string;
  email: string;
  client: Client;
}

/** Unique per test run, so re-running locally doesn't collide. */
export function tag(name: string): string {
  return `${name} ${RUN}`;
}

/**
 * A player with a login. The auth id differs from the player id, as it does
 * for most real accounts (the 2026 draft broke on exactly that).
 */
export async function createUser(name: string, index: number, opts: { admin?: boolean; active?: boolean } = {}): Promise<TestUser> {
  const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${RUN}@integration.test`;
  const { data: player, error: pErr } = await service
    .from('players')
    .insert({ name: `${name} ${RUN}`, email, index, is_active: opts.active ?? true })
    .select('id')
    .single();
  if (pErr) throw new Error(`create player ${name}: ${pErr.message}`);

  const { data: created, error: aErr } = await service.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
  });
  if (aErr || !created.user) throw new Error(`create auth user ${name}: ${aErr?.message}`);

  // The auth.users trigger links by email; make sure the mapping exists.
  const { data: mapping } = await service
    .from('player_auth_mappings')
    .select('player_id')
    .eq('auth_user_id', created.user.id)
    .maybeSingle();
  if (!mapping) {
    const { error } = await service
      .from('player_auth_mappings')
      .insert({ player_id: player.id, auth_user_id: created.user.id, email });
    if (error) throw new Error(`map ${name}: ${error.message}`);
  }

  if (opts.admin) {
    const { error } = await service.from('admins').insert({ player_id: player.id });
    if (error) throw new Error(`make ${name} admin: ${error.message}`);
  }

  const client = anon();
  const { error: sErr } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (sErr) throw new Error(`sign in ${name}: ${sErr.message}`);

  return { playerId: player.id, authId: created.user.id, name: `${name} ${RUN}`, email, client };
}

/** Fail with the RPC's own message when it returns { success: false }. */
export function ok<T extends { success?: boolean; error?: string } | null | undefined>(result: T, what: string): T {
  if (!result || (result as any).success === false) {
    throw new Error(`${what} failed: ${JSON.stringify(result)}`);
  }
  return result;
}

/** RPC call that must succeed (no PostgREST error, no { success: false }). */
export async function rpcOk(client: Client, fn: string, args: Record<string, unknown>): Promise<any> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  if (data && typeof data === 'object' && (data as any).success === false) {
    throw new Error(`${fn}: ${JSON.stringify(data)}`);
  }
  return data;
}

/** True when the call was refused: a PostgREST error or { success: false }. */
export async function refused(client: Client, fn: string, args: Record<string, unknown>): Promise<boolean> {
  const { data, error } = await client.rpc(fn, args);
  if (error) return true;
  return Boolean(data && typeof data === 'object' && (data as any).success === false);
}
