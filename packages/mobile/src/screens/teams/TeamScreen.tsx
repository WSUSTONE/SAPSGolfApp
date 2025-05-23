import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, Divider, useTheme, DataTable, Avatar, Chip } from 'react-native-paper';
import { useRoute, useNavigation } from '@react-navigation/native';
import { supabase } from '../../services/supabase';
import { useNetworkStatus } from '../../services/networkService';

interface TeamPlayer {
  id: string;
  name: string;
  index: number;
  total_points: number;
  matches_played: number;
  recent_scores: number[];
}

interface TeamData {
  id: string;
  name: string;
  captain_id: string;
  captain_name: string;
  players: TeamPlayer[];
  total_points: number;
  matches_played: number;
  rank: number;
}

export default function TeamScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const theme = useTheme();
  const { isOnline } = useNetworkStatus();
  const { teamId } = route.params as { teamId: string };
  
  const [team, setTeam] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTeamData = async () => {
    try {
      setLoading(true);
      
      // Fetch team details
      const { data: teamData, error: teamError } = await supabase
        .from('teams')
        .select(`
          id,
          name,
          captain_id,
          captains:captain_id(name),
          team_stats:team_statistics(
            total_points,
            matches_played,
            rank
          )
        `)
        .eq('id', teamId)
        .single();
      
      if (teamError) throw teamError;
      
      // Fetch team players
      const { data: playersData, error: playersError } = await supabase
        .from('team_players')
        .select(`
          player:player_id(
            id,
            name,
            index,
            player_stats:player_statistics(
              total_points,
              matches_played
            ),
            recent_scores:player_recent_scores(
              score
            )
          )
        `)
        .eq('team_id', teamId);
      
      if (playersError) throw playersError;
      
      // Format team data
      if (teamData && playersData) {
        const formattedPlayers = playersData
          .map(p => p.player)
          .filter(Boolean)
          .map(player => ({
            id: player.id,
            name: player.name,
            index: player.index || 0,
            total_points: player.player_stats?.total_points || 0,
            matches_played: player.player_stats?.matches_played || 0,
            recent_scores: (player.recent_scores || []).map(s => s.score)
          }))
          .sort((a, b) => b.total_points - a.total_points);
        
        const formattedTeam: TeamData = {
          id: teamData.id,
          name: teamData.name,
          captain_id: teamData.captain_id,
          captain_name: teamData.captains?.name || 'Unknown',
          players: formattedPlayers,
          total_points: teamData.team_stats?.total_points || 0,
          matches_played: teamData.team_stats?.matches_played || 0,
          rank: teamData.team_stats?.rank || 0
        };
        
        setTeam(formattedTeam);
      }
    } catch (error) {
      console.error('Error loading team data:', error);
      setError('Failed to load team data. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadTeamData();
  };

  useEffect(() => {
    loadTeamData();
  }, [teamId]);

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating={true} size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centered}>
        <Text>{error}</Text>
      </View>
    );
  }

  if (!team) {
    return (
      <View style={styles.centered}>
        <Text>Team not found</Text>
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[theme.colors.primary]}
        />
      }
    >
      {!isOnline && (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineText}>You are offline. Some data may not be up to date.</Text>
        </View>
      )}
      
      <Card style={styles.teamCard}>
        <Card.Content>
          <View style={styles.teamHeader}>
            <Avatar.Text 
              size={60} 
              label={team.name.substring(0, 2)} 
              backgroundColor={theme.colors.primary}
            />
            <View style={styles.teamInfo}>
              <Text variant="headlineSmall">{team.name}</Text>
              <Text variant="bodyMedium">Captain: {team.captain_name}</Text>
              <View style={styles.statsRow}>
                <Chip icon="trophy" style={styles.statChip}>Rank: {team.rank}</Chip>
                <Chip icon="golf" style={styles.statChip}>Points: {team.total_points}</Chip>
                <Chip icon="calendar" style={styles.statChip}>Matches: {team.matches_played}</Chip>
              </View>
            </View>
          </View>
        </Card.Content>
      </Card>
      
      <Card style={styles.playersCard}>
        <Card.Title title="Team Members" />
        <Card.Content>
          <DataTable>
            <DataTable.Header>
              <DataTable.Title>Player</DataTable.Title>
              <DataTable.Title numeric>Index</DataTable.Title>
              <DataTable.Title numeric>Points</DataTable.Title>
              <DataTable.Title numeric>Matches</DataTable.Title>
            </DataTable.Header>
            
            {team.players.map(player => (
              <DataTable.Row 
                key={player.id}
                onPress={() => navigation.navigate('PlayerProfile', { playerId: player.id })}
              >
                <DataTable.Cell>{player.name}</DataTable.Cell>
                <DataTable.Cell numeric>{player.index.toFixed(1)}</DataTable.Cell>
                <DataTable.Cell numeric>{player.total_points}</DataTable.Cell>
                <DataTable.Cell numeric>{player.matches_played}</DataTable.Cell>
              </DataTable.Row>
            ))}
            
            {team.players.length === 0 && (
              <DataTable.Row>
                <DataTable.Cell>No players found</DataTable.Cell>
              </DataTable.Row>
            )}
          </DataTable>
        </Card.Content>
      </Card>
      
      <Card style={styles.upcomingCard}>
        <Card.Title title="Recent Activity" />
        <Card.Content>
          {team.players.length > 0 ? (
            team.players.slice(0, 3).map(player => (
              <View key={player.id} style={styles.activityItem}>
                <Text variant="bodyMedium">{player.name}</Text>
                <View style={styles.scoreContainer}>
                  {player.recent_scores.slice(0, 5).map((score, index) => (
                    <View 
                      key={index} 
                      style={[
                        styles.scoreCircle,
                        { backgroundColor: score <= 4 ? '#4caf50' : score <= 6 ? '#ff9800' : '#f44336' }
                      ]}
                    >
                      <Text style={styles.scoreText}>{score}</Text>
                    </View>
                  ))}
                  {player.recent_scores.length === 0 && (
                    <Text variant="bodySmall">No recent scores</Text>
                  )}
                </View>
                <Divider style={styles.divider} />
              </View>
            ))
          ) : (
            <Text>No recent activity</Text>
          )}
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  offlineBanner: {
    backgroundColor: '#ff9800',
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineText: {
    color: 'white',
    fontWeight: 'bold',
  },
  teamCard: {
    margin: 8,
    elevation: 2,
  },
  teamHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  teamInfo: {
    marginLeft: 16,
    flex: 1,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 8,
  },
  statChip: {
    marginRight: 8,
    marginBottom: 8,
  },
  playersCard: {
    margin: 8,
    elevation: 2,
  },
  upcomingCard: {
    margin: 8,
    marginBottom: 16,
    elevation: 2,
  },
  activityItem: {
    marginVertical: 8,
  },
  scoreContainer: {
    flexDirection: 'row',
    marginTop: 4,
    alignItems: 'center',
  },
  scoreCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
  },
  scoreText: {
    color: 'white',
    fontWeight: 'bold',
    fontSize: 12,
  },
  divider: {
    marginTop: 8,
  },
});
