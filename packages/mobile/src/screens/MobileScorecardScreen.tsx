import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Dimensions,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { supabase } from '../services/supabase';
import { ServiceFactory } from '@saps-golf/shared';
import { useAuth } from '../hooks/useAuth';
import {
  PlayerMatchExtended,
  PlayerScores,
  HoleNumber,
  createEmptyScores,
  Hole,
} from '@saps-golf/shared';
import {
  getStrokeCountsPerHole,
  calculateHolePoints,
  calculateNetScore,
  calculateTotalPoints,
} from '@saps-golf/shared';
import HorizontalScorecardView from '../components/scoring/HorizontalScorecardView';
import VerticalScorecardView from '../components/scoring/VerticalScorecardView';

interface MobileScorecardState {
  loading: boolean;
  saving: boolean;
  error: string | null;
  playerMatch: PlayerMatchExtended | null;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  holes: Hole[];
  canEditScores: boolean;
  currentHole: number; // For vertical view (0-based index)
  editingScore: {
    holeNumber: HoleNumber;
    score: string;
    playerId?: string;
  } | null;
}

// Props interface for simple navigation
interface MobileScorecardScreenProps {
  playerMatchId: string;
  onBack?: () => void;
}

// Hook to detect orientation using multiple methods
const useOrientation = () => {
  const [orientation, setOrientation] = useState(() => {
    const { width, height } = Dimensions.get('window');
    const screen = Dimensions.get('screen');
    const initialOrientation = width > height ? 'landscape' : 'portrait';
    console.log('🔄 Initial orientation detection:');
    console.log('  - Window dimensions:', { width, height });
    console.log('  - Screen dimensions:', screen);
    console.log('  - Calculated orientation:', initialOrientation);
    console.log('  - Width > Height?', width > height);
    return initialOrientation;
  });

  useEffect(() => {
    // Force an orientation check on mount
    const checkOrientation = () => {
      const window = Dimensions.get('window');
      const screen = Dimensions.get('screen');
      const newOrientation = window.width > window.height ? 'landscape' : 'portrait';
      
      console.log('🔄 Manual orientation check:');
      console.log('  - Window:', window);
      console.log('  - Screen:', screen);
      console.log('  - Orientation:', newOrientation);
      
      setOrientation(prevOrientation => {
        if (prevOrientation !== newOrientation) {
          console.log('🔄 ORIENTATION UPDATED: from', prevOrientation, 'to', newOrientation);
          return newOrientation;
        }
        return prevOrientation;
      });
    };

    // Check orientation immediately on mount
    setTimeout(checkOrientation, 100);
    
    const updateOrientation = ({ window, screen }: { 
      window: { width: number; height: number };
      screen: { width: number; height: number };
    }) => {
      const { width, height } = window;
      const newOrientation = width > height ? 'landscape' : 'portrait';
      
      console.log('🔄 Dimension change event:');
      console.log('  - Window:', { width, height });
      console.log('  - Screen:', screen);
      console.log('  - Detected orientation:', newOrientation);
      console.log('  - Math check (width > height):', width > height);
      
      setOrientation(prevOrientation => {
        if (prevOrientation !== newOrientation) {
          console.log('🔄 ORIENTATION CHANGED: from', prevOrientation, 'to', newOrientation);
          return newOrientation;
        } else {
          console.log('🔄 Orientation unchanged:', prevOrientation);
        }
        return prevOrientation;
      });
    };

    // Listen to dimension changes
    const subscription = Dimensions.addEventListener('change', updateOrientation);

    
    return () => {
      if (subscription?.remove) {
        subscription.remove();
      }
    };
  }, [orientation]);

  return orientation;
};

