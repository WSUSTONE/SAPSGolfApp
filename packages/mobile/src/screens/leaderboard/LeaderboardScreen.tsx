import React, { useEffect, useState } from 'react';
import { View, StyleSheet, RefreshControl, ScrollView } from 'react-native';
import { ActivityIndicator, Card, Text, DataTable, useTheme, Searchbar } from 'react-native-paper';
import { supabase } from '../../services/supabase';

interface LeaderboardEntry {
  id: string;
  rank: number;
  name: string;
  team_name: string;
  index: number;
  total_points: number;
  matches_played: number;
}

export default function LeaderboardScreen() {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const theme = useTheme();

  const loadLeaderboard = async () => {
    try {
      setLoading(true);
      
      const { data, error } = await supabase
        .from('player_leaderboard')
        .select(`
          player:player_id(id, name, index),
          team:team_id(name),
          rank,
          total_points,
          matches_played
        `)
        .order('rank', { ascending: true })
        .limit(50);

      if (error) throw error;

      const formattedData = data?.map(item => ({
        id: item.player.id,
        rank: item.rank,
        name: item.player.name,
        team_name: item.team?.name || 'No Team',
        index: item.player.index,
        total_points: item.total_points,
        matches_played: item.matches_played
      })) || [];

      setLeaderboard(formattedData);
    } catch (error) {
      console.error('Error loading leaderboard:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadLeaderboard();
  };

  useEffect(() => {
    loadLeaderboard();
  }, []);

  const filteredLeaderboard = leaderboard.filter(
    player => player.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
              player.team_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating={true} size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search players or teams"
        onChangeText={setSearchQuery}
        value={searchQuery}
        style={styles.searchBar}
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
      >
        <Card style={styles.card}>
          <Card.Content>
            <DataTable>
              <DataTable.Header>
                <DataTable.Title>#</DataTable.Title>
                <DataTable.Title>Player</DataTable.Title>
                <DataTable.Title>Team</DataTable.Title>
                <DataTable.Title numeric>Index</DataTable.Title>
                <DataTable.Title numeric>Pts</DataTable.Title>
              </DataTable.Header>

              {filteredLeaderboard.map((player) => (
                <DataTable.Row key={player.id}>
                  <DataTable.Cell>{player.rank}</DataTable.Cell>
                  <DataTable.Cell>{player.name}</DataTable.Cell>
                  <DataTable.Cell>{player.team_name}</DataTable.Cell>
                  <DataTable.Cell numeric>{player.index.toFixed(1)}</DataTable.Cell>
                  <DataTable.Cell numeric>{player.total_points}</DataTable.Cell>
                </DataTable.Row>
              ))}

              {filteredLeaderboard.length === 0 && (
                <DataTable.Row>
                  <DataTable.Cell>No players found</DataTable.Cell>
                </DataTable.Row>
              )}
            </DataTable>
          </Card.Content>
        </Card>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 8,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    margin: 4,
  },
  searchBar: {
    margin: 8,
  },
});
