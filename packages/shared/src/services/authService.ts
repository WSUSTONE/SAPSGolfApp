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
  resetPassword(email: string, redirectTo?: string): Promise<{ error: Error | null }>;
  updatePassword(newPassword: string): Promise<{ error: Error | null }>;
  signOut(): Promise<{ error: Error | null }>;
  getCurrentUser(): Promise<{ user: User | null; error: Error | null }>;
  getSession(): Promise<{ session: Session | null; error: Error | null }>;
  onAuthStateChange(callback: (event: AuthChangeEvent, session: Session | null) => void): AuthSubscription;
  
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
      const normalizedEmail = email.trim().toLowerCase();
      const timestamp = new Date().toISOString();

      const sanitizePlayerField = <T,>(value: T | undefined, fallback: T): T =>
        typeof value === 'undefined' ? fallback : value;

      const cleanupAuthUser = async (authUserId: string) => {
        try {
          await supabase.auth.admin.deleteUser(authUserId);
        } catch (cleanupError) {
          console.error('Failed to cleanup auth user after signup failure', cleanupError);
        }
      };

      try {
        // First create the auth user
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            data: {
              ...playerData,
            },
          },
        });

        if (error || !data.user) {
          return { data: null, error: new Error(error?.message ?? 'Failed to create auth user') };
        }

        const authUserId = data.user.id;

        // Check if a player with this email already exists
        const { data: existingPlayer, error: existingPlayerError } = await supabase
          .from('players')
          .select('*')
          .eq('email', normalizedEmail)
          .maybeSingle();

        if (existingPlayerError && existingPlayerError.code !== 'PGRST116') {
          await cleanupAuthUser(authUserId);
          return { data: null, error: new Error(existingPlayerError.message) };
        }

        if (existingPlayer) {
          // Ensure player info stays up to date when the user provides details
          const updatePayload: Record<string, unknown> = { updated_at: timestamp };

          if (playerData.name) updatePayload.name = playerData.name.trim();
          if (playerData.phone !== undefined) updatePayload.phone = playerData.phone;
          if (playerData.index !== undefined) updatePayload.index = playerData.index;
          if (playerData.date_of_birth !== undefined) updatePayload.date_of_birth = playerData.date_of_birth;
          if (playerData.years_active !== undefined) updatePayload.years_active = playerData.years_active;
          if (playerData.is_active !== undefined) updatePayload.is_active = playerData.is_active;

          if (Object.keys(updatePayload).length > 1) {
            const { error: updateError } = await supabase
              .from('players')
              .update(updatePayload)
              .eq('id', existingPlayer.id);

            if (updateError) {
              await cleanupAuthUser(authUserId);
              return { data: null, error: new Error(updateError.message) };
            }
          }

          // Check if a mapping already exists for this player
          const { data: existingMapping, error: mappingLookupError } = await supabase
            .from('player_auth_mappings')
            .select('*')
            .eq('player_id', existingPlayer.id)
            .maybeSingle();

          if (mappingLookupError && mappingLookupError.code !== 'PGRST116') {
            await cleanupAuthUser(authUserId);
            return { data: null, error: new Error(mappingLookupError.message) };
          }

          if (existingMapping && existingMapping.auth_user_id !== authUserId) {
            await cleanupAuthUser(authUserId);
            return {
              data: null,
              error: new Error('This player is already linked to another account. Please contact an administrator.'),
            };
          }

          if (!existingMapping) {
            const { error: linkError } = await supabase.rpc('link_player_to_auth' as any, {
              p_player_id: existingPlayer.id,
              p_auth_user_id: authUserId,
              p_email: normalizedEmail,
              p_notes: 'Self-service signup',
            });

            if (linkError) {
              await cleanupAuthUser(authUserId);
              return { data: null, error: new Error(linkError.message) };
            }
          }
        } else {
          // Create a brand new player record
          const newPlayer = {
            id: authUserId,
            email: normalizedEmail,
            name: (playerData.name ?? normalizedEmail.split('@')[0]).trim(),
            phone: sanitizePlayerField(playerData.phone, ''),
            index: sanitizePlayerField(playerData.index, 0),
            date_of_birth: sanitizePlayerField(playerData.date_of_birth, null),
            years_active: sanitizePlayerField(playerData.years_active, 0),
            is_active: sanitizePlayerField(playerData.is_active, true),
            created_at: timestamp,
            updated_at: timestamp,
          };

          const { error: playerError } = await supabase
            .from('players')
            .insert([newPlayer]);

          if (playerError) {
            await cleanupAuthUser(authUserId);
            return { data: null, error: new Error(playerError.message) };
          }

          const { error: linkError } = await supabase.rpc('link_player_to_auth' as any, {
            p_player_id: authUserId,
            p_auth_user_id: authUserId,
            p_email: normalizedEmail,
            p_notes: 'Self-service signup',
          });

          if (linkError) {
            await cleanupAuthUser(authUserId);
            return { data: null, error: new Error(linkError.message) };
          }
        }

        return {
          data: data ? { user: data.user, session: data.session } : null,
          error: null,
        };
      } catch (error) {
        return { data: null, error: error as Error };
      }
    },

    async signOut(options?: { global?: boolean }) {
      try {
        const scope = options?.global ? 'global' : 'local';
        const { error } = await supabase.auth.signOut({ scope } as any);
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

    async resetPassword(email: string, redirectTo?: string) {
      try {
        const options = redirectTo ? { redirectTo } : {};
        const { error } = await supabase.auth.resetPasswordForEmail(email, options);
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
