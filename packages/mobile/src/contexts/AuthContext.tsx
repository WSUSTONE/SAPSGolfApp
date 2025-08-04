import React, { createContext, useState, useEffect, ReactNode, useCallback, useMemo } from 'react';
import { Session, User, AuthChangeEvent } from '@supabase/supabase-js';
import { createAuthService, AuthService, AuthResult } from '@saps-golf/shared';

// Lazy import of Supabase client to ensure polyfills load first
let supabaseClient: any = null;
const getSupabaseClient = () => {
  if (!supabaseClient) {
    console.log('🔄 [AUTH DEBUG] Lazy loading supabase client...');
    try {
      // Fix: Use default export from the module
      const supabaseModule = require('../services/supabaseClient');
      console.log('🔍 [AUTH DEBUG] Supabase module loaded:', !!supabaseModule);
      console.log('🔍 [AUTH DEBUG] Module keys:', Object.keys(supabaseModule));
      
      // Try multiple ways to access the client
      supabaseClient = supabaseModule.default || supabaseModule.supabaseClient || supabaseModule;
      console.log('🔍 [AUTH DEBUG] Supabase client extracted:', !!supabaseClient);
      
      if (!supabaseClient) {
        throw new Error('Could not extract supabase client from module');
      }
    } catch (error) {
      console.error('❌ [AUTH DEBUG] Error loading supabase client:', error);
      throw error;
    }
  }
  return supabaseClient;
};
// Removed problematic import - using authService instead
import { Player } from '@saps-golf/shared';
import { savePlayerData } from '../services/offlineStorage';
import { registerForPushNotifications } from '../services/notifications';
import { Platform } from 'react-native';
// Use PlayerRepository from shared for player lookups
import { ServiceFactory } from '@saps-golf/shared';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  player: Player | null;
  loading: boolean;
  initialized: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, name: string) => Promise<{ user: User | null; error: Error | null }>;
  logout: () => Promise<{ error: Error | null }>;
  resetUserPassword: (email: string) => Promise<{ error: Error | null }>;
  refreshPlayer: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  player: null,
  loading: true,
  initialized: false,
  isAdmin: false,
  signIn: async () => ({ error: new Error('AuthContext not initialized') }),
  signUp: async () => ({ user: null, error: new Error('AuthContext not initialized') }),
  logout: async () => ({ error: new Error('AuthContext not initialized') }),
  resetUserPassword: async () => ({ error: new Error('AuthContext not initialized') }),
  refreshPlayer: async () => {},
});

