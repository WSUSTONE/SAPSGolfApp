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
import * as ScreenOrientation from 'expo-screen-orientation';
import { supabaseClient } from '../services/supabaseClient';
import { ServiceFactory } from '@saps-golf/shared';
import { useAuth } from '../hooks/useAuth';
import theme from '../styles/theme';
import { spacing } from '../styles/styleUtils';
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

// Hook to detect orientation using Expo's ScreenOrientation API for accurate portrait 180 detection
const useOrientation = () => {
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  
  // Initialize orientation on mount
  useEffect(() => {
    const initializeOrientation = async () => {
      try {
        const currentOrientation = await ScreenOrientation.getOrientationAsync();
        const logicalOrientation = getLogicalOrientation(currentOrientation);
        setOrientation(logicalOrientation);
      } catch (error) {
        console.log(' Error getting initial orientation:', error);
        // Fallback to Dimensions API
        const window = Dimensions.get('window');
        const fallbackOrientation = window.width > window.height ? 'landscape' : 'portrait';
        setOrientation(fallbackOrientation);
      }
    };
    
    initializeOrientation();
  }, []);

  // Helper function to convert Expo orientation to logical orientation
  const getLogicalOrientation = (expoOrientation: ScreenOrientation.Orientation): 'portrait' | 'landscape' => {
    switch (expoOrientation) {
      case ScreenOrientation.Orientation.PORTRAIT_UP:
      case ScreenOrientation.Orientation.PORTRAIT_DOWN: // This handles portrait 180!
        return 'portrait';
      case ScreenOrientation.Orientation.LANDSCAPE_LEFT:
      case ScreenOrientation.Orientation.LANDSCAPE_RIGHT:
        return 'landscape';
      default:
        // Fallback to Dimensions API for unknown orientations
        const window = Dimensions.get('window');
        return window.width > window.height ? 'landscape' : 'portrait';
    }
  };
  
  useEffect(() => {
    let debounceTimer: NodeJS.Timeout | null = null;
    
    const updateOrientationState = (newOrientation: 'portrait' | 'landscape') => {
      setOrientation(prevOrientation => {
        if (prevOrientation !== newOrientation) {
          console.log(' ORIENTATION STATE UPDATED: from', prevOrientation, 'to', newOrientation);
          return newOrientation;
        }
        return prevOrientation;
      });
    };
    
    const checkOrientationWithExpo = async () => {
      try {
        const currentOrientation = await ScreenOrientation.getOrientationAsync();
        const logicalOrientation = getLogicalOrientation(currentOrientation);
        
        updateOrientationState(logicalOrientation);
      } catch (error) {
        console.log(' Error checking Expo orientation:', error);
        // Fallback to Dimensions API
        const window = Dimensions.get('window');
        const fallbackOrientation = window.width > window.height ? 'landscape' : 'portrait';
        updateOrientationState(fallbackOrientation);
      }
    };

    // Set up Expo orientation change listener
    const orientationSubscription = ScreenOrientation.addOrientationChangeListener((event) => {
      
      // Clear any existing debounce timer
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      
      // Debounce the orientation update to prevent rapid changes
      debounceTimer = setTimeout(() => {
        const logicalOrientation = getLogicalOrientation(event.orientationInfo.orientation);
        updateOrientationState(logicalOrientation);
      }, 150);
    });
    
    // Also keep a backup debug interval that checks orientation periodically
    const debugInterval = setInterval(() => {
      checkOrientationWithExpo();
    }, 5000); // Check every 5 seconds for debugging
    
    return () => {
      if (orientationSubscription) {
        ScreenOrientation.removeOrientationChangeListener(orientationSubscription);
      }
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      clearInterval(debugInterval);
    };
  }, [orientation]); // Include orientation in dependency array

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
      const serviceFactory = ServiceFactory.create(supabaseClient);
      const matchesService = serviceFactory.getMatchesService();
      const scoreService = serviceFactory.getScoreService();

      // The playerMatchId is now the actual player_matches.id from TeamMatchesScreen
      // We need to fetch this specific player match, regardless of who the current user is
      
      console.log('Querying player_matches_extended for player_match_id:', playerMatchId);
      
      // Use player_matches_extended view to get the specific player match
      const { data: playerMatchData, error: playerMatchError } = await supabaseClient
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
          match_id,
          matches (
            id,
            course_id,
            date,
            status
          )
        `)
        .eq('id', playerMatchId)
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

      // Check if user can edit scores - user can edit if they are either the player or opponent in this match
      const canEditScores = playerMatchData.player_id === user.id || playerMatchData.opponent_id === user.id;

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
      const serviceFactory = ServiceFactory.create(supabaseClient);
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
  // Map of hole numbers to stroke counts (e.g., {10: 1, 15: 2} means hole 10 gets 1 stroke, hole 15 gets 2)
  const playerStrokeCounts = useMemo(() => {
    if (!state.playerMatch || !state.holes.length) return new Map<number, number>();
    
    console.log(`🏌️ Player (${state.playerMatch.player_name}) handicap: ${state.playerMatch.player_handicap}`);
    console.log(`🎯 Opponent (${state.playerMatch.opponent_name}) handicap: ${state.playerMatch.opponent_handicap}`);
    
    // Determine who should actually get strokes based on handicaps
    const playerHcp = state.playerMatch.player_handicap || 0;
    const opponentHcp = state.playerMatch.opponent_handicap || 0;
    const whoGetsStrokes = playerHcp > opponentHcp ? state.playerMatch.player_name : 
                          opponentHcp > playerHcp ? state.playerMatch.opponent_name : 'Neither';
    console.log(`🎯 Who should get strokes: ${whoGetsStrokes} (higher handicap gets strokes)`);
    
    const strokeIndexes = state.holes.map(h => h.strokeIndex || 1);
    
    // Player gets strokes based on their handicap vs opponent
    const strokeCounts = getStrokeCountsPerHole(
      state.playerMatch.player_handicap || 0,
      state.playerMatch.opponent_handicap || 0,
      strokeIndexes,
      state.playerMatch.nine_played // Pass which nine is being played
    );
    
    // Map hole numbers to actual course holes (1-9 for front, 10-18 for back)
    // and preserve stroke counts
    const strokeCountMap = new Map<number, number>();
    strokeCounts.forEach((count, holeNumber) => {
      if (count > 0) {
        const actualHoleNumber = state.playerMatch.nine_played === 'back' ? holeNumber + 9 : holeNumber;
        strokeCountMap.set(actualHoleNumber, count);
      }
    });
    
    console.log(`🏌️ Player stroke holes with counts:`, Object.fromEntries(strokeCountMap));
    console.log(`🏌️ ${state.playerMatch.player_name} will see stroke indicators on these holes in the UI`);
    
    if (whoGetsStrokes !== state.playerMatch.player_name && strokeCountMap.size > 0) {
      console.log(`⚠️ MISMATCH: ${whoGetsStrokes} should get strokes but UI will show them for ${state.playerMatch.player_name}`);
    }
    
    return strokeCountMap;
  }, [state.playerMatch, state.holes]);

  const opponentStrokeCounts = useMemo(() => {
    // Determine who gets strokes based on handicap differential
    const whoGetsStrokes = state.playerMatch?.player_handicap > state.playerMatch?.opponent_handicap 
      ? state.playerMatch?.player_name 
      : state.playerMatch?.opponent_name;
    if (!state.playerMatch || !state.holes.length) return new Map<number, number>();
    
    const strokeIndexes = state.holes.map(h => h.strokeIndex || 1);
    
    // Opponent gets strokes based on their handicap vs player
    const strokeCounts = getStrokeCountsPerHole(
      state.playerMatch.opponent_handicap || 0,
      state.playerMatch.player_handicap || 0,
      strokeIndexes,
      state.playerMatch.nine_played // Pass which nine is being played
    );
    
    // Map hole numbers to actual course holes (1-9 for front, 10-18 for back)
    // and preserve stroke counts
    const strokeCountMap = new Map<number, number>();
    strokeCounts.forEach((count, holeNumber) => {
      if (count > 0) {
        const actualHoleNumber = state.playerMatch.nine_played === 'back' ? holeNumber + 9 : holeNumber;
        strokeCountMap.set(actualHoleNumber, count);
      }
    });
    
    console.log(`🏌️ Opponent stroke holes with counts:`, Object.fromEntries(strokeCountMap));
    console.log(`🏌️ ${state.playerMatch.opponent_name} will see stroke indicators on these holes in the UI`);
    
    if (whoGetsStrokes !== state.playerMatch.opponent_name && strokeCountMap.size > 0) {
      console.log(`⚠️ MISMATCH: ${whoGetsStrokes} should get strokes but UI will show them for ${state.playerMatch.opponent_name}`);
    }
    
    return strokeCountMap;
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
        {/* Header with back button */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scorecard</Text>
          <View style={styles.headerRight} />
        </View>
        
        <View style={styles.centerContent}>
          <Text style={styles.errorText}>{state.error}</Text>
          <View style={styles.errorButtonContainer}>
            <TouchableOpacity style={styles.retryButton} onPress={fetchMatchData}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (!state.playerMatch) {
    return (
      <SafeAreaView style={styles.container}>
        {/* Header with back button */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={onBack}>
            <Text style={styles.backButtonText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scorecard</Text>
          <View style={styles.headerRight} />
        </View>
        
        <View style={styles.centerContent}>
          <Text style={styles.errorText}>Match not found</Text>
          <View style={styles.errorButtonContainer}>
            <TouchableOpacity style={styles.retryButton} onPress={fetchMatchData}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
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

      <ScrollView 
        style={styles.scorecardContainer}
        contentContainerStyle={styles.scorecardContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Debug stroke holes being passed to UI components */}
        {console.log(`📺 UI RENDERING DEBUG:`)}
        {console.log(`📺 Orientation: ${orientation}`)}
        {console.log(`📺 Player: ${state.playerMatch?.player_name} - Stroke holes with counts:`, Object.fromEntries(playerStrokeCounts))}
        {console.log(`📺 Opponent: ${state.playerMatch?.opponent_name} - Stroke holes with counts:`, Object.fromEntries(opponentStrokeCounts))}
        {console.log(`📺 Current hole: ${state.currentHole + 1}`)}
        {console.log(`📺 Player should see stroke on hole ${state.currentHole + 1}: ${playerStrokeCounts.get(state.currentHole + 1) || 0} strokes`)}
        {console.log(`📺 Opponent should see stroke on hole ${state.currentHole + 1}: ${opponentStrokeCounts.get(state.currentHole + 1) || 0} strokes`)}
        
        {orientation === 'landscape' ? (
        <HorizontalScorecardView
          playerMatch={state.playerMatch}
          playerScores={state.playerScores}
          opponentScores={state.opponentScores}
          holes={state.holes}
          playerStrokeCounts={playerStrokeCounts}
          opponentStrokeCounts={opponentStrokeCounts}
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
          playerStrokeCounts={playerStrokeCounts}
          opponentStrokeCounts={opponentStrokeCounts}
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
    backgroundColor: theme.Colors.background,
  },
  centerContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.Spacing.lg,
  },
  loadingText: {
    marginTop: theme.Spacing.base,
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.textSecondary,
  },
  errorText: {
    fontSize: theme.Typography.fontSize.base,
    color: theme.Colors.error,
    textAlign: 'center',
    marginBottom: theme.Spacing.lg,
  },
  errorButtonContainer: {
    marginTop: theme.Spacing.base,
  },
  retryButton: {
    backgroundColor: theme.Colors.primary,
    paddingHorizontal: theme.Spacing.lg,
    paddingVertical: theme.Spacing.sm,
    borderRadius: theme.BorderRadius.sm,
  },
  retryButtonText: {
    color: theme.Colors.textOnPrimary,
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.Spacing.sm,
    paddingVertical: theme.Spacing.sm,
    backgroundColor: theme.Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.border,
  },
  backButton: {
    flex: 1,
  },
  backButtonText: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.primary,
    fontWeight: theme.Typography.fontWeight.semibold,
  },
  headerTitle: {
    flex: 2,
    fontSize: theme.Typography.fontSize.base,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    textAlign: 'center',
  },
  headerRight: {
    flex: 1,
  },
  matchInfo: {
    backgroundColor: theme.Colors.cardBackground,
    padding: theme.Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: theme.Colors.border,
  },
  matchTitle: {
    fontSize: theme.Typography.fontSize.lg,
    fontWeight: theme.Typography.fontWeight.bold,
    color: theme.Colors.textPrimary,
    marginBottom: theme.Spacing.xs,
  },
  matchSubtitle: {
    fontSize: theme.Typography.fontSize.sm,
    color: theme.Colors.textSecondary,
  },
  scorecardContainer: {
    flex: 1,
    backgroundColor: theme.Colors.background,
  },
  scorecardContent: {
    flexGrow: 1,
    paddingBottom: theme.Spacing.lg,
  },

});

export default MobileScorecardScreen;
