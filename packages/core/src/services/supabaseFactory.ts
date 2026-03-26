import { SupabaseClient } from '@supabase/supabase-js';
import { createSupabaseClient, SupabaseConfig } from './supabase';
import { createPlatformSupabaseConfig, detectPlatform, PlatformConfig } from './supabaseConfig';

/**
 * Shared Supabase client factory that works across web and mobile platforms
 * This ensures consistent Supabase configuration and prevents duplicate client instances
 */

let sharedSupabaseClient: SupabaseClient | null = null;

/**
 * Initialize Supabase client for the current platform
 * This should be called once at app startup
 */
export function initializeSupabase(platformConfig?: PlatformConfig): SupabaseClient {
  if (sharedSupabaseClient) {
    return sharedSupabaseClient;
  }

  const platform = platformConfig?.platform || detectPlatform();
  console.log(`Initializing Supabase client for platform: ${platform}`);

  const config = createPlatformSupabaseConfig(platformConfig || { platform });
  sharedSupabaseClient = createSupabaseClient(config);

  console.log(`Supabase client initialized successfully for ${platform}`);
  return sharedSupabaseClient;
}

/**
 * Get the shared Supabase client instance
 * Throws an error if not initialized
 */
export function getSupabaseClient(): SupabaseClient {
  if (!sharedSupabaseClient) {
    throw new Error('Supabase client not initialized. Call initializeSupabase() first.');
  }
  return sharedSupabaseClient;
}

/**
 * Check if Supabase client is initialized
 */
export function isSupabaseInitialized(): boolean {
  return sharedSupabaseClient !== null;
}

/**
 * Reset the Supabase client (useful for testing)
 */
export function resetSupabaseClient(): void {
  sharedSupabaseClient = null;
}

/**
 * Initialize Supabase with web-specific configuration
 * Uses localStorage for session persistence
 */
export function initializeSupabaseForWeb(): SupabaseClient {
  const webStorageAdapter = {
    getItem: (key: string) => Promise.resolve(localStorage.getItem(key)),
    setItem: (key: string, value: string) => Promise.resolve(localStorage.setItem(key, value)),
    removeItem: (key: string) => Promise.resolve(localStorage.removeItem(key))
  };

  return initializeSupabase({
    platform: 'web',
    storageAdapter: webStorageAdapter
  });
}

/**
 * Initialize Supabase with mobile-specific configuration
 * Uses AsyncStorage for session persistence
 */
export function initializeSupabaseForMobile(asyncStorage: any): SupabaseClient {
  const mobileStorageAdapter = {
    getItem: (key: string) => asyncStorage.getItem(key),
    setItem: (key: string, value: string) => asyncStorage.setItem(key, value),
    removeItem: (key: string) => asyncStorage.removeItem(key)
  };

  return initializeSupabase({
    platform: 'mobile',
    storageAdapter: mobileStorageAdapter
  });
}
