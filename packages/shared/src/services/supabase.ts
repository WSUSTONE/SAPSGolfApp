import { createClient, SupabaseClient, User, Session } from '@supabase/supabase-js';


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

interface Player {
  id: string;
  name: string;
  email: string;
  phone?: string;
  index?: number;
  date_of_birth?: string;
  is_active: boolean;
  years_active?: number;
  created_at: string;
  updated_at: string;
}

interface PlayerWithTeam extends Player {
  team_id: string;
  team_name: string;
}

interface PlayerStats {
  player_id: string;
  games_played: number;
  wins: number;
  losses: number;
  draws: number;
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
export const createAuthHelpers = (supabase: SupabaseClient) => {
  return {
    // Sign in with email and password
    signIn: async (email: string, password: string): Promise<AuthResponse> => {
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password
        });

        return { user: data.user, session: data.session, error };
      } catch (error) {
        console.error('Sign in error:', error);
        return { user: null, session: null, error: error as Error };
      }
    },

    // Sign up new user
    signUp: async (email: string, password: string, userData: Partial<Player>): Promise<AuthResponse> => {
      try {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              ...userData
            }
          }
        });

        return { user: data.user, session: data.session, error };
      } catch (error) {
        console.error('Sign up error:', error);
        return { user: null, session: null, error: error as Error };
      }
    },

    // Sign out
    signOut: async (): Promise<{ error: Error | null }> => {
      try {
        const { error } = await supabase.auth.signOut();
        return { error };
      } catch (error) {
        console.error('Sign out error:', error);
        return { error: error as Error };
      }
    },

    
    // Reset password
    resetPassword: async (email: string): Promise<{ error: Error | null }> => {
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email);
        return { error };
      } catch (error) {
        console.error('Reset password error:', error);
        return { error: error as Error };
      }
    },

    // Update password
    updatePassword: async (newPassword: string): Promise<{ error: Error | null }> => {
      try {
        const { error } = await supabase.auth.updateUser({ password: newPassword });
        return { error };
      } catch (error) {
        console.error('Update password error:', error);
        return { error: error as Error };
      }
    },

    // Get current session
    getSession: async (): Promise<{ session: Session | null; error: Error | null }> => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        return { session, error };
      } catch (error) {
        console.error('Get session error:', error);
        return { session: null, error: error as Error };
      }
    },

    // Get or create player for authenticated user
    getOrCreatePlayer: async (authUser: User): Promise<{ player: Player | null; error: Error | null }> => {
      try {
        // First try to find existing player by email
        const { data: existingPlayer, error: findError } = await supabase
          .from('players')
          .select('*')
          .eq('email', authUser.email)
          .maybeSingle<Player>();

        if (findError) {
          console.error('Error finding player:', findError);
          return { player: null, error: findError };
        }

        if (existingPlayer) {
          return { player: existingPlayer, error: null };
        }

        // Create new player if not found
        const newPlayerData: Player = {
          id: authUser.id,
          name: authUser.email?.split('@')[0] || 'New Player',
          email: authUser.email || '',
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          // Default values for optional fields
          phone: '',
          index: 0,
          years_active: 0
        };

        const { data: createdPlayer, error: createError } = await supabase
          .from('players')
          .insert(newPlayerData)
          .select()
          .single<Player>();

        if (createError) {
          console.error('Error creating player:', createError);
          return { player: null, error: createError };
        }

        return { player: createdPlayer, error: null };
      } catch (error) {
        console.error('Error in getOrCreatePlayer:', error);
        return { player: null, error: error as Error };
      }
    },

    // Get current user with player data
    getCurrentUser: async (): Promise<{ user: Player | null; error: Error | null }> => {
      try {
        const { data: { user: authUser }, error: authError } = await supabase.auth.getUser();
        
        if (authError || !authUser) {
          return { user: null, error: authError || new Error('No authenticated user') };
        }

        // Get or create player
        const { player, error: playerError } = await createAuthHelpers(supabase).getOrCreatePlayer(authUser);
        
        if (playerError || !player) {
          return { user: null, error: playerError || new Error('Failed to get/create player') };
        }

        return { 
          user: player,
          error: null 
        };
      } catch (error) {
        console.error('Error getting current user:', error);
        return { user: null, error: error as Error };
      }
    },

    // Subscribe to auth state changes
    onAuthStateChange: (callback: (event: string, session: Session | null) => void) => {
      return supabase.auth.onAuthStateChange(callback);
    }
  };
};
