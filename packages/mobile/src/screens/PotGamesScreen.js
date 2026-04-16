import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { CommonStyles, Spacing, Typography } from '../styles/CommonStyles';
import { useTheme } from '../contexts/ThemeContext';
import EnhancedCard from '../components/ui/EnhancedCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { supabase, serviceFactory } from '../config/supabase';
import { formatDateLocal } from '../utils/dateUtils';
import { RookieBadge } from '../components/ui/RookieBadge';

export default function PotGamesScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' or 'weekly'
  const [potGamePlayers, setPotGamePlayers] = useState([]);
  const [kpGamePlayers, setKpGamePlayers] = useState([]);
  const [weeklyScores, setWeeklyScores] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [weeks, setWeeks] = useState([]);
  const [selectedWeek, setSelectedWeek] = useState('');
  const [currentSeason, setCurrentSeason] = useState(null);
  const [potGameFee, setPotGameFee] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (selectedSeasonId) {
      loadPotGameData();
    }
  }, [selectedSeasonId]);

  useEffect(() => {
    if (selectedSeasonId && selectedWeek && activeTab === 'weekly' && potGamePlayers.length > 0) {
      loadWeeklyScores();
    }
  }, [selectedSeasonId, selectedWeek, activeTab, potGamePlayers]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const leaderboardService = serviceFactory.getLeaderboardService();

      // Load seasons
      const { data: allSeasons } = await supabase
        .from('seasons')
        .select('*')
        .order('created_at', { ascending: false });

      setSeasons(allSeasons || []);

      // Get current season
      const activeSeason = await leaderboardService.getCurrentSeason();
      setCurrentSeason(activeSeason);
      setSelectedSeasonId(activeSeason?.id || '');
      setPotGameFee(activeSeason?.pot_game_fee ?? 0);

    } catch (error) {
      console.error('Error loading data:', error);
      setError('Unable to load pot games. Pull down to retry.');
    } finally {
      setLoading(false);
    }
  };

  const loadPotGameData = async () => {
    try {
      
      // Load pot game players using RPC
      const { data: sideGames, error: sideGamesError } = await supabase.rpc('get_player_side_games', {});
      
      if (sideGamesError) {
        console.error('Error fetching player side games:', sideGamesError);
        setPotGamePlayers([]);
      } else {
        // Get team and player info for pot game participants
        const potGameRecords = sideGames?.filter(sg => sg.in_pot_game) || [];
        
        // Get team players for the season
        const { data: teamPlayers } = await supabase
          .from('team_players')
          .select('player_id, team_id, position, teams!inner(id, name, season_id)')
          .eq('teams.season_id', selectedSeasonId);

        // Get player names and year_joined for rookie detection
        const playerIds = potGameRecords.map(sg => sg.player_id);
        const { data: players } = await supabase
          .from('players')
          .select('id, name, year_joined')
          .in('id', playerIds);

        const currentYear = new Date().getFullYear();
        setRookiePlayerIds(new Set((players ?? []).filter(p => p.year_joined === currentYear).map(p => p.id)));

        // Map to pot game entries
        const entries = potGameRecords.map(record => {
          const player = players?.find(p => p.id === record.player_id);
          const teamInfo = teamPlayers?.find(tp => tp.player_id === record.player_id);

          return {
            player_id: record.player_id,
            player_name: player?.name || 'Unknown',
            team_name: teamInfo?.teams?.name || null,
            team_position: teamInfo?.position || null,
            in_pot_game: record.in_pot_game,
            in_kp_game: record.in_kp_game,
            has_paid: record.has_paid,
            amount_paid: record.amount_paid ?? 0,
          };
        });

        setPotGamePlayers(entries);

        // KP game participants (may overlap with pot game)
        const kpRecords = sideGames?.filter(sg => sg.in_kp_game) || [];
        const kpEntries = kpRecords.map(record => {
          const player = players?.find(p => p.id === record.player_id);
          return {
            player_id: record.player_id,
            player_name: player?.name || 'Unknown',
          };
        });
        setKpGamePlayers(kpEntries);
      }

      // Load weeks for this season using direct query
      const { data: matches } = await supabase
        .from('matches')
        .select('week_number, date')
        .eq('season_id', selectedSeasonId)
        .order('week_number', { ascending: true });

      // Get unique weeks
      const seenWeeks = new Map();
      (matches || []).forEach(match => {
        if (match.week_number != null && !seenWeeks.has(match.week_number)) {
          seenWeeks.set(match.week_number, match.date || null);
        }
      });

      const seasonWeeks = Array.from(seenWeeks.entries()).map(([weekNumber, date]) => ({
        week_number: weekNumber,
        label: `Week ${weekNumber}`,
        match_date: date,
      }));

      setWeeks(seasonWeeks);
      if (seasonWeeks.length > 0) {
        setSelectedWeek(seasonWeeks[0].week_number);
      }
    } catch (error) {
      console.error('Error loading pot game data:', error);
      setError('Failed to load pot game data. Pull down to refresh.');
    }
  };

  const loadWeeklyScores = async () => {
    try {
      const matchesService = serviceFactory.getMatchesService();

      // Get matches for the week
      const matchesByWeek = await matchesService.getPlayerMatchesByWeek(selectedSeasonId, selectedWeek);
      const matchData = matchesByWeek.success ? matchesByWeek.data || [] : [];

      // Create a map of player_id -> match data
      const playerMatchMap = new Map();
      matchData.forEach((match) => {
        if (match.player_id) {
          playerMatchMap.set(match.player_id, match);
        }
        if (match.opponent_id) {
          const opponentMatch = {
            match_id: match.match_id,
            player_id: match.opponent_id,
            player_name: match.opponent_name,
            date: match.date,
            course_name: match.course_name,
            gross_score: match.opponent_gross_score,
            net_score: match.opponent_net_score,
          };
          playerMatchMap.set(match.opponent_id, opponentMatch);
        }
      });

      // Map all pot game players with their match data
      const entries = potGamePlayers.map(player => {
        const match = playerMatchMap.get(player.player_id);
        return {
          player_id: player.player_id,
          player_name: player.player_name,
          team_name: player.team_name,
          match_date: match?.date || null,
          course_name: match?.course_name || null,
          gross_score: match?.gross_score || null,
          net_score: match?.net_score || null,
        };
      });

      setWeeklyScores(entries);
    } catch (error) {
      console.error('Error loading weekly scores:', error);
      setWeeklyScores([]);
      setError('Failed to load weekly scores. Pull down to refresh.');
    }
  };

  
  if (loading) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <LoadingSpinner size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <ScrollView
        style={CommonStyles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadData();
              setRefreshing(false);
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Pot Games</Text>
          <Text style={styles.subtitle}>
            {currentSeason?.name || 'Select a season'}
          </Text>
        </View>

        {error && (
          <EnhancedCard style={{ marginBottom: Spacing.md, padding: Spacing.lg, alignItems: 'center' }}>
            <Text style={{ color: colors.error, fontWeight: '600', marginBottom: Spacing.xs }}>Something went wrong</Text>
            <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>{error}</Text>
          </EnhancedCard>
        )}

        {/* Tab Selector */}
        <View style={styles.tabContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'overview' && styles.activeTab]}
            onPress={() => setActiveTab('overview')}
          >
            <Text style={[styles.tabText, activeTab === 'overview' && styles.activeTabText]}>
              Overview
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'weekly' && styles.activeTab]}
            onPress={() => setActiveTab('weekly')}
          >
            <Text style={[styles.tabText, activeTab === 'weekly' && styles.activeTabText]}>
              Weekly Scores
            </Text>
          </TouchableOpacity>
        </View>

        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <View style={styles.content}>
            {/* Pot Game Section */}
            <Text style={styles.sectionTitle}>
              Pot Game ({potGamePlayers.length} players)
            </Text>
            {potGamePlayers.length === 0 ? (
              <EnhancedCard style={styles.emptyCard}>
                <Text style={styles.emptyText}>No pot game participants yet</Text>
              </EnhancedCard>
            ) : (
              potGamePlayers.map((player) => {
                const outstanding = potGameFee > 0 ? Math.max(0, potGameFee - player.amount_paid) : 0;
                return (
                  <EnhancedCard key={player.player_id} style={styles.playerCard}>
                    <View style={styles.playerRow}>
                      <View style={styles.playerInfo}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.playerName}>{player.player_name}</Text>
                          {rookiePlayerIds.has(player.player_id) && <RookieBadge size={16} />}
                        </View>
                        {player.team_name && (
                          <Text style={styles.teamName}>{player.team_name}</Text>
                        )}
                      </View>
                      <View style={styles.statusColumn}>
                        <View style={[styles.statusBadge, player.has_paid ? styles.statusPaid : styles.statusUnpaid]}>
                          <Text style={[styles.statusText, player.has_paid ? styles.statusTextPaid : styles.statusTextUnpaid]}>
                            {player.has_paid ? '✓ Paid' : '○ Unpaid'}
                          </Text>
                        </View>
                        {outstanding > 0 && (
                          <Text style={styles.outstandingText}>${outstanding.toFixed(2)} owed</Text>
                        )}
                      </View>
                    </View>
                  </EnhancedCard>
                );
              })
            )}

            {/* KP Game Section */}
            <Text style={[styles.sectionTitle, { marginTop: Spacing.lg }]}>
              KP Game ({kpGamePlayers.length} players)
            </Text>
            {kpGamePlayers.length === 0 ? (
              <EnhancedCard style={styles.emptyCard}>
                <Text style={styles.emptyText}>No KP game participants yet</Text>
              </EnhancedCard>
            ) : (
              kpGamePlayers.map((player) => (
                <EnhancedCard key={player.player_id} style={styles.playerCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.playerName}>{player.player_name}</Text>
                    {rookiePlayerIds.has(player.player_id) && <RookieBadge size={16} />}
                  </View>
                </EnhancedCard>
              ))
            )}
          </View>
        )}

        {/* Weekly Scores Tab */}
        {activeTab === 'weekly' && (
          <View style={styles.content}>
            {/* Week Selector */}
            {weeks.length > 0 && (
              <View style={styles.weekSelector}>
                <Text style={styles.sectionTitle}>Select Week:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  {weeks.map((week) => (
                    <TouchableOpacity
                      key={week.week_number}
                      style={[
                        styles.weekButton,
                        selectedWeek === week.week_number && styles.weekButtonActive
                      ]}
                      onPress={() => setSelectedWeek(week.week_number)}
                    >
                      <Text style={[
                        styles.weekButtonText,
                        selectedWeek === week.week_number && styles.weekButtonTextActive
                      ]}>
                        {week.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Weekly Scores List */}
            {weeklyScores.length === 0 ? (
              <EnhancedCard style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {selectedWeek ? 'No scores recorded for this week yet' : 'Select a week to view scores'}
                </Text>
              </EnhancedCard>
            ) : (
              weeklyScores.map((entry) => (
                <EnhancedCard key={entry.player_id} style={styles.scoreCard}>
                  <View style={styles.scoreHeader}>
                    <Text style={styles.playerName}>{entry.player_name}</Text>
                    <Text style={styles.dateText}>{formatDateLocal(entry.match_date, { month: 'short', day: 'numeric' })}</Text>
                  </View>
                  <View style={styles.scoreDetails}>
                    <Text style={styles.courseText}>{entry.course_name || 'TBD'}</Text>
                    <View style={styles.scoresRow}>
                      <View style={styles.scoreItem}>
                        <Text style={styles.scoreLabel}>Gross</Text>
                        <Text style={styles.scoreValue}>{entry.gross_score || '-'}</Text>
                      </View>
                      <View style={styles.scoreItem}>
                        <Text style={styles.scoreLabel}>Net</Text>
                        <Text style={styles.scoreValue}>{entry.net_score || '-'}</Text>
                      </View>
                    </View>
                  </View>
                </EnhancedCard>
              ))
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  header: {
    padding: Spacing.lg,
    backgroundColor: colors.primary,
    borderRadius: 12,
    marginBottom: Spacing.md,
  },
  title: {
    ...Typography.h1,
    color: colors.textOnPrimary,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    ...Typography.body,
    color: colors.textOnPrimary,
    opacity: 0.9,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: colors.backgroundSecondary,
    borderRadius: 8,
    padding: 4,
    marginBottom: Spacing.md,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderRadius: 6,
  },
  activeTab: {
    backgroundColor: colors.cardBackground,
  },
  tabText: {
    ...Typography.body,
    color: colors.textSecondary,
  },
  activeTabText: {
    color: colors.primary,
    fontWeight: '600',
  },
  content: {
    paddingBottom: Spacing.xl,
  },
  sectionTitle: {
    ...Typography.h3,
    marginBottom: Spacing.md,
  },
  playerCard: {
    marginBottom: Spacing.sm,
  },
  playerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    ...Typography.h4,
    marginBottom: Spacing.xs,
  },
  teamName: {
    ...Typography.caption,
    color: colors.textSecondary,
  },
  statusColumn: {
    alignItems: 'flex-end',
    gap: 2,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: 6,
    backgroundColor: colors.backgroundSecondary,
  },
  statusPaid: {
    backgroundColor: colors.success + '22',
  },
  statusUnpaid: {
    backgroundColor: colors.warning + '22',
  },
  statusText: {
    ...Typography.caption,
    fontWeight: '600',
  },
  statusTextPaid: {
    color: colors.success,
  },
  statusTextUnpaid: {
    color: colors.warning,
  },
  outstandingText: {
    fontSize: 11,
    color: colors.warning,
    fontWeight: '600',
  },
  emptyCard: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    ...Typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  weekSelector: {
    marginBottom: Spacing.md,
  },
  weekButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginRight: Spacing.sm,
    borderRadius: 8,
    backgroundColor: colors.backgroundSecondary,
  },
  weekButtonActive: {
    backgroundColor: colors.primary,
  },
  weekButtonText: {
    ...Typography.body,
    color: colors.textSecondary,
  },
  weekButtonTextActive: {
    color: colors.textOnPrimary,
    fontWeight: '600',
  },
  scoreCard: {
    marginBottom: Spacing.sm,
  },
  scoreHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  dateText: {
    ...Typography.caption,
    color: colors.textSecondary,
  },
  scoreDetails: {
    gap: Spacing.sm,
  },
  courseText: {
    ...Typography.body,
    color: colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  scoresRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  scoreItem: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
    padding: Spacing.sm,
    borderRadius: 8,
    alignItems: 'center',
  },
  scoreLabel: {
    ...Typography.caption,
    color: colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  scoreValue: {
    ...Typography.h3,
    color: colors.primary,
  },
});
