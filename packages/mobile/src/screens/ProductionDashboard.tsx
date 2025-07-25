import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabaseClient } from '../services/supabaseClient';
import theme from '../styles/theme';
import { createButtonStyle, spacing, flex, commonStyles } from '../styles/styleUtils';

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
      const serviceFactory = ServiceFactory.create(supabaseClient);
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
  // Layout styles using theme constants
  container: theme.Layout.container,
  loadingContainer: theme.Layout.loadingContainer,
  scrollContent: theme.Layout.scrollContent,
  
  // Header styles
  header: {
    ...theme.CommonStyles.header,
    marginBottom: theme.Spacing.lg,
  },
  
  // Text styles using theme
  welcomeText: theme.CommonStyles.welcomeText,
  subtitle: theme.CommonStyles.subtitle,
  loadingText: theme.CommonStyles.loadingText,
  
  // Card styles
  card: commonStyles.card,
  cardHeader: theme.CommonStyles.cardHeader,
  cardIcon: theme.CommonStyles.cardIcon,
  cardTitle: theme.CommonStyles.cardTitle,
  
  // Team-specific styles
  teamName: {
    fontSize: theme.Typography.fontSize.xl,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    ...spacing.mb('xs'),
  },
  teamDivision: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
    ...spacing.mb('sm'),
  },
  
  // Match styles
  matchOpponent: {
    fontSize: theme.Typography.fontSize.lg,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    ...spacing.mb('xs'),
  },
  matchDate: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
    ...spacing.mb('xs'),
  },
  matchLocation: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textLight,
    fontStyle: 'italic',
    ...spacing.mb('sm'),
  },
  
  // Button styles using utilities
  buttonRow: {
    ...flex.row,
    ...flex.between,
    gap: theme.Spacing.sm,
  },
  primaryButton: {
    ...createButtonStyle('primary', 'base'),
    ...spacing.mt('sm'),
  },
  primaryButtonText: {
    color: theme.Colors.textOnPrimary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
  },
  actionButton: {
    ...createButtonStyle('outline', 'base'),
    ...spacing.mt('sm'),
  },
  actionButtonText: {
    color: theme.Colors.primary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  quickActionButton: {
    ...createButtonStyle('outline', 'base'),
    flex: 1,
  },
  quickActionButtonText: {
    color: theme.Colors.primary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  
  // Error styles
  errorCard: {
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.base,
    marginBottom: theme.Spacing.base,
    borderLeftWidth: 4,
    borderLeftColor: theme.Colors.error,
  },
  errorText: {
    color: theme.Colors.error,
    fontSize: theme.Typography.fontSize.sm,
    ...spacing.mb('sm'),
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
  
  // Logout button
  logoutButton: {
    borderColor: theme.Colors.textSecondary,
    borderWidth: 1,
    paddingVertical: theme.Spacing.sm,
    paddingHorizontal: theme.Spacing.xl,
    borderRadius: theme.BorderRadius.sm,
    marginTop: theme.Spacing.base,
    marginBottom: theme.Spacing['2xl'],
  },
  logoutButtonText: {
    color: theme.Colors.textSecondary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
});
