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

  // Fetch player data from the players table using email
  const fetchPlayer = useCallback(async (userId: string): Promise<{ player: Player | null; playerId: string | null }> => {
    if (!authService) return { player: null, playerId: null };
  
    try {
      // Get the current session
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session?.user?.email) {
        console.error('No user email found in session');
        return { player: null, playerId: null };
      }
  
      // Get player by email
      const { data: playerData, error } = await supabase
        .from('players')
        .select('*')
        .eq('email', session.user.email)
        .single();
  
      if (error) {
        console.error('Error fetching player by email:', error);
        return { player: null, playerId: null };
      }
  
      return { 
        player: playerData as Player, 
        playerId: playerData.id 
      };
    } catch (error) {
      console.error('Error in fetchPlayer:', error);
      return { player: null, playerId: null };
    }
  }, [authService, supabase]);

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
        const { session, error } = await authService.getSession();
        await updateAuthState(session);
      } catch (error) {
        console.error('Error initializing auth:', error);
        setIsLoading(false);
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
    refreshUser,
  }), [user, player, session, isLoading, isAdmin, signIn, signUp, signOut, refreshUser]);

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
