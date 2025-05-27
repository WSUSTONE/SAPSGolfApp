import { createClient, SupabaseClient, User, Session } from '@supabase/supabase-js';
import { Player, PlayerWithTeam, PlayerStats } from '../types/player';
import { PlayerInfo } from './dashboardService';

// This file defines a platform-agnostic Supabase client factory
// The actual implementation will be slightly different for web vs. mobile

export type StorageAdapter = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

export interface SupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  storageAdapter?: StorageAdapter;
}

export interface AuthResponse {
  user: User | null;
  session: Session | null;
  error?: Error | null;
}

/**
 * PlayerProfile represents a player's profile in the system
 * This directly maps to the players table in Supabase
 */
export type PlayerProfile = Player;

// Create a Supabase client with common configuration
export function createSupabaseClient(config: SupabaseConfig): SupabaseClient {
  const { supabaseUrl, supabaseAnonKey, storageAdapter } = config;
  
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: storageAdapter,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
    global: {
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-Client-Info': 'saps-golf-app/1.0',
      }
    }
  });
}

// Auth helper functions - these will be re-exported by platform-specific implementations
export const authHelpers = (supabase: SupabaseClient) => ({
  // Sign in with email and password
  signIn: async (email: string, password: string): Promise<AuthResponse> => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ 
        email, 
        password 
      });
      
      if (error) throw error;
      return { user: data.user, session: data.session };
    } catch (error) {
      console.error('Sign in error:', error);
      return { 
        user: null, 
        session: null, 
        error: error as Error 
      };
    }
  },

  // Sign up with email and password
  signUp: async (email: string, password: string, userData: Partial<Player>): Promise<AuthResponse> => {
    try {
      // Create auth user
      const { data, error } = await supabase.auth.signUp({ 
        email, 
        password,
        options: {
          data: {
            full_name: userData.name,
            phone: userData.phone
          }
        }
      });

      if (error) throw error;
      
      // Create user profile in the database
      if (data.user) {
        const { error: profileError } = await supabase
          .from('players')
          .upsert({
            id: data.user.id,
            email,
            name: userData.name || '',
            phone: userData.phone || '',
            index: userData.index || 0,
            date_of_birth: userData.date_of_birth || new Date().toISOString(),
            years_active: userData.years_active || 0,
            is_active: true
          });

        if (profileError) throw profileError;
      }

      return { user: data.user, session: data.session };
    } catch (error) {
      console.error('Sign up error:', error);
      return { 
        user: null, 
        session: null, 
        error: error as Error 
      };
    }
  },

  // Sign out the current user
  signOut: async (): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.signOut();
      return { error: error || null };
    } catch (error) {
      console.error('Sign out error:', error);
      return { error: error as Error };
    }
  },

  // Get the current user with profile
  getCurrentUser: async (): Promise<{ user: PlayerProfile | null; error: Error | null }> => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        return { user: null, error: authError || new Error('No authenticated user') };
      }
      
      // Fetch user profile
      const { data: profile, error: profileError } = await supabase
        .from('players')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileError) {
        console.error('Error fetching user profile:', profileError);
        return { user: null, error: profileError };
      }

      // Create a complete PlayerInfo with all required fields
      const playerInfo: PlayerInfo = {
        id: profile.id,
        name: profile.name || '',
        email: user.email || '',
        phone: profile.phone || '',
        index: profile.index || 0,
        date_of_birth: profile.date_of_birth || new Date().toISOString(),
        years_active: profile.years_active || 0,
        is_active: profile.is_active !== undefined ? profile.is_active : true,
        created_at: profile.created_at || new Date().toISOString(),
        updated_at: profile.updated_at || new Date().toISOString()
      };

      return { 
        user: playerInfo,
        error: null 
      };
    } catch (error) {
      console.error('Error getting current user:', error);
      return { user: null, error: error as Error };
    }
  },

  // Update user profile
  updateProfile: async (userId: string, updates: Partial<PlayerProfile>): Promise<{ data: PlayerProfile | null; error: Error | null }> => {
    try {
      // Add updated_at timestamp
      const updatesWithTimestamp = {
        ...updates,
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('players')
        .update(updatesWithTimestamp)
        .eq('id', userId)
        .select()
        .single();

      if (error) throw error;
      
      return { data, error: null };
    } catch (error) {
      console.error('Error updating profile:', error);
      return { data: null, error: error as Error };
    }
  },

  // Get the current session
  getSession: async (): Promise<{ session: Session | null; error: Error | null }> => {
    try {
      const { data, error } = await supabase.auth.getSession();
      return { session: data.session, error };
    } catch (error) {
      console.error('Error getting session:', error);
      return { session: null, error: error as Error };
    }
  },

  // Listen for auth state changes
  onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
    return supabase.auth.onAuthStateChange(callback);
  },

  // Password reset
  resetPassword: async (email: string): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      return { error };
    } catch (error) {
      console.error('Password reset error:', error);
      return { error: error as Error };
    }
  },

  // Update password
  updatePassword: async (newPassword: string): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });
      return { error };
    } catch (error) {
      console.error('Update password error:', error);
      return { error: error as Error };
    }
  }
});
