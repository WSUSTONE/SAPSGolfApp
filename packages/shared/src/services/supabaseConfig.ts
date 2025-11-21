import { SupabaseConfig } from './supabase';
import { getSharedLogger } from './logging';
import type { DebugDomain } from '../types/debug';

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
const coreLoggerDomain: DebugDomain = 'core';
const logger = getSharedLogger(coreLoggerDomain, 'SupabaseConfig');

export function getSupabaseEnvVars(platform: 'web' | 'mobile'): { url: string; anonKey: string } {
  logger('Getting Supabase env vars for platform', platform);
  logger('process.env available', typeof process !== 'undefined' && !!process.env);
  
  let url: string | undefined;
  let anonKey: string | undefined;

  if (platform === 'web') {
    // Web environment variables (Vite)
    // For web, we'll rely on the consuming app to pass the correct values
    // or use process.env as fallback
    url = process.env.VITE_SUPABASE_URL;
    anonKey = process.env.VITE_SUPABASE_ANON_KEY;
    logger('Web env vars inspection', {
      urlFound: !!url,
      anonKeyFound: !!anonKey,
    });
  } else if (platform === 'mobile') {
    // Mobile environment variables (Expo) - Simplified approach
    // Only use process.env to avoid property descriptor conflicts
    if (typeof process !== 'undefined' && process.env) {
      url = process.env.EXPO_PUBLIC_SUPABASE_URL;
      anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
      logger('Mobile env vars inspection', {
        urlFound: !!url,
        anonKeyFound: !!anonKey,
      });
      
      // Debug: Log all EXPO_PUBLIC_* environment variables
      const expoEnvVars = Object.keys(process.env).filter(key => key.startsWith('EXPO_PUBLIC_'));
      logger('EXPO_PUBLIC_* vars', expoEnvVars);
    } else {
      logger('process.env not available in mobile environment');
    }
    
    // Skip Expo Constants access to avoid property descriptor conflicts
    logger('Skipping Expo Constants to avoid conflicts');
  }

  // Final validation and fallback
  logger('Final values before fallback', { urlFound: !!url, anonKeyFound: !!anonKey });
  
  // Fallback to hardcoded values if environment variables are not available
  // This ensures the app works even if env vars are not properly configured
  if (!url || !anonKey) {
    logger('Supabase env vars missing, using fallbacks', {
      platform,
      urlMissing: !url,
      anonKeyMissing: !anonKey,
    });
    
    const fallbackUrl = 'https://sqqpnlotyyootgdjzqkz.supabase.co';
    const fallbackAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';
    
    url = url || fallbackUrl;
    anonKey = anonKey || fallbackAnonKey;
    
    logger('Using fallback values', {
      urlSource: url === fallbackUrl ? 'fallback' : 'env',
      anonKeySource: anonKey === fallbackAnonKey ? 'fallback' : 'env',
    });
  } else {
    logger('Using environment variables - both URL and anon key found');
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
