import React, { createContext, useState, useEffect, ReactNode, useCallback, useMemo } from 'react';
import { Session, User, AuthChangeEvent } from '@supabase/supabase-js';
import { supabaseClient } from '../services/supabaseClient';
import { createAuthService, AuthService, AuthResult } from '@saps-golf/shared';
import { signInWithEmailAndPassword } from '../../../shared/src/services/mobileAuthService';
import { Player } from '@saps-golf/shared';
import { savePlayerData } from '../services/offlineStorage';
import { registerForPushNotifications } from '../services/notifications';
import { Platform } from 'react-native';

// User profile interface - aligned with Player interface from shared/src/types/player.ts
export interface UserProfile {
  // Auth user ID from Supabase auth.users
  id: string;
  // Player's email address
  email: string;
  // Reference to the player record in the players table
  player_id: string;
  // Player's full name
  name: string;
  // Current handicap index
  index: number;
  // Team info
  /** Player's phone number */
  phone?: string;
  /** Team ID the player belongs to */
  team_id?: string;
  /** Team name */
  team_name?: string;
  /** Whether the player is currently active */
  is_active?: boolean;
  /** Player's avatar/profile image URL */
  avatar_url?: string;
  /** Player's rank within the team (1-6) */
  rank?: number;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  initialized: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string, name: string) => Promise<{ user: User | null; error: Error | null }>;
  logout: () => Promise<{ error: Error | null }>;
  resetUserPassword: (email: string) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  profile: null,
  loading: true,
  initialized: false,
  isAdmin: false,
  signIn: async () => ({ error: new Error('AuthContext not initialized') }),
  signUp: async () => ({ user: null, error: new Error('AuthContext not initialized') }),
  logout: async () => ({ error: new Error('AuthContext not initialized') }),
  resetUserPassword: async () => ({ error: new Error('AuthContext not initialized') }),
  refreshProfile: async () => {},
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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Create the auth service instance using the shared package
  const authService = useMemo<AuthService>(() => createAuthService(supabaseClient), []);

  // Fetch player data from the players table using email
  const fetchPlayerProfile = useCallback(async (userId: string): Promise<{ profile: UserProfile | null }> => {
    try {
      // First get the user's email from auth
      const { data: userData } = await supabaseClient.auth.getUser(userId);
      
      if (!userData?.user?.email) {
        return { profile: null };
      }
      
      // Then get the player by email (more reliable than by auth_id)
      const { data: playerData, error } = await supabaseClient
        .from('players')
        .select('*, team:team_id(id, name)')
        .eq('email', userData.user.email)
        .maybeSingle();
      
      if (error || !playerData) {
        // Try RPC fallback if available
        try {
          const { data: rpcData, error: rpcError } = await supabaseClient
            .rpc('get_player_by_email', { email_param: userData.user.email })
            .single<any>();
            
          if (!rpcError && rpcData) {
            const profile: UserProfile = {
              id: userId,
              email: userData.user.email,
              name: rpcData.name as string,
              index: rpcData.index as number,
              player_id: rpcData.id as string,
              team_id: rpcData.team_id as string,
              team_name: rpcData.team_name as string
            };
            
            // Save for offline use (mobile-specific feature)
            await savePlayerData(rpcData.id as string, rpcData as any);
            
            return { profile };
          }
        } catch (e) {
          console.error('RPC fallback failed:', e);
        }
        
        return { profile: null };
      }
      
      // Create profile from player data
      const profile: UserProfile = {
        id: userId,
        email: userData.user.email,
        name: playerData.name,
        index: playerData.index,
        player_id: playerData.id,
        team_id: playerData.team?.id,
        team_name: playerData.team?.name
      };
      
      // Save for offline use (mobile-specific feature)
      await savePlayerData(playerData.id, playerData);
      
      return { profile };
    } catch (error) {
      console.error('Error fetching player profile:', error);
      return { profile: null };
    }
  }, []);
  
  // Check if user is admin
  const checkAdminStatus = useCallback(async (email: string): Promise<boolean> => {
    if (!email) return false;
    
    try {
      // First get player ID by email
      const { data: playerData, error: playerError } = await supabaseClient
        .from('players')
        .select('id')
        .eq('email', email)
        .maybeSingle();
        
      if (playerError || !playerData?.id) return false;
      
      // Try the RPC function first
      try {
        const { data, error } = await supabaseClient
          .rpc('is_player_admin', { player_id_param: playerData.id });
          
        if (!error && data !== null) return !!data;
      } catch (e) {
        console.error('RPC admin check failed, falling back to direct query');
      }
      
      // Fallback to direct query
      const { data: adminData } = await supabaseClient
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
          console.log('Fetching player profile for user:', newSession.user.id);
          // Fetch player profile with timeout
          const profilePromise = fetchPlayerProfile(newSession.user.id);
          const { profile: userProfile } = await withTimeout(profilePromise, 5000, 'fetchPlayerProfile');
          console.log('Player profile fetched:', userProfile ? 'success' : 'not found');
          
          setProfile(userProfile);
          
          // Check admin status
          if (userProfile?.email) {
            console.log('Checking admin status for:', userProfile.email);
            const adminStatusPromise = checkAdminStatus(userProfile.email);
            const adminStatus = await withTimeout(adminStatusPromise, 5000, 'checkAdminStatus');
            console.log('Admin status:', adminStatus ? 'ADMIN' : 'not admin');
            setIsAdmin(adminStatus);
          } else {
            console.log('No email in profile, skipping admin check');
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
          setProfile(null);
          setIsAdmin(false);
        }
      } else {
        console.log('No active session, clearing profile and admin status');
        setProfile(null);
        setIsAdmin(false);
      }
      console.log('Auth state update completed');
    } catch (error) {
      console.error('Error updating auth state:', error);
      // Reset state to avoid blocking app initialization
      setProfile(null);
      setIsAdmin(false);
    }
  }, [fetchPlayerProfile, checkAdminStatus]);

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

  // Sign in with email and password (now using shared mobileAuthService)
  const handleSignIn = useCallback(async (email: string, password: string) => {
    try {
      setLoading(true);
      const { user, session, error } = await signInWithEmailAndPassword(email, password);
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
  const handleLogout = async () => {
    try {
      setLoading(true);
      const { error } = await authService.signOut();
      if (error) {
        return { error };
      }
      setUser(null);
      setProfile(null);
      setSession(null);
      setIsAdmin(false);
      return { error: null };
    } catch (error) {
      console.error('Error signing out:', error);
      return { error: error instanceof Error ? error : new Error('Unknown error during sign out') };
    } finally {
      setLoading(false);
    }
  };
  const handleResetPassword = async (email: string) => {
    try {
      setLoading(true);
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: undefined // Optional parameter to satisfy TS
      });
      return { error: error ? new Error(error.message) : null };
    } catch (error) {
      console.error('Error resetting password:', error);
      return { error: error instanceof Error ? error : new Error('Failed to reset password') };
    } finally {
      setLoading(false);
    }
  };

  // Refresh user profile
  const refreshProfile = async () => {
    if (!user) return;
    
    try {
      const { profile: userProfile } = await fetchPlayerProfile(user.id);
      setProfile(userProfile);
      
      // Refresh admin status
      if (userProfile?.email) {
        const adminStatus = await checkAdminStatus(userProfile.email);
        setIsAdmin(adminStatus);
      }
    } catch (error) {
      console.error('Error refreshing profile:', error);
    }
  };

  const value = useMemo(() => ({
    session,
    user,
    profile,
    loading,
    initialized,
    isAdmin,
    signIn: handleSignIn,
    signUp: handleSignUp,
    logout: handleLogout,
    resetUserPassword: handleResetPassword,
    refreshProfile,
  }), [session, user, profile, loading, initialized, isAdmin, handleSignIn, handleSignUp, handleLogout, handleResetPassword, refreshProfile]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
