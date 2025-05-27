import { createSupabaseClient } from '@saps-golf/shared/services/supabase';

// Add type declaration for import.meta.env
declare global {
  interface ImportMeta {
    env: Record<string, string>;
  }
}

// Get Supabase configuration from environment
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase URL or anon key. Make sure to set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env.local file.');
}

// Create the Supabase client using the shared implementation
export const supabase = createSupabaseClient({
  supabaseUrl,
  supabaseAnonKey,
  // Use browser's localStorage for web
});
