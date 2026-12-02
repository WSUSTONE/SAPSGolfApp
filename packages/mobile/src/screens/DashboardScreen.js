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
import { navigateToScreen } from '../navigation/navigationRef';
import { serviceFactory, supabase } from '../config/supabase';
import { CommonStyles, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge, { MATCH_STATUS, getStatusBadgeProps } from '../components/ui/StatusBadge';
import DraftCard from '../components/DraftCard';
import TournamentDraftCard from '../components/TournamentDraftCard';
import TournamentMatchCard from '../components/golf/TournamentMatchCard';
import OpponentContactInline from '../components/golf/OpponentContactInline';
import NineAndNineWeekCard from '../components/golf/NineAndNineWeekCard';
import PlayerAvatar from '../components/ui/PlayerAvatar';
import usePlayerPhotos from '../hooks/usePlayerPhotos';
import { formatDateLocal, formatDateWithWeekday, formatTeeTime } from '../utils/dateUtils';
import { notificationService } from '../services/notificationService';
import { useChatContext } from '../contexts/ChatContext';
import { useTheme } from '../contexts/ThemeContext';
import * as Calendar from 'expo-calendar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import packageJson from '../../package.json';

// ---------------------------------------------------------------------------
// getMatchPerspective
//
// The player_matches table uses a single row per pairing. The logged-in
// player may be stored as EITHER player_id (the "home" side) OR opponent_id
// (the "away" side) depending on who was seeded as home for that week.
//
// Always call this helper before rendering match data so that "my" stats and
// "their" stats are correct regardless of which column we happen to occupy.
// ---------------------------------------------------------------------------
const getMatchPerspective = (match, currentPlayerId) => {
  const iAmOpponent = !!(currentPlayerId && match.opponent_id === currentPlayerId);
  return {
    iAmOpponent,
    myHandicap:    iAmOpponent ? match.opponent_handicap : match.player_handicap,
    myPoints:      iAmOpponent ? (parseFloat(match.opponent_points) || 0) : (parseFloat(match.points) || 0),
    myTeamId:      iAmOpponent ? match.opponent_team_id   : match.player_team_id,
    myTeamName:    iAmOpponent ? match.opponent_team_name : match.player_team_name,
    theirId:       iAmOpponent ? match.player_id          : match.opponent_id,
    theirName:     iAmOpponent ? match.player_name        : match.opponent_name,
    theirHandicap: iAmOpponent ? match.player_handicap    : match.opponent_handicap,
    theirPoints:   iAmOpponent ? (parseFloat(match.points) || 0) : (parseFloat(match.opponent_points) || 0),
    theirTeamName: iAmOpponent ? match.player_team_name   : match.opponent_team_name,
  };
};

// Dashboard Screen Component
export default function DashboardScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, player, playerData, isLoading, isLinked, refreshMatches, isAdmin, adminModeEnabled } = useAuth();
  const { openChat } = useChatContext();
  const insets = useSafeAreaInsets();
  const [isStartingMatch, setIsStartingMatch] = useState(false);
  const [lastMatchExpanded, setLastMatchExpanded] = useState(false);
  const [registeredTournaments, setRegisteredTournaments] = useState([]);
  const [tournamentMatches, setTournamentMatches] = useState([]);
  const [loadingTournamentMatches, setLoadingTournamentMatches] = useState(false);
  const [sideGameStatus, setSideGameStatus] = useState(null);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());
  const { getPhotoUrl } = usePlayerPhotos();
  const [absenceNotices, setAbsenceNotices] = useState([]);
  const [savingAbsence, setSavingAbsence] = useState(false);
  const appStateRef = useRef(AppState.currentState);

  // The next active (non-completed) upcoming match, if any
  const nextMatch = useMemo(() => {
    const list = playerData?.upcomingMatches || [];
    return list.find(m => m.status !== 'completed' && m.status !== 'Completed') || null;
  }, [playerData?.upcomingMatches]);

  // Load advance absence notices for the next match (either side may have declared)
  const refreshAbsenceNotices = useCallback(async () => {
    if (!nextMatch?.id) {
      setAbsenceNotices([]);
      return;
    }
    const { data } = await supabase
      .from('match_absence_notices')
      .select('player_id, note, created_at')
      .eq('player_match_id', nextMatch.id);
    setAbsenceNotices(data || []);
  }, [nextMatch?.id]);

  useEffect(() => {
    refreshAbsenceNotices();
  }, [refreshAbsenceNotices]);

  const declareAbsence = useCallback(() => {
    if (!nextMatch?.id) return;
    Alert.alert(
      "Can't Make This Match?",
      'This lets your opponent know ahead of time that you won\'t be there. It does not score the match — that still happens on match day.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: "I'll Be Absent",
          style: 'destructive',
          onPress: async () => {
            setSavingAbsence(true);
            try {
              const { data, error } = await supabase.rpc('declare_match_absence', {
                p_player_match_id: nextMatch.id,
              });
              if (error || data?.success === false) {
                Alert.alert('Error', data?.message || 'Failed to send absence notice.');
              } else {
                await refreshAbsenceNotices();
              }
            } catch {
              Alert.alert('Error', 'Failed to send absence notice.');
            } finally {
              setSavingAbsence(false);
            }
          },
        },
      ]
    );
  }, [nextMatch?.id, refreshAbsenceNotices]);

  const cancelAbsence = useCallback(async () => {
    if (!nextMatch?.id) return;
    setSavingAbsence(true);
    try {
      const { data, error } = await supabase.rpc('cancel_match_absence', {
        p_player_match_id: nextMatch.id,
      });
      if (error || data?.success === false) {
        Alert.alert('Error', data?.message || 'Failed to cancel absence notice.');
      } else {
        await refreshAbsenceNotices();
      }
    } catch {
      Alert.alert('Error', 'Failed to cancel absence notice.');
    } finally {
      setSavingAbsence(false);
    }
  }, [nextMatch?.id, refreshAbsenceNotices]);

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
    navigateToScreen('Leaderboard');
  };

  const showNotifications = () => {
    navigateToScreen('Notifications');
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

  const enterTournamentScore = async (tournament, round = null) => {
    try {
      // Playing-group formats: find the player's playing group and go straight to it
      if (['best_ball_2', 'best_3_of_4_net', 'net', 'gross', 'horse_race'].includes(tournament.scoring_type)) {
        // The dashboard already resolved each round's group, so use the one
        // whose button was tapped. Without this a multi-round tournament
        // matches more than one group and falls through to the rounds tab.
        const targetRound = round ?? tournament.next_round;
        if (targetRound?.group_id) {
          navigation.navigate('PlayingGroupScorecard', {
            groupId: targetRound.group_id,
            tournamentName: tournament.name,
            roundName: targetRound.name ?? `Round ${targetRound.round_number ?? ''}`,
            teeTime: targetRound.tee_time ?? null,
          });
          return;
        }

        const { data: groups } = await supabase
          .from('tournament_playing_group_players')
          .select('group_id, tournament_playing_groups(round_id, tee_time, tournament_rounds(name, round_number))')
          .eq('player_id', player.id)
          .eq('tournament_playing_groups.tournament_id', tournament.id);

        if (groups?.length === 1) {
          const g = groups[0];
          const groupInfo = g.tournament_playing_groups;
          navigation.navigate('PlayingGroupScorecard', {
            groupId: g.group_id,
            tournamentName: tournament.name,
            roundName: groupInfo?.tournament_rounds?.name ?? `Round ${groupInfo?.tournament_rounds?.round_number ?? ''}`,
            teeTime: groupInfo?.tee_time ?? null,
          });
          return;
        }
        // Multiple rounds or no group yet — fall through to rounds tab
        navigation.navigate('TournamentDetails', {
          tournamentId: tournament.id,
          tournamentName: tournament.name,
          initialTab: 'rounds',
        });
        return;
      }

      // Find the player's team in this tournament (scramble_6 / other)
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

        {/* Tournament (Calcutta) Draft Card */}
        <TournamentDraftCard navigation={navigation} />

        {/* ── NEXT MATCH ─────────────────────────────────────────── */}
        {playerData?.upcomingMatches && playerData.upcomingMatches.length > 0 ? (() => {
          const activeMatches = playerData.upcomingMatches.filter(
            m => m.status !== 'completed' && m.status !== 'Completed'
          );
          if (activeMatches.length === 0) return null;
          const match = activeMatches[0];
          const { label: statusLabel, variant: statusVariant } = getStatusBadgeProps(match.status);
          const { iAmOpponent, myHandicap: displayPlayerHandicap, myTeamId, myTeamName: myMatchTeamName,
                  theirId: displayOpponentId,
                  theirName: displayOpponentName, theirHandicap: displayOpponentHandicap,
                  theirTeamName: displayOpponentTeam,
                } = getMatchPerspective(match, player?.id);
          const strokesResult = calculateStrokesGiven(displayPlayerHandicap, displayOpponentHandicap);
          return (
            <>
              {/* Card 1: Next Opponent — contact info */}
              <EnhancedCard title="Next Opponent" size="sm" dense={true}>
                {displayOpponentTeam && displayOpponentTeam !== displayOpponentName && (
                  <Text style={[styles.opponentTeamLabel, { color: colors.textSecondary, marginBottom: 2 }]}>
                    {displayOpponentTeam}
                  </Text>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <PlayerAvatar
                    name={displayOpponentName}
                    photoUrl={getPhotoUrl(displayOpponentId)}
                    size={40}
                    style={{ marginRight: 10 }}
                  />
                  <Text style={[styles.opponentNameMain, { color: colors.textPrimary, flex: 1, marginRight: 8 }]} numberOfLines={1}>
                    {displayOpponentName || 'TBD'}
                    {displayOpponentHandicap != null && ` (HCP: ${displayOpponentHandicap})`}
                  </Text>
                  {strokesResult && strokesResult.value !== 0 && (
                    <Text style={{ fontSize: 22, fontWeight: '800', color: strokesResult.isAdvantage ? colors.success : colors.error }}>
                      {strokesResult.isAdvantage ? '+' : ''}{strokesResult.value}
                    </Text>
                  )}
                </View>
                <OpponentContactInline match={match} isOpponentPerspective={iAmOpponent} />
              </EnhancedCard>

              {/* Card 2: Next Match — schedule info + actions */}
              <EnhancedCard
                title="Next Match"
                priority={true}
                size="sm"
                dense={true}
                headerRight={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
                    <TouchableOpacity
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      accessibilityLabel="Add to Calendar"
                      onPress={async () => {
                        try {
                          const { calendarService } = await import('../services/calendarService');
                          const { status } = await Calendar.requestCalendarPermissionsAsync();
                          if (status !== 'granted') {
                            Alert.alert('Permission Required', 'Calendar access is needed to add tee times.');
                            return;
                          }
                          await calendarService.addMatchToCalendar(player.id, {
                            id: match.match_id || match.id,
                            date: match.date,
                            tee_time: match.tee_time,
                            player_id: match.player_id,
                            player_name: match.player_name,
                            opponent_id: match.opponent_id,
                            opponent_name: match.opponent_name,
                            home_team_name: myMatchTeamName || match.player_team_name,
                            away_team_name: displayOpponentTeam || match.opponent_team_name,
                            course_name: match.course_name || 'SAPS Course',
                            match_number: 1,
                          });
                          Alert.alert('✓ Added to Calendar', 'Your tee time has been added to your device calendar.');
                        } catch (error) {
                          console.error('Calendar add error:', error);
                          Alert.alert('Error', 'Failed to add to calendar. Please try again.');
                        }
                      }}
                    >
                      <Text style={{ fontSize: 18 }}>📅</Text>
                    </TouchableOpacity>
                    <StatusBadge status={match.status} text={statusLabel} variant={statusVariant} size="sm" />
                    {match.status === 'in_progress' && (
                      <View style={[styles.liveIndicator, { flexDirection: 'row', alignItems: 'center' }]}>
                        <View style={styles.pulseDot} />
                        <Text style={{ color: colors.success, fontWeight: '600', fontSize: 12 }}>Live</Text>
                      </View>
                    )}
                  </View>
                }
                style={{ borderLeftWidth: 4, borderLeftColor: colors.primary }}
              >
                {/* Tappable info rows — opens scorecard */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => handleNextMatchPress(match)}
                  accessibilityRole="button"
                  accessibilityLabel="Open match scorecard"
                >
                  {/* Day + time — prominent */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2 }}>
                    <Text style={{ fontSize: 15, fontWeight: '600', color: colors.textPrimary }}>
                      📅 {match.date ? formatDateWithWeekday(match.date) : 'Date TBD'}
                    </Text>
                    {match.tee_time ? (
                      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.primary, marginLeft: 8 }}>
                        {formatTeeTime(match.tee_time)}
                      </Text>
                    ) : null}
                  </View>
                  {/* Nine + course — secondary */}
                  <Text style={[styles.matchInfoItem, { color: colors.textSecondary, marginBottom: Spacing.sm }]} numberOfLines={1}>
                    {match.nine_played === 'back' ? 'Back 9' : 'Front 9'} · {match.course_name || 'TBD'}
                  </Text>
                </TouchableOpacity>

                {/* Side-by-side action buttons */}
                <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                  {match.status === MATCH_STATUS.IN_PROGRESS ? (
                    <EnhancedButton
                      title="Continue Match"
                      onPress={() => openScoringScreen(match)}
                      variant="primary"
                      style={{ flex: 1 }}
                    />
                  ) : (
                    <EnhancedButton
                      title="Start Match"
                      onPress={() => startMatch(match)}
                      loading={isStartingMatch}
                      disabled={isStartingMatch}
                      variant="primary"
                      style={{ flex: 1 }}
                    />
                  )}
                  <EnhancedButton
                    title="My Team"
                    onPress={() => navigation.navigate('TeamResults', {
                      teamId: myTeamId,
                      teamName: myMatchTeamName,
                      initialMatchId: match.match_id,
                      weekNumber: match.week_number,
                    })}
                    variant="secondary"
                    style={{ flex: 1 }}
                  />
                </View>

                {/* Advance absence notices (does not affect scoring) */}
                {(() => {
                  const myNotice = absenceNotices.find(n => n.player_id === player?.id);
                  const theirNotice = absenceNotices.find(n => n.player_id === displayOpponentId);
                  return (
                    <View style={{ marginTop: Spacing.sm }}>
                      {theirNotice && (
                        <Text style={{ color: colors.warning || '#b45309', fontSize: 13, fontWeight: '600', marginBottom: 4 }}>
                          ⚠️ {displayOpponentName || 'Your opponent'} has said they can't make this match.
                        </Text>
                      )}
                      {myNotice ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                            You've told your opponent you'll be absent.
                          </Text>
                          <TouchableOpacity onPress={cancelAbsence} disabled={savingAbsence} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                            <Text style={{ color: colors.primary, fontSize: 13, fontWeight: '600' }}>
                              {savingAbsence ? 'Undoing…' : 'Undo'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : (
                        <TouchableOpacity onPress={declareAbsence} disabled={savingAbsence} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                          <Text style={{ color: colors.textSecondary, fontSize: 13, textDecorationLine: 'underline' }}>
                            {savingAbsence ? 'Sending…' : "Can't make this match? Let your opponent know"}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })()}
              </EnhancedCard>
            </>
          );
        })() : null}

        {/* 2027 9 and 9: latest finalized week (hidden in classic seasons) */}
        <NineAndNineWeekCard playerId={player?.id} />

        {/* My Tournaments Section — tee time + score entry for the next round.
            Shown alongside Tournament Matches (not instead of it): a player can
            have match-play tournament matches AND a group format like the
            4-man scramble at the same time. Web renders both. */}
        {registeredTournaments.length > 0 && !loadingTournamentMatches && (() => {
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
              // One entry per upcoming round the player is in, so a two-day
              // tournament lists both days. Falls back to the single
              // next_round for anything that didn't resolve a list.
              const rounds = tournament.upcoming_rounds?.length
                ? tournament.upcoming_rounds
                : tournament.next_round
                  ? [tournament.next_round]
                  : [];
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

                  </TouchableOpacity>

                  {/* One block per upcoming round: tee time, round label,
                      calendar icon and its own score button. */}
                  {rounds.map((round) => {
                    const roundLabel = round.name
                      ? round.name
                      : round.round_number
                        ? `Round ${round.round_number}`
                        : '';
                    const locked = round.date && !(isAdmin && adminModeEnabled) &&
                      new Date().toLocaleDateString('en-CA') < String(round.date).slice(0, 10);
                    const canScore = ['scramble_6', 'best_ball_2', 'best_3_of_4_net', 'scramble_2', 'scramble_4', 'net', 'gross', 'horse_race']
                      .includes(tournament.scoring_type);
                    return (
                      <View key={round.id} style={{ marginTop: Spacing.xs }}>
                        {/* Line 1: tee time + course (omitted when no tee time is set) */}
                        {round.tee_time ? (
                          <View style={[styles.matchInfoRow, { marginBottom: 2 }]}>
                            <Text style={[styles.matchInfoItem, { color: colors.textPrimary }]}>
                              {formatTeeTime(round.tee_time)}
                              {round.course?.name ? ` at ${round.course.name}` : ''}
                            </Text>
                          </View>
                        ) : null}
                        {/* Line 2: round label + compact calendar icon */}
                        <View style={[styles.matchInfoRow, { marginBottom: Spacing.xs, alignItems: 'center' }]}>
                          <Text style={[styles.matchInfoItem, { color: colors.textSecondary, flex: 1 }]}>
                            {roundLabel}
                            {round.date ? ` · ${formatDateLocal(round.date)}` : ''}
                          </Text>
                          {round.tee_time ? (
                            /* Compact calendar icon — matches the Next Match card */
                            <TouchableOpacity
                              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                              accessibilityLabel={`Add ${roundLabel || 'round'} to Calendar`}
                              onPress={async () => {
                                try {
                                  const { calendarService } = await import('../services/calendarService');
                                  const { status } = await Calendar.requestCalendarPermissionsAsync();
                                  if (status !== 'granted') {
                                    Alert.alert('Permission Required', 'Calendar access is needed to add tee times.');
                                    return;
                                  }
                                  const calendarMatch = {
                                    match_id: null, // No match_id for tournaments
                                    tournament_id: tournament.id,
                                    tournament_round_id: round.id,
                                    date: round.date || tournament.start_date,
                                    tee_time: round.tee_time,
                                    home_team_name: tournament.name || 'Tournament',
                                    away_team_name: roundLabel || 'Round 1',
                                    course_name: round.course?.name || 'SAPS Course',
                                    match_number: 1,
                                  };
                                  await calendarService.addMatchToCalendar(player.id, calendarMatch);
                                  Alert.alert('✓ Added to Calendar', 'Your tournament tee time has been added to your device calendar.');
                                } catch (error) {
                                  console.error('Calendar add error:', error);
                                  Alert.alert('Error', 'Failed to add to calendar. Please try again.');
                                }
                              }}
                            >
                              <Text style={{ fontSize: 18 }}>📅</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                        {canScore && (
                          <EnhancedButton
                            title={locked ? '👁 View Scorecard' : '⛳ Enter Score'}
                            onPress={() => enterTournamentScore(tournament, round)}
                            variant="primary"
                            fullWidth={true}
                          />
                        )}
                      </View>
                    );
                  })}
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

        {/* ── LAST COMPLETED MATCH ───────────────────────────────── */}
        {playerData?.lastCompletedMatch ? (() => {
          const lcm = playerData.lastCompletedMatch;
          const { iAmOpponent: lcmIAmOpponent, myPoints: playerPoints, theirPoints: opponentPoints,
                  theirId, theirName, theirHandicap,
                  myTeamId: lcmMyTeamId, myTeamName: lcmMyTeamName } = getMatchPerspective(lcm, player?.id);
          const isWin  = playerPoints > opponentPoints;
          const isLoss = playerPoints < opponentPoints;
          const resultLabel = isWin ? 'WIN' : isLoss ? 'LOSS' : 'TIE';
          const resultColor = isWin ? colors.success : isLoss ? colors.error : colors.textSecondary;
          const openScorecard = () => navigation.navigate('ScoringScreen', {
            match: { ...lcm, player_match_id: lcm.id, status: lcm.status || 'completed', tee_id: lcm.player_tee_id || lcm.tee_id },
            readOnly: true,
          });
          return (
            <View style={{ marginBottom: Spacing.sm }}>
              {/* Collapsible header — bottom radius removed when expanded so body connects */}
              <TouchableOpacity
                onPress={() => setLastMatchExpanded(v => !v)}
                activeOpacity={0.7}
                style={[
                  styles.lastMatchHeader,
                  { borderLeftColor: resultColor },
                  lastMatchExpanded && { borderBottomLeftRadius: 0, borderBottomRightRadius: 0, borderBottomWidth: 0 },
                ]}
              >
                <Text style={[styles.lastMatchHeaderTitle, { color: colors.textPrimary }]}>Last Match</Text>
                <Text style={[styles.lastMatchHeaderOpponent, { color: colors.textSecondary }]} numberOfLines={1}>
                  vs {theirName || 'Opponent'}
                </Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: colors.textSecondary, marginLeft: Spacing.sm }}>
                  {playerPoints}–{opponentPoints}
                </Text>
                <View style={{ backgroundColor: resultColor, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5, marginLeft: Spacing.sm }}>
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 11 }}>{resultLabel}</Text>
                </View>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginLeft: Spacing.sm }}>
                  {lastMatchExpanded ? '▲' : '▼'}
                </Text>
              </TouchableOpacity>

              {/* Expanded body — flows directly from header, match details only */}
              {lastMatchExpanded && (
                <View style={{
                  backgroundColor: colors.cardBackground,
                  borderLeftWidth: 4,
                  borderLeftColor: resultColor,
                  borderRightWidth: 1,
                  borderBottomWidth: 1,
                  borderColor: colors.border,
                  borderBottomLeftRadius: 10,
                  borderBottomRightRadius: 10,
                  paddingHorizontal: Spacing.md,
                  paddingTop: Spacing.sm,
                  paddingBottom: Spacing.md,
                }}>
                  {/* Match info — tappable to open scorecard */}
                  <TouchableOpacity activeOpacity={0.7} onPress={openScorecard} accessibilityRole="button" accessibilityLabel="View match scorecard">
                    <Text style={[styles.compactDetails, { marginBottom: Spacing.sm }]} numberOfLines={1}>
                      {lcm.nine_played === 'back' ? 'Back 9' : 'Front 9'} at {lcm.course_name || 'Course'}
                      {' · '}{lcm.date ? formatDateLocal(lcm.date) : '-'}
                      {' · '}{playerPoints}–{opponentPoints} pts
                    </Text>
                  </TouchableOpacity>

                  {/* Action buttons */}
                  <View style={{ flexDirection: 'row', gap: Spacing.sm }}>
                    <EnhancedButton title="Scorecard" onPress={openScorecard} variant="primary" style={{ flex: 1 }} />
                    <EnhancedButton
                      title="My Team"
                      onPress={() => navigation.navigate('TeamResults', {
                        teamId: lcmMyTeamId ?? lcm.team_id,
                        teamName: lcmMyTeamName ?? lcm.team_name,
                        initialMatchId: lcm.match_id,
                        weekNumber: lcm.week_number,
                      })}
                      variant="secondary"
                      style={{ flex: 1 }}
                    />
                  </View>
                </View>
              )}
            </View>
          );
        })() : null}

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
  // Last Match collapsible header
  lastMatchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    marginBottom: 2,
  },
  lastMatchHeaderTitle: {
    fontWeight: '700',
    fontSize: 15,
    marginRight: Spacing.sm,
  },
  lastMatchHeaderOpponent: {
    flex: 1,
    fontSize: 13,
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
