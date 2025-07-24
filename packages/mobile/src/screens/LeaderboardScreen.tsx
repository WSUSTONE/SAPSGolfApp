import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabase } from '../services/supabase';

// Leaderboard screen using pure React Native components (React 19 compatible)

interface LeaderboardScreenProps {
  onBack?: () => void;
}

interface LeaderboardData {
  teamStandings: any[];
  playerStandings: any[];
}

export default function LeaderboardScreen({ onBack }: LeaderboardScreenProps) {
  const { user, player } = useAuth();
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'teams' | 'players'>('teams');

  // Load leaderboard data function
  const loadLeaderboardData = async () => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use ServiceFactory to get leaderboard data
      const serviceFactory = ServiceFactory.create(supabase);
      const leaderboardService = serviceFactory.getLeaderboardService();
      
      // Get both team and player standings
      // Note: Using available methods from LeaderboardService for teams, direct query for player stats
      const [teamStandings, playerStandings] = await Promise.all([
        leaderboardService.getAllTeams().catch(() => []),
        // Fetch player statistics directly from player_statistics view
        (async () => {
          try {
            const { data, error } = await supabase
              .from('player_statistics')
              .select(`
                id,
                player_id,
                player_name,
                total_points,
                matches_played,
                average_points,
                average_gross_score,
                average_net_score,
                position,
                created_at,
                updated_at
              `)
              .order('total_points', { ascending: false });
            
            if (error) {
              console.error('Error fetching player statistics:', error);
              return [];
            }
            console.log('Player statistics data:', data);
            return data || [];
          } catch (err) {
            console.error('Error in player statistics query:', err);
            return [];
          }
        })()
      ]);
      
      setLeaderboardData({
        teamStandings: teamStandings || [],
        playerStandings: playerStandings || []
      });
    } catch (err) {
      console.error('Leaderboard data error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load leaderboard data');
    } finally {
      setLoading(false);
    }
  };

  // Load leaderboard data on mount
  useEffect(() => {
    loadLeaderboardData();
  }, [user?.id]);

  // Render team standing row
  const renderTeamRow = (team: any, index: number) => {
    // Get current team from dashboard data instead of player.team_id
    const isCurrentTeam = false; // TODO: Compare with actual team data
    
    return (
      <View key={team.team_id || index} style={[styles.standingRow, isCurrentTeam && styles.currentTeamRow]}>
        <View style={styles.positionContainer}>
          <Text style={[styles.positionText, isCurrentTeam && styles.currentTeamText]}>
            #{index + 1}
          </Text>
        </View>
        <View style={styles.teamInfo}>
          <Text style={[styles.teamName, isCurrentTeam && styles.currentTeamText]}>
            {team.team_name}
            {isCurrentTeam && ' (Your Team)'}
          </Text>
          <Text style={styles.teamDivision}>
            {team.division}
          </Text>
        </View>
        <View style={styles.statsContainer}>
          <Text style={[styles.recordText, isCurrentTeam && styles.currentTeamText]}>
            {team.wins || 0}-{team.losses || 0}-{team.ties || 0}
          </Text>
          <Text style={styles.pointsText}>
            {team.points || 0} pts
          </Text>
        </View>
      </View>
    );
  };

  // Render player standing row
  const renderPlayerRow = (playerData: any, index: number) => {
    const isCurrentPlayer = player?.id === playerData.player_id;
    
    return (
      <View key={playerData.player_id || index} style={[styles.standingRow, isCurrentPlayer && styles.currentPlayerRow]}>
        <View style={styles.positionContainer}>
          <Text style={[styles.positionText, isCurrentPlayer && styles.currentPlayerText]}>
            #{index + 1}
          </Text>
        </View>
        <View style={styles.playerInfo}>
          <Text style={[styles.playerName, isCurrentPlayer && styles.currentPlayerText]}>
            {playerData.player_name}
            {isCurrentPlayer && ' (You)'}
          </Text>
          <Text style={styles.playerSubtext}>
            Avg: {playerData.average_points ? playerData.average_points.toFixed(1) : '0.0'} pts/match
          </Text>
        </View>
        <View style={styles.statsContainer}>
          <Text style={styles.totalPointsText}>
            {playerData.total_points || 0} pts
          </Text>
          <Text style={styles.matchesPlayedText}>
            {playerData.matches_played || 0} matches
          </Text>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          {onBack && (
            <TouchableOpacity style={styles.backButton} onPress={onBack}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.title}>Leaderboard</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#356935" />
          <Text style={styles.loadingText}>Loading leaderboard...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          {onBack && (
            <TouchableOpacity style={styles.backButton} onPress={onBack}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.title}>Leaderboard</Text>
        </View>

        {/* Error State */}
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              Error loading leaderboard: {error}
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadLeaderboardData}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Tab Navigation */}
        <View style={styles.tabContainer}>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'teams' && styles.activeTab]}
            onPress={() => setActiveTab('teams')}
          >
            <Text style={[styles.tabText, activeTab === 'teams' && styles.activeTabText]}>
              🏆 Teams ({leaderboardData?.teamStandings?.length || 0})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'players' && styles.activeTab]}
            onPress={() => setActiveTab('players')}
          >
            <Text style={[styles.tabText, activeTab === 'players' && styles.activeTabText]}>
              🏌️ Players ({leaderboardData?.playerStandings?.length || 0})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Leaderboard Content */}
        {activeTab === 'teams' && (
          <View style={styles.leaderboardCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>🏆</Text>
              <Text style={styles.cardTitle}>Team Standings</Text>
            </View>
            
            {leaderboardData?.teamStandings && leaderboardData.teamStandings.length > 0 ? (
              <View>
                {/* Header Row */}
                <View style={styles.headerRow}>
                  <Text style={styles.headerText}>Rank</Text>
                  <Text style={styles.headerText}>Team</Text>
                  <Text style={styles.headerText}>Record</Text>
                </View>
                
                {/* Team Rows */}
                {leaderboardData.teamStandings.map((team, index) => renderTeamRow(team, index))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>🏆</Text>
                <Text style={styles.emptyTitle}>No Team Standings</Text>
                <Text style={styles.emptyText}>
                  Team standings will appear here once matches are played.
                </Text>
              </View>
            )}
          </View>
        )}

        {activeTab === 'players' && (
          <View style={styles.leaderboardCard}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>🏌️</Text>
              <Text style={styles.cardTitle}>Player Standings</Text>
            </View>
            
            {leaderboardData?.playerStandings && leaderboardData.playerStandings.length > 0 ? (
              <View>
                {/* Header Row */}
                <View style={styles.headerRow}>
                  <Text style={styles.headerText}>Rank</Text>
                  <Text style={styles.headerText}>Player</Text>
                  <Text style={styles.headerText}>Stats</Text>
                </View>
                
                {/* Player Rows */}
                {leaderboardData.playerStandings.map((playerData, index) => renderPlayerRow(playerData, index))}
              </View>
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyIcon}>🏌️</Text>
                <Text style={styles.emptyTitle}>No Player Standings</Text>
                <Text style={styles.emptyText}>
                  Player standings will appear here once matches are played.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Refresh Action */}
        <View style={styles.card}>
          <TouchableOpacity 
            style={styles.refreshButton}
            onPress={loadLeaderboardData}
          >
            <Text style={styles.refreshButtonText}>🔄 Refresh Leaderboard</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f8f5',
  },
  scrollContent: {
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  backButton: {
    marginRight: 16,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    backgroundColor: '#e8f5e8',
  },
  backButtonText: {
    color: '#356935',
    fontSize: 16,
    fontWeight: '600',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#356935',
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: 'white',
    borderRadius: 12,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  tab: {
    flex: 1,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderRadius: 12,
  },
  activeTab: {
    backgroundColor: '#356935',
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  activeTabText: {
    color: 'white',
  },
  leaderboardCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  cardIcon: {
    fontSize: 20,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  headerRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 2,
    borderBottomColor: '#356935',
    marginBottom: 8,
  },
  headerText: {
    flex: 1,
    fontSize: 14,
    fontWeight: 'bold',
    color: '#356935',
    textAlign: 'center',
  },
  standingRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    alignItems: 'center',
  },
  currentTeamRow: {
    backgroundColor: '#e8f5e8',
    borderRadius: 8,
    marginVertical: 2,
    paddingHorizontal: 8,
  },
  currentPlayerRow: {
    backgroundColor: '#e3f2fd',
    borderRadius: 8,
    marginVertical: 2,
    paddingHorizontal: 8,
  },
  positionContainer: {
    flex: 0.5,
    alignItems: 'center',
  },
  positionText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  currentTeamText: {
    color: '#356935',
  },
  currentPlayerText: {
    color: '#1976d2',
  },
  teamInfo: {
    flex: 2,
    paddingHorizontal: 8,
  },
  teamName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  teamDivision: {
    fontSize: 12,
    color: '#666',
  },
  playerInfo: {
    flex: 2,
    paddingHorizontal: 8,
  },
  playerName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  playerSubtext: {
    fontSize: 12,
    color: '#666',
    fontStyle: 'italic',
  },
  statsContainer: {
    flex: 1,
    alignItems: 'center',
  },
  recordText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  pointsText: {
    fontSize: 12,
    color: '#666',
  },
  totalPointsText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#356935',
    marginBottom: 2,
  },
  matchesPlayedText: {
    fontSize: 11,
    color: '#666',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  refreshButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    borderColor: '#356935',
    borderWidth: 1,
  },
  refreshButtonText: {
    color: '#356935',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
  errorCard: {
    backgroundColor: '#ffebee',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#f44336',
  },
  errorText: {
    color: '#c62828',
    marginBottom: 12,
    fontSize: 14,
  },
  retryButton: {
    borderColor: '#f44336',
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  retryButtonText: {
    color: '#f44336',
    fontSize: 14,
    fontWeight: '600',
  },
});
