import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabaseClient } from '../services/supabaseClient';
import theme from '../styles/theme';
import { spacing, flex } from '../styles/styleUtils';

// Team matches screen showing table format similar to web match details
interface TeamMatchesScreenProps {
  teamId: string;
  teamName: string;
  onBack?: () => void;
  onNavigateToScorecard?: (matchId: string) => void;
}

interface TeamMatchData {
  match_id: string;
  match_date: string;
  opponent_team_name: string;
  home_team_score: number;
  away_team_score: number;
  status: string;
  course_name: string;
  players: {
    player_match_id: string; // Add player match ID for specific navigation
    player_name: string;
    rank: number;
    gross_score?: number;
    net_score?: number;
    points?: number;
    opponent_name?: string;
  }[];
}

export default function TeamMatchesScreen({ teamId, teamName, onBack, onNavigateToScorecard }: TeamMatchesScreenProps) {
  const { user, player } = useAuth();
  const [matches, setMatches] = useState<TeamMatchData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load team matches data
  const loadTeamMatches = async () => {
    if (!teamId) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use ServiceFactory to get team matches data
      const serviceFactory = ServiceFactory.create(supabaseClient);
      
      // Get all matches for the team (not just completed ones)
      // We'll query the matches table directly to get all statuses
      const { data: allMatches, error: matchError } = await supabaseClient
        .from('matches')
        .select(`
          id,
          date,
          status,
          home_team_score,
          away_team_score,
          course:courses(name),
          home_team:teams!matches_home_team_id_fkey(id, name),
          away_team:teams!matches_away_team_id_fkey(id, name)
        `)
        .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
        .order('date', { ascending: true });
      
      if (matchError) {
        throw new Error(`Failed to fetch team matches: ${matchError.message}`);
      }
      
      // Transform the data and fetch player match data for each match
      const transformedMatches: TeamMatchData[] = [];
      
      for (const match of allMatches || []) {
        const isHomeTeam = match.home_team?.[0]?.id === teamId;
        const opponentTeam = isHomeTeam ? match.away_team?.[0] : match.home_team?.[0];
        
        // Fetch player matches using the extended view which has all the data we need
        const { data: playerMatches, error: playerError } = await supabaseClient
          .from('player_matches_extended')
          .select('*')
          .eq('match_id', match.id)
          .order('position', { ascending: true });
        
        // Filter to get all players from our team
        // Check both team_id and opponent_team_id since team players could appear in either field
        const teamPlayerMatches = playerMatches?.filter((pm: any) => 
          pm.team_id === teamId || pm.opponent_team_id === teamId
        ) || [];
        
        const players = teamPlayerMatches.map((pm: any) => {
          // Determine if our team player is the "player" or "opponent" in this record
          const isOurTeamPlayer = pm.team_id === teamId;
          
          if (isOurTeamPlayer) {
            // Our team player is the main player in this record
            return {
              player_match_id: pm.id, // Use the player match ID for navigation
              player_name: pm.player_name || 'Unknown Player',
              rank: pm.position || 0,
              gross_score: pm.gross_score,
              net_score: pm.net_score,
              points: pm.points || 0,
              opponent_name: pm.opponent_name || 'Unknown Opponent'
            };
          } else {
            // Our team player is the opponent in this record
            return {
              player_match_id: pm.id, // Use the player match ID for navigation
              player_name: pm.opponent_name || 'Unknown Player',
              rank: pm.position || 0, // Position might need adjustment
              gross_score: pm.opponent_gross_score,
              net_score: pm.opponent_net_score,
              points: pm.opponent_points || 0,
              opponent_name: pm.player_name || 'Unknown Opponent'
            };
          }
        });
        
        transformedMatches.push({
          match_id: match.id,
          match_date: match.date,
          opponent_team_name: opponentTeam?.name || 'Unknown Team',
          home_team_score: match.home_team_score || 0,
          away_team_score: match.away_team_score || 0,
          status: match.status || 'scheduled',
          course_name: match.course?.[0]?.name || 'Unknown Course',
          players: players
        });
      }
      
      setMatches(transformedMatches);
      
    } catch (err) {
      console.error('Team matches data error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load team matches');
    } finally {
      setLoading(false);
    }
  };

  // Load data on mount
  useEffect(() => {
    loadTeamMatches();
  }, [teamId]);

  // Get status display info
  const getStatusInfo = (status: string) => {
    switch (status.toLowerCase()) {
      case 'completed':
        return { color: theme.Colors.success, text: 'Completed', icon: '✓' };
      case 'in_progress':
      case 'inprogress':
        return { color: theme.Colors.warning, text: 'In Progress', icon: '⏳' };
      case 'scheduled':
      case 'upcoming':
        return { color: theme.Colors.info, text: 'Upcoming', icon: '📅' };
      default:
        return { color: theme.Colors.textSecondary, text: 'Unknown', icon: '?' };
    }
  };

  // Render match header
  const renderMatchHeader = (match: TeamMatchData) => {
    const statusInfo = getStatusInfo(match.status);
    const showScores = match.status.toLowerCase() === 'completed';
    
    return (
      <View key={`header-${match.match_id}`} style={styles.matchHeader}>
        <View style={styles.matchHeaderLeft}>
          <Text style={styles.matchDate}>
            {new Date(match.match_date).toLocaleDateString()}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20' }]}>
            <Text style={styles.statusIcon}>{statusInfo.icon}</Text>
            <Text style={[styles.statusText, { color: statusInfo.color }]}>
              {statusInfo.text}
            </Text>
          </View>
        </View>
        <View style={styles.matchHeaderCenter}>
          <Text style={styles.matchOpponent}>
            vs {match.opponent_team_name}
          </Text>
          <Text style={styles.matchCourse}>
            {match.course_name}
          </Text>
        </View>
        {showScores && (
          <View style={styles.matchHeaderRight}>
            <Text style={styles.matchScore}>
              {match.home_team_score} - {match.away_team_score}
            </Text>
          </View>
        )}
      </View>
    );
  };

  // Render player table header
  const renderTableHeader = () => (
    <View style={styles.tableHeader}>
      <Text style={[styles.headerText, styles.rankColumn]}>Rank</Text>
      <Text style={[styles.headerText, styles.playerColumn]}>Player</Text>
      <Text style={[styles.headerText, styles.opponentColumn]}>Opponent</Text>
      <Text style={[styles.headerText, styles.scoreColumn]}>Gross</Text>
      <Text style={[styles.headerText, styles.scoreColumn]}>Net</Text>
      <Text style={[styles.headerText, styles.pointsColumn]}>Points</Text>
    </View>
  );

  // Render player row
  const renderPlayerRow = (playerData: any, matchId: string, index: number) => {
    // Check if current user is involved in this specific player match
    // We need to get the current user's player information to compare names
    const currentPlayerName = player?.name; // from useAuth hook
    const isUserInvolved = currentPlayerName && (
      playerData.player_name === currentPlayerName || 
      playerData.opponent_name === currentPlayerName
    );
    
    // Only make clickable if navigation is available
    const isClickable = !!onNavigateToScorecard;
    
    if (isClickable) {
      return (
        <TouchableOpacity 
          key={`${matchId}-${index}`} 
          style={[styles.playerRow, styles.clickablePlayerRow]}
          onPress={() => onNavigateToScorecard(playerData.player_match_id)}
          activeOpacity={0.7}
        >
          <Text style={[styles.cellText, styles.rankColumn]}>#{playerData.rank}</Text>
          <Text style={[styles.cellText, styles.playerColumn]}>{playerData.player_name}</Text>
          <Text style={[styles.cellText, styles.opponentColumn]}>{playerData.opponent_name}</Text>
          <Text style={[styles.cellText, styles.scoreColumn]}>{playerData.gross_score || '-'}</Text>
          <Text style={[styles.cellText, styles.scoreColumn]}>{playerData.net_score || '-'}</Text>
          <Text style={[styles.cellText, styles.pointsColumn, styles.pointsText]}>{playerData.points || 0}</Text>
          {!isUserInvolved && (
            <Text style={styles.readOnlyIndicator}>👁️</Text>
          )}
        </TouchableOpacity>
      );
    }
    
    // Non-clickable version
    return (
      <View key={`${matchId}-${index}`} style={styles.playerRow}>
        <Text style={[styles.cellText, styles.rankColumn]}>#{playerData.rank}</Text>
        <Text style={[styles.cellText, styles.playerColumn]}>{playerData.player_name}</Text>
        <Text style={[styles.cellText, styles.opponentColumn]}>{playerData.opponent_name}</Text>
        <Text style={[styles.cellText, styles.scoreColumn]}>{playerData.gross_score || '-'}</Text>
        <Text style={[styles.cellText, styles.scoreColumn]}>{playerData.net_score || '-'}</Text>
        <Text style={[styles.cellText, styles.pointsColumn, styles.pointsText]}>{playerData.points || 0}</Text>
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
          <Text style={styles.title}>{teamName} Matches</Text>
        </View>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color={theme.Colors.primary} />
          <Text style={styles.loadingText}>Loading team matches...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
        )}
        <Text style={styles.title}>{teamName} Matches</Text>
      </View>

      {/* Error State */}
      {error && (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>
            Error loading team matches: {error}
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadTeamMatches}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Matches List */}
      <ScrollView style={styles.scrollContent}>
        {matches.length > 0 ? (
          matches.map((match) => (
            <TouchableOpacity 
              key={match.match_id} 
              style={styles.matchCard}
              onPress={() => onNavigateToScorecard && onNavigateToScorecard(match.match_id)}
              activeOpacity={onNavigateToScorecard ? 0.7 : 1}
            >
              {renderMatchHeader(match)}
              {renderTableHeader()}
              {match.players.map((player, index) => 
                renderPlayerRow(player, match.match_id, index)
              )}
              {onNavigateToScorecard && (
                <View style={styles.tapHint}>
                  <Text style={styles.tapHintText}>📋 Tap to view scorecard</Text>
                </View>
              )}
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>📊</Text>
            <Text style={styles.emptyTitle}>No Matches Found</Text>
            <Text style={styles.emptyText}>
              This team hasn't played any matches yet this season.
            </Text>
          </View>
        )}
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.Spacing.base,
    paddingVertical: theme.Spacing.sm,
    backgroundColor: theme.Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.border,
  },
  backButton: {
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.base,
    borderRadius: theme.BorderRadius.sm,
    backgroundColor: theme.Colors.primaryLight,
  },
  backButtonText: {
    color: theme.Colors.primary,
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  title: {
    fontSize: theme.Typography.fontSize.xl,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    flex: 1,
    textAlign: 'center',
    marginHorizontal: theme.Spacing.base,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.Spacing.lg,
  },
  loadingText: {
    marginTop: theme.Spacing.base,
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
  },
  scrollContent: {
    flex: 1,
    padding: theme.Spacing.base,
  },
  matchCard: {
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    marginBottom: theme.Spacing.base,
    ...theme.Shadows.base,
  },
  matchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.border,
  },
  matchHeaderLeft: {
    flex: 1,
    alignItems: 'flex-start',
  },
  matchHeaderCenter: {
    flex: 2,
    alignItems: 'center',
  },
  matchHeaderRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.Spacing.sm,
    paddingVertical: theme.Spacing.xs,
    borderRadius: theme.BorderRadius.base,
    marginTop: theme.Spacing.xs,
  },
  statusIcon: {
    fontSize: theme.Typography.fontSize.sm,
    marginRight: theme.Spacing.xs,
  },
  statusText: {
    fontSize: theme.Typography.fontSize.xs,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  matchDate: {
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
    color: theme.Colors.textPrimary,
  },
  matchOpponent: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
  },
  matchScore: {
    fontSize: theme.Typography.fontSize.lg,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
  },
  matchCourse: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.base,
    backgroundColor: theme.Colors.primaryLight,
    borderBottomWidth: 2,
    borderBottomColor: theme.Colors.primary,
  },
  headerText: {
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    textAlign: 'center',
  },
  playerRow: {
    flexDirection: 'row',
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.border,
    alignItems: 'center',
  },
  clickablePlayerRow: {
    backgroundColor: theme.Colors.cardBackground,
  },
  readOnlyIndicator: {
    fontSize: theme.Typography.fontSize.sm,
    marginLeft: theme.Spacing.xs,
    opacity: 0.6,
  },
  cellText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textPrimary,
    textAlign: 'center',
  },
  rankColumn: {
    flex: 0.8,
  },
  playerColumn: {
    flex: 2,
    textAlign: 'left',
  },
  opponentColumn: {
    flex: 2,
    textAlign: 'left',
  },
  scoreColumn: {
    flex: 1,
  },
  pointsColumn: {
    flex: 1,
  },
  pointsText: {
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
  },
  errorCard: {
    backgroundColor: theme.Colors.error + '20',
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.base,
    margin: theme.Spacing.base,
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
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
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
  tapHint: {
    backgroundColor: theme.Colors.primaryLight,
    paddingVertical: theme.Spacing.xs,
    paddingHorizontal: theme.Spacing.base,
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: theme.Colors.border,
  },
  tapHintText: {
    fontSize: theme.Typography.fontSize.xs,
    color: theme.Colors.primary,
    fontWeight: theme.Typography.fontWeight.medium,
  },
});
