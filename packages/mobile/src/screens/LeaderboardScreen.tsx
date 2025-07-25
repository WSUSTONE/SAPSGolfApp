import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabaseClient } from '../services/supabaseClient';
import theme from '../styles/theme';
import { createCardStyle, createButtonStyle, spacing, flex } from '../styles/styleUtils';
import TeamMatchesScreen from './TeamMatchesScreen';

// Leaderboard screen using pure React Native components (React 19 compatible)

interface LeaderboardScreenProps {
  onBack?: () => void;
  onNavigateToScorecard?: (matchId: string) => void;
}

interface LeaderboardData {
  teamStandings: any[];
  playerStandings: any[];
}

interface SelectedTeam {
  team_id: string;
  team_name: string;
}

export default function LeaderboardScreen({ onBack, onNavigateToScorecard }: LeaderboardScreenProps) {
  const { user, player } = useAuth();
  const [leaderboardData, setLeaderboardData] = useState<LeaderboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'teams' | 'players'>('teams');
  const [selectedTeam, setSelectedTeam] = useState<SelectedTeam | null>(null);

  // Load leaderboard data function
  const loadLeaderboardData = async () => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use ServiceFactory to get leaderboard data
      const serviceFactory = ServiceFactory.create(supabaseClient);
      const leaderboardService = await serviceFactory.getLeaderboardService();
      
      // Get both team and player standings
      // Note: Using available methods from LeaderboardService for teams, direct query for player stats
      const [teamStandings, playerStandings] = await Promise.all([
        leaderboardService.getAllTeams().catch(() => []),
        // Fetch player statistics directly from player_statistics view
        (async () => {
          try {
            const { data, error } = await supabaseClient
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

  // Handle team matches navigation
  const handleViewTeamMatches = (team: any) => {
    console.log('View matches for team:', team.team_name);
    setSelectedTeam({
      team_id: team.team_id,
      team_name: team.team_name
    });
  };

  // Handle back from team matches
  const handleBackFromTeamMatches = () => {
    setSelectedTeam(null);
  };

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
        <TouchableOpacity 
          style={styles.teamActionButton}
          onPress={() => handleViewTeamMatches(team)}
        >
          <Text style={styles.teamActionButtonText}>📊</Text>
        </TouchableOpacity>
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

  // Show TeamMatchesScreen if a team is selected
  if (selectedTeam) {
    return (
      <TeamMatchesScreen 
        teamId={selectedTeam.team_id}
        teamName={selectedTeam.team_name}
        onBack={handleBackFromTeamMatches}
        onNavigateToScorecard={onNavigateToScorecard}
      />
    );
  }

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
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={theme.Colors.primary} />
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
    backgroundColor: theme.Colors.background,
  },
  header: {
    backgroundColor: theme.Colors.cardBackground,
    paddingTop: 60,
    paddingBottom: 20,
    paddingHorizontal: 20,
    ...theme.Shadows.base,
  },
  headerContent: {
    ...flex.row,
    ...flex.centerX,
    justifyContent: 'space-between',
  },
  backButton: {
    padding: 8,
    borderRadius: theme.BorderRadius.sm,
  },
  backButtonText: {
    fontSize: 24,
    color: theme.Colors.primary,
  },
  headerTitle: {
    fontSize: theme.Typography.fontSize.xl,
    color: theme.Colors.textPrimary,
  },
  placeholder: {
    width: 40,
  },
  content: {
    flex: 1,
    padding: theme.Spacing.base,
  },
  loadingContainer: {
    ...flex.center,
    flex: 1,
  },
  loadingText: {
    marginTop: 16,
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
  },
  tabContainer: {
    ...flex.row,
    ...createCardStyle(),
    padding: theme.Spacing.xs,
    marginBottom: theme.Spacing.base,
  },
  tab: {
    flex: 1,
    paddingVertical: theme.Spacing.base,
    paddingHorizontal: theme.Spacing.lg,
    ...flex.center,
    borderRadius: theme.BorderRadius.base,
  },
  activeTab: {
    backgroundColor: theme.Colors.primary,
  },
  tabText: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
    color: theme.Colors.textSecondary,
  },
  activeTabText: {
    color: theme.Colors.cardBackground,
  },
  leaderboardCard: {
    ...createCardStyle(),
    marginBottom: theme.Spacing.base,
  },
  cardHeader: {
    ...flex.row,
    ...flex.center,
    marginBottom: theme.Spacing.base,
  },
  cardIcon: {
    fontSize: theme.Typography.fontSize.lg,
    marginRight: theme.Spacing.sm,
  },
  cardTitle: {
    fontSize: theme.Typography.fontSize.lg,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
  },
  headerRow: {
    ...flex.row,
    paddingVertical: theme.Spacing.sm,
    borderBottomWidth: 2,
    borderBottomColor: theme.Colors.primary,
    marginBottom: theme.Spacing.sm,
  },
  headerText: {
    flex: 1,
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    textAlign: 'center',
  },
  standingRow: {
    ...flex.row,
    paddingVertical: theme.Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.border,
    ...flex.center,
  },
  currentTeamRow: {
    backgroundColor: theme.Colors.primaryLight,
    borderRadius: theme.BorderRadius.sm,
    marginVertical: 2,
    paddingHorizontal: theme.Spacing.sm,
  },
  currentPlayerRow: {
    backgroundColor: theme.Colors.primaryLight,
    borderRadius: theme.BorderRadius.sm,
    marginVertical: 2,
    paddingHorizontal: theme.Spacing.sm,
  },
  positionContainer: {
    flex: 0.5,
    ...flex.center,
  },
  positionText: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
  },
  currentTeamText: {
    color: theme.Colors.primary,
  },
  currentPlayerText: {
    color: theme.Colors.primary,
  },
  teamInfo: {
    flex: 2,
    paddingHorizontal: theme.Spacing.sm,
  },
  teamName: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    marginBottom: 2,
  },
  teamDivision: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
  },
  playerInfo: {
    flex: 2,
    paddingHorizontal: theme.Spacing.sm,
  },
  playerName: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    marginBottom: 2,
  },
  playerSubtext: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    fontStyle: 'italic',
  },
  statsContainer: {
    flex: 1,
    ...flex.center,
  },
  teamActionButton: {
    paddingHorizontal: theme.Spacing.sm,
    paddingVertical: theme.Spacing.xs,
    marginLeft: theme.Spacing.sm,
    borderRadius: theme.BorderRadius.sm,
    backgroundColor: theme.Colors.primaryLight,
  },
  teamActionButtonText: {
    fontSize: theme.Typography.fontSize.lg,
    textAlign: 'center',
  },
  recordText: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    marginBottom: 2,
  },
  pointsText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
  },
  totalPointsText: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    marginBottom: 2,
  },
  matchesPlayedText: {
    fontSize: theme.Typography.fontSize.xs,
    color: theme.Colors.textSecondary,
  },
  emptyState: {
    ...flex.center,
    paddingVertical: theme.Spacing['2xl'],
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: theme.Spacing.base,
  },
  emptyTitle: {
    fontSize: theme.Typography.fontSize.lg,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    marginBottom: theme.Spacing.sm,
  },
  emptyText: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    ...createCardStyle(),
    marginBottom: theme.Spacing.base,
  },
  refreshButton: {
    ...createButtonStyle('outline'),
  },
  refreshButtonText: {
    color: theme.Colors.primary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
  },
  errorCard: {
    backgroundColor: theme.Colors.error + '20',
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.base,
    marginBottom: theme.Spacing.base,
    borderLeftWidth: 4,
    borderLeftColor: theme.Colors.error,
  },
  errorText: {
    color: theme.Colors.error,
    marginBottom: theme.Spacing.sm,
    fontSize: theme.Typography.fontSize.base,
  },
  retryButton: {
    borderColor: theme.Colors.error,
    borderWidth: 1,
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.base,
    borderRadius: theme.BorderRadius.sm,
    alignSelf: 'flex-start',
  },
  retryButtonText: {
    color: theme.Colors.error,
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
  },
});
