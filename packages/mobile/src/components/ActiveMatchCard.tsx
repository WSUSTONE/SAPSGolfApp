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
  const { player } = useAuth();
  const [loading, setLoading] = useState(true);
  const [activeMatches, setActiveMatches] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchActiveMatches = async () => {
      if (!player?.id) {
        setLoading(false);
        return;
      }

      try {
        // Find active matches for this player that were scheduled today or are in progress
        const today = new Date().toISOString().split('T')[0];
        
        try {
          // First try with the standard query
          const { data, error } = await supabaseClient
            .from('player_matches')
            .select(`
              id,
              match_id,
              match:match_id (
                id, 
                date, 
                status,
                course
              )
            `)
            .eq('player_id', player.id)
            .in('match.status', ['scheduled', 'in_progress'])
            .gte('match.date', today);

          if (error) throw error;
          
          setActiveMatches(data || []);
        } catch (innerErr) {
          console.log('Standard matches query failed, trying simpler query...', innerErr);
          
          // Fallback to a simpler query with just match_id
          const { data: simpleData, error: simpleError } = await supabaseClient
            .from('player_matches')
            .select('match_id')
            .eq('player_id', player.id);
            
          if (simpleError) throw simpleError;
          
          // If we got match IDs, fetch each match individually
          if (simpleData && simpleData.length > 0) {
            const matchIds = simpleData.map(pm => pm.match_id);
            
            const { data: matchData, error: matchError } = await supabaseClient
              .from('matches')
              .select('id, date, status, course')
              .in('id', matchIds)
              .in('status', ['scheduled', 'in_progress'])
              .gte('date', today);
              
            if (matchError) throw matchError;
            
            // Format the data to match the expected structure
            const formattedData = matchData?.map(match => ({
              id: `${player.id}_${match.id}`,
              match_id: match.id,
              match: match
            })) || [];
            
            setActiveMatches(formattedData);
          } else {
            setActiveMatches([]);
          }
        }
      } catch (err) {
        console.error('Error fetching active matches:', err);
        setError('Failed to load active matches');
      } finally {
        setLoading(false);
      }
    };

    fetchActiveMatches();
  }, [player?.id]);

  const navigateToScorecard = (matchId: string) => {
    navigation.navigate('Scorecard', { 
      matchId,
      playerId: player?.id 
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
