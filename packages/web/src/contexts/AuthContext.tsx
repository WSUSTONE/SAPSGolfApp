import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from 'react';
import { Session, User, AuthChangeEvent } from '@supabase/supabase-js';
import { Player, AuthResult } from '@saps-golf/core';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { ServiceFactory } from '@saps-golf/core';
import { getPlayerFromAuth } from '../../../core/utils/player-auth-mapping';

interface AuthContextType {
  user: User | null;
  player: Player | null;
  session: Session | null;
  isLoading: boolean;
  isAdmin: boolean;
  isLinked: boolean; // Add this to track if user is linked to a player
  // Admin mode toggle - separate from isAdmin role
  adminModeEnabled: boolean;
  toggleAdminMode: () => void;
  // Impersonation - allows admins to view as another player
  isImpersonating: boolean;
  impersonatedPlayer: Player | null;
  originalPlayer: Player | null;
  impersonatePlayer: (playerId: string) => Promise<void>;
  stopImpersonating: () => void;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (email: string, password: string, playerData: Partial<Player>) => Promise<AuthResult>;
  signOut: () => Promise<{ error: Error | null }>;
  resetPassword: (email: string, redirectTo?: string) => Promise<{ error: Error | null }>;
  updatePassword: (newPassword: string) => Promise<{ error: Error | null }>;
  refreshUser: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const serviceFactory = useServiceFactory();
  const authService = useMemo(() => serviceFactory.getAuthService(), [serviceFactory]);
  const playerRepository = useMemo(() => serviceFactory.getPlayerRepository(), [serviceFactory]);
  const supabase = useSupabase();
  const adminService = useMemo(async () => {
    const sf = ServiceFactory.create(supabase);
    return await sf.getAdminService();
  }, [supabase]);

