import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, Divider, Avatar, useTheme, DataTable } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../../services/supabase';

interface PlayerStats {
  id: string;
  name: string;
  index: number;
  team_name?: string;
  rank?: number;
  total_points: number;
  matches_played: number;
  avg_gross_score: number;
  avg_net_score: number;
}

interface MatchHistory {
  id: string;
  date: string;
  course: string;
  opponent: string;
  gross_score: number;
  net_score: number;
  points: number;
}

export default function PlayerProfileScreen() {
  const theme = useTheme();
  const navigation = useNavigation();
  const [playerStats, setPlayerStats] = useState<PlayerStats | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // In a real implementation, we would get the current user's ID from authentication
  const playerId = 'current-user-id'; // Placeholder

  const loadPlayerData = async () => {
    try {
      setLoading(true);
      
      // Fetch player statistics
      const { data: statsData, error: statsError } = await supabase
        .from('player_statistics_base')
        .select(`
          id,
          player:player_id(
            id,
            name,
            index
          ),
          team:team_id(
            id,
            name
          ),
          rank,
          total_points,
          matches_played,
          avg_gross_score,
          avg_net_score
        `)
        .eq('player_id', playerId)
        .single();
      
      if (statsError) {
        console.error('Error fetching player stats:', statsError);
      } else if (statsData) {
        setPlayerStats({
          id: statsData.id,
          name: statsData.player?.name || 'Unknown Player',
          index: statsData.player?.index || 0,
          team_name: statsData.team?.name,
          rank: statsData.rank,
          total_points: statsData.total_points || 0,
          matches_played: statsData.matches_played || 0,
          avg_gross_score: statsData.avg_gross_score || 0,
          avg_net_score: statsData.avg_net_score || 0
        });
      }
      
      // Fetch match history (last 10 matches)
      const { data: historyData, error: historyError } = await supabase
        .from('player_matches')
        .select(`
          id,
          match:match_id(
            id,
            date,
            course
          ),
          opponent_id,
          gross_score,
          net_score,
          points
        `)
        .eq('player_id', playerId)
        .order('match.date', { ascending: false })
        .limit(10);
      
      if (historyError) {
        console.error('Error fetching match history:', historyError);
      } else if (historyData) {
        // Get opponent names in a separate query if needed
        const history = historyData.map(item => ({
          id: item.id,
          date: item.match?.date || '',
          course: item.match?.course || 'Unknown Course',
          opponent: 'Opponent', // We would need to join with players table to get this
          gross_score: item.gross_score || 0,
          net_score: item.net_score || 0,
          points: item.points || 0
        }));
        
        setMatchHistory(history);
      }
    } catch (error) {
      console.error('Error loading player data:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadPlayerData();
  };

  useEffect(() => {
    loadPlayerData();
  }, []);

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating={true} size="large" />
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
      <Card style={styles.profileCard}>
        <Card.Content>
          <View style={styles.profileHeader}>
            <Avatar.Text 
              size={80} 
              label={playerStats?.name?.substring(0, 2) || 'U'} 
              backgroundColor={theme.colors.primary}
            />
            <View style={styles.profileInfo}>
              <Text variant="headlineSmall">{playerStats?.name || 'Player'}</Text>
              <Text variant="bodyLarge">
                {playerStats?.team_name ? `Team: ${playerStats.team_name}` : 'No Team'}
              </Text>
              <Text variant="bodyLarge">
                Index: {playerStats?.index ? playerStats.index.toFixed(1) : 'N/A'}
              </Text>
              {playerStats?.rank && (
                <Text variant="bodyLarge">Rank: {playerStats.rank}</Text>
              )}
            </View>
          </View>
          
          <Divider style={styles.divider} />
          
          <View style={styles.statsContainer}>
            <View style={styles.statItem}>
              <Text variant="headlineMedium">{playerStats?.total_points || 0}</Text>
              <Text variant="bodyMedium">Total Points</Text>
            </View>
            <View style={styles.statItem}>
              <Text variant="headlineMedium">{playerStats?.matches_played || 0}</Text>
              <Text variant="bodyMedium">Matches</Text>
            </View>
            <View style={styles.statItem}>
              <Text variant="headlineMedium">
                {playerStats?.avg_net_score ? playerStats.avg_net_score.toFixed(1) : '0'}
              </Text>
              <Text variant="bodyMedium">Avg. Net</Text>
            </View>
          </View>
        </Card.Content>
      </Card>
      
      <Card style={styles.historyCard}>
        <Card.Title title="Recent Matches" />
        <Card.Content>
          {matchHistory.length > 0 ? (
            <DataTable>
              <DataTable.Header>
                <DataTable.Title>Date</DataTable.Title>
                <DataTable.Title>Course</DataTable.Title>
                <DataTable.Title numeric>Gross</DataTable.Title>
                <DataTable.Title numeric>Net</DataTable.Title>
                <DataTable.Title numeric>Points</DataTable.Title>
              </DataTable.Header>
              
              {matchHistory.map((match) => (
                <DataTable.Row key={match.id}>
                  <DataTable.Cell>{new Date(match.date).toLocaleDateString()}</DataTable.Cell>
                  <DataTable.Cell>{match.course}</DataTable.Cell>
                  <DataTable.Cell numeric>{match.gross_score}</DataTable.Cell>
                  <DataTable.Cell numeric>{match.net_score}</DataTable.Cell>
                  <DataTable.Cell numeric>{match.points}</DataTable.Cell>
                </DataTable.Row>
              ))}
            </DataTable>
          ) : (
            <Text style={styles.noDataText}>No recent matches found</Text>
          )}
        </Card.Content>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileCard: {
    marginBottom: 16,
    elevation: 2,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  profileInfo: {
    marginLeft: 16,
    flex: 1,
  },
  divider: {
    marginVertical: 16,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginVertical: 8,
  },
  statItem: {
    alignItems: 'center',
  },
  historyCard: {
    marginBottom: 16,
    elevation: 2,
  },
  noDataText: {
    textAlign: 'center',
    marginVertical: 16,
    fontStyle: 'italic',
  },
});