const MobileScorecardScreen: React.FC<MobileScorecardScreenProps> = ({ playerMatchId, onBack }) => {
  const { user } = useAuth();
  const orientation = useOrientation();

  // State management
  const [state, setState] = useState<MobileScorecardState>({
    loading: true,
    saving: false,
    error: null,
    playerMatch: null,
    playerScores: createEmptyScores(),
    opponentScores: createEmptyScores(),
    holes: [],
    canEditScores: false,
    currentHole: 0,
    editingScore: null,
  });

  // Log orientation changes
  useEffect(() => {
    console.log(' Current orientation in scorecard:', orientation);
  }, [orientation]);

  // If no playerMatchId provided, show appropriate message
  if (!playerMatchId) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scorecard</Text>
          <View style={styles.headerRight} />
        </View>
        <View style={styles.centerContent}>
          <Text style={styles.errorText}>No match selected</Text>
          <Text style={styles.loadingText}>Please select a match from the schedule to view its scorecard.</Text>
          <TouchableOpacity style={styles.retryButton} onPress={onBack}>
            <Text style={styles.retryButtonText}>Back to Schedule</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Helper function to update state
  const updateState = useCallback((newState: Partial<MobileScorecardState>) => {
    setState(prev => ({ ...prev, ...newState }));
  }, []);

  // Fetch match data and scores
  const fetchMatchData = useCallback(async () => {
    if (!user || !playerMatchId) return;

    console.log('=== SCORECARD DEBUG ===');
    console.log('playerMatchId received:', playerMatchId);
    console.log('user.id:', user.id);
    
    updateState({ loading: true, error: null });

    try {
      const serviceFactory = ServiceFactory.create(supabase);
      const matchesService = serviceFactory.getMatchesService();
      const scoreService = serviceFactory.getScoreService();

      // The playerMatchId is actually a matches.id, so we need to:
      // 1. Find the player match for this user in this match
      // 2. Get the match data and course information
      
      console.log('Querying player_matches_extended for match_id:', playerMatchId, 'and player_id:', user.id);
      
      // Use player_matches_extended view to get opponent data
      const { data: playerMatchData, error: playerMatchError } = await supabase
        .from('player_matches_extended')
        .select(`
          id,
          player_id,
          player_name,
          player_handicap,
          opponent_id,
          opponent_name,
          opponent_handicap,
          tee_id,
          nine_played,
          matches (
            id,
            course_id,
            date,
            status
          )
        `)
        .eq('match_id', playerMatchId)
        .eq('player_id', user.id)
        .single();

      console.log('Database query result:');
      console.log('- data:', playerMatchData);
      console.log('- error:', playerMatchError);

      if (playerMatchError || !playerMatchData) {
        console.error('Error fetching player match:', playerMatchError);
        updateState({ loading: false, error: 'Match not found' });
        return;
      }

      const matchInfo = Array.isArray(playerMatchData.matches) ? playerMatchData.matches[0] : playerMatchData.matches;
      console.log('Player match data:', {
        course_id: matchInfo.course_id,
        tee_id: playerMatchData.tee_id, // From player_matches table
        nine_played: playerMatchData.nine_played, // From player_matches table
        match_id: matchInfo.id
      });
      
      console.log('🔍 === OPPONENT DEBUG START ===');
      console.log('🔍 playerMatchData.opponent_id:', playerMatchData.opponent_id);
      console.log('🔍 playerMatchData.opponent_name:', playerMatchData.opponent_name);
      console.log('🔍 playerMatchData.opponent_handicap:', playerMatchData.opponent_handicap);
      console.log('🔍 Full playerMatchData keys:', Object.keys(playerMatchData));
      console.log('🔍 Full playerMatchData object:', JSON.stringify(playerMatchData, null, 2));
      console.log('🔍 === OPPONENT DEBUG END ===');

      // Fetch course holes using the correct data sources
      const courseHoles = await matchesService.getCourseHoles(
        matchInfo.course_id, // From matches table
        playerMatchData.tee_id, // From player_matches table
        playerMatchData.nine_played // From player_matches table
      );
      
      console.log('Course holes result:', courseHoles);

      if (!courseHoles || courseHoles.length === 0) {
        updateState({ loading: false, error: 'No holes found for this match' });
        return;
      }

      // Fetch scores - use the actual player match ID from the database result
      console.log('Fetching scores for player match ID:', playerMatchData.id);
      const matchScoresResponse = await scoreService.getMatchScores(playerMatchData.id);
      if (!matchScoresResponse.success || !matchScoresResponse.data) {
        updateState({ loading: false, error: 'Failed to load scores' });
        return;
      }

      const matchScores = matchScoresResponse.data;
      console.log('Match scores response:', matchScoresResponse);
      console.log('Raw match scores data:', matchScores);
      
      const playerScores = matchScores.player || createEmptyScores();
      const opponentScores = matchScores.opponent || createEmptyScores();
      
      console.log('Processed player scores:', playerScores);
      console.log('Processed opponent scores:', opponentScores);

      // Check if user can edit scores
      const canEditScores = playerMatchData.player_id === user.id;

      // Convert CourseHole[] to Hole[] format
      const holes: Hole[] = courseHoles.map(hole => ({
        number: hole.hole_number,
        par: hole.par,
        strokeIndex: hole.stroke_index,
        // Add any other required Hole properties
      }));

      // Create a combined match object with both player match and match data
      const combinedMatchData: PlayerMatchExtended = {
        ...playerMatchData,
        ...matchInfo,
        match_id: matchInfo.id,
        // Ensure all required PlayerMatchExtended fields are present with defaults
        position: (playerMatchData as any).position || 1,
        points: (playerMatchData as any).points || 0,
        week_number: (matchInfo as any).week_number || (playerMatchData as any).week_number || 1,
        team_id: (playerMatchData as any).team_id || (matchInfo as any).team_id || '',
        course_name: (matchInfo as any).course_name || (playerMatchData as any).course_name || 'Unknown Course',
        team_name: (playerMatchData as any).team_name || (matchInfo as any).team_name || 'Unknown Team',
        opponent_team_id: (playerMatchData as any).opponent_team_id || (matchInfo as any).opponent_team_id || '',
        opponent_team_name: (playerMatchData as any).opponent_team_name || (matchInfo as any).opponent_team_name,
        opponent_actual_team_id: (playerMatchData as any).opponent_actual_team_id || (matchInfo as any).opponent_actual_team_id,
        opponent_actual_team_name: (playerMatchData as any).opponent_actual_team_name || (matchInfo as any).opponent_actual_team_name,
        is_complete: (playerMatchData as any).is_complete || (matchInfo as any).is_complete,
      };

      updateState({
        loading: false,
        playerMatch: combinedMatchData,
        playerScores,
        opponentScores,
        holes,
        canEditScores,
      });
    } catch (err) {
      console.error('Error fetching match data:', err);
      updateState({
        loading: false,
        error: err instanceof Error ? err.message : 'Failed to load match data',
      });
    }
  }, [user, playerMatchId]);

  useEffect(() => {
    fetchMatchData();
  }, [fetchMatchData]);

  // Handle score save
  const handleScoreSave = useCallback(async (holeNumber: HoleNumber, score: string, playerId: string) => {
    if (!state.playerMatch) return;

    const numericScore = parseInt(score, 10);
    if (isNaN(numericScore) || numericScore < 1 || numericScore > 15) {
      Alert.alert('Invalid Score', 'Please enter a valid score between 1 and 15');
      return;
    }

    updateState({ saving: true });

    try {
      const serviceFactory = ServiceFactory.create(supabase);
      const scoreService = serviceFactory.getScoreService();

      const result = await scoreService.updateScore({
        matchId: playerMatchId,
        holeNumber: holeNumber,
        score: numericScore,
        isPlayer: playerId === state.playerMatch.player_id,
      });

      if (result.success) {
        // Update local scores
        if (playerId === state.playerMatch.player_id) {
          updateState({
            playerScores: { ...state.playerScores, [holeNumber]: numericScore },
            editingScore: null,
          });
        } else {
          updateState({
            opponentScores: { ...state.opponentScores, [holeNumber]: numericScore },
            editingScore: null,
          });
        }
      } else {
        Alert.alert('Save Failed', result.error || 'Failed to save score');
      }
    } catch (err) {
      console.error('Error saving score:', err);
      Alert.alert('Save Failed', 'An error occurred while saving the score');
    } finally {
      updateState({ saving: false });
    }
  }, [state.playerMatch, state.playerScores, state.opponentScores]);

  // Calculate stroke holes for handicap
  const playerStrokeHoles = useMemo(() => {
    if (!state.playerMatch || !state.holes.length) return new Set<number>();
    const strokeIndexes = state.holes.map(h => h.strokeIndex || 1);
    const strokeCounts = getStrokeCountsPerHole(
      state.playerMatch.player_handicap || 0,
      state.playerMatch.opponent_handicap || 0,
      strokeIndexes
    );
    // Convert Map to Set of hole numbers that get strokes
    const strokeHoles = new Set<number>();
    strokeCounts.forEach((count, holeNumber) => {
      if (count > 0) strokeHoles.add(holeNumber);
    });
    return strokeHoles;
  }, [state.playerMatch, state.holes]);

  const opponentStrokeHoles = useMemo(() => {
    if (!state.playerMatch || !state.holes.length) return new Set<number>();
    const strokeIndexes = state.holes.map(h => h.strokeIndex || 1);
    const strokeCounts = getStrokeCountsPerHole(
      state.playerMatch.opponent_handicap || 0,
      state.playerMatch.player_handicap || 0,
      strokeIndexes
    );
    // Convert Map to Set of hole numbers that get strokes
    const strokeHoles = new Set<number>();
    strokeCounts.forEach((count, holeNumber) => {
      if (count > 0) strokeHoles.add(holeNumber);
    });
    return strokeHoles;
  }, [state.playerMatch, state.holes]);

  // Navigation functions for vertical view
  const goToPreviousHole = useCallback(() => {
    updateState({ currentHole: Math.max(0, state.currentHole - 1) });
  }, [state.currentHole]);

  const goToNextHole = useCallback(() => {
    updateState({ currentHole: Math.min(state.holes.length - 1, state.currentHole + 1) });
  }, [state.currentHole, state.holes.length]);

  // Render loading state
  if (state.loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <ActivityIndicator size="large" color="#356935" />
          <Text style={styles.loadingText}>Loading scorecard...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Render error state
  if (state.error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <Text style={styles.errorText}>{state.error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchMatchData}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (!state.playerMatch) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.centerContent}>
          <Text style={styles.errorText}>Match not found</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={onBack}>
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Scorecard</Text>
        <View style={styles.headerRight} />
      </View>



      {/* Scorecard Content */}
      {console.log('=== RENDER DEBUG ===')}
      {console.log('Current orientation:', orientation)}
      {console.log('opponent_id =', state.playerMatch?.opponent_id)}
      {console.log('opponent_name =', state.playerMatch?.opponent_name)}
      {console.log('Will render:', orientation === 'landscape' ? 'HorizontalScorecardView' : 'VerticalScorecardView')}
      {console.log('===================')}
      <ScrollView 
        style={styles.scorecardContainer}
        contentContainerStyle={styles.scorecardContent}
        showsVerticalScrollIndicator={false}
      >
        {orientation === 'landscape' ? (
        <HorizontalScorecardView
          playerMatch={state.playerMatch}
          playerScores={state.playerScores}
          opponentScores={state.opponentScores}
          holes={state.holes}
          playerStrokeHoles={playerStrokeHoles}
          opponentStrokeHoles={opponentStrokeHoles}
          canEditScores={state.canEditScores}
          editingScore={state.editingScore}
          saving={state.saving}
          onScoreClick={(holeNumber, score, playerId) => {
            updateState({
              editingScore: { holeNumber: holeNumber as HoleNumber, score, playerId }
            });
          }}
          onScoreChange={(value) => {
            if (state.editingScore) {
              updateState({
                editingScore: { ...state.editingScore, score: value }
              });
            }
          }}
          onScoreSave={handleScoreSave}
          onEditCancel={() => updateState({ editingScore: null })}
        />
        ) : (
        <VerticalScorecardView
          playerMatch={state.playerMatch}
          playerScores={state.playerScores}
          opponentScores={state.opponentScores}
          holes={state.holes}
          currentHole={state.currentHole}
          playerStrokeHoles={playerStrokeHoles}
          opponentStrokeHoles={opponentStrokeHoles}
          canEditScores={state.canEditScores}
          editingScore={state.editingScore}
          saving={state.saving}
          onScoreClick={(holeNumber, score, playerId) => {
            updateState({
              editingScore: { holeNumber: holeNumber as HoleNumber, score, playerId }
            });
          }}
          onScoreChange={(value) => {
            if (state.editingScore) {
              updateState({
                editingScore: { ...state.editingScore, score: value }
              });
            }
          }}
          onScoreSave={handleScoreSave}
          onEditCancel={() => updateState({ editingScore: null })}
          onPreviousHole={goToPreviousHole}
          onNextHole={goToNextHole}
        />
        )}
      </ScrollView>
    </SafeAreaView>
  );
};



const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  errorText: {
    fontSize: 16,
    color: '#d32f2f',
    textAlign: 'center',
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: '#356935',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 6,
  },
  retryButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  backButton: {
    flex: 1,
  },
  backButtonText: {
    fontSize: 14,
    color: '#356935',
    fontWeight: '600',
  },
  headerTitle: {
    flex: 2,
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  headerRight: {
    flex: 1,
  },
  matchInfo: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  matchTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 4,
  },
  matchSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  scorecardContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scorecardContent: {
    flexGrow: 1,
    paddingBottom: 20,
  },

});

export default MobileScorecardScreen;
