import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Network from 'expo-network';
import { serviceFactory, supabase, tournamentService } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { Colors, Spacing, BorderRadius, Typography } from '../styles/CommonStyles';
import TournamentHoleView from '../components/golf/TournamentHoleView';
import TournamentHorizontalView from '../components/golf/TournamentHorizontalView';
import { getTeamColors, getDefaultTeamColors } from '../services/teamColorService';
import { formatTeeTime } from '../utils/dateUtils';

// Match format labels
const MatchFormatLabels = {
  'singles': 'Singles',
  'best_ball': 'Best Ball',
  'shamble': 'Shamble',
  'alternate_shot': 'Alternate Shot',
  'foursome': 'Foursome',
};

// Get format multiplier for handicap calculation
const getFormatMultiplier = (matchFormat) => {
  switch ((matchFormat || '').toLowerCase()) {
    case 'shamble':
      return 0.75;
    case 'best_ball':
    case 'fourball':
      return 0.85;
    case 'scramble':
      return 0.35;
    case 'singles':
    case 'individual':
    default:
      return 1.0;
  }
};

// Calculate course handicap using USGA formula.
// SAPS player indexes are 9-hole, always doubled here for 18-hole CH math.
// Team Cup sessions are always 18 holes, so doubling is unconditional —
// previously this was gated on matchFormat being one of best_ball/shamble/
// scramble, which incorrectly skipped singles/fourball/foursomes/individual.
const calculateCourseHandicap = (indexOverride, multiplier, slope, rating, par = 72) => {
  if (indexOverride == null || slope == null || rating == null) return null;
  const adjustedIndex = indexOverride * 2 * multiplier;
  return Math.round((adjustedIndex * slope) / 113 + (rating - par));
};

/**
 * TournamentScorecardScreen - Displays and allows editing of tournament match scores
 */
