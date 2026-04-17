import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  AppState,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../contexts/AuthContext';
import { useMenu } from '../contexts/MenuContext';
import { serviceFactory, supabase } from '../config/supabase';
import { CommonStyles, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge, { MATCH_STATUS, getStatusBadgeProps } from '../components/ui/StatusBadge';
import DraftCard from '../components/DraftCard';
import TournamentMatchCard from '../components/golf/TournamentMatchCard';
import OpponentContactInline from '../components/golf/OpponentContactInline';
import { formatDateLocal, formatTeeTime } from '../utils/dateUtils';
import { notificationService } from '../services/notificationService';
import { useChatContext } from '../contexts/ChatContext';
import { useTheme } from '../contexts/ThemeContext';
import * as Calendar from 'expo-calendar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import packageJson from '../../package.json';

// Dashboard Screen Component
export default function DashboardScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, player, playerData, isLoading, isLinked, refreshMatches } = useAuth();
  const { toggleMenu } = useMenu();
  const { openChat } = useChatContext();
  const insets = useSafeAreaInsets();
  const [isStartingMatch, setIsStartingMatch] = useState(false);
  const [registeredTournaments, setRegisteredTournaments] = useState([]);
  const [tournamentMatches, setTournamentMatches] = useState([]);
  const [loadingTournamentMatches, setLoadingTournamentMatches] = useState(false);
  const [sideGameStatus, setSideGameStatus] = useState(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());
  const appStateRef = useRef(AppState.currentState);

  const refreshUnreadNotificationCount = useCallback(async () => {
    if (!player?.id) {
      setUnreadNotificationCount(0);
      return;
    }

    const unreadCount = await notificationService.getUnreadCount(player.id);
    setUnreadNotificationCount(unreadCount || 0);
  }, [player?.id]);

  const loadDashboardData = useCallback(async ({ showLoader = true } = {}) => {
    if (!player?.id) return;

    if (showLoader) {
      setLoadingTournamentMatches(true);
    }

    try {
      const tournamentService = serviceFactory.getTournamentService();
      const [{ data, error }, registeredResult, unreadCount, sideGamesResult] = await Promise.all([
        tournamentService.getPlayerTournamentMatches(player.id),
        tournamentService.getPlayerRegisteredTournaments(player.id),
        notificationService.getUnreadCount(player.id),
        supabase.rpc('get_player_side_games', {}).then(r => r.data),
      ]);

      if (!error && data) {
        setTournamentMatches(data);
      }

      if (registeredResult?.data) {
        setRegisteredTournaments(registeredResult.data);
      }

      setUnreadNotificationCount(unreadCount || 0);

      // Side game enrollment status for this player
      if (sideGamesResult && player?.id) {
        const myGames = sideGamesResult.find(sg => sg.player_id === player.id);
        setSideGameStatus(myGames ?? null);
      }
    } catch {
      // Dashboard summary data is non-critical; fail silently
    } finally {
      if (showLoader) {
        setLoadingTournamentMatches(false);
      }
    }
  }, [player?.id]);

  // Load dashboard data when player is available
  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  useEffect(() => {
    const year = new Date().getFullYear();
    supabase
      .from('players')
      .select('id')
      .eq('year_joined', year)
      .then(({ data }) => {
        setRookiePlayerIds(new Set((data ?? []).map(p => p.id)));
      });
  }, []);

  // Refresh on screen focus so unread badge updates after returning from other screens
  useFocusEffect(
    useCallback(() => {
      loadDashboardData({ showLoader: false });
    }, [loadDashboardData])
  );

  // Refresh when app returns to foreground so pending notifications reflect promptly
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      const wasBackground = appStateRef.current === 'background' || appStateRef.current === 'inactive';
      if (wasBackground && nextAppState === 'active') {
        loadDashboardData({ showLoader: false });
      }
      appStateRef.current = nextAppState;
    });

    return () => {
      subscription.remove();
    };
  }, [loadDashboardData]);

  // Background calendar sync — picks up any tee time changes since last open
  useEffect(() => {
    const upcoming = playerData?.upcomingMatches;
    if (!player?.id || !upcoming?.length) return;
    const SYNC_KEY = `@saps_calendar_sync_${player.id}`;
    AsyncStorage.getItem(SYNC_KEY).then(async (value) => {
      if (value !== 'true') return;
      try {
        const { calendarService } = await import('../services/calendarService');
        await calendarService.syncUpcomingMatches(player.id, upcoming);
      } catch (_) { /* silent — calendar sync is best-effort */ }
    }).catch(() => {});
  }, [player?.id, playerData?.upcomingMatches]);

  // Keep unread badge in sync while app is open
  useEffect(() => {
    if (!player?.id) {
      return undefined;
    }

    const channel = supabase
      .channel(`mobile-notifications-unread-${player.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
        },
        (payload) => {
          const newPlayerId = payload.new?.player_id;
          const oldPlayerId = payload.old?.player_id;

          const isRelevantToPlayer =
            newPlayerId === player.id ||
            oldPlayerId === player.id ||
            newPlayerId == null ||
            oldPlayerId == null;

          if (isRelevantToPlayer) {
            refreshUnreadNotificationCount();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [player?.id, refreshUnreadNotificationCount]);

  // Pull-to-refresh handler
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadDashboardData({ showLoader: false }),
        refreshMatches(),
      ]);
    } catch { /* ignore */ } finally {
      setRefreshing(false);
    }
  };

  const handleNextMatchPress = (match) => {
    if (match.status === MATCH_STATUS.IN_PROGRESS) {
      openScoringScreen(match);
    } else {
      Alert.alert(
        'Match Not Started',
        'Tap the "Start Match" button below when you are ready to begin scoring.'
      );
    }
  };

  // Function to start a scheduled match
  const startMatch = async (match) => {
    try {
      setIsStartingMatch(true);
      
      const matchesService = serviceFactory.getMatchesService();
      if (!matchesService) {
        throw new Error('Matches service not available');
      }
      
      const matchId = match.match_id || match.id;
      if (!matchId) {
        throw new Error('No match ID found in match object');
      }
      
      // Update match status to 'in_progress'
      const updatedMatch = await matchesService.updateMatchStatus(matchId, MATCH_STATUS.IN_PROGRESS);
      
      if (updatedMatch) {
        // Merge updated status back into the local match object
        const startedMatch = { ...match, status: MATCH_STATUS.IN_PROGRESS };
        Alert.alert(
          'Match Started!',
          `${match.match_name || match.name || 'Match'} has been started. You can now enter scores.`,
          [
            {
              text: 'Enter Scores',
              onPress: () => {
                openScoringScreen(startedMatch);
              }
            },
            {
              text: 'Later',
              style: 'cancel'
            }
          ]
        );
      } else {
        Alert.alert('Error', 'Failed to start the match. Please try again.');
      }
    } catch (error) {
      console.error('Error starting match:', error);
      Alert.alert('Error', 'Failed to start the match. Please check your connection and try again.');
    } finally {
      setIsStartingMatch(false);
    }
  };

  // Function to open the scoring screen for a match
  const openScoringScreen = (match) => {
    const normalizedMatch = {
      ...match,
      tee_id: match.player_tee_id || match.tee_id,
    };
    navigation.navigate('ScoringScreen', { match: normalizedMatch });
  };

  // Calculate strokes given/received based on handicap difference
  // Matches shared/src/utils/handicapDisplay.ts convention:
  // Positive = receiving strokes (player has higher HCP, advantage)
  // Negative = giving strokes (opponent has higher HCP, disadvantage)
  const calculateStrokesGiven = (playerHcp, opponentHcp) => {
    if (playerHcp == null || opponentHcp == null) return null;
    const diff = playerHcp - opponentHcp;
    if (diff === 0) return { value: 0, label: 'Even strokes', isAdvantage: false };
    const abs = Math.abs(diff);
    const plural = abs !== 1 ? 's' : '';
    if (diff > 0) return { value: diff, label: `Receiving ${abs} stroke${plural}`, isAdvantage: true };
    return { value: diff, label: `Giving ${abs} stroke${plural}`, isAdvantage: false };
  };

  // Function to load and show the full leaderboard
  const showFullLeaderboard = () => {
    navigation.navigate('Leaderboard');
  };

  const showNotifications = () => {
    navigation.navigate('Notifications');
  };

  const showTeam = () => {
    if (playerData?.teamInfo?.team_id) {
      navigation.navigate('Team', {
        teamId: playerData.teamInfo.team_id,
        teamName: playerData.teamInfo.team_name,
      });
      return;
    }

    // Navigate to team screen even without team info - it will handle historical data
    navigation.navigate('Team');
  };

  const enterTournamentScore = async (tournament) => {
    try {
      // Find the player's team in this tournament
      const { data: tp } = await supabase
        .from('tournament_players')
        .select('team_id')
        .eq('tournament_id', tournament.id)
        .eq('player_id', player.id)
        .single();

      const myTeamId = tp?.team_id ?? null;

      // Fetch all rounds for this tournament
      const { data: rounds } = await supabase
        .from('tournament_rounds')
        .select('id, name, round_number, status')
        .eq('tournament_id', tournament.id)
        .order('round_number', { ascending: true });

      if (!rounds?.length) throw new Error('no rounds');

      // Fetch round→team assignments
      const { data: rtRows } = await supabase
        .from('tournament_round_teams')
        .select('round_id, team_id')
        .in('round_id', rounds.map(r => r.id));

      const rtMap = {};
      for (const row of (rtRows ?? [])) {
        if (!rtMap[row.round_id]) rtMap[row.round_id] = [];
        rtMap[row.round_id].push(row.team_id);
      }

      // Mirror web logic: show Enter Score for rounds where my team is assigned
      // (or if no assignments exist yet, show for all rounds)
      const myRounds = rounds.filter(r => {
        const assigned = rtMap[r.id];
        return myTeamId && (!assigned?.length || assigned.includes(myTeamId));
      });

      if (myRounds.length === 1) {
        navigation.navigate('TeamScorecard', {
          tournamentId: tournament.id,
          roundId: myRounds[0].id,
          tournamentName: tournament.name,
        });
        return;
      }
    } catch {
      // fall through to rounds tab
    }
    navigation.navigate('TournamentDetails', {
      tournamentId: tournament.id,
      tournamentName: tournament.name,
      initialTab: 'rounds',
    });
  };

  const showPlayerLookup = () => {
    // TODO: Move to dedicated Player Lookup page after dashboard redesign
    navigation.navigate('TeamsBrowser', {
      currentTeamId: playerData?.teamInfo?.team_id,
      currentTeamName: playerData?.teamInfo?.team_name,
    });
  };

  const teamQuickActionIcon = playerData?.teamInfo?.season_type === 'individual' ? '🏌️' : '👥';

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <LoadingSpinner 
          text="Loading SAPS Golf..."
          color={colors.primary}
        />
      </View>
    );
  }

  // Check if user is not linked to a player
  if (user && !isLinked) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>⚠️ Account Not Linked</Text>
          <Text style={CommonStyles.emptyText}>
            Your account is not linked to a player profile. Please contact an administrator to link your account.
          </Text>
        </View>
      </View>
    );
  }

  // Production dashboard with golf features
  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />
      <ScrollView
        contentContainerStyle={CommonStyles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
        }
      >
        {/* Leaderboard Stats Strip */}
        {playerData?.playerLeaderboardEntry && (
          <View style={styles.statsStrip}>
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>Season Pts</Text>
              <Text style={styles.statChipValue}>{playerData.playerLeaderboardEntry.total_points}</Text>
            </View>
            <View style={styles.statChipDivider} />
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>Team Rank</Text>
              <Text style={styles.statChipValue}>
                {playerData.playerLeaderboardEntry.team_rank != null ? `#${playerData.playerLeaderboardEntry.team_rank}` : '—'}
              </Text>
            </View>
            <View style={styles.statChipDivider} />
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>Avg Pts</Text>
              <Text style={styles.statChipValue}>{Number(playerData.playerLeaderboardEntry.avg_points).toFixed(1)}</Text>
            </View>
            <View style={styles.statChipDivider} />
            <View style={styles.statChip}>
              <Text style={styles.statChipLabel}>Wins</Text>
              <Text style={styles.statChipValue}>{playerData.playerLeaderboardEntry.matches_won ?? 0}</Text>
            </View>
          </View>
        )}

        {/* Draft Card - shown for active and completed drafts */}
        <DraftCard navigation={navigation} />

        {/* My Tournaments Section - registered but no matches yet */}
        {registeredTournaments.length > 0 && tournamentMatches.length === 0 && !loadingTournamentMatches && (() => {
          const activeTournament = registeredTournaments.find(t => t.status === 'in_progress') || registeredTournaments[0];
          const headerStatusLabel = activeTournament.status === 'in_progress' ? 'In Progress' : 'Upcoming';
          const headerStatusVariant = activeTournament.status === 'in_progress' ? 'success' : 'info';
          return (
          <EnhancedCard
            title="My Tournaments"
            priority={false}
            size="sm"
            dense={true}
            headerRight={
              <StatusBadge
                text={headerStatusLabel}
                variant={headerStatusVariant}
                size="sm"
              />
            }
          >
            {registeredTournaments.map((tournament) => {
              const dateRange = tournament.start_date
                ? tournament.end_date && tournament.end_date !== tournament.start_date
                  ? `${formatDateLocal(tournament.start_date)} – ${formatDateLocal(tournament.end_date)}`
                  : formatDateLocal(tournament.start_date)
                : 'Date TBD';
              // Build next round info with tee time
              const nextRound = tournament.next_round;
              const hasTeeTime = nextRound?.tee_time;
              return (
                <View
                  key={tournament.id}
                  style={{
                    paddingVertical: Spacing.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.borderLight,
                  }}
                >
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() =>
                      navigation.navigate('TournamentDetails', {
                        tournamentId: tournament.id,
                        tournamentName: tournament.name,
                      })
                    }
                  >
                    {/* Header: Tournament Name */}
                    <Text style={[CommonStyles.cardValue, { marginBottom: Spacing.xs }]} numberOfLines={1}>
                      {tournament.name}
                    </Text>

                    {/* Info Row: Date + Format */}
                    <View style={[styles.matchInfoRow, { marginBottom: Spacing.xs }]}>
                      <Text style={[styles.matchInfoItem, { color: colors.textPrimary }]}>
                        {dateRange}
                      </Text>
                      {tournament.format_category && (
                        <Text style={[styles.matchInfoItem, styles.matchInfoDivider, { color: colors.textSecondary }]}>
                          {tournament.format_category}
                        </Text>
                      )}
                    </View>

                    {/* Tee Time Row for next round */}
                    {hasTeeTime && (
                      <>
                        <View style={[styles.matchInfoRow, { marginBottom: Spacing.xs }]}>
                          <Text style={[styles.matchInfoItem, { color: colors.textPrimary }]}>
                            {formatTeeTime(nextRound.tee_time)}
                            {nextRound.course?.name ? ` at ${nextRound.course.name}` : ''}
                            {nextRound.name ? ` (${nextRound.name})` : nextRound.round_number ? ` (Round ${nextRound.round_number})` : ''}
                          </Text>
                        </View>
                        
                        {/* Add to Calendar Button - Compact */}
                        <TouchableOpacity
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            paddingVertical: 6,
                            paddingHorizontal: 12,
                            marginTop: Spacing.xs,
                            marginBottom: Spacing.sm,
                            borderRadius: 6,
                            backgroundColor: colors.primary + '15',
                            borderWidth: 1,
                            borderColor: colors.primary + '40',
                            alignSelf: 'flex-start',
                          }}
                          onPress={async () => {
                            try {
                              const { calendarService } = await import('../services/calendarService');
                              const { status } = await Calendar.requestCalendarPermissionsAsync();
                              if (status !== 'granted') {
                                Alert.alert('Permission Required', 'Calendar access is needed to add tee times.');
                                return;
                              }
                              
                              // Convert tournament round to calendar format
                              const calendarMatch = {
                                match_id: null, // No match_id for tournaments
                                tournament_id: tournament.id,
                                tournament_round_id: nextRound.id,
                                date: tournament.start_date,
                                tee_time: nextRound.tee_time,
                                home_team_name: tournament.name || 'Tournament',
                                away_team_name: nextRound.name || `Round ${nextRound.round_number || 1}`,
                                course_name: nextRound.course?.name || 'SAPS Course',
                                match_number: 1,
                              };
                              
                              const eventId = await calendarService.addMatchToCalendar(player.id, calendarMatch);
                              Alert.alert('✓ Added to Calendar', 'Your tournament tee time has been added to your device calendar.');
                            } catch (error) {
                              console.error('Calendar add error:', error);
                              Alert.alert('Error', 'Failed to add to calendar. Please try again.');
                            }
                          }}
                        >
                          <Text style={{ fontSize: 13, marginRight: 4 }}>📅</Text>
                          <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                            Add to Calendar
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </TouchableOpacity>

                  {/* Action Button */}
                  {tournament.scoring_type === 'scramble_6' && (
                    <View style={{ marginTop: Spacing.sm }}>
                      <EnhancedButton
                        title="⛳ Enter Score"
                        onPress={() => enterTournamentScore(tournament)}
                        variant="primary"
                        fullWidth={true}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </EnhancedCard>
          );
        })()}

        {/* Tournament Matches Section */}
        {(tournamentMatches.length > 0 || loadingTournamentMatches) && (
          <EnhancedCard
            title="Tournament Matches"
            priority={true}
            size="sm"
            dense={true}
          >
            {loadingTournamentMatches ? (
              <View style={{ alignItems: 'center', paddingVertical: Spacing.md }}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[CommonStyles.cardDetail, { marginTop: Spacing.xs }]}>
                  Loading tournament matches...
                </Text>
              </View>
            ) : tournamentMatches.length > 0 ? (
              <View>
                {tournamentMatches.slice(0, 3).map((match) => (
                  <TournamentMatchCard
                    key={match.id}
                    match={match}
                    onPress={() => {
                      navigation.navigate('TournamentScorecard', {
                        sessionMatchId: match.id,
                        tournamentId: match.tournament_id,
                        tournamentName: match.tournament?.name,
                      });
                    }}
                  />
                ))}
                {tournamentMatches.length > 3 && (
                  <EnhancedButton
                    title={`View All ${tournamentMatches.length} Matches`}
                    onPress={() => {
                      // Navigate to the tournament details with schedule tab
                      const firstMatch = tournamentMatches[0];
                      if (firstMatch?.tournament_id) {
                        navigation.navigate('TournamentDetails', {
                          tournamentId: firstMatch.tournament_id,
                          tournamentName: firstMatch.tournament?.name,
                          initialTab: 'schedule',
                        });
                      } else {
                        navigation.navigate('Tournaments');
                      }
                    }}
                    variant="secondary"
                    fullWidth={true}
                  />
                )}
              </View>
            ) : null}
          </EnhancedCard>
        )}

        {/* Next Match - Priority #1 - Filter out completed matches */}
        {playerData?.upcomingMatches && playerData.upcomingMatches.length > 0
          ? (() => {
          // Filter to only non-completed matches
          const activeMatches = playerData.upcomingMatches.filter(
            m => m.status !== 'completed' && m.status !== 'Completed'
          );
          if (activeMatches.length === 0) return null;
          const match = activeMatches[0];
          const { label: statusLabel, variant: statusVariant } = getStatusBadgeProps(match.status);
          // Determine which player is the "opponent" from current player's perspective
          const currentPlayerId = player?.id;
          const isCurrentPlayerOpponent = currentPlayerId && match.opponent_id === currentPlayerId;
          const displayOpponentName = isCurrentPlayerOpponent ? match.player_name : match.opponent_name;
          const displayOpponentHandicap = isCurrentPlayerOpponent ? match.player_handicap : match.opponent_handicap;
          const displayOpponentTeam = isCurrentPlayerOpponent ? match.player_team_name : match.opponent_team_name;
          const displayPlayerHandicap = isCurrentPlayerOpponent ? match.opponent_handicap : match.player_handicap;
          return (
          <EnhancedCard
            title="Next Match"
            priority={true}
            size="sm"
            dense={true}
            headerRight={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                <StatusBadge
                  status={match.status}
                  text={statusLabel}
                  variant={statusVariant}
                  size="sm"
                />
                {match.status === 'in_progress' && (
                  <View style={[styles.liveIndicator, { flexDirection: 'row', alignItems: 'center' }]}>
                    <View style={styles.pulseDot} />
                    <Text style={{ color: colors.success, fontWeight: '600', fontSize: 12 }}>Live</Text>
                  </View>
                )}
              </View>
            }
            style={{
              borderLeftWidth: 0,
              borderWidth: 0,
              backgroundColor: colors.cardBackground,
              ...CommonStyles.Shadows?.lg || {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.12,
                shadowRadius: 12,
                elevation: 6,
              },
            }}
          >
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => handleNextMatchPress(match)}
              style={{ width: '100%' }}
              accessibilityRole="button"
              accessibilityLabel="Open match scorecard"
            >
                  <View>
                    {/* Match Info: Location - Date (responsive row) */}
                    <View style={[styles.matchInfoRow, { marginBottom: Spacing.sm }]}>
                      <Text style={[styles.matchInfoItem, { color: colors.textPrimary }]}>
                        {match.nine_played === 'back' ? 'Back 9' : 'Front 9'} at {match.course_name || 'TBD'}
                      </Text>
                      <Text style={[styles.matchInfoItem, styles.matchInfoDivider, { color: colors.textSecondary }]}>
                        {match.date ? formatDateLocal(match.date) : 'Date TBD'}
                        {match.tee_time && ` at ${formatTeeTime(match.tee_time)}`}
                      </Text>
                    </View>

                    {/* Opponent: Team - Name (HCP) + Strokes */}
                    <View style={styles.opponentRow}>
                      {displayOpponentTeam && (
                        <Text style={[styles.opponentTeamLabel, { color: colors.textSecondary }]}>{displayOpponentTeam}</Text>
                      )}
                      <Text style={[styles.opponentNameMain, { color: colors.textPrimary }]}>
                        {displayOpponentName || 'TBD'} {displayOpponentHandicap != null && `(HCP: ${displayOpponentHandicap})`}
                      </Text>
                      {displayPlayerHandicap != null && displayOpponentHandicap != null && (() => {
                        const result = calculateStrokesGiven(displayPlayerHandicap, displayOpponentHandicap);
                        if (!result) return null;
                        if (result.value === 0) {
                          return (
                            <Text style={[styles.strokesLine, { color: colors.textSecondary }]}>
                              Even match
                            </Text>
                          );
                        }
                        return (
                          <Text style={[styles.strokesLine, { 
                            color: result.isAdvantage ? colors.success : colors.error
                          }]}>
                            {result.label}
                          </Text>
                        );
                      })()}
                    </View>

                    {/* Contact: Email - Phone */}
                    <OpponentContactInline match={match} isOpponentPerspective={isCurrentPlayerOpponent} />
                    
                    {/* Add to Calendar Button - Compact */}
                    <TouchableOpacity
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        paddingVertical: 6,
                        paddingHorizontal: 12,
                        marginTop: Spacing.sm,
                        borderRadius: 6,
                        backgroundColor: colors.primary + '15',
                        borderWidth: 1,
                        borderColor: colors.primary + '40',
                        alignSelf: 'flex-start',
                      }}
                      onPress={async () => {
                        try {
                          const { calendarService } = await import('../services/calendarService');
                          const { status } = await Calendar.requestCalendarPermissionsAsync();
                          if (status !== 'granted') {
                            Alert.alert('Permission Required', 'Calendar access is needed to add tee times.');
                            return;
                          }
                          
                          // Convert match to calendar format
                          const calendarMatch = {
                            id: match.match_id || match.id,
                            date: match.date,
                            tee_time: match.tee_time,
                            home_team_name: match.player_team_name || 'My Team',
                            away_team_name: match.opponent_team_name || 'Opponent',
                            course_name: match.course_name || 'SAPS Course',
                            match_number: 1,
                          };
                          
                          const eventId = await calendarService.addMatchToCalendar(player.id, calendarMatch);
                          Alert.alert('✓ Added to Calendar', 'Your tee time has been added to your device calendar.');
                        } catch (error) {
                          console.error('Calendar add error:', error);
                          Alert.alert('Error', 'Failed to add to calendar. Please try again.');
                        }
                      }}
                    >
                      <Text style={{ fontSize: 13, marginRight: 4 }}>📅</Text>
                      <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                        Add to Calendar
                      </Text>
                    </TouchableOpacity>
                    
                    {/* Action Buttons */}
                    <View style={{ marginTop: Spacing.md, gap: Spacing.sm }}>
                      {match.status === MATCH_STATUS.IN_PROGRESS && (
                        <EnhancedButton
                          title="Continue Match"
                          onPress={() => openScoringScreen(match)}
                          variant="primary"
                          fullWidth={true}
                        />
                      )}
                      {match.status === MATCH_STATUS.SCHEDULED && (
                        <EnhancedButton
                          title="Start Match"
                          onPress={() => startMatch(match)}
                          loading={isStartingMatch}
                          disabled={isStartingMatch}
                          variant="primary"
                          fullWidth={true}
                        />
                      )}
                      <EnhancedButton
                        title="Team Results"
                        onPress={() => {
                          navigation.navigate('TeamResults', {
                            teamId: isCurrentPlayerOpponent ? match.opponent_team_id : match.player_team_id,
                            teamName: isCurrentPlayerOpponent ? match.opponent_team_name : match.player_team_name,
                            initialMatchId: match.match_id,
                            weekNumber: match.week_number
                          });
                        }}
                        variant="secondary"
                        fullWidth={true}
                      />
                    </View>
                  </View>
                </TouchableOpacity>
          </EnhancedCard>
          );
        })()
          : null}

        {/* Last Completed Match */}
        {playerData?.lastCompletedMatch ? (() => {
          const lcm = playerData.lastCompletedMatch;
          const playerPoints = parseFloat(lcm.points) || 0;
          const opponentPoints = parseFloat(lcm.opponent_points) || 0;
            
          return (
          <EnhancedCard 
            title="🏆 Last Match"
            priority={true}
            size="sm"
            dense={true}
            
          >
            {/* Opponent & Points Row - Compact */}
            <View style={styles.compactMatchRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                <Text style={styles.compactOpponent} numberOfLines={1}>
                  vs {lcm.opponent_name || 'Opponent'}
                  {lcm.opponent_handicap != null && ` (HCP: ${lcm.opponent_handicap})`}
                </Text>
                {lcm.opponent_id && rookiePlayerIds.has(lcm.opponent_id) && (
                  <View style={{ backgroundColor: 'transparent', borderWidth: 1, borderColor: '#f59e0b', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>
                    <Text style={{ fontSize: 10, color: '#f59e0b', fontWeight: '600' }}>1st Year</Text>
                  </View>
                )}
              </View>
              <View style={styles.compactPoints}>
                <Text style={[styles.compactPointsYou, { color: colors.primary }]}>{playerPoints}</Text>
                <Text style={styles.compactPointsDivider}>-</Text>
                <Text style={[styles.compactPointsOpp, { color: colors.textSecondary }]}>{opponentPoints}</Text>
              </View>
            </View>
            
            {/* Match Details - Inline */}
            <Text style={styles.compactDetails} numberOfLines={1}>
              {lcm.nine_played === 'back' ? 'Back 9' : 'Front 9'} at {lcm.course_name || 'Course'} • {lcm.match_date ? formatDateLocal(lcm.match_date) : '-' }
            </Text>
            
            <View style={{ marginTop: Spacing.sm, gap: Spacing.sm }}>
              <EnhancedButton
                title="View Match"
                onPress={() => {
                  // Navigate to read-only ScoringScreen for completed match
                  const lcm = playerData.lastCompletedMatch;
                  const matchForScoring = {
                    ...lcm,
                    id: lcm.id,
                    match_id: lcm.match_id,
                    player_match_id: lcm.id,
                    status: lcm.status || 'completed', // Default to completed for last completed match
                    tee_id: lcm.player_tee_id || lcm.tee_id,
                    course_id: lcm.course_id,
                    course_name: lcm.course_name,
                    nine_played: lcm.nine_played,
                    player_id: lcm.player_id,
                    player_name: lcm.player_name,
                    player_handicap: lcm.player_handicap,
                    opponent_id: lcm.opponent_id,
                    opponent_name: lcm.opponent_name,
                    opponent_handicap: lcm.opponent_handicap,
                  };
                  
                  navigation.navigate('ScoringScreen', {
                    match: matchForScoring,
                    readOnly: true
                  });
                }}
                variant="primary"
                fullWidth={true}
              />
              <EnhancedButton
                title="Team Results"
                onPress={() => {
                  const lcm = playerData.lastCompletedMatch;
                  navigation.navigate('TeamResults', {
                    teamId: lcm.team_id,
                    teamName: lcm.team_name,
                    initialMatchId: lcm.match_id,
                    weekNumber: lcm.week_number
                  });
                }}
                variant="secondary"
                fullWidth={true}
              />
            </View>
          </EnhancedCard>
          );
        })()
          : (
          <EnhancedCard 
            title="🏆 Last Match Result"
            priority={true}
            dense={true}
          >
            <Text style={CommonStyles.cardDetail}>No completed matches yet</Text>
          </EnhancedCard>
        )}

        {/* Side Game Status - Hidden for now */}
        {/* {sideGameStatus && (sideGameStatus.in_pot_game || sideGameStatus.in_kp_game) && (
          <EnhancedCard title="🎲 Side Games" size="sm" dense>
            <View style={{ flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' }}>
              {sideGameStatus.in_pot_game && (
                <View style={styles.sideGameBadge}>
                  <Text style={styles.sideGameBadgeText}>🪙 Pot Game</Text>
                </View>
              )}
              {sideGameStatus.in_kp_game && (
                <View style={styles.sideGameBadge}>
                  <Text style={styles.sideGameBadgeText}>⛳ KP Game</Text>
                </View>
              )}
            </View>
            {sideGameStatus.in_pot_game && (
              <Text style={[CommonStyles.cardDetail, { marginTop: Spacing.xs }]}>
                {sideGameStatus.has_paid
                  ? '✓ Paid'
                  : sideGameStatus.amount_paid > 0
                  ? `Partial — $${sideGameStatus.amount_paid.toFixed(2)} paid`
                  : '○ Payment pending'}
              </Text>
            )}
          </EnhancedCard>
        )} */}

        {/* App Version Footer */}
        <View style={{
          paddingVertical: 16,
          paddingBottom: insets.bottom + 16,
          alignItems: 'center'
        }}>
          <Text style={{
            fontSize: 12,
            color: colors.textLight,
            fontFamily: 'monospace'
          }}>
            v{packageJson.version}
          </Text>
        </View>
        
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.sm,
  },
  statChip: {
    flex: 1,
    alignItems: 'center',
  },
  statChipTeam: {
    flex: 2,
  },
  statChipDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.border,
    marginHorizontal: Spacing.xs,
  },
  statChipLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  statChipValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
  },
  statChipValueTeam: {
    fontSize: 13,
    fontWeight: '700',
  },
  sideGameBadge: {
    backgroundColor: colors.primary + '1A',
    borderRadius: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: colors.primary + '40',
  },
  sideGameBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.primary,
  },
  // Next Match Card Styles
  matchInfoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  matchInfoItem: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  matchInfoDivider: {
    marginLeft: Spacing.sm,
  },
  opponentRow: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  opponentTeamLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  opponentNameMain: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  strokesLine: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 2,
  },
  liveIndicator: {
    backgroundColor: colors.success + '15',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  // Compact Match Result Styles
  resultBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  resultBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  // Compact Last Match Styles
  compactMatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  compactOpponent: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
    flex: 1,
    flexShrink: 1,
  },
  compactPoints: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  compactPointsYou: {
    fontSize: 20,
    fontWeight: '800',
  },
  compactPointsDivider: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  compactPointsOpp: {
    fontSize: 20,
    fontWeight: '800',
  },
  compactDetails: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
});

// Most reusable styles live in CommonStyles.js; quick-action styles are local to this screen.
