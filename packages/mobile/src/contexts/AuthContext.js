import React, { createContext, useContext, useEffect, useState } from 'react';
import { authService, playerService, supabase, serviceFactory } from '../config/supabase';
import { notificationService } from '../services/notificationService';

const AuthContext = createContext({});

// Set to true for verbose auth debugging; false for production
const DEBUG_AUTH = __DEV__;
const log = (...args) => DEBUG_AUTH && console.log(...args);
const warn = (...args) => console.warn(...args);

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
    log('🔍 Querying player_auth_mappings for auth_user_id:', authUserId);
    
    const queryPromise = supabaseClient
      .from('player_auth_mappings')
      .select(`
        player_id,
        players!inner (
          id, name, email, phone, index, is_active, created_at, updated_at
        )
      `)
      .eq('auth_user_id', authUserId)
      .single();
    
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('Player auth mapping query timeout')), 5000)
    );
    
    const { data, error } = await Promise.race([queryPromise, timeoutPromise]);
    
    if (error || !data) {
      log('❌ Player auth mapping error:', error?.message || 'No data');
      return null;
    }
    
    log('✅ Found linked player:', data.players?.name);
    return data.players;
  } catch (err) {
    log('❌ Exception in getPlayerFromAuth:', err.message);
    return null;
  }
};

// Process match data into upcoming/completed/last-completed
const processMatches = (playerMatches) => {
  const completedMatches = playerMatches.filter(m => m.status === 'completed');
  const activeStatuses = ['in_progress', 'active', 'scheduled', 'upcoming'];
  const statusPriority = { in_progress: 0, active: 0 };

  const upcomingMatches = playerMatches
    .filter(m => activeStatuses.includes(m.status))
    .sort((a, b) => {
      const pA = statusPriority[a.status] ?? 1;
      const pB = statusPriority[b.status] ?? 1;
      if (pA !== pB) return pA - pB;

      const wA = a.week_number ?? Number.MAX_SAFE_INTEGER;
      const wB = b.week_number ?? Number.MAX_SAFE_INTEGER;
      if (wA !== wB) return wA - wB;

      // tee_time is a time-only string ("HH:MM:SS") — not a full timestamp.
      // Sort by match date first, then by tee_time string (lexicographic is fine for HH:MM:SS).
      const dateA = a.date || a.match_date || a.created_at || '';
      const dateB = b.date || b.match_date || b.created_at || '';
      if (dateA !== dateB) return dateA < dateB ? -1 : 1;
      return (a.tee_time || '') < (b.tee_time || '') ? -1 : 1;
    });

  const lastCompletedMatch = completedMatches.length > 0 ? completedMatches[0] : null;

  return { upcomingMatches, completedMatches, lastCompletedMatch };
};

// Calculate leaderboard stats from existing match data (no additional RPC)
const calcLeaderboardStats = (linkedPlayer, completedMatches, playerMatches) => {
  if (!playerMatches.length) return { entry: null, teamInfo: null };

  const matchesPlayed = completedMatches.length;
  // Use player_id to determine which side is the current player, since mobile does not flip
  // match fields the way the web/core normalizeMatchPerspective does.
  const totalPoints = completedMatches.reduce((sum, m) => {
    const isRowPlayer = String(m.player_id) === String(linkedPlayer.id);
    return sum + ((isRowPlayer ? m.points : m.opponent_points) || 0);
  }, 0);
  const matchesWon = completedMatches.filter(m => {
    const isRowPlayer = String(m.player_id) === String(linkedPlayer.id);
    const myPts = (isRowPlayer ? m.points : m.opponent_points) || 0;
    const theirPts = (isRowPlayer ? m.opponent_points : m.points) || 0;
    return myPts > theirPts;
  }).length;

  const firstMatch = playerMatches[0];
  const firstIsRowPlayer = firstMatch ? String(firstMatch.player_id) === String(linkedPlayer.id) : true;
  const myTeamId = firstIsRowPlayer
    ? (firstMatch?.player_team_id || firstMatch?.team_id || null)
    : (firstMatch?.opponent_team_id || null);
  const myTeamName = firstIsRowPlayer
    ? (firstMatch?.player_team_name || firstMatch?.team_name || null)
    : (firstMatch?.opponent_team_name || null);
  const entry = {
    player_id: linkedPlayer.id,
    player_name: linkedPlayer.name,
    total_points: totalPoints,
    matches_played: matchesPlayed,
    matches_won: matchesWon,
    avg_points: matchesPlayed > 0 ? totalPoints / matchesPlayed : 0,
    team_id: myTeamId,
    team_name: myTeamName,
    team_position: firstMatch?.team_position || null,
  };

  const teamInfo = entry.team_id ? {
    team_id: entry.team_id,
    team_name: entry.team_name,
    player_position: entry.team_position,
  } : null;

  return { entry, teamInfo };
};

