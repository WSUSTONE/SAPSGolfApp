import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, useTheme } from 'react-native-paper';
import { DashboardService } from '@saps-golf/shared';
import { supabaseClient } from '../../services/supabaseClient';
import { useAuth } from '../../hooks/useAuth';

export default function LeaderboardScreen() {
  const theme = useTheme();
  const { player } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const dashboardService = new DashboardService(supabaseClient);

  const loadLeaderboard = async () => {
    try {
      setLoading(true);
      if (player?.id) {
        const stats = await dashboardService.getPlayerLeaderboardStats(player.id);
        setStats(stats);
      }
    } catch (error) {
      console.error('Error loading leaderboard stats:', error);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player]);

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}> 
        <ActivityIndicator animating size="large" />
      </View>
    );
  }

  if (!stats) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}> 
        <Text>No leaderboard stats available.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
      <Card style={{ margin: 16 }}>
        <Card.Title title="Your Leaderboard Stats" />
        <Card.Content>
          <View style={{ marginBottom: 8 }}>
            <Text>Rank: {stats.rank}</Text>
            <Text>Points: {stats.points}</Text>
            <Text>Total Players: {stats.total_players}</Text>
            <Text>Team: {stats.team_name || 'No Team'}</Text>
            <Text>Team Position: {stats.position_in_team ?? 'N/A'}</Text>
            <Text>Handicap: {stats.handicap ?? 'N/A'}</Text>
          </View>
        </Card.Content>
      </Card>
    </ScrollView>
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
