import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService, playerService, supabase, serviceFactory } from '../config/supabase';

const AuthContext = createContext({});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [player, setPlayer] = useState(null);
  const [playerData, setPlayerData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    getInitialSession();

    // Listen for auth changes
    const { data: { subscription } } = authService.onAuthStateChange(
      async (event, session) => {
        console.log('Auth state changed:', event, session?.user?.email);
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          // Load player data when user signs in
          await loadPlayerData(session.user.id);
        } else {
          // Clear player data when user signs out
          setPlayer(null);
          setPlayerData(null);
        }
        
        setIsLoading(false);
      }
    );

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const loadPlayerData = async (userId) => {
    try {
      console.log('Loading player data for user ID:', userId);
      
      // Use shared dashboard service to get comprehensive player data
      console.log('🔄 Step 1: Loading dashboard data...');
      const dashboardService = serviceFactory.getDashboardService();
      const authUser = { id: userId };
      
      const dashboardData = await dashboardService.getPlayerDashboardData(authUser);
      console.log('✅ Step 1 complete: Dashboard data loaded');
      
      if (dashboardData.player) {
        // Get additional data for enhanced dashboard
        const matchesService = serviceFactory.getMatchesService();
        const leaderboardService = serviceFactory.getLeaderboardService();
        
        // Load player matches
        console.log('🔄 Step 2: Loading player matches...');
        const playerMatches = await matchesService.getPlayerMatchesByPlayerId(userId);
        console.log('✅ Step 2 complete: All player matches loaded:', playerMatches.length, 'matches');
        
        const upcomingMatches = playerMatches.filter(match => match.status === 'scheduled' || match.status === 'active' || match.status === 'in_progress');
        const completedMatches = playerMatches.filter(match => match.status === 'completed');
        
        console.log('Upcoming matches:', upcomingMatches.length);
        console.log('Completed matches:', completedMatches.length);
        console.log('Completed matches data:', completedMatches);
        
        // Get the most recent completed match (matching web dashboard logic)
        let lastCompletedMatch = null;
        if (completedMatches && completedMatches.length > 0) {
          // Get the most recent completed match (assuming they're sorted by date)
          lastCompletedMatch = completedMatches[0];
          console.log('Last completed match found:', lastCompletedMatch.match_name || 'Unnamed match');
        } else {
          console.log('No completed matches found');
        }
        
        // Load leaderboard data from player_statistics using proper RPC functions
        console.log('🔄 Step 3: Loading leaderboard data...');
        let playerLeaderboardEntry = null;
        let teamInfo = null;
        try {
          const playerLeaderboard = await leaderboardService.getPlayerLeaderboard();
          playerLeaderboardEntry = playerLeaderboard.find(entry => entry.player_id === userId);
          console.log('✅ Step 3 complete: Player leaderboard data loaded:', playerLeaderboardEntry ? 'Found entry' : 'No entry found');
          
          // Extract team information from leaderboard data
          if (playerLeaderboardEntry) {
            teamInfo = {
              team_id: playerLeaderboardEntry.team_id,
              team_name: playerLeaderboardEntry.team_name,
              player_position: playerLeaderboardEntry.team_position
            };
            console.log('Team info extracted:', teamInfo);
          }
        } catch (error) {
          console.warn('Failed to load player leaderboard data:', error);
          // This is expected if player_statistics table is empty
        }
        
        // If no team info from leaderboard, try to get it from team_players table
        if (!teamInfo) {
          try {
            console.log('Attempting to load team info from team_players table...');
            const { data: teamPlayerData, error: teamError } = await supabase
              .from('team_players')
              .select(`
                team_id,
                position,
                teams!inner (
                  id,
                  name
                )
              `)
              .eq('player_id', userId)
              .single();
              
            if (!teamError && teamPlayerData) {
              teamInfo = {
                team_id: teamPlayerData.team_id,
                team_name: teamPlayerData.teams.name,
                player_position: teamPlayerData.position
              };
              console.log('Team info loaded from team_players:', teamInfo);
            } else {
              console.log('No team info found in team_players table');
            }
          } catch (teamError) {
            console.warn('Failed to load team info from team_players:', teamError);
          }
        }
        
        setPlayer(dashboardData.player);
        setPlayerData({
          ...dashboardData,
          upcomingMatches: upcomingMatches.slice(0, 5), // Limit to 5 most recent
          recentMatches: completedMatches.slice(0, 5), // Limit to 5 most recent
          lastCompletedMatch, // Most recent completed match (matching web dashboard)
          playerLeaderboardEntry,
          teamInfo // Add team information for navigation
        });
        console.log('Comprehensive player data loaded successfully:', dashboardData.player.name);
      } else {
        console.log('No player found for user ID:', userId);
      }
    } catch (error) {
      console.error('Error loading player data:', error);
    }
  };

  const getInitialSession = async () => {
    try {
      console.log('🔍 Checking for existing session...');
      
      const { session } = await authService.getSession();
      console.log('📱 Initial session check:', session ? 'Found session' : 'No session');
      
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user?.id) {
        console.log('👤 Loading player data for user ID:', session.user.id);
        await loadPlayerData(session.user.id);
      } else {
        console.log('🚪 No user found - should show login screen');
      }
    } catch (error) {
      console.error('Error getting initial session:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const signIn = async (email, password) => {
    setIsLoading(true);
    try {
      const result = await authService.signIn(email, password);
      if (result.error) {
        throw result.error;
      }
      return { data: result.data, error: null };
    } catch (error) {
      console.error('Sign in error:', error);
      return { data: null, error };
    } finally {
      setIsLoading(false);
    }
  };

  const signUp = async (email, password, playerData = {}) => {
    setIsLoading(true);
    try {
      const result = await authService.signUp(email, password, playerData);
      if (result.error) {
        throw result.error;
      }
      return { data: result.data, error: null };
    } catch (error) {
      console.error('Sign up error:', error);
      return { data: null, error };
    } finally {
      setIsLoading(false);
    }
  };

  const signOut = async () => {
    setIsLoading(true);
    try {
      const result = await authService.signOut();
      if (result.error) {
        throw result.error;
      }
      // Clear local state
      setUser(null);
      setSession(null);
      setPlayer(null);
      setPlayerData(null);
      return { error: null };
    } catch (error) {
      console.error('Sign out error:', error);
      return { error };
    } finally {
      setIsLoading(false);
    }
  };

  const value = {
    user,
    session,
    player,
    playerData,
    isLoading,
    signIn,
    signUp,
    signOut,
    isAuthenticated: !!user,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};
