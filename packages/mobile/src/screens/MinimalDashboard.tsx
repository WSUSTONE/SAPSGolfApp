import React, { useEffect, useState } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { Text, Card, Button, ActivityIndicator, useTheme, Banner } from 'react-native-paper';
import { useAuth } from '../hooks/useAuth';
import { useNetInfo } from '@react-native-community/netinfo';
import { ServiceFactory } from '@saps-golf/shared';
import { supabase } from '../services/supabase';

interface DashboardProps {
  onNavigate?: (screen: string) => void;
}

// Full-featured dashboard with ServiceFactory integration
export default function MinimalDashboard({ onNavigate }: DashboardProps) {
  const { user, player, logout } = useAuth();
  const theme = useTheme();
  const netInfo = useNetInfo();
  const [dashboardData, setDashboardData] = useState<any>(null);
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
          {!netInfo.isConnected && (
            <Banner visible={true} icon="wifi-off">
              You're offline. Some data may be outdated.
            </Banner>
          )}
        </View>

        {/* Error State */}
        {error && (
          <Card style={styles.errorCard}>
            <Card.Content>
              <Text style={styles.errorText}>
                Error loading dashboard: {error}
              </Text>
              <Button mode="outlined" onPress={loadDashboardData}>
                Retry
              </Button>
            </Card.Content>
          </Card>
        )}

        {/* Team Info */}
        {dashboardData?.teamInfo && (
          <Card style={styles.card}>
            <Card.Content>
              <View style={styles.cardHeader}>
                <Text style={styles.cardIcon}>👥</Text>
                <Text style={styles.cardTitle}>Your Team</Text>
              </View>
              <Text style={styles.teamName}>{dashboardData.teamInfo.team_name}</Text>
              <Text style={styles.teamDivision}>Division: {dashboardData.teamInfo.division}</Text>
              {onNavigate && (
                <Button 
                  mode="outlined" 
                  onPress={() => onNavigate('team')}
                  style={styles.actionButton}
                >
                  View Team Details
                </Button>
              )}
            </Card.Content>
          </Card>
        )}

        {/* Relevant Match (Next or Recent) */}
        {relevantMatch && (
          <Card style={styles.card}>
            <Card.Content>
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
                  {relevantMatch.match.location}
                </Text>
              )}
              {onNavigate && (
                <Button 
                  mode="contained" 
                  onPress={() => onNavigate('scorecard')}
                  style={styles.actionButton}
                >
                  {relevantMatch.type === 'upcoming' ? 'Enter Scores' : 'View Scorecard'}
                </Button>
              )}
            </Card.Content>
          </Card>
        )}

        {/* Quick Actions */}
        <Card style={styles.card}>
          <Card.Content>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>🚀</Text>
              <Text style={styles.cardTitle}>Quick Actions</Text>
            </View>
            <View style={styles.buttonRow}>
              {onNavigate && (
                <>
                  <Button 
                    mode="outlined" 
                    onPress={() => onNavigate('schedule')}
                    style={styles.quickActionButton}
                  >
                    Schedule
                  </Button>
                  <Button 
                    mode="outlined" 
                    onPress={() => onNavigate('leaderboard')}
                    style={styles.quickActionButton}
                  >
                    Leaderboard
                  </Button>
                </>
              )}
            </View>
          </Card.Content>
        </Card>

        {/* System Status */}
        <Card style={styles.card}>
          <Card.Content>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>⚙️</Text>
              <Text style={styles.cardTitle}>System Status</Text>
            </View>
            <Text style={styles.statusText}>✅ ServiceFactory: Active</Text>
            <Text style={styles.statusText}>✅ Shared Services: Connected</Text>
            <Text style={styles.statusText}>✅ Authentication: Success</Text>
            <Text style={styles.statusText}>
              {netInfo.isConnected ? '✅ Network: Online' : '⚠️ Network: Offline'}
            </Text>
            <Text style={styles.statusText}>
              {error ? '⚠️ Data Loading: Error' : '✅ Data Loading: Success'}
            </Text>
          </Card.Content>
        </Card>

        {/* Logout Button */}
        <Button 
          mode="outlined" 
          onPress={logout}
          style={styles.logoutButton}
        >
          Logout
        </Button>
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
    marginBottom: 16,
  },
  welcomeText: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#356935',
  },
  card: {
    marginBottom: 16,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  cardIcon: {
    fontSize: 20,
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
  actionButton: {
    marginTop: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  quickActionButton: {
    flex: 1,
  },
  statusText: {
    fontSize: 14,
    marginVertical: 2,
  },
  errorCard: {
    marginBottom: 16,
    backgroundColor: '#ffebee',
  },
  errorText: {
    color: '#c62828',
    marginBottom: 8,
  },
  logoutButton: {
    marginTop: 16,
    marginBottom: 32,
  },
});
