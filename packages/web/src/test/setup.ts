import { expect, afterEach, vi } from 'vitest';

// Set up globals for testing
global.vi = vi;

// Mock the Supabase client
vi.mock('@supabase/supabase-js', () => {
  return {
    createClient: vi.fn(() => ({
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(() => ({ data: null, error: null })),
            neq: vi.fn(() => ({ data: [], error: null })),
            in: vi.fn(() => ({ data: [], error: null })),
            data: [],
            error: null
          })),
          data: [],
          error: null
        })),
        insert: vi.fn(() => ({ data: [], error: null })),
        update: vi.fn(() => ({ data: [], error: null })),
        delete: vi.fn(() => ({ data: [], error: null })),
        upsert: vi.fn(() => ({ data: [], error: null })),
      })),
      auth: {
        getUser: vi.fn(() => ({ data: { user: null }, error: null })),
        signIn: vi.fn(),
        signOut: vi.fn(),
      }
    }))
  };
});
