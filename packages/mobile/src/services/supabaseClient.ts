import { createClient, SupabaseClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Using the same Supabase configuration as the web app
const supabaseUrl = 'https://sqqpnlotyyootgdjzqkz.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

// Custom storage for React Native - must implement all methods
const customStorage = {
  async getItem(key: string): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(key);
    } catch (error) {
      console.error('Error getting item from AsyncStorage:', error);
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      await AsyncStorage.setItem(key, value);
    } catch (error) {
      console.error('Error setting item in AsyncStorage:', error);
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(key);
    } catch (error) {
      console.error('Error removing item from AsyncStorage:', error);
    }
  }
};

let supabaseClientInstance: SupabaseClient | null = null;

// Create Supabase client with mobile-specific settings
function initializeSupabase(): SupabaseClient {
  try {
    if (!supabaseClientInstance) {
      console.log('Initializing Supabase client with URL:', supabaseUrl);
      supabaseClientInstance = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          storage: customStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false
        }
      });
      console.log('Supabase client initialized successfully');
    }
    return supabaseClientInstance;
  } catch (error) {
    console.error('Error initializing Supabase client:', error);
    throw error;
  }
}

export const supabaseClient = initializeSupabase();

export default supabaseClient;
