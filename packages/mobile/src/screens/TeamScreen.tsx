import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabaseClient } from '../services/supabaseClient';
import theme from '../styles/theme';
import { createCardStyle, createButtonStyle, spacing, flex, commonStyles } from '../styles/styleUtils';

// Team screen using pure React Native components (React 19 compatible)

interface TeamScreenProps {
  onBack?: () => void;
}

interface TeamData {
  teamInfo: any;
  teamMembers: any[];
}

export default function TeamScreen({ onBack }: TeamScreenProps) {
  const { user, player } = useAuth();
  const [teamData, setTeamData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load team data function
  const loadTeamData = async () => {
    if (!user?.id) {
      console.log('No user ID available for team data');
      return;
    }
    
    try {
      setLoading(true);
      setError(null);
      console.log('Loading team data for user:', user.id);
      
      // Use ServiceFactory to get team data
      const serviceFactory = ServiceFactory.create(supabaseClient);
      const dashboardService = serviceFactory.getDashboardService();
      
      // Get team info from dashboard service
      console.log('Fetching dashboard data...');
      const dashboardData = await dashboardService.getPlayerDashboardData(user);
      console.log('Dashboard data received:', dashboardData);
      
      if (dashboardData?.teamInfo) {
        console.log('Team info found:', dashboardData.teamInfo);
        
        // Try to get all team members from team_players table
        let teamMembers = [];
        try {
          console.log('Attempting to fetch all team members for team:', dashboardData.teamInfo.team_id);
          
          // Direct query to get all team players from team_players table
          const { data: teamPlayersData, error: teamPlayersError } = await supabaseClient
            .from('team_players')
            .select(`
              id,
              player_id,
              position,
              players (
                id,
                name,
                index
              )
            `)
            .eq('team_id', dashboardData.teamInfo.team_id)
            .order('position');
          
          if (teamPlayersError) {
            console.error('Error fetching team players:', teamPlayersError);
          } else {
            console.log('Team players data:', teamPlayersData);
            
            // Transform the data to match our expected format
            teamMembers = (teamPlayersData || []).map((tp: any) => {
              const player = tp.players; // This is a single object, not an array
              return {
                player_id: tp.player_id,
                player_name: player?.name || 'Unknown Player',
                position: tp.position,
                player_index: player?.index || null
              };
            });
            
            console.log('Transformed team members:', teamMembers);
          }
          
          console.log('Team members found:', teamMembers.length);
        } catch (memberError) {
          console.log('Could not fetch team members:', memberError.message);
          // Continue without team members - this is not a critical error
        }
        
        setTeamData({
          teamInfo: dashboardData.teamInfo,
          teamMembers: teamMembers
        });
        
        console.log('Team data set successfully');
      } else {
        console.log('No team info found in dashboard data');
        setTeamData({
          teamInfo: null,
          teamMembers: []
        });
      }
    } catch (err) {
      console.error('Team data error:', err);
      setError(err instanceof Error ? err.message : 'Failed to load team data');
    } finally {
      setLoading(false);
    }
  };

  // Load team data on mount
  useEffect(() => {
    loadTeamData();
  }, [user?.id]);

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          {onBack && (
            <TouchableOpacity style={styles.backButton} onPress={onBack}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.title}>Team Details</Text>
        </View>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#356935" />
          <Text style={styles.loadingText}>Loading team data...</Text>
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
          <Text style={styles.title}>Team Details</Text>
        </View>

        {/* Error State */}
        {error && (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              Error loading team data: {error}
            </Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadTeamData}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Team Info */}
        {teamData?.teamInfo && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>👥</Text>
              <Text style={styles.cardTitle}>Team Information</Text>
            </View>
            <Text style={styles.teamName}>{teamData.teamInfo.team_name}</Text>
            {teamData.teamInfo.division && (
              <Text style={styles.teamDivision}>Division: {teamData.teamInfo.division}</Text>
            )}
            {teamData.teamInfo.player_position && (
              <Text style={styles.teamPosition}>Your Position: #{teamData.teamInfo.player_position}</Text>
            )}
            {teamData.teamInfo.captain_name && (
              <Text style={styles.teamCaptain}>Captain: {teamData.teamInfo.captain_name}</Text>
            )}
          </View>
        )}

        {/* Team Members */}
        {teamData?.teamInfo && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>🏌️</Text>
              <Text style={styles.cardTitle}>
                Team Roster {teamData.teamMembers.length > 0 ? `(${teamData.teamMembers.length})` : ''}
              </Text>
            </View>
            
            {teamData.teamMembers.length > 0 ? (
              teamData.teamMembers.map((member, index) => (
                <View key={member.player_id || index} style={styles.memberRow}>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>
                      {member.player_name || 'Unknown Player'}
                    </Text>
                    {member.player_index !== null && member.player_index !== undefined && (
                      <Text style={styles.memberHandicap}>
                        Index: {member.player_index}
                      </Text>
                    )}
                    <Text style={styles.memberPosition}>
                      Position: {member.position}
                    </Text>
                  </View>
                  {member.player_id === player?.id && (
                    <View style={styles.youBadge}>
                      <Text style={styles.youBadgeText}>YOU</Text>
                    </View>
                  )}
                </View>
              ))
            ) : (
              <View style={styles.emptyRoster}>
                <Text style={styles.emptyRosterText}>
                  Team roster will be displayed here once player data is available.
                  For now, showing basic team information.
                </Text>
              </View>
            )}
          </View>
        )}



        {/* No Team Data */}
        {!teamData?.teamInfo && !loading && !error && (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>❓</Text>
              <Text style={styles.cardTitle}>No Team Found</Text>
            </View>
            <Text style={styles.noDataText}>
              You don't appear to be assigned to a team yet. Please contact your league administrator.
            </Text>
          </View>
        )}

        {/* Actions */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardIcon}>🚀</Text>
            <Text style={styles.cardTitle}>Team Actions</Text>
          </View>
          <TouchableOpacity 
            style={styles.actionButton}
            onPress={loadTeamData}
          >
            <Text style={styles.actionButtonText}>Refresh Team Data</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  // Layout styles using theme constants with reduced padding
  container: theme.Layout.container,
  scrollContent: {
    padding: theme.Spacing.sm, // Reduced from 16 to 8 for more content
  },
  loadingContainer: theme.Layout.loadingContainer,
  
  // Header styles with reduced spacing
  header: {
    ...flex.row,
    alignItems: 'center',
    marginBottom: theme.Spacing.sm, // Reduced from 20 to 8
  },
  backButton: {
    marginRight: theme.Spacing.sm,
    paddingVertical: theme.Spacing.xs,
    paddingHorizontal: theme.Spacing.sm,
    borderRadius: theme.BorderRadius.sm,
    backgroundColor: theme.Colors.background,
  },
  backButtonText: {
    color: theme.Colors.primary,
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  title: {
    fontSize: theme.Typography.fontSize['2xl'],
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    flex: 1,
  },
  
  // Text styles
  loadingText: theme.CommonStyles.loadingText,
  
  // Card styles with reduced padding
  card: {
    ...createCardStyle(),
    padding: theme.Spacing.sm, // Reduced from 16 to 8
    marginBottom: theme.Spacing.sm, // Reduced from 16 to 8
  },
  cardHeader: {
    ...theme.CommonStyles.cardHeader,
    marginBottom: theme.Spacing.xs, // Reduced from 12 to 4
  },
  cardIcon: theme.CommonStyles.cardIcon,
  cardTitle: theme.CommonStyles.cardTitle,
  
  // Team info styles with reduced spacing
  teamName: {
    fontSize: theme.Typography.fontSize.xl + 2, // 22px
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.primary,
    marginBottom: theme.Spacing.xs / 2, // Reduced spacing
  },
  teamDivision: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
    marginBottom: theme.Spacing.xs / 2, // Reduced spacing
  },
  teamPosition: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.primary,
    fontWeight: theme.Typography.fontWeight.semibold,
    marginBottom: theme.Spacing.xs / 2, // Reduced spacing
  },
  teamCaptain: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
    fontStyle: 'italic',
  },
  
  // Member list styles with reduced padding
  memberRow: {
    ...flex.row,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: theme.Spacing.xs, // Reduced from 12 to 4
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.borderLight,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
    color: theme.Colors.textPrimary,
    marginBottom: 1, // Minimal spacing
  },
  memberHandicap: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    marginBottom: 1, // Minimal spacing
  },
  memberPosition: {
    fontSize: theme.Typography.fontSize.xs,
    color: theme.Colors.textLight,
  },
  
  // Badge styles
  youBadge: {
    backgroundColor: theme.Colors.primary,
    paddingHorizontal: theme.Spacing.xs,
    paddingVertical: theme.Spacing.xs / 2,
    borderRadius: theme.BorderRadius.sm,
  },
  youBadgeText: {
    color: theme.Colors.textOnPrimary,
    fontSize: theme.Typography.fontSize.xs,
    fontWeight: theme.Typography.fontWeight.bold,
  },
  
  // Status text styles with reduced padding
  comingSoonText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: theme.Spacing.sm, // Reduced from 20 to 8
  },
  noDataText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    textAlign: 'center',
    paddingVertical: theme.Spacing.sm, // Reduced from 20 to 8
  },
  
  // Button styles
  actionButton: {
    ...createButtonStyle('outline', 'base'),
    ...spacing.mt('xs'), // Reduced margin
  },
  actionButtonText: {
    color: theme.Colors.primary,
    textAlign: 'center',
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  
  // Error styles
  errorCard: {
    backgroundColor: theme.Colors.cardBackground,
    borderRadius: theme.BorderRadius.base,
    padding: theme.Spacing.sm, // Reduced padding
    marginBottom: theme.Spacing.sm, // Reduced margin
    borderLeftWidth: 4,
    borderLeftColor: theme.Colors.error,
  },
  errorText: {
    color: theme.Colors.error,
    fontSize: theme.Typography.fontSize.sm,
    ...spacing.mb('xs'), // Reduced margin
  },
  retryButton: {
    borderColor: theme.Colors.error,
    borderWidth: 1,
    paddingVertical: theme.Spacing.xs,
    paddingHorizontal: theme.Spacing.sm,
    borderRadius: theme.BorderRadius.sm,
    alignSelf: 'flex-start',
  },
  retryButtonText: {
    color: theme.Colors.error,
    fontSize: theme.Typography.fontSize.sm,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  
  // Empty state styles with reduced padding
  emptyRoster: {
    paddingVertical: theme.Spacing.sm, // Reduced from 20 to 8
    paddingHorizontal: theme.Spacing.sm, // Reduced from 16 to 8
    alignItems: 'center',
  },
  emptyRosterText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
    textAlign: 'center',
    lineHeight: theme.Typography.lineHeight.normal * theme.Typography.fontSize.sm,
  },
});
