import React, { useEffect, useState } from 'react';
import { View, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, Button, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../../hooks/useAuth';
import MatchServices, { MobileMatchCard } from '../../services/matchServices';

export default function MatchListScreen() {
  const { player } = useAuth();
  const [matches, setMatches] = useState<MobileMatchCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const theme = useTheme();
  const navigation = useNavigation();
  const matchServices = new MatchServices(require('../../services/supabaseClient').supabaseClient);

  const loadMatches = async () => {
    try {
      if (!player?.id) throw new Error('Player not loaded');
      setLoading(true);
      // Fetch both upcoming and completed matches
      const [upcoming, completed] = await Promise.all([
        matchServices.getUpcomingMatchesForPlayerTeams(player.id),
        matchServices.getCompletedMatchesForPlayer(player.id)
      ]);
      // Combine, sort: upcoming (by date asc), then completed (by date desc)
      const allMatches = [
        ...upcoming.sort((a, b) => new Date(a.match_date).getTime() - new Date(b.match_date).getTime()),
        ...completed.sort((a, b) => new Date(b.match_date).getTime() - new Date(a.match_date).getTime())
      ];
      setMatches(allMatches);
    } catch (error) {
      console.error('Error loading matches:', error);
      setMatches([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadMatches();
  };

  useEffect(() => {
    loadMatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player?.id]);

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating={true} size="large" />
      </View>
    );
  }

  const renderMatchCard = ({ item }: { item: MobileMatchCard }) => (
    <Card 
      style={styles.matchCard}
      onPress={() => navigation.navigate('MatchDetail', { matchId: item.id })}
    >
      <Card.Content>
        <View style={styles.matchHeader}>
          <Text variant="titleMedium" style={styles.teamName}>
            {item.home_team?.name || 'Home Team'}
          </Text>
          <Text variant="titleMedium" style={styles.vsText}>vs</Text>
          <Text variant="titleMedium" style={styles.teamName}>
            {item.away_team?.name || 'Away Team'}
          </Text>
        </View>
        
        <View style={styles.matchDetails}>
          <Text variant="bodyMedium">
            {new Date(item.match_date).toLocaleDateString()} • {item.tee_time || 'TBD'}
          </Text>
          <Text variant="bodyMedium">
            {item.course?.name || 'Course TBD'}
          </Text>
        </View>
        
        <Button 
          mode="contained" 
          onPress={() => navigation.navigate('MatchDetail', { matchId: item.id })}
          style={styles.viewButton}
        >
          View Match
        </Button>
      </Card.Content>
    </Card>
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={matches}
        renderItem={renderMatchCard}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
        ListEmptyComponent={
          <View style={styles.centered}>
            <Text>No matches found</Text>
          </View>
        }
      />
    </View>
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
  listContent: {
    paddingBottom: 16,
  },
  matchCard: {
    marginBottom: 16,
    elevation: 2,
  },
  matchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    flexWrap: 'wrap',
  },
  teamName: {
    fontWeight: 'bold',
    flex: 1,
  },
  vsText: {
    marginHorizontal: 8,
    color: '#666',
  },
  matchDetails: {
    marginVertical: 8,
  },
  viewButton: {
    marginTop: 12,
  },
});
