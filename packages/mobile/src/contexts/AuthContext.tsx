import React, { createContext, useState, useEffect, ReactNode } from 'react';
import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../services/supabase';
import { 
  signInWithEmail, 
  signUpWithEmail, 
  signOut, 
  resetPassword,
  getCurrentSession,
  fetchUserProfile,
  UserProfile
} from '../services/auth';
import { initializeNotifications } from '../services/notifications';

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  initialized: boolean;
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
  signIn: async () => ({ error: new Error('AuthContext not initialized') }),
  signUp: async () => ({ user: null, error: new Error('AuthContext not initialized') }),
  logout: async () => ({ error: new Error('AuthContext not initialized') }),
  resetUserPassword: async () => ({ error: new Error('AuthContext not initialized') }),
  refreshProfile: async () => {},
});

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);

  // Initialize auth state
  useEffect(() => {
    const initializeAuth = async () => {
      try {
        // Get current session
        const { session: currentSession } = await getCurrentSession();
        setSession(currentSession);
        
        if (currentSession?.user) {
          setUser(currentSession.user);
          
          // Fetch user profile
          const { profile: userProfile } = await fetchUserProfile(currentSession.user.id);
          setProfile(userProfile);
          
          // Initialize notifications
          initializeNotifications();
        }
      } catch (error) {
        console.error('Error initializing auth:', error);
      } finally {
        setLoading(false);
        setInitialized(true);
      }
    };

    initializeAuth();

    // Set up auth state change listener
    const { data: authListener } = supabase.auth.onAuthStateChange(
      async (event, newSession) => {
        setSession(newSession);
        setUser(newSession?.user || null);
        
        if (event === 'SIGNED_IN' && newSession?.user) {
          const { profile: userProfile } = await fetchUserProfile(newSession.user.id);
          setProfile(userProfile);
        } else if (event === 'SIGNED_OUT') {
          setProfile(null);
        }
      }
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  // Sign in with email and password
  const handleSignIn = async (email: string, password: string) => {
    setLoading(true);
    const { user: signedInUser, error } = await signInWithEmail(email, password);
    
    if (signedInUser && !error) {
      const { profile: userProfile } = await fetchUserProfile(signedInUser.id);
      setProfile(userProfile);
    }
    
    setLoading(false);
    return { error };
  };

  // Sign up with email and password
  const handleSignUp = async (email: string, password: string, name: string) => {
    setLoading(true);
    const result = await signUpWithEmail(email, password, name);
    setLoading(false);
    return result;
  };

  // Sign out
  const handleLogout = async () => {
    setLoading(true);
    const result = await signOut();
    setLoading(false);
    return result;
  };

  // Reset password
  const handleResetPassword = async (email: string) => {
    setLoading(true);
    const result = await resetPassword(email);
    setLoading(false);
    return result;
  };

  // Refresh user profile
  const refreshProfile = async () => {
    if (!user) return;
    
    try {
      const { profile: userProfile } = await fetchUserProfile(user.id);
      setProfile(userProfile);
    } catch (error) {
      console.error('Error refreshing profile:', error);
    }
  };

  const value = {
    session,
    user,
    profile,
    loading,
    initialized,
    signIn: handleSignIn,
    signUp: handleSignUp,
    logout: handleLogout,
    resetUserPassword: handleResetPassword,
    refreshProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
