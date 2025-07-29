/**
 * @deprecated This file is kept for backward compatibility.
 * Please import from './authService' instead.
 */

// Re-export everything from the new platform-specific implementation
export * from './authService';

import { createClient, Session, User } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-url-polyfill/auto';
import * as Random from 'expo-random';

// Crypto polyfill for React Native/Supabase
if (!globalThis.crypto) {
  globalThis.crypto = {} as any;
}
if (!globalThis.crypto.getRandomValues) {
  globalThis.crypto.getRandomValues = function getRandomValues<T extends ArrayBufferView | null>(array: T): T {
    if (array === null) return array;
    const byteLength = (array as any).byteLength || 0;
    const randomBytes = Random.getRandomBytes(byteLength);
    const typedArray = array as unknown as Uint8Array;
    for (let i = 0; i < byteLength; i++) {
      typedArray[i] = randomBytes[i];
    }
    return array;
  };
}

// You may want to move these to env variables
const supabaseUrl = 'https://sqqpnlotyyootgdjzqkz.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false
  }
});

export async function signInWithEmailAndPassword(email: string, password: string): Promise<{ user: User | null; session: Session | null; error: Error | null }> {
  try {
    // Test DB connectivity
    const { error: testError } = await supabase.from('players').select('count').limit(1);
    if (testError) {
      return { user: null, session: null, error: new Error('Cannot connect to database: ' + testError.message) };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      return { user: null, session: null, error };
    }
    // Get the user and session
    const user = data.user ?? null;
    const session = data.session ?? null;
    return { user, session, error: null };
  } catch (err: any) {
    return { user: null, session: null, error: err };
  }
}
