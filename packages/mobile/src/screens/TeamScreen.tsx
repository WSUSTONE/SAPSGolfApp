import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ServiceFactory } from '@saps-golf/shared';
import { supabase } from '../services/supabase';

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
      const serviceFactory = ServiceFactory.create(supabase);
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
          const { data: teamPlayersData, error: teamPlayersError } = await supabase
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
    fontSize: 22,
    fontWeight: 'bold',
    color: '#356935',
    marginBottom: 4,
  },
  teamDivision: {
    fontSize: 16,
    color: '#666',
    marginBottom: 4,
  },
  teamPosition: {
    fontSize: 16,
    color: '#356935',
    fontWeight: '600',
    marginBottom: 4,
  },
  teamCaptain: {
    fontSize: 16,
    color: '#666',
    fontStyle: 'italic',
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  memberHandicap: {
    fontSize: 14,
    color: '#666',
    marginBottom: 2,
  },
  memberPosition: {
    fontSize: 12,
    color: '#888',
  },
  youBadge: {
    backgroundColor: '#356935',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  youBadgeText: {
    color: 'white',
    fontSize: 12,
    fontWeight: 'bold',
  },
  comingSoonText: {
    fontSize: 14,
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    paddingVertical: 20,
  },
  noDataText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    paddingVertical: 20,
  },
  actionButton: {
    borderColor: '#356935',
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 8,
    marginTop: 8,
  },
  actionButtonText: {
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
  emptyRoster: {
    paddingVertical: 20,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  emptyRosterText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
  },
});
