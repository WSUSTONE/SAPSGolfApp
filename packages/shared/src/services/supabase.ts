import { createClient, SupabaseClient } from '@supabase/supabase-js';

// This file defines a platform-agnostic Supabase client factory
// The actual implementation will be slightly different for web vs. mobile

export type StorageAdapter = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

export interface SupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  storageAdapter?: StorageAdapter;
}

// Create a Supabase client with common configuration
export function createSupabaseClient(config: SupabaseConfig): SupabaseClient {
  const { supabaseUrl, supabaseAnonKey, storageAdapter } = config;
  
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: storageAdapter,
      persistSession: true,
      autoRefreshToken: true,
    },
    global: {
      headers: {
        'Accept': '*/*',
        'Content-Type': 'application/json',
        'X-Client-Info': 'supabase-js/2.8.0',
      }
    }
  });
}

// Auth helper functions - these will be re-exported by platform-specific implementations
export const authHelpers = (supabase: SupabaseClient) => ({
  // Sign in with email and password
  signIn: async (email: string, password: string) => {
    return await supabase.auth.signInWithPassword({ email, password });
  },

  // Sign up with email and password
  signUp: async (email: string, password: string) => {
    return await supabase.auth.signUp({ email, password });
  },

  // Sign out the current user
  signOut: async () => {
    return await supabase.auth.signOut();
  },

  // Get the current user
  getCurrentUser: async () => {
    const { data } = await supabase.auth.getUser();
    return data.user;
  },

  // Get the current session
  getSession: async () => {
    const { data } = await supabase.auth.getSession();
    return data.session;
  },

  // Listen for auth state changes
  onAuthStateChange: (callback: (event: string, session: any) => void) => {
    return supabase.auth.onAuthStateChange(callback);
  }
});
