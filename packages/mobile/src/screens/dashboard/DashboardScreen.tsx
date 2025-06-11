import React, { useEffect, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { View, ScrollView, StyleSheet, RefreshControl, TouchableOpacity } from 'react-native';
import { Text, Card, Chip, Divider, useTheme, ActivityIndicator } from 'react-native-paper';
import { useAuth } from '../../hooks/useAuth';
import { supabaseClient } from '../../services/supabaseClient';
import type { TeamInfo, LeaderboardStats, UpcomingMatch, RecentRound } from '@saps-golf/shared';
import { DashboardService } from '@saps-golf/shared';
import { useNetInfo } from '@react-native-community/netinfo';
import ActiveMatchCard from '../../components/ActiveMatchCard';

import { useNavigation } from '@react-navigation/native';

export default function DashboardScreen() {
  const navigation = useNavigation();
  const { user, player } = useAuth();
  const theme = useTheme();
  const netInfo = useNetInfo();
  const dashboardService = new DashboardService(supabaseClient);
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const [leaderboardStats, setLeaderboardStats] = useState<LeaderboardStats | null>(null);
  const [nextMatch, setNextMatch] = useState<UpcomingMatch | null>(null);
  const [recentRounds, setRecentRounds] = useState<RecentRound[]>([]);

  // Fetch dashboard data
  /**
   * Load dashboard data for the current player.
   *
   * If `isRefresh` is true, the dashboard will be refreshed without showing the loading indicator.
   * Otherwise, the loading indicator will be shown until the data has been loaded.
   *
   * @param {boolean} [isRefresh=false] If true, the dashboard will be refreshed without showing the loading indicator.
   */
  const loadDashboardData = async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true);
      setError(null);
      
      if (!user?.id || !player?.email) {
        setError('Player not available');
        return;
      }
      
      // Important: Use email rather than auth_id to find the correct player record
      // Get player ID by email first
      const { data: playerData } = await supabaseClient
        .from('players')
        .select('id')
        .eq('email', player.email)
        .maybeSingle();
        
      if (!playerData?.id) {
        setError('Player not found');
        return;
      }
      
      const playerId = playerData.id;
      
      // Fetch team info first
      const teamInfo = await dashboardService.getPlayerTeamInfo(playerId);
      setPlayerTeamInfo(teamInfo);

      // Fetch all other data in parallel
      const [stats, match, rounds] = await Promise.all([
        dashboardService.getPlayerLeaderboardStats(playerId),
        teamInfo?.team_id ? dashboardService.getNextUpcomingMatchByTeam(teamInfo.team_id, playerData.id, teamInfo.player_position) : Promise.resolve(null),
        dashboardService.getRecentRounds(playerId)
      ]);

      setLeaderboardStats(stats);
      // Attach team_name for display in UI
      setNextMatch(match ? { ...match, team_name: teamInfo?.team_name || '' } : null);
      setRecentRounds(rounds);
      
    } catch (error) {
      console.error('Error loading dashboard data:', error);
      setError('Failed to load dashboard data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };
  
  // Handle pull-to-refresh
  const onRefresh = async () => {
    setRefreshing(true);
    await loadDashboardData(true);
  };
  
  // Load data on component mount
  useEffect(() => {
    loadDashboardData();
  }, [user, player]);
  
  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={{ marginTop: 16 }}>Loading dashboard...</Text>
      </View>
    );
  }
  
  if (error) {
    return (
      <View style={styles.centerContainer}>
        <MaterialCommunityIcons name="alert-circle-outline" size={48} color={theme.colors.error} />
        <Text style={{ marginTop: 16, color: theme.colors.error }}>{error}</Text>
      </View>
    );
  }
  
  // Offline warning banner
  const OfflineBanner = () => (
    !netInfo.isConnected && (
      <Card style={[styles.offlineCard, { backgroundColor: theme.colors.errorContainer }]}>
        <Text style={{ color: theme.colors.onErrorContainer, textAlign: 'center' }}>
          You're currently offline. Some data may not be up to date.
        </Text>
      </Card>
    )
  );
  
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <OfflineBanner />
      
      {/* Welcome Card */}
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleLarge">Welcome, {player?.name?.split(' ')[0] || 'Golfer'}!</Text>
          {player?.index !== undefined && (
            <View style={styles.chipContainer}>
              <Chip icon="golf" mode="outlined">
                Handicap: {player.index}
              </Chip>
            </View>
          )}
        </Card.Content>
      </Card>
      
      {/* Active Matches for Quick Scoring Access */}
      <ActiveMatchCard />

      {/* Team Info Section (Mobile Card) */}
      {playerTeamInfo ? (
        <Card style={styles.card}>
          <Card.Content>
            <Text variant="titleMedium" style={{ marginBottom: 8 }}>Team Information</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 }}>
              <View style={{ flex: 1, marginBottom: 8 }}>
                <Text variant="labelSmall" style={{ color: '#888' }}>Team</Text>
                <Text variant="bodyMedium">{playerTeamInfo.team_name}</Text>
              </View>
              {playerTeamInfo.season_name ? (
                <View style={{ flex: 1, marginBottom: 8 }}>
                  <Text variant="labelSmall" style={{ color: '#888' }}>Season</Text>
                  <Text variant="bodyMedium">{playerTeamInfo.season_name}</Text>
                </View>
              ) : null}
              {playerTeamInfo.player_position ? (
                <View style={{ flex: 1, marginBottom: 8 }}>
                  <Text variant="labelSmall" style={{ color: '#888' }}>Player Position</Text>
                  <Text variant="bodyMedium">#{playerTeamInfo.player_position}</Text>
                </View>
              ) : null}
            </View>
          </Card.Content>
        </Card>
      ) : (
        <Card style={styles.card}>
          <Card.Content>
            <Text variant="bodyMedium" style={{ color: '#888', textAlign: 'center' }}>
              Not currently assigned to a team
            </Text>
          </Card.Content>
        </Card>
      )}


      {/* Leaderboard Stats Card */}
      {leaderboardStats && (
        <Card style={styles.card}>
          <Card.Content>
            <Text variant="titleMedium">Leaderboard Position</Text>
            <Divider style={styles.divider} />
            
            <View style={styles.statsGrid}>
              <View style={styles.statItem}>
                <Text variant="labelSmall">Rank</Text>
                <View style={styles.rankContainer}>
                  <Chip 
                    mode="flat"
                    style={{ backgroundColor: theme.colors.primary }}
                  >
                    #{leaderboardStats.rank}
                  </Chip>
                  <Text variant="bodySmall" style={styles.smallText}>
                    of {leaderboardStats.total_players}
                  </Text>
                </View>
              </View>
              
              <View style={styles.statItem}>
                <Text variant="labelSmall">Points</Text>
                <Text 
                  variant="headlineSmall" 
                  style={{ color: theme.colors.primary, fontWeight: 'bold' }}
                >
                  {leaderboardStats.points}
                </Text>
              </View>
              
              {leaderboardStats.position_in_team && (
                <View style={styles.statItem}>
                  <Text variant="labelSmall">Team Position</Text>
                  <Text 
                    variant="headlineSmall" 
                    style={{ color: theme.colors.secondary, fontWeight: 'bold' }}
                  >
                    #{leaderboardStats.position_in_team}
                  </Text>
                </View>
              )}
              
              {leaderboardStats.handicap !== undefined && (
                <View style={styles.statItem}>
                  <Text variant="labelSmall">Handicap</Text>
                  <Text variant="headlineSmall" style={{ fontWeight: 'bold' }}>
                    {leaderboardStats.handicap.toFixed(1)}
                  </Text>
                </View>
              )}
            </View>
          </Card.Content>
        </Card>
      )}
      {/* Next Match Card */}
      {nextMatch && (
        <TouchableOpacity
          onPress={() => {
            // Get orientation
            const { width, height } = require('react-native').Dimensions.get('window');
            const isLandscape = width > height;
            // Get playerId
            const playerId = player?.id;
            // Navigate to Scorecard with correct params
            navigation.navigate('Scorecard', {
              matchId: nextMatch.id,
              playerId,
              viewMode: isLandscape ? 'full' : 'hole',
            });
          }}
          activeOpacity={0.8}
        >
          <Card style={styles.card}>
            <Card.Content>
              <Text variant="titleMedium">Next Match</Text>
              <Divider style={styles.divider} />
              <View style={styles.matchDetails}>
                <MaterialCommunityIcons name="calendar-blank" size={48} color={theme.colors.outlineVariant} />
                <View style={styles.matchText}>
                  <Text variant="bodyMedium">{nextMatch.date}</Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.outline }}>{nextMatch.course_name }</Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.outline }}>Tee Time: {nextMatch.tee_time}</Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.outline }}>Team: {playerTeamInfo?.team_name}</Text>
                </View>
              </View>
            </Card.Content>
          </Card>
        </TouchableOpacity>
      )}
      {/* Recent Rounds Card */}
      <Card style={styles.card}>
        <Card.Content>
          <Text variant="titleMedium">Recent Rounds</Text>
          <Divider style={styles.divider} />
          {recentRounds.length > 0 ? (
            recentRounds.map((round, index) => (
              <View key={round.id || index} style={styles.roundItem}>
                <View>
                  <Text variant="bodyMedium">{round.date} - {round.course}</Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.outline }}>
                    Score: {round.gross_score} (Net: {round.net_score})
                  </Text>
                </View>
                <Chip mode="flat" style={{ backgroundColor: theme.colors.primaryContainer }}>
                  {round.points} pts
                </Chip>
              </View>
            ))
          ) : (
            <View style={styles.emptyState}>
              <MaterialCommunityIcons name="golf" size={48} color={theme.colors.outlineVariant} />
              <Text variant="bodyMedium" style={{ textAlign: 'center', marginTop: 8 }}>
                No recent rounds found
              </Text>
            </View>
          )}
        </Card.Content>
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    marginBottom: 16,
    elevation: 2,
  },
  offlineCard: {
    marginBottom: 16,
    padding: 8,
  },
  divider: {
    marginVertical: 12,
  },
  chipContainer: {
    flexDirection: 'row',
    marginTop: 8,
    flexWrap: 'wrap',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -8,
  },
  statItem: {
    width: '50%',
    padding: 8,
    alignItems: 'center',
  },
  rankContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  smallText: {
    marginLeft: 4,
  },
  matchDetails: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  matchText: {
    marginLeft: 8,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  roundItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
});

