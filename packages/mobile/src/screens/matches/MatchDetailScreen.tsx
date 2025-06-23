import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl } from 'react-native';
import { ActivityIndicator, Card, Text, Button, Divider, useTheme } from 'react-native-paper';
import { useNavigation, useRoute } from '@react-navigation/native';
import MatchServices, { MobileMatchCard } from '../../services/matchMobileServices';
import { useAuth } from '../../hooks/useAuth';
import { NinePlayed } from '../../types/enums';

// MatchDetails type for fetched match with player matchups
interface PlayerMatchDetails {
  id: string;
  player_id: string;
  team_id: string;
  position?: number;
  nine_played: NinePlayed;
  player?: { id: string; name: string };
}

interface MatchDetails {
  id: string;
  home_team: { id: string; name: string };
  away_team: { id: string; name: string };
  date: string;
  tee_time: string;
  course: { id: string; name: string };
  status: string;
  home_team_score?: number;
  away_team_score?: number;
  player_matches: PlayerMatchDetails[];
}

export default function MatchDetailScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const theme = useTheme();
  const { player } = useAuth();
  const { matchId } = route.params as { matchId: string };
  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const matchServices = new MatchServices(require('../../services/supabaseClient').supabaseClient);

  // Fetch match details from shared service
  // TODO: refactor to use services
  const loadMatchDetails = async () => {
    try {
      setLoading(true);
      // Query the matches table for this match, including player_matches and teams
      // 1. Get match core details
      const { data: matchData, error } = await matchServices.supabase
        .from('matches')
        .select(`id, date, tee_time, course, status, home_team:home_team_id(id, name), away_team:away_team_id(id, name), home_team_score, away_team_score`)
        .eq('id', matchId)
        .single();
      if (error || !matchData) throw error || new Error('Match not found');

      // 2. If completed, join player_matches for this match
      let player_matches: PlayerMatchDetails[] = [];
      if (matchData.status === 'completed') {
        const { data: pmData, error: pmError } = await matchServices.supabase
          .from('player_matches')
          .select('id, player_id, position, nine_played, player:player_id(id, name)')
          .eq('match_id', matchData.id);
        if (!pmError && pmData) {
          player_matches = pmData.map((pm: any) => ({
            ...pm,
            player: Array.isArray(pm.player) ? pm.player[0] : pm.player
          }));
        }
      } else {
        // If not completed, show roster from team_players
        // Home team roster
        let homeRoster: PlayerMatchDetails[] = [];
        let awayRoster: PlayerMatchDetails[] = [];
        const homeTeamObj = getTeamObj(matchData.home_team);
        const awayTeamObj = getTeamObj(matchData.away_team);
        if (homeTeamObj && homeTeamObj.id) {
          const { data: homePlayers } = await matchServices.supabase
            .from('team_players')
            .select('player_id, position, player:player_id(id, name)')
            .eq('team_id', homeTeamObj.id);
          homeRoster = (homePlayers || []).map((pm: any) => ({
            ...pm,
            nine_played: NinePlayed.Front
          }));
        }
        if (awayTeamObj && awayTeamObj.id) {
          const { data: awayPlayers } = await matchServices.supabase
            .from('team_players')
            .select('player_id, position, player:player_id(id, name)')
            .eq('team_id', awayTeamObj.id);
          awayRoster = (awayPlayers || []).map((pm: any) => ({
            ...pm,
            nine_played: NinePlayed.Back
          }));
        }
        player_matches = [...homeRoster, ...awayRoster];
      }

      setMatch({
        id: matchData.id,
        home_team: Array.isArray(matchData.home_team) ? matchData.home_team[0] : matchData.home_team,
        away_team: Array.isArray(matchData.away_team) ? matchData.away_team[0] : matchData.away_team,
        date: matchData.date,
        tee_time: matchData.tee_time || '',
        course: { id: '', name: matchData.course || 'Course TBD' },
        status: matchData.status || 'Scheduled',
        home_team_score: matchData.home_team_score,
        away_team_score: matchData.away_team_score,
        player_matches,
      });
    } catch (error) {
      console.error('Error loading match details:', error);
      setMatch(null);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // Helper to coerce team object
  function getTeamObj(team: any) {
    return Array.isArray(team) ? team[0] : team;
  }
  const homeTeamObj = getTeamObj(match.home_team);
  const awayTeamObj = getTeamObj(match.away_team);

  // Group players by team using robust null-safe logic
  const homeTeamPlayers = (match.player_matches || []).filter(
    (pm) => pm.team_id && homeTeamObj && pm.team_id === homeTeamObj.id
  ).sort((a, b) => (a.position || 0) - (b.position || 0));

  const awayTeamPlayers = (match.player_matches || []).filter(
    (pm) => pm.team_id && awayTeamObj && pm.team_id === awayTeamObj.id
  ).sort((a, b) => (a.position || 0) - (b.position || 0));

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
              {new Date(match.date).toLocaleDateString()} • {match.tee_time || 'TBD'}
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
                title={player.player?.name || `Player ${player.player_id.slice(0, 6)}`}
              ></Button>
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
                title={player.player?.name || `Player ${player.player_id.slice(0, 6)}`}
              ></Button>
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