// Helper function to add timeout to a promise
const withTimeout = async <T,>(
  promise: Promise<T>,
  timeoutMs: number = 5000,
  operation = 'operation'
): Promise<T> => {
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

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Create the auth service instance using the shared package
  const authService = useMemo<AuthService>(() => createAuthService(getSupabaseClient()), []);

// Create the service factory and player repository instance
const serviceFactory = useMemo(() => ServiceFactory.create(getSupabaseClient()), []);
const playerRepository = useMemo(() => serviceFactory.getPlayerRepository(), [serviceFactory]);

// Fetch player data using PlayerRepository
const fetchPlayer = useCallback(async (email: string): Promise<{ player: Player | null }> => {
  if (!email) return { player: null };
  try {
    // Use shared PlayerRepository
    const player = await playerRepository.getPlayerById(email);
    if (player) {
      await savePlayerData(player.id, player); // Save for offline use
      return { player };
    }
    return { player: null };
  } catch (error) {
    console.error('Error fetching player:', error);
    return { player: null };
  }
}, [playerRepository]);
  
  // Check if user is admin
  const checkAdminStatus = useCallback(async (email: string): Promise<boolean> => {
    if (!email) return false;
    
    try {
      // First get player ID by email
      const { data: playerData, error: playerError } = await getSupabaseClient()
        .from('players')
        .select('id')
        .eq('email', email)
        .maybeSingle();
        
      if (playerError || !playerData?.id) return false;
      
      // Try the RPC function first
      try {
        const { data, error } = await getSupabaseClient()
          .rpc('is_admin', { p_player_id: playerData.id });
          
        if (!error && data !== null) return !!data;
      } catch (e) {
        console.error('RPC admin check failed, falling back to direct query');
      }
      
      // Fallback to direct query
      const { data: adminData } = await getSupabaseClient()
        .from('admins')
        .select('id')
        .eq('player_id', playerData.id)
        .maybeSingle();
        
      return !!adminData;
    } catch (error) {
      console.error('Error checking admin status:', error);
      return false;
    }
  }, []);

  // Update auth state based on session
  const updateAuthState = useCallback(async (newSession: Session | null) => {
    console.log('Updating auth state with session:', newSession ? `${newSession.user?.email} (${newSession.user?.id})` : 'null');
    try {
      setSession(newSession);
      setUser(newSession?.user || null);
      
      if (newSession?.user) {
        try {
          console.log('Fetching player for user:', newSession.user.email, 'with ID:', newSession.user.id);
          // Fetch player with timeout using user ID (UUID)
          const playerPromise = fetchPlayer(newSession.user.id);
          const { player } = await withTimeout(playerPromise, 5000, 'fetchPlayer');
          console.log('Player profile fetched:', player ? 'success' : 'not found');
          
          setPlayer(player);
          
          // Check admin status
          if (player?.email) {
            console.log('Checking admin status for:', player.email);
            const adminStatusPromise = checkAdminStatus(player.email);
            const adminStatus = await withTimeout(adminStatusPromise, 5000, 'checkAdminStatus');
            console.log('Admin status:', adminStatus ? 'ADMIN' : 'not admin');
            setIsAdmin(adminStatus);
          } else {
            console.log('No email in player, skipping admin check');
            setIsAdmin(false);
          }
          
          // Register for push notifications (mobile-specific)
          if (Platform.OS !== 'web') {
            console.log('Registering for push notifications');
            registerForPushNotifications().catch(e => {
              console.warn('Failed to register for push notifications:', e);
            });
          }
        } catch (innerError) {
          console.error('Error in session-related operations:', innerError);
          // Continue with default values to avoid blocking app initialization
          setPlayer(null);
          setIsAdmin(false);
        }
      } else {
        console.log('No active session, clearing profile and admin status');
        setPlayer(null);
        setIsAdmin(false);
      }
      console.log('Auth state update completed');
    } catch (error) {
      console.error('Error updating auth state:', error);
      // Reset state to avoid blocking app initialization
      setPlayer(null);
      setIsAdmin(false);
    }
  }, [fetchPlayer, checkAdminStatus]);

  // Initialize auth state and subscribe to auth changes
  useEffect(() => {
    let subscription: any;
    const initializeAuth = async () => {
      try {
        setLoading(true);
        // Get current session
        const { session: currentSession, error } = await authService.getSession();
        if (error) {
          console.error('Error getting session:', error);
        } else {
          await updateAuthState(currentSession);
        }
        // Subscribe to auth state changes
        const { data } = authService.onAuthStateChange(
          async (event: AuthChangeEvent, newSession: Session | null) => {
            await updateAuthState(newSession);
          }
        );
        subscription = data?.subscription;
      } catch (error) {
        console.error('Error initializing auth:', error);
      } finally {
        setLoading(false);
        setInitialized(true);
      }
    };
    initializeAuth();
    return () => {
      if (subscription) {
        subscription.unsubscribe();
      }
    };
  }, [authService, updateAuthState]);

  // Sign in with email and password
  const handleSignIn = useCallback(async (email: string, password: string) => {
    try {
      setLoading(true);
      const authService = createAuthService(getSupabaseClient());
      const result = await authService.signIn(email, password);
      const { user, session, error } = { user: result.data?.user || null, session: result.data?.session || null, error: result.error };
      if (error) {
        return { error };
      }
      if (session && user) {
        await updateAuthState(session);
      }
      return { error: null };
    } catch (error) {
      console.error('Error signing in:', error);
      return { error: error instanceof Error ? error : new Error('Unknown error during sign in') };
    } finally {
      setLoading(false);
    }
  }, [updateAuthState]);

  // Sign up with email and password
  const handleSignUp = useCallback(async (email: string, password: string, name: string) => {
    try {
      setLoading(true);
      const result = await withTimeout<AuthResult>(
        authService.signUp(email, password, { name } as Partial<Player>),
        5000,
        'signUp'
      );
      
      if (result.error) {
        return { user: null, error: result.error };
      }
      
      if (result.data?.session) {
        await updateAuthState(result.data.session);
      }
      
      return { user: result.data?.user || null, error: null };
    } catch (error) {
      console.error('Error signing up:', error);
      return { user: null, error: error instanceof Error ? error : new Error('Unknown error during sign up') };
    } finally {
      setLoading(false);
    }
  }, [updateAuthState]);

  // Sign out
  const handleLogout = useCallback(async () => {
    try {
      setLoading(true);
      const { error } = await authService.signOut();
      if (error) {
        return { error };
      }
      setUser(null);
      setPlayer(null);
      setSession(null);
      setIsAdmin(false);
      return { error: null };
    } catch (error) {
      console.error('Error signing out:', error);
      return { error: error instanceof Error ? error : new Error('Unknown error during sign out') };
    } finally {
      setLoading(false);
    }
  }, [authService, updateAuthState]);

  // Reset password
  const handleResetPassword = useCallback(async (email: string) => {
    try {
      setLoading(true);
      const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
        redirectTo: undefined // Optional parameter to satisfy TS
      });
      return { error: error ? new Error(error.message) : null };
    } catch (error) {
      console.error('Error resetting password:', error);
      return { error: error instanceof Error ? error : new Error('Failed to reset password') };
    } finally {
      setLoading(false);
    }
  }, []);

  // Refresh player
  const refreshPlayer = useCallback(async () => {
    try {
      if (!user?.email) return;
      const { player: fetchedPlayer } = await fetchPlayer(user.email);
      setPlayer(fetchedPlayer);
    } catch (error) {
      console.error('Error refreshing player:', error);
    }
  }, [user, fetchPlayer]);

  // --------- Context Value and Return ---------
  const value = useMemo(() => ({
    session,
    user,
    player,
    loading,
    initialized,
    isAdmin,
    signIn: handleSignIn,
    signUp: handleSignUp,
    logout: handleLogout,
    resetUserPassword: handleResetPassword,
    refreshPlayer,
  }), [session, user, player, loading, initialized, isAdmin, handleSignIn, handleSignUp, handleLogout, handleResetPassword, refreshPlayer]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
} 