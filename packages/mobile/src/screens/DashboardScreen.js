import React, { useState, useEffect, useCallback, useRef } from 'react';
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
import { CommonStyles, Colors, Spacing } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge, { MATCH_STATUS, getStatusBadgeProps } from '../components/ui/StatusBadge';
import DraftCard from '../components/DraftCard';
import { AdminModeToggle } from '../components/common/AdminModeToggle';
import TournamentMatchCard from '../components/golf/TournamentMatchCard';
import OpponentInfo from '../components/golf/OpponentInfo';
import { formatDateLocal, formatTeeTime } from '../utils/dateUtils';
import { notificationService } from '../services/notificationService';
import { useChatContext } from '../contexts/ChatContext';
import packageJson from '../../package.json';

// Dashboard Screen Component
export default function DashboardScreen({ navigation }) {
  const { user, player, playerData, isLoading, isLinked } = useAuth();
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

  // Refresh on screen focus so unread badge updates after returning from Notifications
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
      await loadDashboardData({ showLoader: false });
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
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        <LoadingSpinner 
          text="Loading SAPS Golf..."
          color={Colors.primary}
        />
      </View>
    );
  }

  // Check if user is not linked to a player
  if (user && !isLinked) {
    return (
      <View style={CommonStyles.container}>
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
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      {/* Admin Mode Toggle - Fixed Position */}
      <View style={{
        position: 'absolute',
        top: insets.top + 8,
        right: 16,
        zIndex: 9999,
        elevation: 10,
      }}>
        <AdminModeToggle size="sm" />
      </View>
      
      {/* Hamburger Menu Button */}
      <TouchableOpacity
        onPress={toggleMenu}
        style={{
          position: 'absolute',
          left: 12,
          top: insets.top + 8,
          zIndex: 9999,
          elevation: 10,
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: 'rgba(0,0,0,0.3)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityLabel="Open menu"
        accessibilityRole="button"
      >
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>☰</Text>
      </TouchableOpacity>
      <ScrollView
        contentContainerStyle={CommonStyles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
        }
      >
        {/* Header with Player Name */}
        <View style={CommonStyles.header}>
          <View style={CommonStyles.headerContent}>
            <View style={CommonStyles.headerText}>
              <Text style={CommonStyles.headerTitle}>🏌️ SAPS Golf</Text>
              {player ? (
                <Text style={CommonStyles.headerSubtitle}>Welcome back, {player.name}!</Text>
              ) : (
                <Text style={CommonStyles.headerSubtitle}>Welcome back! Ready to play?</Text>
              )}
            </View>
            {/* Chat assistant button */}
            <TouchableOpacity
              onPress={openChat}
              style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
              accessibilityLabel="Open chat assistant"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={{ fontSize: 22 }}>💬</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActionsContainer}>
          <View style={styles.quickActionsRow}>
            <TouchableOpacity
              style={[styles.quickActionButton, styles.quickActionLeaderboard]}
              onPress={showFullLeaderboard}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open leaderboard"
            >
              <Text style={styles.quickActionIcon}>🏆</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.quickActionButton,
                unreadNotificationCount > 0 ? styles.quickActionNotificationsUnread : styles.quickActionNotifications,
              ]}
              onPress={showNotifications}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open notifications"
            >
              <Text style={styles.quickActionIcon}>🔔</Text>
              {unreadNotificationCount > 0 && (
                <View style={styles.quickActionBadge}>
                  <Text style={styles.quickActionBadgeText}>
                    {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickActionButton, styles.quickActionTeam]}
              onPress={showTeam}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open team"
            >
              <Text style={styles.quickActionIcon}>{teamQuickActionIcon}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickActionButton, styles.quickActionLookup]}
              onPress={showPlayerLookup}
              activeOpacity={0.8}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              accessibilityRole="button"
              accessibilityLabel="Open player lookup"
            >
              <Text style={styles.quickActionIcon}>🔍</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Draft Card - shown for active and completed drafts */}
        <DraftCard navigation={navigation} />

        {/* Next Match - Priority #1 */}
        {playerData?.upcomingMatches && playerData.upcomingMatches.length > 0 ? (
          <EnhancedCard
            title="🎯 Next Match"
            priority={true}
            size="md"
            dense={false}
          >
            {playerData.upcomingMatches.slice(0, 1).map((match, index) => {
              const { label: statusLabel, variant: statusVariant } = getStatusBadgeProps(match.status);
              return (
                <TouchableOpacity
                  key={match.id || index}
                  activeOpacity={0.85}
                  onPress={() => handleNextMatchPress(match)}
                  style={{ width: '100%' }}
                  accessibilityRole="button"
                  accessibilityLabel="Open match scorecard"
                >
                  <View>
                    <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.sm }]}>                   
                      <StatusBadge status={match.status} text={statusLabel} variant={statusVariant} size="sm" />
                      {match.status === 'in_progress' && (
                        <Text style={[CommonStyles.infoText, { color: Colors.link }]}>
                          Tap to open scorecard
                        </Text>
                      )}
                    </View>
                    <View style={CommonStyles.infoRow}>
                      <Text style={CommonStyles.infoText} numberOfLines={1} ellipsizeMode="tail">
                        📍 {match.nine_played === 'back' ? 'Back 9' : 'Front 9'} {match.course_name || 'TBD'}
                      </Text>
                    </View>
                    <View style={CommonStyles.infoRow}>
                      <Text style={CommonStyles.infoText}>
                        📅 {match.date
                          ? formatDateLocal(match.date)
                          : (match.match_date ? formatDateLocal(match.match_date) : '-')}
                        {match.tee_time ? ` at ${formatTeeTime(match.tee_time)}` : ''}
                      </Text>
                    </View>
                    {/* Opponent Information */}
                    <OpponentInfo match={match} />

                    {/* Strokes Given/Received */}
                    {match.player_handicap != null && match.opponent_handicap != null && (() => {
                      const result = calculateStrokesGiven(match.player_handicap, match.opponent_handicap);
                      if (!result) return null;

                      return (
                        <View style={[CommonStyles.infoRow, { marginTop: Spacing.xs }]}> 
                          <Text style={[
                            CommonStyles.infoText,
                            {
                              color: result.isAdvantage ? Colors.success : result.value === 0 ? Colors.text : Colors.error,
                              fontWeight: '600'
                            }
                          ]}>
                            🏌️ {result.label}
                          </Text>
                        </View>
                      );
                    })()}
                    
                    <View style={{ marginTop: Spacing.md }}>
                      {match.status === MATCH_STATUS.IN_PROGRESS && (
                        <EnhancedButton
                          title="🚀 Continue Match"
                          onPress={() => openScoringScreen(match)}
                          variant="primary"
                          fullWidth={true}
                        />
                      )}
                      {match.status === MATCH_STATUS.SCHEDULED && (
                        <EnhancedButton
                          title="🚀 Start Match"
                          onPress={() => startMatch(match)}
                          loading={isStartingMatch}
                          disabled={isStartingMatch}
                          variant="primary"
                          fullWidth={true}
                        />
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </EnhancedCard>
        ) : (
          <EnhancedCard 
            title="🎯 Next Match"
            priority={true}
          >
            <Text style={CommonStyles.cardDetail}>No upcoming matches scheduled</Text>
          </EnhancedCard>
        )}

        {/* Last Completed Match */}
        {playerData?.lastCompletedMatch ? (
          <EnhancedCard 
            title="🏆 Last Match Result"
            priority={true}
            size="md"
            dense={true}
          >
            <View style={CommonStyles.infoRow}>
              <Text style={CommonStyles.infoText} numberOfLines={1} ellipsizeMode="tail">📍{playerData.lastCompletedMatch.nine_played === 'back' ? 'Back 9' : 'Front 9'} {playerData.lastCompletedMatch.course_name || 'Course'}</Text>
            </View>
            <View style={CommonStyles.infoRow}>
              <Text style={CommonStyles.infoText}>
                📅 {playerData.lastCompletedMatch.date
                  ? formatDateLocal(playerData.lastCompletedMatch.date)
                  : (playerData.lastCompletedMatch.match_date
                      ? formatDateLocal(playerData.lastCompletedMatch.match_date)
                      : '-')}
                {playerData.lastCompletedMatch.tee_time
                  ? ` at ${formatTeeTime(playerData.lastCompletedMatch.tee_time)}`
                  : ''}
              </Text>
            </View>
            {playerData.lastCompletedMatch.gross_score && (
              <Text style={CommonStyles.cardValue}>
                🏌️ Score: {playerData.lastCompletedMatch.gross_score}
                {playerData.lastCompletedMatch.points && ` (${playerData.lastCompletedMatch.points} pts)`}
              </Text>
            )}
            
            <View style={{ marginTop: Spacing.md }}>
              <EnhancedButton
                title="📊 View Full Results"
                onPress={() => {
                  // Navigate to read-only ScoringScreen for completed match
                  // Create match object with required data for ScoringScreen
                  const lcm = playerData.lastCompletedMatch;
                  const matchForScoring = {
                    ...lcm,
                    id: lcm.id,
                    match_id: lcm.match_id,
                    player_match_id: lcm.id,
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
                    readOnly: true // Enable read-only mode
                  });
                }}
                variant="secondary"
                fullWidth={true}
              />
            </View>
          </EnhancedCard>
        ) : (
          <EnhancedCard 
            title="🏆 Last Match Result"
            priority={true}
            dense={true}
          >
            <Text style={CommonStyles.cardDetail}>No completed matches yet</Text>
          </EnhancedCard>
        )}

        {/* My Tournaments Section - registered but no matches yet */}
        {registeredTournaments.length > 0 && tournamentMatches.length === 0 && !loadingTournamentMatches && (
          <EnhancedCard
            title="🏅 My Tournaments"
            priority={false}
            size="md"
          >
            {registeredTournaments.map((tournament) => {
              const dateRange = tournament.start_date
                ? tournament.end_date && tournament.end_date !== tournament.start_date
                  ? `${formatDateLocal(tournament.start_date)} – ${formatDateLocal(tournament.end_date)}`
                  : formatDateLocal(tournament.start_date)
                : 'Date TBD';
              const statusColor = tournament.status === 'in_progress' ? Colors.success : Colors.primary;
              const statusLabel = tournament.status === 'in_progress' ? 'In Progress' : 'Upcoming';
              return (
                <View
                  key={tournament.id}
                  style={{
                    paddingVertical: Spacing.sm,
                    borderBottomWidth: 1,
                    borderBottomColor: Colors.borderLight,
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
                    <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.xs }]}>
                      <Text style={[CommonStyles.cardValue, { flex: 1, marginRight: Spacing.sm }]} numberOfLines={1}>
                        {tournament.name}
                      </Text>
                      <StatusBadge
                        text={statusLabel}
                        variant={tournament.status === 'in_progress' ? 'success' : 'info'}
                        size="sm"
                      />
                    </View>
                    <Text style={[CommonStyles.infoText, { color: statusColor }]}>📅 {dateRange}</Text>
                    {tournament.format_category && (
                      <Text style={CommonStyles.cardDetail}>{tournament.format_category}</Text>
                    )}
                  </TouchableOpacity>
                  {tournament.scoring_type === 'scramble_6' && (
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => enterTournamentScore(tournament)}
                      style={{
                        marginTop: Spacing.xs,
                        backgroundColor: Colors.primary,
                        borderRadius: 8,
                        paddingVertical: 6,
                        paddingHorizontal: Spacing.sm,
                        alignSelf: 'flex-start',
                      }}
                    >
                      <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>⛳ Enter Score</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </EnhancedCard>
        )}

        {/* Tournament Matches Section */}
        {(tournamentMatches.length > 0 || loadingTournamentMatches) && (
          <EnhancedCard
            title="🏆 Tournament Matches"
            priority={true}
            size="md"
          >
            {loadingTournamentMatches ? (
              <View style={{ alignItems: 'center', paddingVertical: Spacing.md }}>
                <ActivityIndicator size="small" color={Colors.primary} />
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
        
        {/* Side Game Status */}
        {sideGameStatus && (sideGameStatus.in_pot_game || sideGameStatus.in_kp_game) && (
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
        )}

        {/* App Version Footer */}
        <View style={{
          paddingVertical: 16,
          paddingBottom: insets.bottom + 16,
          alignItems: 'center'
        }}>
          <Text style={{ 
            fontSize: 12, 
            color: '#666',
            fontFamily: 'monospace'
          }}>
            v{packageJson.version}
          </Text>
        </View>
        
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sideGameBadge: {
    backgroundColor: Colors.primary + '1A',
    borderRadius: 6,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  sideGameBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.primary,
  },
  quickActionsContainer: {
    backgroundColor: Colors.backgroundCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    padding: 6,
    marginBottom: Spacing.md,
  },
  quickActionsRow: {
    flexDirection: 'row',
  },
  quickActionButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 58,
    marginHorizontal: 2,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    position: 'relative',
  },
  quickActionLeaderboard: {
    backgroundColor: Colors.warningLight,
  },
  quickActionNotifications: {
    backgroundColor: Colors.backgroundSecondary,
  },
  quickActionNotificationsUnread: {
    backgroundColor: Colors.infoLight,
  },
  quickActionTeam: {
    backgroundColor: Colors.successLight,
  },
  quickActionLookup: {
    backgroundColor: Colors.gray100,
  },
  quickActionIcon: {
    fontSize: 26,
  },
  quickActionBadge: {
    position: 'absolute',
    top: 6,
    right: 8,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: Colors.error,
    borderWidth: 1,
    borderColor: Colors.backgroundCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textWhite,
  },
});

// Most reusable styles live in CommonStyles.js; quick-action styles are local to this screen.
