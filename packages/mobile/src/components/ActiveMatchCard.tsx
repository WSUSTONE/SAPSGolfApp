import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { supabaseClient } from '../services/supabaseClient';
import { useAuth } from '../hooks/useAuth';
import { Card, Text, Button, ActivityIndicator } from 'react-native-paper';

/**
 * ActiveMatchCard - Component that checks for active matches the player needs to score
 * and provides direct navigation options to those matches
 */
const ActiveMatchCard = () => {
  const navigation = useNavigation();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeMatches, setActiveMatches] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchActiveMatches = async () => {
      if (!profile?.player_id) {
        setLoading(false);
        return;
      }

      try {
        // Find active matches for this player that were scheduled today or are in progress
        const today = new Date().toISOString().split('T')[0];
        
        const { data, error } = await supabaseClient
          .from('player_matches')
          .select(`
            id,
            match_id,
            match:match_id (
              id, 
              date, 
              status,
              course:course_id (
                id,
                name
              )
            )
          `)
          .eq('player_id', profile.player_id)
          .in('match.status', ['scheduled', 'in_progress'])
          .gte('match.date', today)
          .order('match.date', { ascending: true });

        if (error) throw error;
        
        setActiveMatches(data || []);
      } catch (err) {
        console.error('Error fetching active matches:', err);
        setError('Failed to load active matches');
      } finally {
        setLoading(false);
      }
    };

    fetchActiveMatches();
  }, [profile?.player_id]);

  const navigateToScorecard = (matchId: string) => {
    navigation.navigate('Scorecard', { 
      matchId,
      playerId: profile?.player_id 
    });
  };

  if (loading) {
    return (
      <Card style={styles.container}>
        <Card.Content style={styles.contentCenter}>
          <ActivityIndicator size="small" />
          <Text style={styles.text}>Checking for active matches...</Text>
        </Card.Content>
      </Card>
    );
  }

  if (error) {
    return null; // Don't show anything if there's an error
  }

  if (activeMatches.length === 0) {
    return null; // Don't show the card if there are no active matches
  }

  return (
    <Card style={styles.container}>
      <Card.Content>
        <Text style={styles.title}>Today's Matches</Text>
        <Text style={styles.subtitle}>Ready for scoring:</Text>
      </Card.Content>
      <Card.Actions style={styles.buttonContainer}>
        {activeMatches.map((match) => (
          <Button 
            key={match.match_id} 
            mode="contained"
            style={styles.matchButton}
            icon="golf"
            onPress={() => navigateToScorecard(match.match_id)}
          >
            {match.match?.course?.name || 'Match'}
          </Button>
        ))}
      </Card.Actions>
    </Card>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  contentCenter: {
    alignItems: 'center',
    padding: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  subtitle: {
    fontSize: 14,
    marginTop: 8,
    opacity: 0.7,
  },
  text: {
    fontSize: 14,
    marginTop: 8,
  },
  buttonContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    padding: 8,
  },
  matchButton: {
    margin: 4,
  }
});

export default ActiveMatchCard;
