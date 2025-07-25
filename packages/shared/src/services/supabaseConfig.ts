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
  let url: string | undefined;
  let anonKey: string | undefined;

  if (platform === 'web') {
    // Web environment variables (Vite)
    // For web, we'll rely on the consuming app to pass the correct values
    // or use process.env as fallback
    url = process.env.VITE_SUPABASE_URL;
    anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  } else if (platform === 'mobile') {
    // Mobile environment variables (Expo)
    // Try multiple ways to access Expo env vars
    if (typeof process !== 'undefined' && process.env) {
      url = process.env.EXPO_PUBLIC_SUPABASE_URL;
      anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    }
    
    // Fallback: Try accessing via Expo Constants (if available)
    try {
      // @ts-ignore - Expo Constants may not be available in all environments
      const Constants = require('expo-constants').default;
      if (Constants?.expoConfig?.extra) {
        url = url || Constants.expoConfig.extra.EXPO_PUBLIC_SUPABASE_URL;
        anonKey = anonKey || Constants.expoConfig.extra.EXPO_PUBLIC_SUPABASE_ANON_KEY;
      }
    } catch (error) {
      // Expo Constants not available, continue with process.env values
    }
  }

  // Fallback to hardcoded values if environment variables are not available
  // This ensures the app works even if env vars are not properly configured
  if (!url || !anonKey) {
    console.warn(`Supabase environment variables not found for ${platform}, using fallback values`);
    url = url || 'https://sqqpnlotyyootgdjzqkz.supabase.co';
    anonKey = anonKey || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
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
