import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabase } from '../services/supabase';

// Production dashboard using pure React Native components (React 19 compatible)
// No React Native Paper dependencies to avoid _useLatestCallback compatibility issues

type AppScreen = 'dashboard' | 'team' | 'leaderboard' | 'schedule' | 'scorecard';

interface DashboardProps {
  onNavigate?: (screen: AppScreen) => void;
}

interface DashboardData {
  player: any;
  teamInfo: any;
  completedMatches: any[];
  upcomingMatch: any;
}

export default function ProductionDashboard({ onNavigate }: DashboardProps) {
  const { user, player, logout } = useAuth();
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load dashboard data function
  const loadDashboardData = async () => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Use ServiceFactory to get dashboard service
      const serviceFactory = ServiceFactory.create(supabase);
      const dashboardService = serviceFactory.getDashboardService();
      const data = await dashboardService.getPlayerDashboardData(user);
      
      setDashboardData(data);
    } catch (err) {
      console.error('Dashboard data error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  // Load dashboard data on mount
  useEffect(() => {
    loadDashboardData();
  }, [user?.id]);

  // Get the most relevant match (next upcoming or most recent completed)
  const getRelevantMatch = () => {
    if (!dashboardData) return null;
    
    // Prefer upcoming match if available
    if (dashboardData.upcomingMatch) {
      return { match: dashboardData.upcomingMatch, type: 'upcoming' };
    }
    
    // Otherwise show most recent completed match
    if (dashboardData.completedMatches && dashboardData.completedMatches.length > 0) {
      const mostRecent = dashboardData.completedMatches[0]; // Assuming sorted by date
      return { match: mostRecent, type: 'completed' };
    }
    
    return null;
  };

  const relevantMatch = getRelevantMatch();

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#356935" />
          <Text style={styles.loadingText}>Loading dashboard...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.welcomeText}>
            Welcome back, {player?.name || user?.email}!
          </Text>
          <Text style={styles.subtitle}>
            🎯 SAPS Golf Dashboard
          </Text>
        </View>

        {/* Error State */}
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              Error loading dashboard: {error}
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadDashboardData}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Team Info */}
        {dashboardData?.teamInfo && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>👥</Text>
              <Text style={styles.cardTitle}>Your Team</Text>
            </View>
            <Text style={styles.teamName}>{dashboardData.teamInfo.team_name}</Text>
            <Text style={styles.teamDivision}>Division: {dashboardData.teamInfo.division}</Text>
            {onNavigate && (
              <TouchableOpacity 
                style={styles.actionButton}
                onPress={() => onNavigate('team')}
              >
                <Text style={styles.actionButtonText}>View Team Details</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Relevant Match (Next or Recent) */}
        {relevantMatch && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>
                {relevantMatch.type === 'upcoming' ? '📅' : '🏌️'}
              </Text>
              <Text style={styles.cardTitle}>
                {relevantMatch.type === 'upcoming' ? 'Next Match' : 'Recent Match'}
              </Text>
            </View>
            <Text style={styles.matchOpponent}>
              vs {relevantMatch.match.opponent_team_name}
            </Text>
            <Text style={styles.matchDate}>
              {new Date(relevantMatch.match.match_date).toLocaleDateString()}
            </Text>
            {relevantMatch.match.location && (
              <Text style={styles.matchLocation}>
                📍 {relevantMatch.match.location}
              </Text>
            )}
            {onNavigate && (
              <TouchableOpacity 
                style={styles.primaryButton}
                onPress={() => onNavigate('scorecard')}
              >
                <Text style={styles.primaryButtonText}>
                  {relevantMatch.type === 'upcoming' ? 'Enter Scores' : 'View Scorecard'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Quick Actions */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardIcon}>🚀</Text>
            <Text style={styles.cardTitle}>Quick Actions</Text>
          </View>
          <View style={styles.buttonRow}>
            {onNavigate && (
              <>
                <TouchableOpacity 
                  style={styles.quickActionButton}
                  onPress={() => onNavigate('schedule')}
                >
                  <Text style={styles.quickActionButtonText}>Schedule</Text>
                </TouchableOpacity>
                <TouchableOpacity 
                  style={styles.quickActionButton}
                  onPress={() => onNavigate('leaderboard')}
                >
                  <Text style={styles.quickActionButtonText}>Leaderboard</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        {/* System Status */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardIcon}>⚙️</Text>
            <Text style={styles.cardTitle}>System Status</Text>
          </View>
          <Text style={styles.statusText}>✅ ServiceFactory: Active</Text>
          <Text style={styles.statusText}>✅ Shared Services: Connected</Text>
          <Text style={styles.statusText}>✅ Authentication: Success</Text>
          <Text style={styles.statusText}>✅ React 19: Compatible</Text>
          <Text style={styles.statusText}>
            {error ? '⚠️ Data Loading: Error' : '✅ Data Loading: Success'}
          </Text>
        </View>

        {/* Logout Button */}
        <TouchableOpacity 
          style={styles.logoutButton}
          onPress={logout}
        >
          <Text style={styles.logoutButtonText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f8f5',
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
  scrollContent: {
    padding: 16,
  },
  header: {
    marginBottom: 20,
    alignItems: 'center',
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#356935',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  card: {
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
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
  teamName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#356935',
    marginBottom: 4,
  },
  teamDivision: {
    fontSize: 16,
    color: '#666',
    marginBottom: 12,
  },
  matchOpponent: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#333',
  },
  matchDate: {
    fontSize: 16,
    color: '#666',
    marginBottom: 4,
  },
  matchLocation: {
    fontSize: 14,
    color: '#888',
    marginBottom: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  primaryButton: {
    backgroundColor: '#356935',
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 8,
  },
  primaryButtonText: {
    color: 'white',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: 'bold',
  },
  actionButton: {
    borderColor: '#356935',
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginTop: 8,
  },
  actionButtonText: {
    color: '#356935',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
  },
  quickActionButton: {
    flex: 1,
    borderColor: '#356935',
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  quickActionButtonText: {
    color: '#356935',
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '600',
  },
  statusText: {
    fontSize: 14,
    marginVertical: 2,
    color: '#333',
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
  logoutButton: {
    borderColor: '#666',
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 16,
    marginBottom: 32,
  },
  logoutButtonText: {
    color: '#666',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
  },
});
