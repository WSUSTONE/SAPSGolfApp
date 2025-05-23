import { Session, User } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import { savePlayerData } from '../offlineStorage';
import { registerForPushNotifications } from '../notifications';

// User profile interface
export interface UserProfile {
  id: string;
  email: string;
  player_id?: string;
  name?: string;
  index?: number;
  team_id?: string;
  team_name?: string;
  avatar_url?: string;
  push_token?: string;
}

// Auth state interface
export interface AuthState {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  initialized: boolean;
}

// Sign in with email and password
export const signInWithEmail = async (
  email: string,
  password: string
): Promise<{ user: User | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    if (data.user) {
      // Fetch user profile after login
      await fetchUserProfile(data.user.id);
      
      // Register for push notifications
      registerForPushNotifications();
    }

    return { user: data.user, error: null };
  } catch (error) {
    console.error('Error signing in:', error);
    return { user: null, error: error as Error };
  }
};

// Sign up with email and password
export const signUpWithEmail = async (
  email: string,
  password: string,
  name: string
): Promise<{ user: User | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
        },
      },
    });

    if (error) throw error;

    // If sign up is successful, create a profile
    if (data.user) {
      await createUserProfile(data.user.id, {
        name,
        email,
      });
    }

    return { user: data.user, error: null };
  } catch (error) {
    console.error('Error signing up:', error);
    return { user: null, error: error as Error };
  }
};

// Sign out
export const signOut = async (): Promise<{ error: Error | null }> => {
  try {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    return { error: null };
  } catch (error) {
    console.error('Error signing out:', error);
    return { error: error as Error };
  }
};

// Fetch user profile
export const fetchUserProfile = async (
  userId: string
): Promise<{ profile: UserProfile | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id,
        email,
        player_id,
        name,
        avatar_url,
        push_token,
        player:player_id(
          id,
          name,
          index,
          team:team_players(
            team:team_id(
              id,
              name
            )
          )
        )
      `)
      .eq('id', userId)
      .single();

    if (error) throw error;

    if (data) {
      const profile: UserProfile = {
        id: data.id,
        email: data.email,
        player_id: data.player_id,
        name: data.name || data.player?.name,
        index: data.player?.index,
        team_id: data.player?.team?.[0]?.team?.id,
        team_name: data.player?.team?.[0]?.team?.name,
        avatar_url: data.avatar_url,
        push_token: data.push_token,
      };

      // Save profile data for offline access
      await savePlayerData(userId, profile);

      return { profile, error: null };
    }

    return { profile: null, error: null };
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return { profile: null, error: error as Error };
  }
};

// Create or update user profile
export const createUserProfile = async (
  userId: string,
  profileData: Partial<UserProfile>
): Promise<{ profile: UserProfile | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: userId,
        ...profileData,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;

    return { profile: data as UserProfile, error: null };
  } catch (error) {
    console.error('Error creating/updating user profile:', error);
    return { profile: null, error: error as Error };
  }
};

// Reset password
export const resetPassword = async (email: string): Promise<{ error: Error | null }> => {
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'saps-golf-app://reset-password',
    });

    if (error) throw error;

    return { error: null };
  } catch (error) {
    console.error('Error resetting password:', error);
    return { error: error as Error };
  }
};

// Update password
export const updatePassword = async (password: string): Promise<{ error: Error | null }> => {
  try {
    const { error } = await supabase.auth.updateUser({
      password,
    });

    if (error) throw error;

    return { error: null };
  } catch (error) {
    console.error('Error updating password:', error);
    return { error: error as Error };
  }
};

// Get current session
export const getCurrentSession = async (): Promise<{ session: Session | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    return { session: data.session, error: null };
  } catch (error) {
    console.error('Error getting session:', error);
    return { session: null, error: error as Error };
  }
};

// Get current user
export const getCurrentUser = async (): Promise<{ user: User | null; error: Error | null }> => {
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return { user: data.user, error: null };
  } catch (error) {
    console.error('Error getting user:', error);
    return { user: null, error: error as Error };
  }
};
