import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabase } from '../services/supabase';

// Schedule screen using pure React Native components (React 19 compatible)

interface ScheduleScreenProps {
  onBack?: () => void;
  onNavigateToScorecard?: (matchId: string) => void;
}

interface ScheduleData {
  upcomingMatches: any[];
  completedMatches: any[];
}

export default function ScheduleScreen({ onBack, onNavigateToScorecard }: ScheduleScreenProps) {
  const { user, player } = useAuth();
  const [scheduleData, setScheduleData] = useState<ScheduleData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'upcoming' | 'completed'>('upcoming');

  // Load schedule data function
  const loadScheduleData = async () => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use ServiceFactory to get matches data
      const serviceFactory = ServiceFactory.create(supabase);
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

      {/* Action Button */}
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
  );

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
          <ActivityIndicator size="large" color="#356935" />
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
  matchCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  matchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  matchDateContainer: {
    flex: 1,
  },
  matchDate: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  matchTime: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  upcomingBadge: {
    backgroundColor: '#e3f2fd',
  },
  completedBadge: {
    backgroundColor: '#e8f5e8',
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#356935',
  },
  matchDetails: {
    marginBottom: 12,
  },
  opponentText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  locationText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  courseText: {
    fontSize: 14,
    color: '#666',
  },
  scoreContainer: {
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  playerScoreSection: {
    marginBottom: 12,
  },
  scoreHeaderText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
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
    backgroundColor: '#e8f5e8',
    padding: 8,
    borderRadius: 6,
  },
  opponentScoreBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#ffebee',
    padding: 8,
    borderRadius: 6,
  },
  playerLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#356935',
    marginBottom: 4,
  },
  opponentLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#c62828',
    marginBottom: 4,
  },
  scoreValue: {
    fontSize: 11,
    color: '#333',
  },
  vsText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#666',
    marginHorizontal: 12,
  },
  pointsSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  pointsText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  resultText: {
    fontSize: 14,
    fontWeight: 'bold',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  winText: {
    backgroundColor: '#e8f5e8',
    color: '#356935',
  },
  lossText: {
    backgroundColor: '#ffebee',
    color: '#c62828',
  },
  tieText: {
    backgroundColor: '#fff3e0',
    color: '#f57c00',
  },
  actionButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 8,
  },
  primaryButton: {
    backgroundColor: '#356935',
  },
  secondaryButton: {
    borderColor: '#356935',
    borderWidth: 1,
  },
  actionButtonText: {
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
  primaryButtonText: {
    color: 'white',
  },
  secondaryButtonText: {
    color: '#356935',
  },
  emptyCard: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 32,
    alignItems: 'center',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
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
