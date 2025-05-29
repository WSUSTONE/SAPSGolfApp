import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, Button, Divider, useTheme } from 'react-native-paper';
import { useNavigation, useRoute } from '@react-navigation/native';
import { getMatchDetails } from '../../services/api';
import { Match } from '@saps-golf/shared';

// Local type for API response with joined fields
interface MatchDetailsWithTeams extends Omit<Match, 'course'> {
  home_team?: { id: string; name: string; logo_url?: string };
  away_team?: { id: string; name: string; logo_url?: string };
  course?: { id: string; name: string };
  player_matches?: Array<{
    id: string;
    player_id: string;
    team_id: string;
    rank?: number;
    player?: { id: string; name: string };
  }>;
  home_team_score?: number;
  away_team_score?: number;
}

export default function MatchDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const theme = useTheme();
  const { matchId } = route.params as { matchId: string };
  
  // Use the extended type for match details
  const [match, setMatch] = useState<MatchDetailsWithTeams | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadMatchDetails = async () => {
    try {
      const data = await getMatchDetails(matchId);
      setMatch(data);
    } catch (error) {
      console.error('Error loading match details:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadMatchDetails();
  };

  useEffect(() => {
    loadMatchDetails();
  }, [matchId]);

  if (loading && !refreshing) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator animating={true} size="large" />
      </View>
    );
  }

  if (!match) {
    return (
      <View style={styles.centered}>
        <Text>Match not found</Text>
      </View>
    );
  }

  // Group players by team using robust null-safe logic
  const homeTeamPlayers = (match.player_matches || []).filter(
    (pm) => pm.team_id && match.home_team && pm.team_id === match.home_team.id
  ).sort((a, b) => (a.rank || 0) - (b.rank || 0));

  const awayTeamPlayers = (match.player_matches || []).filter(
    (pm) => pm.team_id && match.away_team && pm.team_id === match.away_team.id
  ).sort((a, b) => (a.rank || 0) - (b.rank || 0));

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
      <Card style={styles.matchHeader}>
        <Card.Content>
          <View style={styles.teamsContainer}>
            <View style={styles.teamContainer}>
              <Text variant="titleLarge" style={styles.teamName}>
                {match.home_team?.name || 'Home Team'}
              </Text>
              <Text variant="headlineMedium" style={styles.teamScore}>
                {match.home_team_score || '0'}
              </Text>
            </View>
            
            <Text variant="titleLarge" style={styles.vsText}>VS</Text>
            
            <View style={styles.teamContainer}>
              <Text variant="titleLarge" style={styles.teamName}>
                {match.away_team?.name || 'Away Team'}
              </Text>
              <Text variant="headlineMedium" style={styles.teamScore}>
                {match.away_team_score || '0'}
              </Text>
            </View>
          </View>
          
          <Divider style={styles.divider} />
          
          <View style={styles.matchInfo}>
            <Text variant="bodyMedium">
              {new Date(match.match_date).toLocaleDateString()} • {match.tee_time || 'TBD'}
            </Text>
            <Text variant="bodyMedium">
              {match.course?.name || 'Course TBD'}
            </Text>
            <Text variant="bodyMedium">
              Status: {match.status || 'Scheduled'}
            </Text>
          </View>
        </Card.Content>
      </Card>

      <View style={styles.playersSection}>
        <Text variant="titleMedium" style={styles.sectionTitle}>
          Players
        </Text>
        
        <View style={styles.playersContainer}>
          <View style={styles.teamPlayers}>
            <Text variant="titleSmall" style={styles.teamTitle}>
              {match.home_team?.name || 'Home Team'}
            </Text>
            {homeTeamPlayers.map((player) => (
              <Button
                key={player.id}
                mode="outlined"
                onPress={() => {
                  // Navigate to scorecard for this player
                  navigation.navigate('Scorecard', { 
                    matchId: match.id,
                    playerId: player.player_id 
                  });
                }}
                style={styles.playerButton}
              >
                {player.player?.name || `Player ${player.player_id.slice(0, 6)}`}
              </Button>
            ))}
          </View>
          
          <View style={styles.teamPlayers}>
            <Text variant="titleSmall" style={styles.teamTitle}>
              {match.away_team?.name || 'Away Team'}
            </Text>
            {awayTeamPlayers.map((player) => (
              <Button
                key={player.id}
                mode="outlined"
                onPress={() => {
                  // Navigate to scorecard for this player
                  navigation.navigate('Scorecard', { 
                    matchId: match.id,
                    playerId: player.player_id 
                  });
                }}
                style={styles.playerButton}
              >
                {player.player?.name || `Player ${player.player_id.slice(0, 6)}`}
              </Button>
            ))}
          </View>
        </View>
      </View>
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
  matchHeader: {
    marginBottom: 16,
    elevation: 2,
  },
  teamsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  teamContainer: {
    alignItems: 'center',
    flex: 1,
  },
  teamName: {
    textAlign: 'center',
    marginBottom: 4,
  },
  teamScore: {
    fontWeight: 'bold',
    textAlign: 'center',
  },
  vsText: {
    marginHorizontal: 16,
    fontWeight: 'bold',
  },
  divider: {
    marginVertical: 16,
  },
  matchInfo: {
    alignItems: 'center',
  },
  playersSection: {
    marginTop: 8,
  },
  sectionTitle: {
    marginBottom: 16,
    fontWeight: 'bold',
  },
  playersContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  teamPlayers: {
    flex: 1,
    paddingHorizontal: 8,
  },
  teamTitle: {
    textAlign: 'center',
    marginBottom: 12,
  },
  playerButton: {
    marginBottom: 8,
    width: '100%',
  },
});
