import React, { useEffect, useState } from 'react';
import { View, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, Button, useTheme } from 'react-native-paper';
import { useNavigation } from '@react-navigation/native';
import { getTodaysMatches } from '../../services/api';
import { TeamMatch as BaseTeamMatch } from '@saps-golf/shared';

interface TeamMatchWithCourseDetails extends Omit<BaseTeamMatch, 'course'> {
  course: { id: string; name: string };
}

export default function MatchListScreen() {
  const [matches, setMatches] = useState<TeamMatchWithCourseDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const theme = useTheme();
  const navigation = useNavigation();

  const loadMatches = async () => {
    try {
      const data = await getTodaysMatches();
      // Map course to object if needed
      const mapped = data.map((match: any) => ({
        ...match,
        course: typeof match.course === 'string'
          ? { id: '', name: match.course }
          : match.course,
      }));
      setMatches(mapped);
    } catch (error) {
      console.error('Error loading matches:', error);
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
  }, []);

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating={true} size="large" />
      </View>
    );
  }

  const renderMatchCard = ({ item }: { item: TeamMatchWithCourseDetails }) => (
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
            <Text>No matches scheduled for today</Text>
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