  const [user, setUser] = useState<User | null>(null);
  const [player, setPlayer] = useState<Player | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLinked, setIsLinked] = useState(false);
  
  // Admin mode toggle state - persisted in localStorage
  const [adminModeEnabled, setAdminModeEnabled] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('adminModeEnabled') === 'true';
    }
    return false;
  });

  // Impersonation state
  const [isImpersonating, setIsImpersonating] = useState(false);
  const [impersonatedPlayer, setImpersonatedPlayer] = useState<Player | null>(null);
  const [originalPlayer, setOriginalPlayer] = useState<Player | null>(null);

  const toggleAdminMode = useCallback(() => {
    setAdminModeEnabled(prev => {
      const newValue = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('adminModeEnabled', newValue.toString());
      }
      return newValue;
    });
  }, []);

  const updateAuthState = useCallback(async (newSession: Session | null) => {
    try {
      const currentUser = newSession?.user ?? null;
      setUser(currentUser);
      setSession(newSession);

      if (currentUser) {
        // Use the new mapping system to get player data
        try {
          const linkedPlayer = await getPlayerFromAuth(supabase, currentUser.id);
          setPlayer(linkedPlayer);
          setIsLinked(!!linkedPlayer);
          
          // Check admin status using ServiceFactory
          try {
            const adminStatus = await (await adminService).isAdmin(currentUser.id);
            setIsAdmin(adminStatus);
          } catch (error) {
            console.warn('Failed to check admin status in AuthContext:', error);
            setIsAdmin(false);
          }
        } catch (error) {
          console.warn('Failed to get linked player data:', error);
          setPlayer(null);
          setIsLinked(false);
          setIsAdmin(false);
        }
      } else {
        setPlayer(null);
        setIsLinked(false);
        setIsAdmin(false);
      }
    } catch (error) {
      console.error('Error updating auth state:', error);
      setUser(null);
      setPlayer(null);
      setSession(null);
      setIsAdmin(false);
      setIsLinked(false);
    } finally {
      setIsLoading(false);
    }
  }, [playerRepository, adminService]);

  useEffect(() => {
    const initialize = async () => {
      try {
        const { session: initialSession } = await authService.getSession();
        await updateAuthState(initialSession);
      } catch (error) {
        console.error('Failed to initialize auth:', error);
        setIsLoading(false); // Ensure loading is false even if initialization fails
      }
    };
    initialize();

    const { data: { subscription } } = authService.onAuthStateChange(
      (_event: AuthChangeEvent, session: Session | null) => {
        if (typeof window !== 'undefined') {
          const updatePasswordPath = '/update-password';
          const hash = window.location.hash || '';
          const search = window.location.search || '';
          const isRecoveryLink =
            hash.includes('type=recovery') ||
            hash.includes('access_token') ||
            search.includes('type=recovery') ||
            search.includes('token_hash=') ||
            search.includes('access_token=');

          if (isRecoveryLink && window.location.pathname !== updatePasswordPath) {
            window.location.replace(`${updatePasswordPath}${search}${hash}`);
            return;
          }
        }

        updateAuthState(session).catch(err => {
          console.error('Error in onAuthStateChange handler:', err);
        });
      },
    );

    return () => {
      subscription?.unsubscribe();
    };
  }, [authService, updateAuthState]);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    const result = await authService.signIn(email, password);
    if (result.data && result.data.session) {
      await updateAuthState(result.data.session);
    }
    return result;
  }, [authService, updateAuthState]);

  const signUp = useCallback(async (email: string, password: string, playerData: Partial<Player>): Promise<AuthResult> => {
    const result = await authService.signUp(email, password, playerData);
    if (result.data && result.data.session) {
      await updateAuthState(result.data.session);
    }
    return result;
  }, [authService, updateAuthState]);

  const signOut = useCallback(async (): Promise<{ error: Error | null }> => {
    const { error } = await authService.signOut();
    if (!error) {
      await updateAuthState(null);
    }
    return { error };
  }, [authService, updateAuthState]);

  const resetPassword = useCallback(async (email: string, redirectTo?: string) => {
    return authService.resetPassword(email, redirectTo);
  }, [authService]);

  const updatePassword = useCallback(async (newPassword: string) => {
    return authService.updatePassword(newPassword);
  }, [authService]);

  const refreshUser = useCallback(async () => {
    const { session: currentSession } = await authService.getSession();
    await updateAuthState(currentSession);
  }, [authService, updateAuthState]);

  // Impersonate another player (admin only)
  const impersonatePlayer = useCallback(async (playerId: string) => {
    if (!isAdmin) {
      console.error('Only admins can impersonate players');
      return;
    }
    
    try {
      const targetPlayer = await playerRepository.getPlayerById(playerId);
      if (targetPlayer) {
        // Store original player before impersonating
        setOriginalPlayer(player);
        setImpersonatedPlayer(targetPlayer);
        setPlayer(targetPlayer);
        setIsImpersonating(true);
      } else {
        console.error('Player not found:', playerId);
      }
    } catch (error) {
      console.error('Failed to impersonate player:', error);
    }
  }, [isAdmin, player, playerRepository]);

  // Stop impersonating and restore original player
  const stopImpersonating = useCallback(() => {
    if (originalPlayer) {
      setPlayer(originalPlayer);
    }
    setImpersonatedPlayer(null);
    setOriginalPlayer(null);
    setIsImpersonating(false);
  }, [originalPlayer]);

  const value = useMemo(() => ({
    user,
    player,
    session,
    isLoading,
    isAdmin,
    isLinked,
    adminModeEnabled,
    toggleAdminMode,
    isImpersonating,
    impersonatedPlayer,
    originalPlayer,
    impersonatePlayer,
    stopImpersonating,
    signIn,
    signUp,
    signOut,
    resetPassword,
    updatePassword,
    refreshUser,
  }), [user, player, session, isLoading, isAdmin, isLinked, adminModeEnabled, toggleAdminMode, isImpersonating, impersonatedPlayer, originalPlayer, impersonatePlayer, stopImpersonating, signIn, signUp, signOut, resetPassword, updatePassword, refreshUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
