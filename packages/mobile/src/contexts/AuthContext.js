import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService, playerService, supabase, serviceFactory } from '../config/supabase';
import { notificationService } from '../services/notificationService';

const AuthContext = createContext({});

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

// Mobile-specific implementation of getPlayerFromAuth
const getPlayerFromAuth = async (supabaseClient, authUserId) => {
  try {
    console.log('🔍 Querying player_auth_mappings for auth_user_id:', authUserId);
    
    // Add timeout to prevent hanging
    const queryPromise = supabaseClient
      .from('player_auth_mappings')
      .select(`
        player_id,
        players!inner (
          id,
          name,
          email,
          phone,
          index,
          is_active,
          created_at,
          updated_at
        )
      `)
      .eq('auth_user_id', authUserId)
      .single();
    
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Player auth mapping query timeout')), 5000)
    );
    
    const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
    
    if (error) {
      console.log('❌ Player auth mapping error:', error.message);
      return null;
    }
    
    if (!data) {
      console.log('❌ No player auth mapping found');
      return null;
    }
    
    console.log('✅ Found linked player:', data.players?.name);
    return data.players;
  } catch (err) {
    console.log('❌ Exception in getPlayerFromAuth:', err.message);
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [session, setSession] = useState(null);
  const [player, setPlayer] = useState(null);
  const [playerData, setPlayerData] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLinked, setIsLinked] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  // Admin mode toggle state - persisted in AsyncStorage
  const [adminModeEnabled, setAdminModeEnabled] = useState(false);
  
  // Impersonation state
  const [isImpersonating, setIsImpersonating] = useState(false);
  const [impersonatedPlayer, setImpersonatedPlayer] = useState(null);
  const [originalPlayer, setOriginalPlayer] = useState(null);
  const [originalPlayerData, setOriginalPlayerData] = useState(null);
  
  // Load admin mode from storage on init
  useEffect(() => {
    const loadAdminMode = async () => {
      try {
        const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
        const stored = await AsyncStorage.getItem('adminModeEnabled');
        if (stored !== null) {
          setAdminModeEnabled(stored === 'true');
        }
      } catch (error) {
        console.log('Failed to load admin mode setting:', error);
      }
    };
    loadAdminMode();
  }, []);

  const toggleAdminMode = async () => {
    try {
      const { default: AsyncStorage } = await import('@react-native-async-storage/async-storage');
      const newValue = !adminModeEnabled;
      setAdminModeEnabled(newValue);
      await AsyncStorage.setItem('adminModeEnabled', newValue.toString());
      console.log(`🔧 Admin mode ${newValue ? 'ENABLED' : 'DISABLED'}`);
    } catch (error) {
      console.log('Failed to save admin mode setting:', error);
    }
  };

  useEffect(() => {
    // Get initial session
    getInitialSession();

    // Listen for auth changes
    const { data: { subscription } } = authService.onAuthStateChange(
      async (event, session) => {
        console.log('Auth state changed:', event, session?.user?.email);
        
        // Set loading true at start of auth change processing
        setIsLoading(true);
        
        setSession(session);
        setUser(session?.user ?? null);
        
        if (session?.user) {
          // Load player data when user signs in with timeout protection
          try {
            const loadPromise = loadPlayerData(session.user.id);
            const timeoutPromise = new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Player data load timeout in auth listener')), 15000)
            );
            await Promise.race([loadPromise, timeoutPromise]);
          } catch (error) {
            console.error('Error loading player data after auth change:', error);
            // Don't leave user stuck - they can retry or data will load on next screen
          }
        } else {
          // Clear player data when user signs out
          setPlayer(null);
          setPlayerData(null);
          setIsLinked(false);
          setIsAdmin(false);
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
      
      // First, check if user is linked to a player using the new mapping system
      console.log('🔄 Step 1: Checking player-auth mapping...');
      const linkedPlayer = await getPlayerFromAuth(supabase, userId);
      
      if (!linkedPlayer) {
        console.log('❌ No linked player found for auth user:', userId);
        console.log('ℹ️ User needs to complete player profile setup');
        // Don't sign out - let them complete profile setup
        setPlayer(null);
        setPlayerData(null);
        setIsLinked(false);
        setIsAdmin(false);
        return;
      }
      
      console.log('✅ Step 1 complete: Found linked player:', linkedPlayer.name);
      setIsLinked(true);
      
      // Use the linked player ID to get comprehensive dashboard data
      console.log('🔄 Step 2: Loading dashboard data...');
      const dashboardService = serviceFactory.getDashboardService();
      const authUser = { id: linkedPlayer.id }; // Use the linked player ID instead of auth user ID
      
      const dashboardData = await dashboardService.getPlayerDashboardData(authUser);
      console.log('✅ Step 2 complete: Dashboard data loaded');
      
      if (dashboardData.player) {
        // Get additional data for enhanced dashboard
        const matchesService = serviceFactory.getMatchesService();
        const leaderboardService = serviceFactory.getLeaderboardService();
        
        // Load player matches using the linked player ID
        console.log('🔄 Step 3: Loading player matches...');
        const playerMatches = await matchesService.getPlayerMatchesByPlayerId(linkedPlayer.id);
        console.log('✅ Step 3 complete: All player matches loaded:', playerMatches.length, 'matches');
        
        const completedMatches = playerMatches.filter(match => match.status === 'completed');
        const activeStatuses = ['in_progress', 'active', 'scheduled', 'upcoming'];
        const statusPriority = {
          in_progress: 0,
          active: 0,
        };
        
        // Build sorted list of upcoming matches with consistent prioritization
        const upcomingMatches = playerMatches
          .filter(match => activeStatuses.includes(match.status))
          .sort((a, b) => {
            const priorityA = statusPriority[a.status] ?? 1;
            const priorityB = statusPriority[b.status] ?? 1;

            if (priorityA !== priorityB) {
              return priorityA - priorityB;
            }

            const weekA = a.week_number ?? Number.MAX_SAFE_INTEGER;
            const weekB = b.week_number ?? Number.MAX_SAFE_INTEGER;
            if (weekA !== weekB) return weekA - weekB;
            
            const dateA = new Date(a.tee_time || a.match_date || a.created_at || 0).getTime();
            const dateB = new Date(b.tee_time || b.match_date || b.created_at || 0).getTime();
            return dateA - dateB;
          });
        
        console.log('🎯 Match filtering:');
        console.log('  Active matches:', upcomingMatches.map(m => ({
          opponent: m.opponent_name,
          status: m.status,
          week: m.week_number,
        })));
        console.log('  Completed matches:', completedMatches.length);
        console.log('📋 Final upcoming matches order:', upcomingMatches.map(m => `${m.opponent_name} (status: ${m.status}, week: ${m.week_number})`));

        // Get the most recent completed match (matching web dashboard logic)
        let lastCompletedMatch = null;
        if (completedMatches && completedMatches.length > 0) {
          // Get the most recent completed match (assuming they're sorted by date)
          lastCompletedMatch = completedMatches[0];
          console.log('Last completed match found:', lastCompletedMatch.match_name || 'Unnamed match');
        } else {
          console.log('No completed matches found');
        }
        
        // Calculate leaderboard stats from already-loaded match data (no additional RPC call needed!)
        console.log('🔄 Step 4: Calculating player leaderboard stats from existing match data...');
        let playerLeaderboardEntry = null;
        let teamInfo = null;
        try {
          if (playerMatches && playerMatches.length > 0) {
            // Calculate basic stats from already-loaded player matches
            const totalPoints = completedMatches.reduce((sum, match) => sum + (match.points_earned || 0), 0);
            const matchesPlayed = completedMatches.length;
            const avgPoints = matchesPlayed > 0 ? (totalPoints / matchesPlayed) : 0;
            
            playerLeaderboardEntry = {
              player_id: linkedPlayer.id,
              player_name: linkedPlayer.name,
              total_points: totalPoints,
              matches_played: matchesPlayed,
              avg_points: avgPoints,
              team_id: playerMatches[0]?.team_id || null,
              team_name: playerMatches[0]?.team_name || null,
              team_position: playerMatches[0]?.team_position || null
            };
            
            console.log('✅ Step 4 complete: Player stats calculated from existing data:', {
              totalPoints,
              matchesPlayed,
              avgPoints: avgPoints.toFixed(2)
            });
          } else {
            console.log('✅ Step 4 complete: No match data for leaderboard stats');
          }
          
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
        
        // If no team info from leaderboard, try to get it from team_players table for active season
        if (!teamInfo) {
          try {
            console.log('Attempting to load team info from team_players table for active season...');
            
            // First get the active season with its type
            const { data: activeSeason, error: seasonError } = await supabase
              .from('seasons')
              .select('id, season_type')
              .eq('is_active', true)
              .single();

            if (seasonError || !activeSeason) {
              console.log('No active season found, not loading team info');
            } else {
              console.log('Active season found:', activeSeason.id, 'Type:', activeSeason.season_type);
              
              // For individual seasons, don't require a completed draft
              const isIndividualSeason = activeSeason.season_type === 'individual';
              
              let shouldLoadTeamInfo = isIndividualSeason;
              
              if (!isIndividualSeason) {
                // For team-based seasons, check if there's a completed draft
                const { data: completedDraft, error: draftError } = await supabase
                  .from('drafts')
                  .select('id, status')
                  .eq('season_id', activeSeason.id)
                  .eq('status', 'completed')
                  .single();

                if (draftError || !completedDraft) {
                  console.log('No completed draft found for team-based season, not loading team info');
                  shouldLoadTeamInfo = false;
                } else {
                  shouldLoadTeamInfo = true;
                }
              }
              
              // Get player's team info for the active season (only if appropriate)
              if (shouldLoadTeamInfo) {
                const { data: teamPlayerData, error: teamError } = await supabase
                  .from('team_players')
                  .select(`
                    team_id,
                    position,
                    teams!inner (
                      id,
                      name,
                      season_id
                    )
                  `)
                  .eq('player_id', linkedPlayer.id)
                  .eq('teams.season_id', activeSeason.id)
                  .single();
                  
                if (!teamError && teamPlayerData) {
                  teamInfo = {
                    team_id: teamPlayerData.team_id,
                    team_name: teamPlayerData.teams.name,
                    player_position: teamPlayerData.position,
                    season_id: activeSeason.id,
                    season_type: activeSeason.season_type
                  };
                  console.log('Team info loaded from team_players for active season:', teamInfo);
                } else {
                  console.log('No team info found in active season. Error:', teamError?.message || 'No records');
                }
              }
            }
          } catch (teamError) {
            console.warn('Failed to load team info from team_players:', teamError);
          }
        }
        
        setPlayer(dashboardData.player);
        setPlayerData({
          ...dashboardData,
          upcomingMatches: upcomingMatches.slice(0, 5), // Already sorted by priority
          recentMatches: completedMatches.slice(0, 5), // Limit to 5 most recent
          lastCompletedMatch, // Most recent completed match (matching web dashboard)
          playerLeaderboardEntry,
          teamInfo // Add team information for navigation
        });
        console.log('Comprehensive player data loaded successfully:', dashboardData.player.name);
        
        // Check admin status using the same RPC function as web app
        console.log('🔄 Step 5: Checking admin status for player:', linkedPlayer.id, linkedPlayer.name);
        try {
          const { data: adminStatus, error: adminError } = await supabase
            .rpc('is_admin', { p_player_id: linkedPlayer.id });
          
          console.log('🔧 is_admin RPC result:', { adminStatus, adminError, playerId: linkedPlayer.id });
          
          if (adminError) {
            console.warn('❌ Failed to check admin status:', adminError);
            setIsAdmin(false);
          } else {
            console.log('✅ Step 5 complete: Admin status:', adminStatus, '- Setting isAdmin to:', adminStatus || false);
            setIsAdmin(adminStatus || false);
          }
        } catch (error) {
          console.warn('❌ Error checking admin status:', error);
          setIsAdmin(false);
        }
        
        // Register for push notifications
        console.log('🔄 Step 6: Registering for push notifications...');
        try {
          await notificationService.registerForPushNotifications(linkedPlayer.id);
          console.log('✅ Step 6 complete: Push notifications registered');
        } catch (error) {
          console.warn('❌ Failed to register for push notifications:', error);
        }
      } else {
        console.log('No dashboard data found for linked player:', linkedPlayer.id);
        setPlayer(null);
        setPlayerData(null);
        setIsLinked(false);
        setIsAdmin(false);
      }
    } catch (error) {
      console.error('Error loading player data:', error);
      setPlayer(null);
      setPlayerData(null);
      setIsLinked(false);
      setIsAdmin(false);
    }
  };

  const getInitialSession = async () => {
    try {
      console.log('🔍 Checking for existing session...');
      
      // Add timeout to prevent hanging on first load
      const sessionPromise = authService.getSession();
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Session check timeout')), 10000)
      );
      
      const { session } = await Promise.race([sessionPromise, timeoutPromise]);
      console.log('📱 Initial session check:', session ? 'Found session' : 'No session');
      
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user?.id) {
        console.log('👤 Loading player data for user ID:', session.user.id);
        // Load player data with timeout
        const playerPromise = loadPlayerData(session.user.id);
        const playerTimeout = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Player data load timeout')), 10000)
        );
        
        try {
          await Promise.race([playerPromise, playerTimeout]);
        } catch (playerError) {
          console.warn('⚠️ Player data load failed or timed out:', playerError.message);
          // Continue anyway - user can retry or data will load on next screen
        }
      } else {
        console.log('🚪 No user found - should show login screen');
      }
    } catch (error) {
      console.error('Error getting initial session:', error);
      // On timeout or error, still allow app to continue
      setSession(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const signIn = async (email, password) => {
    setIsLoading(true);
    try {
      console.log('🔐 Attempting sign in for:', email);
      const result = await authService.signIn(email, password);
      if (result.error) {
        throw result.error;
      }
      console.log('✅ Sign in successful, waiting for auth state change...');
      // Don't set isLoading = false here - the auth state change listener will handle it
      // after player data is loaded
      return { data: result.data, error: null };
    } catch (error) {
      console.error('Sign in error:', error);
      // Only set loading false on error since auth listener won't fire
      setIsLoading(false);
      return { data: null, error };
    }
  };

  const signUp = async (email, password, playerData = {}) => {
    setIsLoading(true);
    try {
      console.log('📝 Attempting sign up for:', email);
      const result = await authService.signUp(email, password, playerData);
      if (result.error) {
        throw result.error;
      }
      console.log('✅ Sign up successful, waiting for auth state change...');
      // Don't set isLoading = false here - the auth state change listener will handle it
      return { data: result.data, error: null };
    } catch (error) {
      console.error('Sign up error:', error);
      // Only set loading false on error since auth listener won't fire
      setIsLoading(false);
      return { data: null, error };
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
      setIsLinked(false);
      return { error: null };
    } catch (error) {
      console.error('Sign out error:', error);
      return { error };
    } finally {
      setIsLoading(false);
    }
  };

  // Admin status is now managed via state and checked properly in loadPlayerData

  // Impersonate another player (admin only)
  const impersonatePlayer = async (targetPlayer) => {
    if (!isAdmin) {
      console.error('Only admins can impersonate players');
      return;
    }
    
    try {
      if (targetPlayer) {
        // Store original player before impersonating
        setOriginalPlayer(player);
        setOriginalPlayerData(playerData);
        setImpersonatedPlayer(targetPlayer);
        setPlayer(targetPlayer);
        // Clear player data - it will show limited info for impersonated player
        setPlayerData({
          ...playerData,
          player: targetPlayer,
        });
        setIsImpersonating(true);
        console.log(`🎭 Now impersonating: ${targetPlayer.name}`);
      } else {
        console.error('Player not found');
      }
    } catch (error) {
      console.error('Failed to impersonate player:', error);
    }
  };

  // Stop impersonating and restore original player
  const stopImpersonating = () => {
    if (originalPlayer) {
      setPlayer(originalPlayer);
      setPlayerData(originalPlayerData);
      console.log(`🎭 Stopped impersonating, restored: ${originalPlayer.name}`);
    }
    setImpersonatedPlayer(null);
    setOriginalPlayer(null);
    setOriginalPlayerData(null);
    setIsImpersonating(false);
  };

  const value = {
    user,
    session,
    player,
    playerData,
    isLoading,
    isLinked,
    isAdmin,
    adminModeEnabled,
    toggleAdminMode,
    // Impersonation
    isImpersonating,
    impersonatedPlayer,
    originalPlayer,
    impersonatePlayer,
    stopImpersonating,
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
