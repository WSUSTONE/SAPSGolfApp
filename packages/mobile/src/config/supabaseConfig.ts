import Constants from 'expo-constants';

// Extract Supabase configuration from app.config.js extra section
const extra = Constants.expoConfig?.extra;

// Get Supabase URL and anon key
export const SUPABASE_URL = extra?.supabaseUrl as string;
export const SUPABASE_ANON_KEY = extra?.supabaseKey as string;

// Validate config
if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn(
    'Missing Supabase configuration. Make sure your .env file includes SUPABASE_URL and SUPABASE_ANON_KEY'
  );
}

// Export config object for easy access
export const supabaseConfig = {
  supabaseUrl: SUPABASE_URL,
  supabaseAnonKey: SUPABASE_ANON_KEY
};

export default supabaseConfig;
