import { SupabaseConfig } from './supabase';

/**
 * Cross-platform Supabase configuration utility
 * Handles environment variables for both web (VITE_*) and mobile (EXPO_PUBLIC_*)
 */

export interface PlatformConfig {
  platform: 'web' | 'mobile';
  storageAdapter?: any; // Platform-specific storage adapter
}

/**
 * Get Supabase environment variables based on platform
 * Web uses VITE_* prefix, Mobile uses EXPO_PUBLIC_* prefix
 */
export function getSupabaseEnvVars(platform: 'web' | 'mobile'): { url: string; anonKey: string } {
  console.log(`🔍 [DEBUG] Getting Supabase env vars for platform: ${platform}`);
  console.log(`🔍 [DEBUG] process.env available:`, typeof process !== 'undefined' && !!process.env);
  
  let url: string | undefined;
  let anonKey: string | undefined;

  if (platform === 'web') {
    // Web environment variables (Vite)
    // For web, we'll rely on the consuming app to pass the correct values
    // or use process.env as fallback
    url = process.env.VITE_SUPABASE_URL;
    anonKey = process.env.VITE_SUPABASE_ANON_KEY;
    console.log(`🔍 [DEBUG] Web env vars - URL: ${url ? '✅ Found' : '❌ Missing'}, AnonKey: ${anonKey ? '✅ Found' : '❌ Missing'}`);
  } else if (platform === 'mobile') {
    // Mobile environment variables (Expo) - Simplified approach
    // Only use process.env to avoid property descriptor conflicts
    if (typeof process !== 'undefined' && process.env) {
      url = process.env.EXPO_PUBLIC_SUPABASE_URL;
      anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
      console.log(`🔍 [DEBUG] Mobile process.env - URL: ${url ? '✅ Found' : '❌ Missing'}, AnonKey: ${anonKey ? '✅ Found' : '❌ Missing'}`);
      
      // Debug: Log all EXPO_PUBLIC_* environment variables
      const expoEnvVars = Object.keys(process.env).filter(key => key.startsWith('EXPO_PUBLIC_'));
      console.log(`🔍 [DEBUG] All EXPO_PUBLIC_* vars:`, expoEnvVars);
    } else {
      console.warn(`⚠️ [DEBUG] process.env not available in mobile environment`);
    }
    
    // Skip Expo Constants access to avoid property descriptor conflicts
    console.log(`🔍 [DEBUG] Skipping Expo Constants to avoid conflicts`);
  }

  // Final validation and fallback
  console.log(`🔍 [DEBUG] Final values before fallback - URL: ${url ? '✅ Found' : '❌ Missing'}, AnonKey: ${anonKey ? '✅ Found' : '❌ Missing'}`);
  
  // Fallback to hardcoded values if environment variables are not available
  // This ensures the app works even if env vars are not properly configured
  if (!url || !anonKey) {
    console.warn(`⚠️ Supabase environment variables not found for ${platform}, using fallback values`);
    console.warn(`⚠️ Missing: URL=${!url ? 'YES' : 'NO'}, AnonKey=${!anonKey ? 'YES' : 'NO'}`);
    
    const fallbackUrl = 'https://sqqpnlotyyootgdjzqkz.supabase.co';
    const fallbackAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
    
    url = url || fallbackUrl;
    anonKey = anonKey || fallbackAnonKey;
    
    console.log(`✅ [DEBUG] Using fallback values - URL: ${url === fallbackUrl ? 'FALLBACK' : 'ENV'}, AnonKey: ${anonKey === fallbackAnonKey ? 'FALLBACK' : 'ENV'}`);
  } else {
    console.log(`✅ [DEBUG] Using environment variables - both URL and AnonKey found`);
  }

  return { url, anonKey };
}

/**
 * Create a cross-platform Supabase configuration
 * This function handles the differences between web and mobile environments
 */
export function createPlatformSupabaseConfig(platformConfig: PlatformConfig): SupabaseConfig {
  const { platform, storageAdapter } = platformConfig;
  const { url, anonKey } = getSupabaseEnvVars(platform);

  return {
    supabaseUrl: url,
    supabaseAnonKey: anonKey,
    storageAdapter
  };
}

/**
 * Detect the current platform based on environment
 */
export function detectPlatform(): 'web' | 'mobile' {
  // Check for React Native environment
  if (typeof navigator !== 'undefined' && navigator.product === 'ReactNative') {
    return 'mobile';
  }
  
  // Check for Expo environment
  if (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_SUPABASE_URL) {
    return 'mobile';
  }
  
  // Check for Vite environment variables
  if (process.env.VITE_SUPABASE_URL) {
    return 'web';
  }
  
  // Default to web
  return 'web';
}

/**
 * Auto-configure Supabase for the current platform
 * This is a convenience function that detects the platform and creates the appropriate config
 */
export function createAutoSupabaseConfig(storageAdapter?: any): SupabaseConfig {
  const platform = detectPlatform();
  return createPlatformSupabaseConfig({ platform, storageAdapter });
}
