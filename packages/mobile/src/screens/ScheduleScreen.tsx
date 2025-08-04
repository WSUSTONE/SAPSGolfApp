import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabaseClient } from '../services/supabaseClient';
import theme from '../styles/theme';
import { createButtonStyle, spacing, flex, commonStyles } from '../styles/styleUtils';
import TeamMatchesScreen from './TeamMatchesScreen';

// Schedule screen using pure React Native components (React 19 compatible)

interface ScheduleScreenProps {
  onBack?: () => void;
  onNavigateToScorecard?: (matchId: string) => void;
}

interface ScheduleData {
  upcomingMatches: any[];
  completedMatches: any[];
}

interface SelectedTeam {
  team_id: string;
  team_name: string;
}

export default function ScheduleScreen({ onBack, onNavigateToScorecard }: ScheduleScreenProps) {
  const { user, player } = useAuth();
  const [scheduleData, setScheduleData] = useState<ScheduleData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'completed'>('upcoming');
  const [selectedTeam, setSelectedTeam] = useState<SelectedTeam | null>(null);

  // Load schedule data function
  const loadScheduleData = async () => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use ServiceFactory to get matches data
      const serviceFactory = ServiceFactory.create(supabaseClient);
      const matchesService = serviceFactory.getMatchesService();
      
      // Get both upcoming and completed matches
      const [upcomingMatches, completedMatches] = await Promise.all([
        matchesService.getPlayerUpcomingMatches(player?.id || user.id),
        matchesService.getPlayerCompletedMatches(player?.id || user.id)
      ]);
      
      setScheduleData({
        upcomingMatches: upcomingMatches || [],
        completedMatches: completedMatches || []
      });
    } catch (err) {
      console.error('Schedule data error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load schedule data');
    } finally {
      setLoading(false);
    }
  };

  // Load schedule data on mount
  useEffect(() => {
    loadScheduleData();
  }, [user?.id, player?.id]);

  // Format date for display
  const formatMatchDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  // Format time for display
  const formatMatchTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    });
  };

  // Handle team matches navigation
  const handleViewTeamMatches = (match: any) => {
    // Extract team information from match data
    const teamId = match.team_id || match.home_team_id || match.away_team_id;
    const teamName = match.team_name || match.opponent_team_name || 'Team';
    
    if (teamId && teamName) {
      setSelectedTeam({
        team_id: teamId,
        team_name: teamName
      });
    }
  };

  // Handle back from team matches
  const handleBackFromTeamMatches = () => {
    setSelectedTeam(null);
  };

  // Render match card
  const renderMatchCard = (match: any, isUpcoming: boolean) => (
    <View key={match.match_id || match.id} style={styles.matchCard}>
      <View style={styles.matchHeader}>
        <View style={styles.matchDateContainer}>
          <Text style={styles.matchDate}>{formatMatchDate(match.match_date)}</Text>
          <Text style={styles.matchTime}>{formatMatchTime(match.match_date)}</Text>
        </View>
        <View style={[styles.statusBadge, isUpcoming ? styles.upcomingBadge : styles.completedBadge]}>
          <Text style={styles.statusBadgeText}>
            {isUpcoming ? 'UPCOMING' : 'COMPLETED'}
          </Text>
        </View>
      </View>
      
      <View style={styles.matchDetails}>
        <Text style={styles.opponentText}>
          vs {match.opponent_team_name || 'TBD'}
        </Text>
        {match.location && (
          <Text style={styles.locationText}>
            📍 {match.location}
          </Text>
        )}
        {match.course_name && (
          <Text style={styles.courseText}>
            🏌️ {match.course_name}
          </Text>
        )}
      </View>

      {/* Match Score (for completed matches) */}
      {!isUpcoming && match.status === 'completed' && (
        <View style={styles.scoreContainer}>
          {/* Player vs Opponent Scores */}
          {(match.gross_score || match.net_score) && (
            <View style={styles.playerScoreSection}>
              <Text style={styles.scoreHeaderText}>Your Match</Text>
              <View style={styles.scoreRow}>
                <View style={styles.playerScoreBox}>
                  <Text style={styles.playerLabel}>You</Text>
                  {match.gross_score && (
                    <Text style={styles.scoreValue}>Gross: {match.gross_score}</Text>
                  )}
                  {match.net_score && (
                    <Text style={styles.scoreValue}>Net: {match.net_score}</Text>
                  )}
                </View>
                <Text style={styles.vsText}>VS</Text>
                <View style={styles.opponentScoreBox}>
                  <Text style={styles.opponentLabel}>{match.opponent_name || 'Opponent'}</Text>
                  {match.opponent_gross_score && (
                    <Text style={styles.scoreValue}>Gross: {match.opponent_gross_score}</Text>
                  )}
                  {match.opponent_net_score && (
                    <Text style={styles.scoreValue}>Net: {match.opponent_net_score}</Text>
                  )}
                </View>
              </View>
            </View>
          )}
          
          {/* Points and Result */}
          {(match.points !== null && match.opponent_points !== null) && (
            <View style={styles.pointsSection}>
              <Text style={styles.pointsText}>
                Points: {match.points} - {match.opponent_points}
              </Text>
              <Text style={[
                styles.resultText,
                match.points > match.opponent_points ? styles.winText : 
                match.points < match.opponent_points ? styles.lossText : styles.tieText
              ]}>
                {match.points > match.opponent_points ? 'WIN' : 
                 match.points < match.opponent_points ? 'LOSS' : 'TIE'}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Action Buttons */}
      <View style={styles.actionButtonsContainer}>
        {/* Team Matches Button */}
        <TouchableOpacity 
          style={[styles.actionButton, styles.teamMatchesButton]}
          onPress={() => handleViewTeamMatches(match)}
        >
          <Text style={styles.teamMatchesButtonText}>📊 Team Matches</Text>
        </TouchableOpacity>
        
        {/* Scorecard Button */}
        {onNavigateToScorecard && (
          <TouchableOpacity 
            style={[styles.actionButton, isUpcoming ? styles.primaryButton : styles.secondaryButton]}
            onPress={() => onNavigateToScorecard(match.match_id || match.id)}
          >
            <Text style={[styles.actionButtonText, isUpcoming ? styles.primaryButtonText : styles.secondaryButtonText]}>
              {isUpcoming ? 'Enter Scores' : 'View Scorecard'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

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
          <Text style={styles.title}>Schedule</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.Colors.primary} />
          <Text style={styles.loadingText}>Loading schedule...</Text>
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
          <Text style={styles.title}>Schedule</Text>
        </View>

        {/* Error State */}
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              Error loading schedule: {error}
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadScheduleData}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Tab Navigation */}
        <View style={styles.tabContainer}>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'upcoming' && styles.activeTab]}
            onPress={() => setActiveTab('upcoming')}
          >
            <Text style={[styles.tabText, activeTab === 'upcoming' && styles.activeTabText]}>
              Upcoming ({scheduleData?.upcomingMatches?.length || 0})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.tab, activeTab === 'completed' && styles.activeTab]}
            onPress={() => setActiveTab('completed')}
          >
            <Text style={[styles.tabText, activeTab === 'completed' && styles.activeTabText]}>
              Completed ({scheduleData?.completedMatches?.length || 0})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Matches List */}
        {activeTab === 'upcoming' && (
          <View>
            {scheduleData?.upcomingMatches && scheduleData.upcomingMatches.length > 0 ? (
              scheduleData.upcomingMatches.map(match => renderMatchCard(match, true))
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>📅</Text>
                <Text style={styles.emptyTitle}>No Upcoming Matches</Text>
                <Text style={styles.emptyText}>
                  Your upcoming matches will appear here once they're scheduled.
                </Text>
              </View>
            )}
          </View>
        )}

        {activeTab === 'completed' && (
          <View>
            {scheduleData?.completedMatches && scheduleData.completedMatches.length > 0 ? (
              scheduleData.completedMatches.map(match => renderMatchCard(match, false))
            ) : (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>🏌️</Text>
                <Text style={styles.emptyTitle}>No Completed Matches</Text>
                <Text style={styles.emptyText}>
                  Your completed matches will appear here after you play them.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Refresh Action */}
        <View style={styles.card}>
          <TouchableOpacity 
            style={styles.refreshButton}
            onPress={loadScheduleData}
          >
            <Text style={styles.refreshButtonText}>🔄 Refresh Schedule</Text>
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
  scrollContent: {
    padding: theme.Spacing.base,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.Spacing.lg,
  },
  backButton: {
    marginRight: theme.Spacing.base,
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
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: theme.Spacing.base,
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    marginBottom: theme.Spacing.base,
    ...theme.Shadows.base,
  },
  tab: {
    flex: 1,
    paddingVertical: theme.Spacing.base,
    paddingHorizontal: theme.Spacing.lg,
    alignItems: 'center',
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
    color: theme.Colors.textOnPrimary,
  },
  matchCard: {
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.base,
    marginBottom: theme.Spacing.sm,
    ...theme.Shadows.base,
  },
  matchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.Spacing.sm,
  },
  matchDateContainer: {
    flex: 1,
  },
  matchDate: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
  },
  matchTime: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: theme.Spacing.sm,
    paddingVertical: theme.Spacing.xs,
    borderRadius: theme.BorderRadius.xs,
  },
  upcomingBadge: {
    backgroundColor: theme.Colors.info,
  },
  completedBadge: {
    backgroundColor: theme.Colors.primaryLight,
  },
  statusBadgeText: {
    fontSize: theme.Typography.fontSize.xs,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
  },
  matchDetails: {
    marginBottom: theme.Spacing.sm,
  },
  opponentText: {
    fontSize: theme.Typography.fontSize.lg,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    marginBottom: theme.Spacing.xs,
  },
  locationText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    marginBottom: 2,
  },
  courseText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
  },
  scoreContainer: {
    marginBottom: theme.Spacing.sm,
    paddingTop: theme.Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.Colors.border,
  },
  playerScoreSection: {
    marginBottom: theme.Spacing.sm,
  },
  scoreHeaderText: {
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
    color: theme.Colors.textPrimary,
    marginBottom: theme.Spacing.sm,
    textAlign: 'center',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  playerScoreBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: theme.Colors.primaryLight,
    padding: theme.Spacing.sm,
    borderRadius: theme.BorderRadius.sm,
  },
  opponentScoreBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: theme.Colors.error,
    padding: theme.Spacing.sm,
    borderRadius: theme.BorderRadius.sm,
  },
  playerLabel: {
    fontSize: theme.Typography.fontSize.xs,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    marginBottom: theme.Spacing.xs,
  },
  opponentLabel: {
    fontSize: theme.Typography.fontSize.xs,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.error,
    marginBottom: theme.Spacing.xs,
  },
  scoreValue: {
    fontSize: theme.Typography.fontSize.xs,
    color: theme.Colors.textPrimary,
  },
  vsText: {
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textSecondary,
    marginHorizontal: theme.Spacing.sm,
  },
  pointsSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: theme.Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: theme.Colors.border,
  },
  pointsText: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
    color: theme.Colors.textPrimary,
  },
  resultText: {
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.bold,
    paddingHorizontal: theme.Spacing.sm,
    paddingVertical: theme.Spacing.xs,
    borderRadius: theme.BorderRadius.xs,
  },
  winText: {
    backgroundColor: theme.Colors.primaryLight,
    color: theme.Colors.primary,
  },
  lossText: {
    backgroundColor: theme.Colors.error,
    color: theme.Colors.error,
  },
  tieText: {
    backgroundColor: theme.Colors.warning,
    color: theme.Colors.warning,
  },
  actionButtonsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: theme.Spacing.base,
    gap: theme.Spacing.sm,
  },
  actionButton: {
    flex: 1,
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.base,
    borderRadius: theme.BorderRadius.base,
    alignItems: 'center',
  },
  teamMatchesButton: {
    backgroundColor: theme.Colors.info + '20',
    borderWidth: 1,
    borderColor: theme.Colors.info,
  },
  teamMatchesButtonText: {
    color: theme.Colors.info,
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  primaryButton: {
    backgroundColor: theme.Colors.primary,
  },
  secondaryButton: {
    borderColor: theme.Colors.primary,
    borderWidth: 1,
  },
  actionButtonText: {
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  primaryButtonText: {
    color: theme.Colors.textOnPrimary,
  },
  secondaryButtonText: {
    color: theme.Colors.primary,
  },
  emptyCard: {
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.xl,
    alignItems: 'center',
    marginBottom: theme.Spacing.base,
    ...theme.Shadows.base,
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
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.base,
    marginBottom: theme.Spacing.base,
    ...theme.Shadows.base,
  },
  refreshButton: {
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.lg,
    borderRadius: theme.BorderRadius.sm,
    borderColor: theme.Colors.primary,
    borderWidth: 1,
  },
  refreshButtonText: {
    color: theme.Colors.primary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  errorCard: {
    backgroundColor: theme.Colors.error,
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.base,
    marginBottom: theme.Spacing.base,
    borderLeftWidth: 4,
    borderLeftColor: theme.Colors.error,
  },
  errorText: {
    color: theme.Colors.error,
      marginBottom: theme.Spacing.sm,
    fontSize: theme.Typography.fontSize.sm,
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
});
