import { SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeSupabaseForMobile, getSupabaseClient, isSupabaseInitialized } from '@saps-golf/shared';

// Mobile-specific Supabase client using the shared factory
// This ensures consistent configuration across web and mobile platforms

let supabaseClientInstance: SupabaseClient | null = null;

// Initialize Supabase client with mobile-specific configuration
function initializeSupabase(): SupabaseClient {
  if (!supabaseClientInstance) {
    console.log('🚀 [MOBILE DEBUG] Starting Supabase client initialization for mobile platform');
    
    try {
      // Debug: Check AsyncStorage availability
      console.log('🔍 [MOBILE DEBUG] AsyncStorage available:', !!AsyncStorage);
      console.log('🔍 [MOBILE DEBUG] AsyncStorage methods:', Object.keys(AsyncStorage));
      
      // Debug: Check shared factory availability
      console.log('🔍 [MOBILE DEBUG] initializeSupabaseForMobile available:', typeof initializeSupabaseForMobile === 'function');
      
      // Use the shared factory with AsyncStorage for mobile
      console.log('🔄 [MOBILE DEBUG] Calling initializeSupabaseForMobile...');
      supabaseClientInstance = initializeSupabaseForMobile(AsyncStorage);
      
      // Debug: Verify client was created
      console.log('🔍 [MOBILE DEBUG] Supabase client created:', !!supabaseClientInstance);
      console.log('🔍 [MOBILE DEBUG] Client auth available:', !!supabaseClientInstance?.auth);
      console.log('🔍 [MOBILE DEBUG] Client from available:', !!supabaseClientInstance?.from);
      
      console.log('✅ [MOBILE DEBUG] Supabase client initialized successfully');
    } catch (error) {
      console.error('❌ [MOBILE DEBUG] Error initializing Supabase client:', error instanceof Error ? error.message : String(error));
      console.error('❌ [MOBILE DEBUG] Error stack:', error instanceof Error ? error.stack : 'No stack available');
      throw error;
    }
  } else {
    console.log('♻️ [MOBILE DEBUG] Returning existing Supabase client instance');
  }
  return supabaseClientInstance;
}

// Get the initialized Supabase client
export function getSupabaseClientInstance(): SupabaseClient {
  console.log('🔍 [MOBILE DEBUG] getSupabaseClientInstance called, existing instance:', !!supabaseClientInstance);
  
  if (!supabaseClientInstance) {
    console.log('🔄 [MOBILE DEBUG] No existing instance, initializing...');
    return initializeSupabase();
  }
  
  console.log('♻️ [MOBILE DEBUG] Returning existing instance');
  return supabaseClientInstance;
}

// Export the client instance for backward compatibility
console.log('📦 [MOBILE DEBUG] Creating default supabaseClient export...');
export const supabaseClient = initializeSupabase();
console.log('📦 [MOBILE DEBUG] Default supabaseClient export created:', !!supabaseClient);

export default supabaseClient;