const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: colors.textSecondary,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: Typography.md,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },
  header: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  teamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  teamContainer: {
    flex: 1,
    alignItems: 'center',
  },
  teamLabel: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  teamName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  vsText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginHorizontal: Spacing.md,
  },
  formatText: {
    fontSize: Typography.sm,
    color: Colors.primary,
    textAlign: 'center',
    fontWeight: '500',
  },
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: colors.cardBackground,
    padding: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    gap: Spacing.sm,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: Colors.primary,
  },
  toggleText: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: Colors.textOnPrimary,
  },
  scorecardContainer: {
    flex: 1,
  },
  scorecardContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  emptyText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
  },
  saveContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  saveButton: {
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },
  saveContainerLandscape: {
    position: 'absolute',
    top: '40%',
    zIndex: 100,
  },
  saveButtonLandscape: {
    backgroundColor: Colors.warning,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  saveButtonTextLandscape: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textOnPrimary,
    textAlign: 'center',
    lineHeight: 13,
  },
  offlineBanner: {
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  offlineBannerText: {
    color: colors.textPrimary,
    fontSize: Typography.sm,
    fontWeight: '500',
  },
  syncingBanner: {
    backgroundColor: Colors.info,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  syncingBannerText: {
    color: Colors.white,
    fontSize: Typography.sm,
    fontWeight: '500',
  },
  teeTimeBanner: {
    backgroundColor: Colors.gray100,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  teeTimeText: {
    color: colors.textPrimary,
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  confirmationSection: {
    backgroundColor: colors.cardBackground,
    padding: Spacing.md,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  confirmationTitle: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  confirmationTeams: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  confirmationTeamBox: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.backgroundSecondary,
  },
  confirmationTeamBoxConfirmed: {
    borderColor: Colors.success,
    backgroundColor: Colors.successLight || '#e8f5e9',
  },
  confirmationTeamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  confirmationTeamIcon: {
    fontSize: 16,
    marginRight: Spacing.xs,
  },
  confirmationTeamName: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
  },
  confirmationConfirmedBy: {
    fontSize: Typography.sm,
    color: Colors.success,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  confirmationTimestamp: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  confirmationPending: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  confirmButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
  },
  confirmButtonAway: {
    backgroundColor: Colors.secondary || Colors.primary,
  },
  confirmButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  confirmationWarning: {
    fontSize: Typography.xs,
    color: Colors.warning,
    fontStyle: 'italic',
  },
  confirmationCompleted: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  confirmationCompletedIcon: {
    fontSize: 20,
    marginRight: Spacing.sm,
  },
  confirmationCompletedText: {
    fontSize: Typography.md,
    color: Colors.success,
    fontWeight: '600',
  },
});

export default function TournamentScorecardScreen({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { sessionMatchId, tournamentId, tournamentName } = route.params;
  const { user, playerData, isAdmin, adminModeEnabled } = useAuth();
  const insets = useSafeAreaInsets();
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  
  // Orientation detection - auto-switch to horizontal in landscape
  const [isLandscape, setIsLandscape] = useState(() => {
    const { width, height } = Dimensions.get('window');
    return width > height;
  });
  
  // Data states
  const [sessionMatch, setSessionMatch] = useState(null);
  const [tournament, setTournament] = useState(null);
  const [courseHoles, setCourseHoles] = useState([]);
  const [courseName, setCourseName] = useState(null);
  const [players, setPlayers] = useState([]);
  const [sessionDate, setSessionDate] = useState(null); // tournament_days.date for this session
  const [teams, setTeams] = useState({ home: null, away: null });
  const [scores, setScores] = useState({}); // { playerId: { holeNumber: score } }
  const [homeShambleDrives, setHomeShambleDrives] = useState({}); // { [holeNumber]: playerId | null }
  const [awayShambleDrives, setAwayShambleDrives] = useState({}); // { [holeNumber]: playerId | null }
  const [teamColors, setTeamColors] = useState(getDefaultTeamColors()); // { home: { primary, light }, away: { primary, light } }
  const [hasChanges, setHasChanges] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  
  // Match result and confirmation states
  const [matchResult, setMatchResult] = useState(null);
  const [confirming, setConfirming] = useState(false);
  
  // Real-time subscription ref
  const subscriptionRef = useRef(null);

  // Orientation detection - listen for dimension changes
  useEffect(() => {
    const updateOrientation = ({ window }) => {
      const newIsLandscape = window.width > window.height;
      if (newIsLandscape !== isLandscape) {
        setIsLandscape(newIsLandscape);
      }
    };
    
    const subscription = Dimensions.addEventListener('change', updateOrientation);
    return () => subscription?.remove();
  }, [isLandscape]);

  // Check if current user can edit. Upcoming sessions are view-only until the
  // session date; admins in admin mode are exempt. Editable on the date and after.
  const canAdminEdit = isAdmin && adminModeEnabled;
  const sessionLocked = !!sessionDate && !canAdminEdit &&
    new Date().toLocaleDateString('en-CA') < String(sessionDate).slice(0, 10);
  const canEdit = canAdminEdit ||
    (players.some(p => p.playerId === playerData?.id) && !sessionLocked);

  // Fetch all data
  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const tournamentService = serviceFactory.getTournamentService();

      // Fetch session match
      const { data: matchData, error: matchError } = 
        await tournamentService.getSessionMatchById(sessionMatchId);
      
      if (matchError || !matchData) {
        setError('Match not found');
        return;
      }
      setSessionMatch(matchData);

      // Fetch tournament
      const { data: tournamentData } = 
        await tournamentService.getTournamentById(matchData.tournament_id);
      setTournament(tournamentData);

      // Fetch day schedule for course info (same as web)
      const { data: dayData } = await supabase
        .from('tournament_days')
        .select('*, course:courses(*)')
        .eq('id', matchData.tournament_day_id)
        .single();
      
      const selectedCourseName = dayData?.course?.name || tournamentData?.course?.name || null;
      setCourseName(selectedCourseName);
      setSessionDate(dayData?.date ?? null);

      // Get player metadata for tee info
      const metadata = matchData.metadata || {};
      const allMatchPlayers = [...(metadata.home_players || []), ...(metadata.away_players || [])];

      // Load saved shamble drives from metadata if present
      const savedHomeDrives = metadata.home_shamble_drives || {};
      const savedAwayDrives = metadata.away_shamble_drives || {};
      setHomeShambleDrives(savedHomeDrives);
      setAwayShambleDrives(savedAwayDrives);
      
      // Determine primary tee for displaying course par (use first assigned tee, same as web)
      const playerTeeIds = allMatchPlayers
        .map(p => p.tee_id)
        .filter(Boolean);
      const primaryTeeId = playerTeeIds[0] || null;
      
      // Determine course ID with proper fallback chain (same as web)
      const courseId = matchData.course_id || dayData?.course_id || tournamentData?.course_id;
      
      // Fetch course holes - prefer tee-specific data if available (same as web)
      if (primaryTeeId) {
        const { data: teeHolesData } = await supabase
          .from('course_data')
          .select('*')
          .eq('tee_id', primaryTeeId)
          .order('hole_number');
        
        if (teeHolesData && teeHolesData.length > 0) {
          setCourseHoles(teeHolesData);
        } else if (courseId) {
          // Fallback to course-level data
          const { data: holesData } = await tournamentService.getCourseHoles(courseId);
          setCourseHoles(holesData || []);
        }
      } else if (courseId) {
        const { data: holesData } = await tournamentService.getCourseHoles(courseId);
        setCourseHoles(holesData || []);
      }

      // Fetch teams
      const { data: teamsData } = await tournamentService.getTournamentTeams(matchData.tournament_id);
      const homeTeam = teamsData?.find(t => t.id === matchData.home_team_id);
      const awayTeam = teamsData?.find(t => t.id === matchData.away_team_id);
      setTeams({ home: homeTeam, away: awayTeam });

      // Fetch team colors from database
      const colors = await getTeamColors(sessionMatchId);
      setTeamColors(colors);
      // Fetch players for this match from metadata or tournament_players
      const matchPlayers = [];
      
      // Get player data from match metadata (already extracted above for tee info)
      // The metadata can have either:
      // - home_players/away_players (array of objects with player_id)
      // - home_player_ids/away_player_ids (array of IDs)
      const homePlayers = metadata.home_players || [];
      const awayPlayers = metadata.away_players || [];
      const homePlayerIds = metadata.home_player_ids || homePlayers.map(p => p.player_id);
      const awayPlayerIds = metadata.away_player_ids || awayPlayers.map(p => p.player_id);
      const allPlayerIds = [...homePlayerIds, ...awayPlayerIds].filter(Boolean);
      
      if (allPlayerIds.length > 0) {
        // Fetch player details
        const { data: playersData } = await supabase
          .from('players')
          .select('*')
          .in('id', allPlayerIds);

        // Fetch tournament player data for handicaps
        const { data: tpData } = await supabase
          .from('tournament_players')
          .select('*')
          .eq('tournament_id', matchData.tournament_id)
          .in('player_id', allPlayerIds);

        // Collect unique tee IDs from metadata to fetch fresh tee data
        const allPlayerMetas = [...homePlayers, ...awayPlayers];
        const teeIds = [...new Set(allPlayerMetas.map(p => p.tee_id).filter(Boolean))];
        
        // Fetch fresh tee data using RPC (metadata snapshots may be stale)
        const teeLookup = {};
        if (teeIds.length > 0) {
          // Get course IDs for the tees
          const courseId = matchData.course_id || tournamentData?.course_id;
          if (courseId) {
            const { data: teesData, error: teesError } = await supabase
              .rpc('get_tees_by_course_ids', { p_course_ids: [courseId] });
            
            if (!teesError && teesData) {
              teesData.forEach(tee => {
                teeLookup[tee.id] = tee;
              });
            }
          }
        }

        // Get match format multiplier for handicap calculation
        const matchFormat = matchData.match_format || 'singles';
        const multiplier = getFormatMultiplier(matchFormat);

        // Build player objects
        allPlayerIds.forEach(playerId => {
          const player = playersData?.find(p => p.id === playerId);
          const tp = tpData?.find(t => t.player_id === playerId);
          const isHome = homePlayerIds.includes(playerId);
          
          // Get metadata for this player (if using home_players/away_players format)
          const playerMeta = isHome 
            ? homePlayers.find(p => p.player_id === playerId)
            : awayPlayers.find(p => p.player_id === playerId);
          
          if (player) {
            // Get handicap index (prefer tournament override)
            const handicapIndex = tp?.index_override ?? player.index ?? 0;
            
            // Get tee data - prefer fresh data from RPC over stale metadata
            let slope, rating, par, teeName;
            const freshTee = playerMeta?.tee_id ? teeLookup[playerMeta.tee_id] : null;
            
            if (freshTee) {
              slope = freshTee.slope;
              rating = Number(freshTee.rating);
              par = freshTee.par_total || 72;
              teeName = freshTee.name;
            } else {
              // Fall back to metadata (may be stale)
              slope = playerMeta?.tee_slope;
              rating = playerMeta?.tee_rating;
              par = 72;
              teeName = playerMeta?.tee_name;
            }
            
            // Calculate course handicap
            const courseHandicap = calculateCourseHandicap(handicapIndex, multiplier, slope, rating, par);

            matchPlayers.push({
              playerId: player.id,
              name: playerMeta?.name || player.name,
              handicapIndex,
              courseHandicap: courseHandicap ?? Math.round(handicapIndex * 2 * multiplier),
              teeName,
              teamId: isHome ? matchData.home_team_id : matchData.away_team_id,
              teamName: isHome ? homeTeam?.name : awayTeam?.name,
              isHome,
              scores: {},
            });
          }
        });
      } else {
        // Fallback: If no players in metadata, try to get from tournament_players by team
        const matchFormat = matchData.match_format || 'singles';
        const multiplier = getFormatMultiplier(matchFormat);
        
        const { data: tpData } = await supabase
          .from('tournament_players')
          .select('*, player:players(*)')
          .eq('tournament_id', matchData.tournament_id)
          .in('team_id', [matchData.home_team_id, matchData.away_team_id].filter(Boolean));
        
        tpData?.forEach(tp => {
          if (tp.player) {
            const isHome = tp.team_id === matchData.home_team_id;
            const handicapIndex = tp.index_override ?? tp.player.index ?? 0;
            // SAPS 9-hole indexes doubled; Team Cup sessions are 18 holes.
            const courseHandicap = Math.round(handicapIndex * 2 * multiplier);
            
            matchPlayers.push({
              playerId: tp.player_id,
              name: tp.player.name,
              handicapIndex,
              courseHandicap,
              teamId: tp.team_id,
              teamName: isHome ? homeTeam?.name : awayTeam?.name,
              isHome,
              scores: {},
            });
          }
        });
      }

      // Fetch existing hole scores
      const { data: holeScores } = await tournamentService.getMatchHoleScores(sessionMatchId);
      
      // Build scores object
      const scoresMap = {};
      matchPlayers.forEach(p => {
        scoresMap[p.playerId] = {};
      });
      
      holeScores?.forEach(hs => {
        if (!hs.is_team_score && scoresMap[hs.player_id]) {
          scoresMap[hs.player_id][hs.hole_number] = hs.gross_score;
        }
      });

      // Apply scores to players
      matchPlayers.forEach(p => {
        p.scores = scoresMap[p.playerId] || {};
      });

      setPlayers(matchPlayers);
      setScores(scoresMap);

      // Fetch match result for confirmation status (with confirmer names)
      const { data: resultData } = await supabase
        .from('tournament_match_results')
        .select(`
          *,
          home_confirmer:home_confirmed_by(id, name),
          away_confirmer:away_confirmed_by(id, name)
        `)
        .eq('session_match_id', sessionMatchId)
        .maybeSingle();
      setMatchResult(resultData);

    } catch (err) {
      console.error('Scorecard fetch error:', err);
      setError('Failed to load scorecard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sessionMatchId]);

  // Initial load
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Network status monitoring
  useEffect(() => {
    const checkNetwork = async () => {
      try {
        const networkState = await Network.getNetworkStateAsync();
        setIsOnline(networkState.isConnected && networkState.isInternetReachable);
      } catch (error) {
        console.error('Network check error:', error);
      }
    };
    
    checkNetwork();
    // Check network status periodically
    const interval = setInterval(checkNetwork, 10000);
    return () => clearInterval(interval);
  }, []);

  // Sync pending scores when coming back online
  useEffect(() => {
    const syncPending = async () => {
      if (isOnline && hasPendingSync) {
        const results = await tournamentService.syncPendingScores();
        if (results.some(r => r.success)) {
          setHasPendingSync(false);
          Alert.alert('Synced', 'Offline scores have been saved.');
          fetchData(); // Refresh to get latest
        }
      }
    };
    syncPending();
  }, [isOnline, hasPendingSync, fetchData]);

  // Real-time subscription for score updates
  useEffect(() => {
    if (!sessionMatchId) return;

    // Subscribe to score changes
    subscriptionRef.current = tournamentService.subscribeToMatchScores(
      sessionMatchId,
      (payload) => {
        // Handle real-time score update
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const newScore = payload.new;
          if (newScore && newScore.player_id) {
            // Update local scores state
            setScores(prev => ({
              ...prev,
              [newScore.player_id]: {
                ...prev[newScore.player_id],
                [newScore.hole_number]: newScore.gross_score,
              }
            }));
            
            // Update players array for display
            setPlayers(prev => prev.map(p => {
              if (p.playerId === newScore.player_id) {
                return {
                  ...p,
                  scores: {
                    ...p.scores,
                    [newScore.hole_number]: newScore.gross_score,
                  }
                };
              }
              return p;
            }));
          }
        }
      }
    );

    // Cleanup subscription on unmount
    return () => {
      if (subscriptionRef.current) {
        tournamentService.unsubscribeFromMatch(subscriptionRef.current);
      }
    };
  }, [sessionMatchId]);

  // Update header title
  useEffect(() => {
    if (teams.home && teams.away) {
      navigation.setOptions({ 
        title: `${teams.home.name} vs ${teams.away.name}`,
      });
    }
  }, [teams, navigation]);

  // Determine which team the current user can confirm for
  const canConfirmForTeam = (() => {
    if (!playerData?.id) return null;
    
    // Admin can confirm for both teams
    if (isAdmin && adminModeEnabled) return 'both';
    
    // Check if player is on home or away team
    const isOnHomeTeam = players.some(p => p.playerId === playerData.id && p.isHome);
    const isOnAwayTeam = players.some(p => p.playerId === playerData.id && !p.isHome);
    
    if (isOnHomeTeam && isOnAwayTeam) return 'both';
    if (isOnHomeTeam) return 'home';
    if (isOnAwayTeam) return 'away';
    return null;
  })();

  // Handle scorecard confirmation
  const handleConfirmScorecard = async (teamSide) => {
    if (!sessionMatchId || !playerData?.id) return;
    
    // Confirm with user
    Alert.alert(
      'Confirm Scorecard',
      `Are you sure you want to confirm the ${teamSide === 'home' ? teams.home?.name || 'Home' : teams.away?.name || 'Away'} team scorecard? This cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            setConfirming(true);
            try {
              const { data, error } = await supabase.rpc('confirm_match_scorecard', {
                p_session_match_id: sessionMatchId,
                p_team_side: teamSide,
                p_confirmed_by: playerData.id,
              });

              if (error) {
                console.error('Confirmation error:', error);
                Alert.alert('Error', 'Failed to confirm scorecard. Please try again.');
                return;
              }

              if (data?.success) {
                // Refresh match result to get updated confirmation status (with confirmer names)
                const { data: resultData } = await supabase
                  .from('tournament_match_results')
                  .select(`
                    *,
                    home_confirmer:home_confirmed_by(id, name),
                    away_confirmer:away_confirmed_by(id, name)
                  `)
                  .eq('session_match_id', sessionMatchId)
                  .maybeSingle();
                
                if (resultData) {
                  setMatchResult(resultData);
                }

                if (data.match_completed) {
                  Alert.alert('Match Complete!', 'Both teams have confirmed. The match is now complete.');
                } else {
                  Alert.alert('Confirmed', `${teamSide === 'home' ? 'Home' : 'Away'} team scorecard confirmed. Waiting for other team.`);
                }
              } else {
                Alert.alert('Error', data?.error || 'Confirmation failed');
              }
            } catch (error) {
              console.error('Error confirming scorecard:', error);
              Alert.alert('Error', 'Failed to confirm scorecard. Please try again.');
            } finally {
              setConfirming(false);
            }
          },
        },
      ]
    );
  };

  // Handle refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  // Handle score change
  const handleScoreChange = (playerId, holeNumber, score) => {
    setScores(prev => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        [holeNumber]: score,
      }
    }));
    
    // Update players array for display
    setPlayers(prev => prev.map(p => {
      if (p.playerId === playerId) {
        return {
          ...p,
          scores: {
            ...p.scores,
            [holeNumber]: score,
          }
        };
      }
      return p;
    }));
    
    setHasChanges(true);
  };

  // Handle shamble drive selection (per team, per hole)
  const handleShambleDriveChange = (teamSide, holeNumber, playerIdOrNull) => {
    if (teamSide === 'home') {
      setHomeShambleDrives(prev => ({
        ...prev,
        [holeNumber]: playerIdOrNull || null,
      }));
    } else if (teamSide === 'away') {
      setAwayShambleDrives(prev => ({
        ...prev,
        [holeNumber]: playerIdOrNull || null,
      }));
    }
    setHasChanges(true);
  };

  // Save scores using the same RPC as web (creates match result for confirmation)
  const handleSaveScores = async () => {
    if (!hasChanges) return;
    if (!sessionMatch) {
      Alert.alert('Error', 'Match data not loaded');
      return;
    }
    
    setSaving(true);
    try {
      const matchFormat = sessionMatch.match_format || 'singles';
      const handicapFormat = getHandicapFormatFromMatchFormat(matchFormat);
      
      // Build player scores data
      const playerScoresData = players.map(player => {
        const teamId = player.teamSide === 'home' ? sessionMatch.home_team_id : sessionMatch.away_team_id;
        const playerHoleScores = scores[player.playerId] || {};
        
        // Calculate totals
        let grossTotal = 0;
        let netTotal = 0;
        Object.entries(playerHoleScores).forEach(([holeNum, gross]) => {
          if (gross !== null && gross !== undefined) {
            grossTotal += gross;
            const hole = courseHoles.find(h => h.hole_number === parseInt(holeNum));
            const strokes = hole ? getHandicapStrokes(hole.stroke_index, player.courseHandicap) : 0;
            netTotal += Math.max(0, gross - strokes);
          }
        });
        
        return {
          player_id: player.playerId,
          tournament_player_id: player.tournamentPlayerId || null,
          team_id: teamId,
          team_side: player.teamSide,
          handicap_index: player.handicapIndex,
          adjusted_handicap: player.courseHandicap,
          adjustment_percentage: getAdjustmentPercentage(handicapFormat),
          course_handicap: player.courseHandicap,
          tee_id: player.teeId || null,
          tee_name: player.teeName || null,
          gross_total: grossTotal || null,
          net_total: netTotal || null,
        };
      });

      // Build hole scores data
      const holeScoresData = [];
      players.forEach(player => {
        const teamId = player.teamSide === 'home' ? sessionMatch.home_team_id : sessionMatch.away_team_id;
        const playerHoleScores = scores[player.playerId] || {};
        
        Object.entries(playerHoleScores).forEach(([holeNum, grossScore]) => {
          if (grossScore === null || grossScore === undefined) return;
          
          const holeNumber = parseInt(holeNum);
          const hole = courseHoles.find(h => h.hole_number === holeNumber);
          const strokesReceived = hole ? getHandicapStrokes(hole.stroke_index, player.courseHandicap) : 0;
          
          holeScoresData.push({
            player_id: player.playerId,
            tournament_player_id: player.tournamentPlayerId || null,
            team_id: teamId,
            team_side: player.teamSide,
            hole_number: holeNumber,
            gross_score: grossScore,
            net_score: grossScore - strokesReceived,
            strokes_received: strokesReceived,
            is_team_score: false,
          });
        });
      });

      if (holeScoresData.length === 0) {
        Alert.alert('No Scores', 'No scores to save.');
        setSaving(false);
        return;
      }

      // Calculate team totals for match result
      const homePlayers = players.filter(p => p.teamSide === 'home');
      const awayPlayers = players.filter(p => p.teamSide === 'away');
      let homeGross = 0, homeNet = 0, awayGross = 0, awayNet = 0;

      if (handicapFormat === 'best_ball' || handicapFormat === 'shamble') {
        // Best ball scoring - take best net score per hole
        courseHoles.forEach(hole => {
          const holeNum = hole.hole_number;
          let bestHomeNet = null, bestHomeGross = null;
          homePlayers.forEach(p => {
            const gross = scores[p.playerId]?.[holeNum];
            if (gross == null) return;
            const strokes = getHandicapStrokes(hole.stroke_index, p.courseHandicap);
            const net = gross - strokes;
            if (bestHomeNet === null || net < bestHomeNet) {
              bestHomeNet = net;
              bestHomeGross = gross;
            }
          });
          if (bestHomeGross !== null) homeGross += bestHomeGross;
          if (bestHomeNet !== null) homeNet += bestHomeNet;

          let bestAwayNet = null, bestAwayGross = null;
          awayPlayers.forEach(p => {
            const gross = scores[p.playerId]?.[holeNum];
            if (gross == null) return;
            const strokes = getHandicapStrokes(hole.stroke_index, p.courseHandicap);
            const net = gross - strokes;
            if (bestAwayNet === null || net < bestAwayNet) {
              bestAwayNet = net;
              bestAwayGross = gross;
            }
          });
          if (bestAwayGross !== null) awayGross += bestAwayGross;
          if (bestAwayNet !== null) awayNet += bestAwayNet;
        });
      } else {
        // Individual/singles - sum all scores
        homePlayers.forEach(p => {
          const pScores = playerScoresData.find(ps => ps.player_id === p.playerId);
          if (pScores) {
            homeGross += pScores.gross_total || 0;
            homeNet += pScores.net_total || 0;
          }
        });
        awayPlayers.forEach(p => {
          const pScores = playerScoresData.find(ps => ps.player_id === p.playerId);
          if (pScores) {
            awayGross += pScores.gross_total || 0;
            awayNet += pScores.net_total || 0;
          }
        });
      }

      // Determine winner and points
      const pointsAvailable = sessionMatch.points_per_match || 1;
      let winningTeamId = null;
      let homePoints = 0, awayPoints = 0;
      
      if (homeNet && awayNet) {
        if (homeNet < awayNet) {
          winningTeamId = sessionMatch.home_team_id;
          homePoints = pointsAvailable;
        } else if (awayNet < homeNet) {
          winningTeamId = sessionMatch.away_team_id;
          awayPoints = pointsAvailable;
        } else {
          // Tie - split points
          homePoints = pointsAvailable / 2;
          awayPoints = pointsAvailable / 2;
        }
      }

      // Build match result object
      const matchResultData = {
        home_team_gross: homeGross || null,
        home_team_net: homeNet || null,
        home_team_handicap: null,
        away_team_gross: awayGross || null,
        away_team_net: awayNet || null,
        away_team_handicap: null,
        winning_team_id: winningTeamId,
        home_team_points: homePoints,
        away_team_points: awayPoints,
        points_available: pointsAvailable,
      };

      // Check if online
      if (!isOnline) {
        // Store for offline sync
        await tournamentService.storePendingScores(sessionMatchId, holeScoresData);
        setHasPendingSync(true);
        setHasChanges(false);
        Alert.alert('Saved Offline', 'Scores saved locally. They will sync when you\'re back online.');
        return;
      }

      // Call the same RPC as web - this creates/updates tournament_match_results
      const { data, error } = await supabase.rpc('save_match_scores', {
        p_session_match_id: sessionMatchId,
        p_tournament_id: tournamentId,
        p_match_format: matchFormat,
        p_handicap_format: handicapFormat,
        p_home_team_id: sessionMatch.home_team_id,
        p_away_team_id: sessionMatch.away_team_id,
        p_player_scores: playerScoresData,
        p_hole_scores: holeScoresData,
        p_match_result: matchResultData,
      });

      if (error) {
        console.error('Error saving scores:', error);
        await tournamentService.storePendingScores(sessionMatchId, holeScoresData);
        setHasPendingSync(true);
        Alert.alert('Saved Offline', 'Could not save to server. Scores saved locally for later sync.');
      } else if (data?.success === false) {
        console.error('Save failed:', data.error);
        Alert.alert('Error', 'Failed to save scores. Please try again.');
      } else {
        // Save shamble drive selections into session match metadata (online only)
        if (handicapFormat === 'shamble') {
          const existingMetadata = sessionMatch.metadata || {};
          const updatedMetadata = {
            ...existingMetadata,
            home_shamble_drives: homeShambleDrives,
            away_shamble_drives: awayShambleDrives,
          };
          try {
            await supabase
              .from('tournament_session_matches')
              .update({ metadata: updatedMetadata })
              .eq('id', sessionMatchId);
            setSessionMatch(prev => prev ? { ...prev, metadata: updatedMetadata } : prev);
          } catch (metaError) {
            console.error('Error saving shamble drives metadata:', metaError);
          }
        }

        setHasChanges(false);
        // Refresh match result to show confirmation section
        const { data: resultData } = await supabase
          .from('tournament_match_results')
          .select(`
            *,
            home_confirmer:home_confirmed_by(id, name),
            away_confirmer:away_confirmed_by(id, name)
          `)
          .eq('session_match_id', sessionMatchId)
          .maybeSingle();
        if (resultData) {
          setMatchResult(resultData);
        }
        Alert.alert('Success', 'Scores saved successfully!');
      }
      
    } catch (err) {
      console.error('Save error:', err);
      Alert.alert('Error', 'Failed to save scores. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Get handicap format from match format
  const getHandicapFormatFromMatchFormat = (matchFormat) => {
    switch ((matchFormat || '').toLowerCase()) {
      case 'best_ball':
      case 'fourball':
        return 'best_ball';
      case 'shamble':
        return 'shamble';
      case 'scramble':
        return 'scramble';
      default:
        return 'individual';
    }
  };

  // Get adjustment percentage for handicap format
  const getAdjustmentPercentage = (format) => {
    switch (format) {
      case 'best_ball': return 0.85;
      case 'shamble': return 0.80;
      case 'scramble': return 0.35;
      default: return 1.0;
    }
  };

  // Helper function for handicap strokes
  const getHandicapStrokes = (strokeIndex, courseHandicap) => {
    if (!strokeIndex || courseHandicap === undefined) return 0;
    let strokes = courseHandicap >= strokeIndex ? 1 : 0;
    if (courseHandicap > 18 && strokeIndex <= (courseHandicap - 18)) {
      strokes += 1;
    }
    return strokes;
  };

  // Render loading state
  if (loading) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <LoadingSpinner text="Loading scorecard..." color={Colors.primary} />
      </View>
    );
  }

  // Render error state
  if (error || !sessionMatch) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorText}>{error || 'Match not found'}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
          <Text style={styles.retryButtonText}>❮</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Guard: course holes must be loaded before the scorecard is usable
  if (courseHoles.length === 0) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorText}>Course data is unavailable. Please go back and try again.</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
          <Text style={styles.retryButtonText}>❮</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const matchFormat = MatchFormatLabels[sessionMatch.match_format] || sessionMatch.match_format;
  const currentHole = courseHoles[currentHoleIndex] || courseHoles[0];

  // Navigation handlers
  const handleNextHole = () => {
    if (currentHoleIndex < courseHoles.length - 1) {
      setCurrentHoleIndex(currentHoleIndex + 1);
    }
  };

  const handlePreviousHole = () => {
    if (currentHoleIndex > 0) {
      setCurrentHoleIndex(currentHoleIndex - 1);
    }
  };

  const handleClose = () => {
    if (hasChanges) {
      Alert.alert(
        'Unsaved Changes',
        'You have unsaved changes. Save before leaving?',
        [
          { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
          { text: 'Save', onPress: async () => { await handleSaveScores(); navigation.goBack(); } },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } else {
      navigation.goBack();
    }
  };

  // Empty state
  if (players.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.teamsRow}>
            <View style={styles.teamContainer}>
              <Text style={styles.teamLabel}>HOME</Text>
              <Text style={styles.teamName}>{teams.home?.name || 'Home Team'}</Text>
            </View>
            <Text style={styles.vsText}>vs</Text>
            <View style={styles.teamContainer}>
              <Text style={styles.teamLabel}>AWAY</Text>
              <Text style={styles.teamName}>{teams.away?.name || 'Away Team'}</Text>
            </View>
          </View>
          <Text style={styles.formatText}>{matchFormat}</Text>
        </View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>⛳</Text>
          <Text style={styles.emptyText}>No players assigned to this match</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.retryButtonText}>❮</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Offline/Pending sync banner
  const renderStatusBanner = () => {
    if (!isOnline) {
      return (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>📡 Offline - Scores will sync when connected</Text>
        </View>
      );
    }
    if (hasPendingSync) {
      return (
        <View style={styles.syncingBanner}>
          <Text style={styles.syncingBannerText}>🔄 Syncing pending scores...</Text>
        </View>
      );
    }
    return null;
  };

  // Render tee time banner
  const renderTeeTimeBanner = () => {
    const teeTime = sessionMatch?.tee_time;
    if (!teeTime) return null;
    
    return (
      <View style={styles.teeTimeBanner}>
        <Text style={styles.teeTimeText}>⏰ Tee Time: {formatTeeTime(teeTime)}</Text>
      </View>
    );
  };

  // Render confirmation section
  const renderConfirmationSection = () => {
    // Don't show if match is already completed or no result exists yet
    if (!matchResult) return null;
    
    const isMatchCompleted = matchResult.status === 'completed';
    const homeConfirmed = !!matchResult.home_confirmed_at;
    const awayConfirmed = !!matchResult.away_confirmed_at;
    
    // If match is completed, show completion status
    if (isMatchCompleted) {
      return (
        <View style={styles.confirmationSection}>
          <View style={styles.confirmationCompleted}>
            <Text style={styles.confirmationCompletedIcon}>✅</Text>
            <Text style={styles.confirmationCompletedText}>Match Complete - Both teams confirmed</Text>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.confirmationSection}>
        <Text style={styles.confirmationTitle}>Scorecard Confirmation</Text>
        
        <View style={styles.confirmationTeams}>
          {/* Home Team Confirmation */}
          <View style={[
            styles.confirmationTeamBox,
            homeConfirmed && styles.confirmationTeamBoxConfirmed
          ]}>
            <View style={styles.confirmationTeamHeader}>
              <Text style={styles.confirmationTeamIcon}>
                {homeConfirmed ? '✅' : '⏳'}
              </Text>
              <Text style={styles.confirmationTeamName}>
                {teams.home?.name || 'Home'}
              </Text>
            </View>
            
            {homeConfirmed ? (
              <>
                <Text style={styles.confirmationConfirmedBy}>
                  by {matchResult.home_confirmer?.name || 'Unknown'}
                </Text>
                <Text style={styles.confirmationTimestamp}>
                  {new Date(matchResult.home_confirmed_at).toLocaleString()}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.confirmationPending}>Awaiting confirmation</Text>
                {(canConfirmForTeam === 'home' || canConfirmForTeam === 'both') && !hasChanges && (
                  <TouchableOpacity
                    style={styles.confirmButton}
                    onPress={() => handleConfirmScorecard('home')}
                    disabled={confirming}
                  >
                    {confirming ? (
                      <ActivityIndicator size="small" color={Colors.textOnPrimary} />
                    ) : (
                      <Text style={styles.confirmButtonText}>Confirm Home</Text>
                    )}
                  </TouchableOpacity>
                )}
                {hasChanges && (canConfirmForTeam === 'home' || canConfirmForTeam === 'both') && (
                  <Text style={styles.confirmationWarning}>Save changes first</Text>
                )}
              </>
            )}
          </View>

          {/* Away Team Confirmation */}
          <View style={[
            styles.confirmationTeamBox,
            awayConfirmed && styles.confirmationTeamBoxConfirmed
          ]}>
            <View style={styles.confirmationTeamHeader}>
              <Text style={styles.confirmationTeamIcon}>
                {awayConfirmed ? '✅' : '⏳'}
              </Text>
              <Text style={styles.confirmationTeamName}>
                {teams.away?.name || 'Away'}
              </Text>
            </View>
            
            {awayConfirmed ? (
              <>
                <Text style={styles.confirmationConfirmedBy}>
                  by {matchResult.away_confirmer?.name || 'Unknown'}
                </Text>
                <Text style={styles.confirmationTimestamp}>
                  {new Date(matchResult.away_confirmed_at).toLocaleString()}
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.confirmationPending}>Awaiting confirmation</Text>
                {(canConfirmForTeam === 'away' || canConfirmForTeam === 'both') && !hasChanges && (
                  <TouchableOpacity
                    style={[styles.confirmButton, styles.confirmButtonAway]}
                    onPress={() => handleConfirmScorecard('away')}
                    disabled={confirming}
                  >
                    {confirming ? (
                      <ActivityIndicator size="small" color={Colors.textOnPrimary} />
                    ) : (
                      <Text style={styles.confirmButtonText}>Confirm Away</Text>
                    )}
                  </TouchableOpacity>
                )}
                {hasChanges && (canConfirmForTeam === 'away' || canConfirmForTeam === 'both') && (
                  <Text style={styles.confirmationWarning}>Save changes first</Text>
                )}
              </>
            )}
          </View>
        </View>
      </View>
    );
  };

  // Portrait: Vertical (hole-by-hole) view
  // Landscape: Horizontal (full scorecard) view - auto-switches on rotation
  if (!isLandscape) {
    return (
      <View style={styles.container}>
        {renderStatusBanner()}
        <TournamentHoleView
          currentHole={currentHole}
          holes={courseHoles}
          players={players}
          onScoreChange={handleScoreChange}
          onNextHole={handleNextHole}
          onPreviousHole={handlePreviousHole}
          onClose={handleClose}
          onToggleView={() => setIsLandscape(true)}
          matchFormat={sessionMatch.match_format}
          teams={teams}
          teamColors={teamColors}
          readOnly={!canEdit}
          renderFooter={renderConfirmationSection}
          teeTime={sessionMatch?.tee_time}
          courseName={courseName}
          homeShambleDrives={homeShambleDrives}
          awayShambleDrives={awayShambleDrives}
          onShambleDriveChange={handleShambleDriveChange}
        />
        
        {/* Save Button */}
        {canEdit && hasChanges && (
          <View style={[styles.saveContainer, { paddingBottom: insets.bottom + Spacing.md }]}>
            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={handleSaveScores}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={Colors.textOnPrimary} />
              ) : (
                <Text style={styles.saveButtonText}>Save Scores</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  // Landscape: Horizontal (full scorecard) view
  return (
    <View style={styles.container}>
      {renderStatusBanner()}
      <TournamentHorizontalView
        holes={courseHoles}
        players={players}
        onScoreChange={handleScoreChange}
        onClose={handleClose}
        onToggleView={() => setIsLandscape(false)}
        matchFormat={sessionMatch.match_format}
        teams={teams}
        teamColors={teamColors}
        readOnly={!canEdit}
        renderFooter={renderConfirmationSection}
        teeTime={sessionMatch?.tee_time}
        courseName={courseName}
        homeShambleDrives={homeShambleDrives}
        awayShambleDrives={awayShambleDrives}
        onShambleDriveChange={handleShambleDriveChange}
        showSaveButton={canEdit && hasChanges}
        onSave={handleSaveScores}
        saving={saving}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: Colors.textSecondary,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: Typography.md,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },

  // Header
  header: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  teamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  teamContainer: {
    flex: 1,
    alignItems: 'center',
  },
  teamLabel: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  teamName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  vsText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginHorizontal: Spacing.md,
  },
  formatText: {
    fontSize: Typography.sm,
    color: Colors.primary,
    textAlign: 'center',
    fontWeight: '500',
  },

  // Toggle
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.cardBackground,
    padding: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: Spacing.sm,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: Colors.primary,
  },
  toggleText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: Colors.textOnPrimary,
  },

  // Scorecard
  scorecardContainer: {
    flex: 1,
  },
  scorecardContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  emptyText: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
  },

  // Save button
  saveContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  saveButton: {
    // Use warning color when there are unsaved scores, to indicate action needed
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },
  // Landscape floating save button (left side, vertical text)
  saveContainerLandscape: {
    position: 'absolute',
    top: '40%',
    zIndex: 100,
  },
  saveButtonLandscape: {
    backgroundColor: Colors.warning,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.black,
    shadowOffset: { width: 2, height: 0 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 5,
  },
  saveButtonTextLandscape: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textOnPrimary,
    textAlign: 'center',
    lineHeight: 13,
  },

  // Status banners
  offlineBanner: {
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  offlineBannerText: {
    color: Colors.textPrimary,
    fontSize: Typography.sm,
    fontWeight: '500',
  },
  syncingBanner: {
    backgroundColor: Colors.info,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  syncingBannerText: {
    color: Colors.white,
    fontSize: Typography.sm,
    fontWeight: '500',
  },

  // Tee time banner
  teeTimeBanner: {
    backgroundColor: Colors.gray100,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  teeTimeText: {
    color: Colors.textPrimary,
    fontSize: Typography.sm,
    fontWeight: '600',
  },

  // Confirmation section
  confirmationSection: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    marginTop: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  confirmationTitle: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  confirmationTeams: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  confirmationTeamBox: {
    flex: 1,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.background,
  },
  confirmationTeamBoxConfirmed: {
    borderColor: Colors.success,
    backgroundColor: Colors.successLight || '#e8f5e9',
  },
  confirmationTeamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  confirmationTeamIcon: {
    fontSize: 16,
    marginRight: Spacing.xs,
  },
  confirmationTeamName: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
    flex: 1,
  },
  confirmationConfirmedBy: {
    fontSize: Typography.sm,
    color: Colors.success,
    fontWeight: '600',
    marginBottom: Spacing.xs,
  },
  confirmationTimestamp: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
  confirmationPending: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  confirmButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
  },
  confirmButtonAway: {
    backgroundColor: Colors.secondary || Colors.primary,
  },
  confirmButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  confirmationWarning: {
    fontSize: Typography.xs,
    color: Colors.warning,
    fontStyle: 'italic',
  },
  confirmationCompleted: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.md,
  },
  confirmationCompletedIcon: {
    fontSize: 20,
    marginRight: Spacing.sm,
  },
  confirmationCompletedText: {
    fontSize: Typography.md,
    color: Colors.success,
    fontWeight: '600',
  },
});
