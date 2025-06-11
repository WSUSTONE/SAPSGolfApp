import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { Session, User, AuthChangeEvent } from '@supabase/supabase-js';
import { createAuthService, type AuthService, type AuthResult } from '@saps-golf/shared/services/authService';
import { Player } from '@saps-golf/shared/types/player';
import { useSupabase } from './SupabaseContext';
import { ServiceFactory } from '@saps-golf/shared/services/serviceFactory';

// Timeout constant for auth operations (5 seconds)
const AUTH_TIMEOUT_MS = 5000;

interface AuthContextType {
  user: User | null;
  player: Player | null;
  session: Session | null;
  isLoading: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, playerData: Partial<Player>) => Promise<{ error: Error | null }>;
  signOut: () => Promise<{ error: Error | null }>;
  resetPassword: (email: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Helper function to safely create auth service
const createSafeAuthService = (supabase: any): AuthService | null => {
  try {
    if (!supabase) {
      console.error('Supabase client is not available');
      return null;
    }
    return createAuthService(supabase);
  } catch (error) {
    console.error('Failed to create auth service:', error);
    return null;
  }
};

// Helper function to add timeout to a promise
const withTimeout = async <T,>(
  promise: Promise<T>,
  timeoutMs: number,
  operation = 'operation'
): Promise<T> => {
  // Use type assertion to handle browser vs Node.js types
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error(`${operation} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });
  
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const supabase = useSupabase();
  const [user, setUser] = useState<User | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Create the auth service and service factory instances
  const authService = useMemo(() => createSafeAuthService(supabase), [supabase]);
  const serviceFactory = useMemo(() => new ServiceFactory(supabase), [supabase]);

  // Fetch player data from the players table using the user's ID (auth.id which is now player.id)
  const fetchPlayer = useCallback(async (userId: string): Promise<{ player: Player | null; playerId: string | null }> => {
    if (!serviceFactory || !userId) return { player: null, playerId: null };

    const playerRepository = serviceFactory.getPlayerRepository();
    if (!playerRepository) {
      console.error('PlayerRepository not available from serviceFactory');
      return { player: null, playerId: null };
    }

    try {
      const playerData = await playerRepository.getPlayerById(userId);

      if (!playerData) {
        // This can happen if the player record doesn't exist for the auth user ID yet
        // Or if getPlayerById itself returned null due to an error (which it logs)
        console.warn(`No player data found for user ID: ${userId}, or error in getPlayerById.`);
        return { player: null, playerId: null };
      }

      return {
        player: playerData as Player,
        playerId: playerData.id
      };
    } catch (error) {
      console.error(`Error in fetchPlayer for userId ${userId}:`, error);
      return { player: null, playerId: null };
    }
  }, [serviceFactory]);

  // Check if user is admin
  const checkAdminStatus = useCallback(async (playerId: string | null): Promise<boolean> => {
    if (!authService || !playerId) return false;
  
    try {
      const { data, error } = await supabase
        .rpc('is_player_admin', { player_id_param: playerId });
  
      if (error) {
        console.error('Error checking admin status:', error);
        return false;
      }
  
      return data as boolean;
    } catch (error) {
      console.error('Error in checkAdminStatus:', error);
      return false;
    }
  }, [authService, supabase]);

  // Update auth state based on session
  const updateAuthState = useCallback(async (session: Session | null) => {
    try {
      setIsLoading(true);
      setSession(session);
      
      if (session?.user) {
        setUser(session.user);
        
        // Fetch player data
        const { player, playerId } = await fetchPlayer(session.user.id);
        setPlayer(player);
        
        // Check admin status using player ID
        if (playerId) {
          const adminStatus = await checkAdminStatus(playerId);
          setIsAdmin(adminStatus);
        } else {
          setIsAdmin(false);
        }
      } else {
        setUser(null);
        setPlayer(null);
        setIsAdmin(false);
      }
    } catch (error) {
      console.error('Error updating auth state:', error);
    } finally {
      setIsLoading(false);
    }
  }, [fetchPlayer, checkAdminStatus]);

  // Initialize auth state on mount
  useEffect(() => {
    const initializeAuth = async () => {
      if (!authService) return;
      
      try {
        const { session, error: sessionError } = await authService.getSession();
        if (sessionError) {
          console.error('Error getting session during auth initialization:', sessionError);
          // updateAuthState will handle a null session appropriately to clear user state.
        }
        await updateAuthState(session); // session can be null here, updateAuthState handles it
      } catch (error) {
        // This catch block handles errors thrown by authService.getSession() itself (if it throws instead of returning an error object)
        // or by updateAuthState()
        console.error('Critical error during auth initialization sequence:', error);
        // Ensure user/session are cleared if initialization fails badly
        setUser(null);
        setPlayer(null);
        setSession(null);
        setIsAdmin(false);
        setIsLoading(false); // Ensure loading is set to false even on critical error
      }
    };
    
    initializeAuth();
    
    // Set up auth state change listener
    if (authService) {
      const { data: { subscription } } = authService.onAuthStateChange(
        async (event: AuthChangeEvent, session: Session | null) => {
          console.log(`[Auth] Auth state changed: ${event}`, session);
          await updateAuthState(session);
        }
      );
      
      return () => {
        if (subscription) {
          subscription.unsubscribe();
        }
      };
    }
  }, [authService, updateAuthState]);

  // Sign in method
  const signIn = useCallback(async (email: string, password: string) => {
    if (!authService) {
      return { error: new Error('Auth service not available') };
    }
    
    try {
      const result = await withTimeout<AuthResult>(
        authService.signIn(email, password),
        AUTH_TIMEOUT_MS,
        'signIn'
      );
      
      if (result.error) {
        return { error: result.error };
      }
      
      if (result.data?.session) {
        await updateAuthState(result.data.session);
      }
      
      return { error: null };
    } catch (error) {
      return { error: error instanceof Error ? error : new Error('An unknown error occurred') };
    }
  }, [authService, updateAuthState]);

  // Sign up method
  const signUp = useCallback(async (email: string, password: string, playerData: Partial<Player>) => {
    if (!authService) {
      return { error: new Error('Auth service not available') };
    }
    
    try {
      const result = await withTimeout<AuthResult>(
        authService.signUp(email, password, playerData),
        AUTH_TIMEOUT_MS,
        'signUp'
      );
      
      if (result.error) {
        return { error: result.error };
      }
      
      if (result.data?.session) {
        await updateAuthState(result.data.session);
      }
      
      return { error: null };
    } catch (error) {
      console.error('Sign up error:', error);
      return { error: error instanceof Error ? error : new Error('Failed to sign up') };
    }
  }, [authService, updateAuthState]);

  // Sign out method
  const signOut = useCallback(async () => {
    if (!authService) {
      return { error: new Error('Auth service not available') };
    }
    
    try {
      const { error } = await withTimeout(
        authService.signOut(),
        AUTH_TIMEOUT_MS,
        'signOut'
      );
      
      if (error) {
        return { error };
      }
      
      // Clear local state
      setUser(null);
      setPlayer(null);
      setSession(null);
      setIsAdmin(false);
      
      return { error: null };
    } catch (error) {
      console.error('Sign out error:', error);
      return { error: error instanceof Error ? error : new Error('Failed to sign out') };
    }
  }, [authService]);
  
  // Reset password method
  const resetPassword = useCallback(async (email: string) => {
    if (!authService) {
      return { error: new Error('Auth service not available') };
    }
    
    try {
      const { error } = await withTimeout(
        authService.resetPassword(email),
        AUTH_TIMEOUT_MS,
        'resetPassword'
      );
      
      return { error: error || null };
    } catch (error) {
      console.error('Password reset error:', error);
      return { error: error instanceof Error ? error : new Error('Failed to reset password') };
    }
  }, [authService]);
  
  // Update password method
  const updatePassword = useCallback(async (newPassword: string) => {
    if (!authService) {
      return { error: new Error('Auth service not available') };
    }
    
    try {
      const { error } = await withTimeout(
        authService.updatePassword(newPassword),
        AUTH_TIMEOUT_MS,
        'updatePassword'
      );
      
      return { error: error || null };
    } catch (error) {
      console.error('Password update error:', error);
      return { error: error instanceof Error ? error : new Error('Failed to update password') };
    }
  }, [authService]);

  // Refresh user data
  const refreshUser = useCallback(async () => {
    if (!authService || !user?.id) return;
    
    try {
      const { player, playerId } = await fetchPlayer(user.id);
      setPlayer(player);
      
      if (playerId) {
        const adminStatus = await checkAdminStatus(playerId);
        setIsAdmin(adminStatus);
      } else {
        setIsAdmin(false);
      }
    } catch (error) {
      console.error('Error refreshing user data:', error);
    }
  }, [authService, user?.id, fetchPlayer, checkAdminStatus]);

  // Context value
  const contextValue = useMemo(() => ({
    user,
    player,
    session,
    isLoading,
    isAdmin,
    signIn,
    signUp,
    signOut,
    resetPassword,
    updatePassword,
    refreshUser,
  }), [
    user,
    player,
    session,
    isLoading,
    isAdmin,
    signIn,
    signUp,
    signOut,
    resetPassword,
    updatePassword,
    refreshUser
  ]);

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use the auth context
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
