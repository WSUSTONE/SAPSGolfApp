import { SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeSupabaseForMobile, getSupabaseClient, isSupabaseInitialized } from '@saps-golf/shared';

// Mobile-specific Supabase client using the shared factory
// This ensures consistent configuration across web and mobile platforms

let supabaseClientInstance: SupabaseClient | null = null;

// Initialize Supabase client with mobile-specific configuration
function initializeSupabase(): SupabaseClient {
  if (!supabaseClientInstance) {
    console.log('Initializing Supabase client for mobile platform');
    
    // Use the shared factory with AsyncStorage for mobile
    supabaseClientInstance = initializeSupabaseForMobile(AsyncStorage);
    
    console.log('Supabase client initialized successfully');
  }
  return supabaseClientInstance;
}

// Get the initialized Supabase client
export function getSupabaseClientInstance(): SupabaseClient {
  if (!supabaseClientInstance) {
    return initializeSupabase();
  }
  return supabaseClientInstance;
}

// Export the client instance for backward compatibility
export const supabaseClient = initializeSupabase();

export default supabaseClient;
