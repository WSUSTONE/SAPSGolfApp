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
  const getBrowserRedirectUrl = (path: string): string | undefined => {
    const location = (globalThis as { location?: { origin?: string } }).location;
    const origin = location?.origin;

    if (!origin || !/^https?:\/\//i.test(origin)) {
      return undefined;
    }

    return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
  };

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
      const emailRedirectTo = getBrowserRedirectUrl('/player-setup');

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
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
          },
        });

        if (error || !data.user) {
          return { data: null, error: new Error(error?.message ?? 'Failed to create auth user') };
        }

        const authUserId = data.user.id;

        // Check email status to determine flow
        const { data: emailStatus, error: statusError } = await supabase.rpc('check_email_auth_status' as any, {
          p_email: normalizedEmail,
        }) as { data: { player_exists: boolean; player_id: string | null; is_claimed: boolean } | null; error: any };

        if (statusError) {
          console.error('Failed to check email status during signup:', statusError);
          await cleanupAuthUser(authUserId);
          return { data: null, error: new Error('Unable to verify account status. Please try again later.') };
        }

        let playerId: string;

        if (emailStatus?.player_exists && emailStatus.player_id) {
          // Player exists - check if already claimed
          if (emailStatus.is_claimed) {
            await cleanupAuthUser(authUserId);
            return {
              data: null,
              error: new Error('This player profile is already linked to another account. Please contact an administrator.'),
            };
          }
          
          // Unclaimed player - update their info and link
          playerId = emailStatus.player_id;
          
          const updatePayload: Record<string, unknown> = { updated_at: timestamp };
          if (playerData.name) updatePayload.name = playerData.name.trim();
          if (playerData.phone !== undefined) updatePayload.phone = playerData.phone;
          if (playerData.index !== undefined) updatePayload.index = playerData.index;
          if (playerData.date_of_birth !== undefined) updatePayload.date_of_birth = playerData.date_of_birth;
          if (playerData.year_joined !== undefined) updatePayload.year_joined = playerData.year_joined;
          if (playerData.is_active !== undefined) updatePayload.is_active = playerData.is_active;

          if (Object.keys(updatePayload).length > 1) {
            const { error: updateError } = await supabase
              .from('players')
              .update(updatePayload)
              .eq('id', playerId);

            if (updateError) {
              console.error('Failed to update existing player during signup:', updateError);
              // Non-fatal - continue with linking
            }
          }
        } else {
          // No player exists - create new player record using RPC to bypass RLS
          const { data: newPlayer, error: createError } = await supabase.rpc('create_player_for_signup' as any, {
            p_name: playerData.name?.trim() || normalizedEmail.split('@')[0],
            p_email: normalizedEmail,
            p_phone: playerData.phone || null,
            p_index: playerData.index ?? 0,
            p_date_of_birth: playerData.date_of_birth || null,
            p_year_joined: playerData.year_joined ?? new Date().getFullYear(),
          }) as { data: { id: string } | null; error: any };

          if (createError || !newPlayer) {
            console.error('Failed to create player during signup:', createError);
            await cleanupAuthUser(authUserId);
            return { data: null, error: new Error(createError?.message ?? 'Failed to create player profile.') };
          }

          playerId = newPlayer.id;
        }

        // Link player to auth account
        const { error: linkError } = await supabase.rpc('link_player_to_auth' as any, {
          p_player_id: playerId,
          p_auth_user_id: authUserId,
          p_email: normalizedEmail,
          p_notes: emailStatus?.player_exists ? 'Self-service signup - claimed existing profile' : 'Self-service signup - new player',
        });

        if (linkError) {
          console.error('Failed to link player to auth:', linkError);
          await cleanupAuthUser(authUserId);
          return { data: null, error: new Error(linkError.message) };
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
        const normalizedEmail = email.trim().toLowerCase();

        const { data: exists, error: lookupError } = await supabase.rpc('check_auth_email_exists' as any, {
          p_email: normalizedEmail,
        });

        if (lookupError) {
          console.error('Failed to verify email before password reset:', lookupError);
          return { error: new Error('Unable to verify email address. Please try again later.') };
        }

        if (!exists) {
          return { error: new Error('Email address not found. Please check the address or create an account.') };
        }

        const options = redirectTo ? { redirectTo } : {};
        const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, options);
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