// Load team info from team_players table for the active season
const loadTeamInfoForSeason = async (supabaseClient, playerId) => {
  try {
    const { data: activeSeason, error: seasonError } = await supabaseClient
      .from('seasons')
      .select('id, season_type')
      .eq('is_active', true)
      .single();

    if (seasonError || !activeSeason) return null;

    const isIndividualSeason = activeSeason.season_type === 'individual';
    let shouldLoad = isIndividualSeason;

    if (!isIndividualSeason) {
      const { data: completedDraft, error: draftError } = await supabaseClient
        .from('drafts')
        .select('id, status')
        .eq('season_id', activeSeason.id)
        .eq('status', 'completed')
        .single();
      shouldLoad = !draftError && !!completedDraft;
    }

    if (!shouldLoad) return null;

    const { data: teamPlayerData, error: teamError } = await supabaseClient
      .from('team_players')
      .select(`team_id, position, teams!inner (id, name, season_id)`)
      .eq('player_id', playerId)
      .eq('teams.season_id', activeSeason.id)
      .single();

    if (teamError || !teamPlayerData) return null;

    return {
      team_id: teamPlayerData.team_id,
      team_name: teamPlayerData.teams.name,
      player_position: teamPlayerData.position,
      season_id: activeSeason.id,
      season_type: activeSeason.season_type,
    };
  } catch (err) {
    warn('Failed to load team info from team_players:', err);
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
  const isImpersonatingRef = React.useRef(false);
  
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
        log('Failed to load admin mode setting:', error);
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
      log(`🔧 Admin mode ${newValue ? 'ENABLED' : 'DISABLED'}`);
    } catch (error) {
      warn('Failed to save admin mode setting:', error);
    }
  };

  useEffect(() => {
    // Get initial session
    getInitialSession();

    // Listen for auth changes
    const { data: { subscription } } = authService.onAuthStateChange(
      async (event, session) => {
        log('Auth state changed:', event, session?.user?.email);

        // TOKEN_REFRESHED and INITIAL_SESSION are background/startup events.
        // TOKEN_REFRESHED just rotates tokens — player data hasn't changed and
        // re-running the full load risks a timeout that incorrectly clears state.
        // INITIAL_SESSION is already handled by getInitialSession() above.
        if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          setSession(session);
          setUser(session?.user ?? null);
          return;
        }

        setIsLoading(true);
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          // Skip loading player data if currently impersonating (preserves impersonated state)
          if (isImpersonatingRef.current) {
            setIsLoading(false);
            return;
          }
          try {
            const loadPromise = loadPlayerData(session.user.id);
            const timeoutPromise = new Promise((_, reject) =>
              setTimeout(() => reject(new Error('Player data load timeout in auth listener')), 15000)
            );
            await Promise.race([loadPromise, timeoutPromise]);
          } catch (error) {
            console.error('Error loading player data after auth change:', error);
          }
        } else {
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
      log('Loading player data for user ID:', userId);
      
      // Step 1: Check player-auth mapping
      const linkedPlayer = await getPlayerFromAuth(supabase, userId);
      
      if (!linkedPlayer) {
        log('❌ No linked player found — user needs profile setup');
        setPlayer(null);
        setPlayerData(null);
        setIsLinked(false);
        setIsAdmin(false);
        return;
      }
      
      setIsLinked(true);
      
      // Step 2: Load dashboard + matches in parallel
      const dashboardService = serviceFactory.getDashboardService();
      const matchesService = serviceFactory.getMatchesService();
      
      const [dashboardData, playerMatches] = await Promise.all([
        dashboardService.getPlayerDashboardData({ id: linkedPlayer.id }),
        matchesService.getPlayerMatchesByPlayerId(linkedPlayer.id),
      ]);
      
      if (!dashboardData.player) {
        log('No dashboard data found for linked player:', linkedPlayer.id);
        setPlayer(null);
        setPlayerData(null);
        setIsLinked(false);
        setIsAdmin(false);
        return;
      }

      // Step 3: Process match data (sync — no network)
      const { upcomingMatches, completedMatches, lastCompletedMatch } = processMatches(playerMatches);
      log('Matches:', playerMatches.length, 'total,', upcomingMatches.length, 'upcoming,', completedMatches.length, 'completed');

      // Step 4: Calculate leaderboard stats + team info
      const { entry: calcEntry, teamInfo: lbTeamInfo } =
        calcLeaderboardStats(linkedPlayer, completedMatches, playerMatches);
      let teamInfo = lbTeamInfo;
      if (!teamInfo) {
        teamInfo = await loadTeamInfoForSeason(supabase, linkedPlayer.id);
      }
      const teamIdForRank = calcEntry?.team_id || teamInfo?.team_id || null;
      const teamRank = teamIdForRank
        ? await serviceFactory.getLeaderboardService().getTeamRank(teamIdForRank).catch(() => null)
        : null;
      const playerLeaderboardEntry = calcEntry ? {
        ...calcEntry,
        team_id: calcEntry.team_id || teamInfo?.team_id || null,
        team_name: calcEntry.team_name || teamInfo?.team_name || null,
        team_rank: teamRank,
      } : null;
      
      // Set player state before starting background tasks
      setPlayer(dashboardData.player);
      setPlayerData({
        ...dashboardData,
        upcomingMatches: upcomingMatches.slice(0, 5),
        recentMatches: completedMatches.slice(0, 5),
        lastCompletedMatch,
        playerLeaderboardEntry,
        teamInfo,
      });
      log('Player data loaded:', dashboardData.player.name);
      
      // Step 5: Admin check + push notifications in parallel (non-blocking for UI)
      const [adminResult] = await Promise.allSettled([
        supabase.rpc('is_admin', { p_player_id: linkedPlayer.id }),
        notificationService.registerForPushNotifications(linkedPlayer.id),
      ]);
      
      if (adminResult.status === 'fulfilled') {
        const { data: adminStatus, error: adminError } = adminResult.value;
        setIsAdmin(!adminError && (adminStatus || false));
        log('Admin status:', adminStatus);
      } else {
        warn('Admin check failed:', adminResult.reason);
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
      log('🔍 Checking for existing session...');
      
      const sessionPromise = authService.getSession();
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Session check timeout')), 10000)
      );
      
      const { session } = await Promise.race([sessionPromise, timeoutPromise]);
      log('📱 Initial session:', session ? 'found' : 'none');
      
      setSession(session);
      setUser(session?.user ?? null);
      
      if (session?.user?.id) {
        const playerPromise = loadPlayerData(session.user.id);
        const playerTimeout = new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Player data load timeout')), 10000)
        );
        
        try {
          await Promise.race([playerPromise, playerTimeout]);
        } catch (playerError) {
          warn('⚠️ Player data load failed or timed out:', playerError.message);
        }
      }
    } catch (error) {
      console.error('Error getting initial session:', error);
      setSession(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const signIn = async (email, password) => {
    setIsLoading(true);
    try {
      log('🔐 Attempting sign in for:', email);
      const result = await authService.signIn(email, password);
      if (result.error) throw result.error;
      log('✅ Sign in successful');
      return { data: result.data, error: null };
    } catch (error) {
      console.error('Sign in error:', error);
      setIsLoading(false);
      return { data: null, error };
    }
  };

  const signUp = async (email, password, playerData = {}) => {
    setIsLoading(true);
    try {
      log('📝 Attempting sign up for:', email);
      const result = await authService.signUp(email, password, playerData);
      if (result.error) throw result.error;
      log('✅ Sign up successful');
      // Clear loading immediately — email confirmation is async and the app
      // must not spin indefinitely waiting for the user to check their inbox.
      setIsLoading(false);
      return { data: result.data, error: null };
    } catch (error) {
      console.error('Sign up error:', error);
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

  // Helper kept for backward compatibility - now returns raw DB order without flipping
  const orientMatchesForPlayer = (matches) => {
    return matches;
  };

  // Impersonate another player (admin only) — does a full data reload for the target
  const impersonatePlayer = async (targetPlayer) => {
    if (!isAdmin) return;
    if (!targetPlayer) return;

    try {
      // Save original state before switching
      setOriginalPlayer(player);
      setOriginalPlayerData(playerData);
      setIsImpersonating(true);
      isImpersonatingRef.current = true;
      setImpersonatedPlayer(targetPlayer);

      // Full data reload for the target player
      const dashboardService = serviceFactory.getDashboardService();
      const matchesService = serviceFactory.getMatchesService();

      const [dashboardData, playerMatches] = await Promise.all([
        dashboardService.getPlayerDashboardData({ id: targetPlayer.id }),
        matchesService.getPlayerMatchesByPlayerId(targetPlayer.id),
      ]);

      // Use raw DB order (no orientation flipping)
      const orientedMatches = orientMatchesForPlayer(playerMatches);
      
      const { upcomingMatches, completedMatches, lastCompletedMatch } = processMatches(orientedMatches);
      const { entry: calcEntry2, teamInfo: lbTeamInfo } =
        calcLeaderboardStats(targetPlayer, completedMatches, orientedMatches);
      let teamInfo = lbTeamInfo;
      if (!teamInfo) {
        teamInfo = await loadTeamInfoForSeason(supabase, targetPlayer.id);
      }
      const teamIdForRank2 = calcEntry2?.team_id || teamInfo?.team_id || null;
      const teamRank2 = teamIdForRank2
        ? await serviceFactory.getLeaderboardService().getTeamRank(teamIdForRank2).catch(() => null)
        : null;
      const playerLeaderboardEntry = calcEntry2 ? {
        ...calcEntry2,
        team_id: calcEntry2.team_id || teamInfo?.team_id || null,
        team_name: calcEntry2.team_name || teamInfo?.team_name || null,
        team_rank: teamRank2,
      } : null;

      const impersonatedPlayerRecord = dashboardData?.player || targetPlayer;
      setPlayer(impersonatedPlayerRecord);
      setPlayerData({
        ...dashboardData,
        upcomingMatches: upcomingMatches.slice(0, 5),
        recentMatches: completedMatches.slice(0, 5),
        lastCompletedMatch,
        playerLeaderboardEntry,
        teamInfo,
      });

      log(`🎭 Now impersonating: ${impersonatedPlayerRecord.name} (full data loaded)`);
    } catch (error) {
      console.error('Failed to impersonate player:', error);
      // Roll back on failure
      setIsImpersonating(false);
      isImpersonatingRef.current = false;
      setImpersonatedPlayer(null);
      setOriginalPlayer(null);
      setOriginalPlayerData(null);
    }
  };

  // Stop impersonating and restore original player
  const stopImpersonating = () => {
    if (originalPlayer) {
      setPlayer(originalPlayer);
      setPlayerData(originalPlayerData);
      log(`🎭 Stopped impersonating, restored: ${originalPlayer.name}`);
    }
    setImpersonatedPlayer(null);
    setOriginalPlayer(null);
    setOriginalPlayerData(null);
    setIsImpersonating(false);
    isImpersonatingRef.current = false;
  };

  // Re-fetch matches and update playerData.upcomingMatches / recentMatches in place.
  // Called by Dashboard on pull-to-refresh so tee time changes appear without re-login.
  const refreshMatches = async () => {
    const currentPlayer = player;
    if (!currentPlayer?.id) return;
    try {
      const matchesService = serviceFactory.getMatchesService();
      const playerMatches = await matchesService.getPlayerMatchesByPlayerId(currentPlayer.id);
      const { upcomingMatches, completedMatches, lastCompletedMatch } = processMatches(playerMatches);
      setPlayerData(prev => prev ? {
        ...prev,
        upcomingMatches: upcomingMatches.slice(0, 5),
        recentMatches: completedMatches.slice(0, 5),
        lastCompletedMatch,
      } : prev);
    } catch {
      // Non-critical; ignore errors
    }
  };

  // Called by PlayerSetupScreen after successfully linking a player profile,
  // so the app can transition out of setup without requiring a sign-out/sign-in.
  const refreshPlayerLink = async () => {
    if (!user?.id) return;
    setIsLoading(true);
    try {
      await loadPlayerData(user.id);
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
    refreshMatches,
    refreshPlayerLink,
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
