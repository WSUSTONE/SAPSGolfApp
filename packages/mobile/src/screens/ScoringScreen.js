import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { VerticalHoleView } from '../components/golf/VerticalHoleView';
import { HorizontalScorecardView } from '../components/golf/HorizontalScorecardView';

const ScoringScreen = ({ match, onClose }) => {
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  const [scores, setScores] = useState([]);
  const [holes, setHoles] = useState([]);
  const [players, setPlayers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [screenData, setScreenData] = useState(Dimensions.get('window'));

  // Orientation detection
  useEffect(() => {
    const onChange = (result) => {
      setScreenData(result.screen);
      setIsLandscape(result.screen.width > result.screen.height);
    };

    const subscription = Dimensions.addEventListener('change', onChange);
    
    // Set initial orientation
    const screen = Dimensions.get('window');
    setIsLandscape(screen.width > screen.height);

    return () => subscription?.remove();
  }, []);

  // Load match data
  useEffect(() => {
    loadMatchData();
  }, [match]);

  const loadMatchData = async () => {
    try {
      setIsLoading(true);
      
      // Mock data - replace with real API calls
      const mockHoles = [
        { number: 1, par: 4, strokeIndex: 10, distance: 350 },
        { number: 2, par: 3, strokeIndex: 18, distance: 150 },
        { number: 3, par: 5, strokeIndex: 2, distance: 480 },
        { number: 4, par: 4, strokeIndex: 12, distance: 380 },
        { number: 5, par: 3, strokeIndex: 16, distance: 140 },
        { number: 6, par: 4, strokeIndex: 6, distance: 400 },
        { number: 7, par: 5, strokeIndex: 4, distance: 520 },
        { number: 8, par: 4, strokeIndex: 14, distance: 360 },
        { number: 9, par: 4, strokeIndex: 8, distance: 390 },
      ];

      const mockPlayers = [
        { 
          id: match.player_id, 
          name: match.player_name || 'You', 
          handicap: match.player_handicap || 0 
        },
        { 
          id: match.opponent_id, 
          name: match.opponent_name || 'Opponent', 
          handicap: match.opponent_handicap || 0 
        }
      ];

      setHoles(mockHoles);
      setPlayers(mockPlayers);
      
      // Initialize empty scores
      const initialScores = [];
      mockHoles.forEach(hole => {
        mockPlayers.forEach(player => {
          initialScores.push({
            holeNumber: hole.number,
            playerId: player.id,
            strokes: 0
          });
        });
      });
      setScores(initialScores);
      
    } catch (error) {
      console.error('Error loading match data:', error);
      Alert.alert('Error', 'Failed to load match data');
    } finally {
      setIsLoading(false);
    }
  };

  const handleScoreChange = async (holeNumber, playerId, strokes) => {
    try {
      // Update local state immediately for responsive UI
      setScores(prevScores => {
        const newScores = [...prevScores];
        const scoreIndex = newScores.findIndex(
          s => s.holeNumber === holeNumber && s.playerId === playerId
        );
        
        if (scoreIndex >= 0) {
          newScores[scoreIndex] = { holeNumber, playerId, strokes };
        } else {
          newScores.push({ holeNumber, playerId, strokes });
        }
        
        return newScores;
      });

      // Save to database
      const { serviceFactory } = await import('../config/supabase');
      const supabase = serviceFactory.supabase;
      
      // Find opponent ID for this player
      const currentPlayer = players.find(p => p.id === playerId);
      const opponent = players.find(p => p.id !== playerId);
      
      if (!currentPlayer || !opponent) {
        console.warn('Could not find player or opponent for score saving');
        return;
      }

      // Use the set_player_score RPC function
      const { data, error } = await supabase.rpc('set_player_score', {
        p_match_id: match.match_id || match.id,
        p_player_id: playerId,
        p_opponent_id: opponent.id,
        p_course_id: match.course_id,
        p_tee_id: match.tee_id,
        p_hole_number: holeNumber,
        p_score: strokes,
        p_round_type: 'nine_hole',
        p_nine_played: 'front'
      });

      if (error) {
        console.error('Error saving score to database:', error);
        // Could show a toast or indicator that the score wasn't saved
      } else {
        console.log('Score saved successfully:', data);
      }
      
    } catch (error) {
      console.error('Error in handleScoreChange:', error);
    }
  };

  const handleNextHole = () => {
    if (currentHoleIndex < holes.length - 1) {
      setCurrentHoleIndex(currentHoleIndex + 1);
    }
  };

  const handlePreviousHole = () => {
    if (currentHoleIndex > 0) {
      setCurrentHoleIndex(currentHoleIndex - 1);
    }
  };

  const handleSaveAndExit = async () => {
    try {
      setIsSaving(true);
      
      // TODO: Save scores to database
      console.log('Saving scores:', scores);
      
      Alert.alert(
        'Scores Saved',
        'Your scores have been saved successfully.',
        [
          {
            text: 'OK',
            onPress: onClose
          }
        ]
      );
      
    } catch (error) {
      console.error('Error saving scores:', error);
      Alert.alert('Error', 'Failed to save scores. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinishRound = () => {
    Alert.alert(
      'Finish Round',
      'Are you sure you want to finish this round? All scores will be saved and the match will be marked as completed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finish',
          onPress: async () => {
            await handleSaveAndExit();
            // TODO: Update match status to 'completed'
          }
        }
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={styles.loadingText}>Loading match data...</Text>
      </View>
    );
  }

  const currentHole = holes[currentHoleIndex];
  const isLastHole = currentHoleIndex === holes.length - 1;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>✕ Close</Text>
        </TouchableOpacity>
        <Text style={styles.matchTitle}>
          {match.match_name || `${match.player_name} vs ${match.opponent_name}`}
        </Text>
        <TouchableOpacity onPress={handleSaveAndExit} style={styles.saveButton} disabled={isSaving}>
          <Text style={styles.saveButtonText}>
            {isSaving ? 'Saving...' : '💾 Save'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Conditional scoring view based on orientation */}
      {isLandscape ? (
        <HorizontalScorecardView
          holes={holes}
          players={players}
          scores={scores}
          onScoreChange={handleScoreChange}
          match={match}
        />
      ) : (
        <VerticalHoleView
          currentHole={currentHole}
          players={players}
          scores={scores}
          onScoreChange={handleScoreChange}
          onNextHole={handleNextHole}
          onPreviousHole={handlePreviousHole}
        />
      )}

      {/* Bottom Actions */}
      <View style={styles.bottomActions}>
        {isLastHole && (
          <TouchableOpacity 
            style={styles.finishButton}
            onPress={handleFinishRound}
          >
            <Text style={styles.finishButtonText}>🏁 Finish Round</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingTop: 50, // Account for status bar
  },
  closeButton: {
    padding: 8,
  },
  closeButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  matchTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginHorizontal: 16,
  },
  saveButton: {
    padding: 8,
  },
  saveButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  bottomActions: {
    padding: 16,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  finishButton: {
    backgroundColor: '#34C759',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
  },
  finishButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
});

export default ScoringScreen;
