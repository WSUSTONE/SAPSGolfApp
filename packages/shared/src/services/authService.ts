import { SupabaseClient, Session, User, AuthChangeEvent } from '@supabase/supabase-js';
import { Player } from '../types/player';

export interface AuthResult {
  data: {
    user: User | null;
    session: Session | null;
  } | null;
  error: Error | null;
}

export interface AuthSubscription {
  data: {
    subscription: {
      unsubscribe: () => void;
    };
  };
}

export interface AuthService {
  signIn(email: string, password: string): Promise<AuthResult>;
  signInWithPassword(email: string, password: string): Promise<AuthResult>;
  signUp(email: string, password: string, playerData: Partial<Player>): Promise<AuthResult>;
  resetPassword(email: string): Promise<{ error: Error | null }>;
  updatePassword(newPassword: string): Promise<{ error: Error | null }>;
  signOut(): Promise<{ error: Error | null }>;
  getCurrentUser(): Promise<{ user: User | null; error: Error | null }>;
  getSession(): Promise<{ session: Session | null; error: Error | null }>;
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): AuthSubscription;
  isAdmin(email: string): Promise<boolean>;
}

export function createAuthService(supabase: SupabaseClient): AuthService {
  return {
    // Standard signIn method - ensures email is trimmed and properly formatted
    async signIn(email: string, password: string) {
      try {
        // Ensure email is trimmed to prevent whitespace issues
        const trimmedEmail = email.trim();
        
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        
        console.log('Auth response received:', data ? 'success' : 'failed');
        
        return { 
          data: data ? { user: data.user, session: data.session } : null, 
          error: error ? new Error(error.message) : null 
        };
      } catch (error) {
        console.error('Auth error caught:', error);
        return { data: null, error: error as Error };
      }
    },
    
    // Direct method that uses the underlying supabase auth with explicit params
    async signInWithPassword(email: string, password: string) {
      try {
        const trimmedEmail = email.trim();
        
        console.log('Attempting signInWithPassword for:', trimmedEmail);
        
        // Use the direct method to ensure no parameter translation issues
        const response = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password: password
        });
        
        const { data, error } = response;
        
        if (error) {
          console.error('Auth error from Supabase:', JSON.stringify(error));
        }
        
        return { 
          data: data ? { user: data.user, session: data.session } : null, 
          error: error ? new Error(error.message) : null 
        };
      } catch (error) {
        console.error('Exception during signInWithPassword:', error);
        return { data: null, error: error as Error };
      }
    },

    async signUp(email: string, password: string, playerData: Partial<Player>) {
      try {
        // First create the auth user
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              ...playerData,
            },
          },
        });

        if (error) {
          return { data: null, error: new Error(error.message) };
        }

        // Then create the player record in the database
        if (data.user) {
          const { error: playerError } = await supabase
            .from('players')
            .insert([
              {
                id: data.user.id,
                email: email.toLowerCase().trim(),
                name: playerData.name || email.split('@')[0],
                ...playerData,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
              },
            ]);

          if (playerError) {
            // If player creation fails, delete the auth user
            await supabase.auth.admin.deleteUser(data.user.id);
            return { data: null, error: new Error(playerError.message) };
          }
        }

        return { 
          data: data ? { user: data.user, session: data.session } : null, 
          error: null 
        };
      } catch (error) {
        return { data: null, error: error as Error };
      }
    },

    async signOut() {
      try {
        const { error } = await supabase.auth.signOut();
        return { error: error ? new Error(error.message) : null };
      } catch (error) {
        return { error: error as Error };
      }
    },

    async getCurrentUser() {
      try {
        const { data: { user }, error } = await supabase.auth.getUser();
        return { user, error: error ? new Error(error.message) : null };
      } catch (error) {
        return { user: null, error: error as Error };
      }
    },

    async getSession() {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        return { session, error: error ? new Error(error.message) : null };
      } catch (error) {
        return { session: null, error: error as Error };
      }
    },

    onAuthStateChange(callback) {
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        callback(event, session);
      });
      
      return {
        data: {
          subscription: data.subscription
        }
      };
    },

    async isAdmin(email: string): Promise<boolean> {
      if (!email) return false;
      
      try {
        // First try with the standard query
        const { data, error: queryError } = await supabase
          .from('admins')
          .select('*')
          .eq('email', email.toLowerCase().trim())
          .maybeSingle();
          
        if (queryError) throw queryError;
        if (data) return true;
        
        // Fallback to RPC if no admin found
        const { data: isAdmin, error: rpcError } = await supabase.rpc('is_player_admin', {
          player_email: email
        });
        
        if (rpcError) throw rpcError;
        return !!isAdmin;
      } catch (error) {
        console.error('Error checking admin status:', error);
        return false;
      }
    },
    
    async resetPassword(email: string) {
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        return { error: error ? new Error(error.message) : null };
      } catch (error) {
        return { error: error instanceof Error ? error : new Error('Failed to send password reset email') };
      }
    },
    
    async updatePassword(newPassword: string) {
      try {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });
        return { error: error ? new Error(error.message) : null };
      } catch (error) {
        return { error: error instanceof Error ? error : new Error('Failed to update password') };
      }
    },
  };
};
