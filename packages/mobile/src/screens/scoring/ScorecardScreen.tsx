import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, Platform, Alert, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Button, ActivityIndicator, IconButton } from 'react-native-paper';
import { supabaseClient } from '../../services/supabaseClient';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScoreHeader, { ScoreData } from '../../components/scoring/ScoreHeader';
import ScorecardTableView from '../../components/scoring/ScorecardTableView';
import ScorecardProfileView from '../../components/scoring/ScorecardProfileView';
import { HoleInfo } from '../../components/scoring/HoleScoreInput';
import { PlayerMatchExtended } from '@saps-golf/shared';

export const DEFAULT_TEE_KEY = 'default_tee'; // Define a default tee key

// Define offline score service functions
const savePendingScores = async (matchId: string, scores: PendingScore[]): Promise<void> => {
  try {
    const key = `pending_scores_${matchId}`;
    await AsyncStorage.setItem(key, JSON.stringify(scores));
  } catch (error) {
    console.error('Error saving pending scores:', error);
  }
};

const loadPendingScores = async (matchId: string): Promise<PendingScore[]> => {
  try {
    const key = `pending_scores_${matchId}`;
    const data = await AsyncStorage.getItem(key);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error loading pending scores:', error);
    return [];
  }
};

const removePendingScores = async (matchId: string): Promise<void> => {
  try {
    const key = `pending_scores_${matchId}`;
    await AsyncStorage.removeItem(key);
  } catch (error) {
    console.error('Error removing pending scores:', error);
  }
};
import AsyncStorage from '@react-native-async-storage/async-storage';

// Define PendingScore interface
interface PendingScore {
  match_id: string;
  player_id: string;
  hole_number: number;
  gross_score: number;
  opponent_id: string | null;
  timestamp: number;
}
import { useNetInfo } from '@react-native-community/netinfo';
import { logComponentRender } from '../../utils/debugLogger';
// Create useOrientation hook
const useOrientation = () => {
  const [orientation, setOrientation] = useState({
    isLandscape: false,
    isPortrait: true
  });

  useEffect(() => {
    const subscription = Dimensions.addEventListener('change', ({ window }) => {
      const isLandscape = window.width > window.height;
      setOrientation({
        isLandscape,
        isPortrait: !isLandscape
      });
    });

    // Set initial orientation
    const { width, height } = Dimensions.get('window');
    const isLandscape = width > height;
    setOrientation({
      isLandscape,
      isPortrait: !isLandscape
    });

    return () => subscription.remove();
  }, []);

  return orientation;
};
import { getPlayerStrokeCountForHole, getDifferentialStrokeIndexesForNine } from '../../../../shared/src/utils/scoreCalculations';
import useMatchData from '../../hooks/useMatchData';
import { NinePlayed } from '@saps-golf/shared/types/enums.js';
console.log('Imported getPlayerStrokeCountForHole:', !!getPlayerStrokeCountForHole);
console.log('Imported getDifferentialStrokeIndexesForNine:', !!getDifferentialStrokeIndexesForNine);

// Implement scoring utility functions
const calculateNetScore = (grossScore: number, strokeCount: number): number => {
  if (grossScore === 0) return 0;
  // Subtract the number of strokes (0, 1, or 2) from the gross score
  return grossScore - strokeCount;
};

const calculateHolePoints = (player1Net: number, player2Net: number): { player1Points: number, player2Points: number } => {
  if (player1Net === 0 || player2Net === 0) {
    return { player1Points: 0, player2Points: 0 };
  }
  
  if (player1Net < player2Net) {
    return { player1Points: 1, player2Points: 0 };
  } else if (player2Net < player1Net) {
    return { player1Points: 0, player2Points: 1 };
  } else {
    return { player1Points: 0.5, player2Points: 0.5 };
  }
};

const calculateTotalPoints = (
  points: { hole: number, player1Points: number, player2Points: number }[],
  player1TotalNet: number,
  player2TotalNet: number
): { player1Points: number, player2Points: number } => {
  const holePointsSum = points.reduce(
    (sum, current) => {
      return {
        player1Points: sum.player1Points + current.player1Points,
        player2Points: sum.player2Points + current.player2Points
      };
    },
    { player1Points: 0, player2Points: 0 }
  );
  
  // Add bonus point for lower total net score
  if (player1TotalNet > 0 && player2TotalNet > 0) {
    if (player1TotalNet < player2TotalNet) {
      holePointsSum.player1Points += 3;
    } else if (player2TotalNet < player1TotalNet) {
      holePointsSum.player2Points += 3;
    } else {
      holePointsSum.player1Points += 1.5;
      holePointsSum.player2Points += 1.5;
    }
  }
  
  return holePointsSum;
};

// --- Helper Components ---
const NoMatchIdView = () => (
  <SafeAreaView style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
    <Text style={{ color: 'red', fontSize: 18, textAlign: 'center', margin: 32 }}>
      Error: No match ID provided to ScorecardScreen.
    </Text>
  </SafeAreaView>
);

const LoadingView = () => (
  <SafeAreaView style={styles.centered}>
    <ActivityIndicator size="large" color="#4caf50" />
    <Text style={styles.loadingText}>{'Loading scorecard...'}</Text>
  </SafeAreaView>
);

const ErrorView = ({ error, onRetry }: { error: string; onRetry: () => void }) => (
  <SafeAreaView style={styles.centered}>
    <Text style={styles.errorText}>{error}</Text>
    <Button mode="contained" onPress={onRetry} style={styles.retryButton}>
      <Text>Retry</Text>
    </Button>
  </SafeAreaView>
);

const OfflineBanner = ({ isOnline }: { isOnline: boolean }) => (
  !isOnline ? (
    <View style={styles.offlineBanner}>
      <Text style={styles.offlineText}>{'You are offline. Scores will be saved locally.'}</Text>
    </View>
  ) : null
);

interface ButtonRowProps {
  onBack: () => void;
  onComplete: () => void;
  canComplete: boolean;
}

const ButtonRow = ({ onBack, onComplete, canComplete }: ButtonRowProps) => {
  logComponentRender('ButtonRow', { canComplete });
  return (
  <View style={styles.buttonRow}>
    <Button 
      mode="contained" 
      onPress={onBack} 
      style={styles.backButton}
    >
      <Text>{'Back to Match'}</Text>
    </Button>
    <Button 
      mode="contained" 
      onPress={onComplete} 
      style={[styles.completeButton, !canComplete && styles.disabledButton]}
      disabled={!canComplete}
    >
      <Text>{"Complete Match"}</Text>
    </Button>
  </View>
  );
};

function ScorecardScreen() {
  logComponentRender('ScorecardScreen');
  const navigation = useNavigation();
  const route = useRoute();
  const orientation = useOrientation();
  const { isConnected: isOnline } = useNetInfo();
  
  // State declarations
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [players, setPlayers] = useState<PlayerMatchExtended[]>([]);
  const [holes, setHoles] = useState<Record<string, HoleInfo[]>>({});
  const [scores, setScores] = useState<ScoreData[]>([]);
  const [currentHole, setCurrentHole] = useState(1);
  const [saving, setSaving] = useState(false);
  const [pendingScores, setPendingScores] = useState<PendingScore[]>([]);
  const [opponentId, setOpponentId] = useState<string | null>(null);

  // Extract matchId and other params from route
  const matchId = route?.params?.matchId as string | undefined;
  const playerId = route?.params?.playerId as string | undefined;
  const courseNameFromParams = route?.params?.courseName as string | undefined;

  // Fetch data using the useMatchData hook
  const {
    allPlayersData: hookPlayers, // Renaming to hookAllPlayersData for clarity from hook output
    holes: hookHoles, // Changed from hookHolesByTee
    // matchData: hookMatchData, // Temporarily removed, will revisit if needed for opponentId
    loading: hookLoading,
    error: hookError,
    reloadData, // Add reloadData here
    matchOpponentId: hookMatchOpponentId, // Destructure matchOpponentId
  } = useMatchData({
    matchId,
    playerId: playerId,
    courseName: courseNameFromParams, // Pass courseName from route params
  });

  // Effect to synchronize data from useMatchData hook to local state
  useEffect(() => {
    // Sync loading state
    if (hookLoading) {
      setLoading(true);
    } else {
      setLoading(false);
    }

    // Sync error state
    if (hookError) {
      let message = 'An error occurred while fetching match data.';
      if (typeof hookError === 'string') {
        message = hookError;
      } else if (hookError instanceof Error && hookError.message) {
        message = hookError.message;
      } else {
        message = String(hookError);
      }
      setError(message);
      // Optionally, clear data states on error
      // setPlayers([]);
      // setHoles({});
    } else {
      // Clear error if data is successfully fetched after a previous error, 
      // but only if not currently loading (to avoid clearing an error that hookLoading might set again)
      if (!hookLoading) {
        setError(null);
      }
    }

    // Sync players data
    if (hookPlayers) { // hookPlayers is actually allPlayersData from the hook
      setPlayers(hookPlayers); 
    }

    // Sync holes data (grouped by tee)
    if (hookHoles && hookHoles.length > 0) { // hookHoles is Hole[]
      // Transform Hole[] to Record<string, HoleInfo[]> for ScorecardTableView
      // Assuming a single default tee for now. This might need to be more dynamic.
      const defaultTeeId = 'default_tee_id'; // Or derive from player data if available
      const formattedHoles: Record<string, HoleInfo[]> = {
        [defaultTeeId]: hookHoles.map(h => ({
          id: h.id,
          number: h.hole_number, // Corrected from h.number
          par: h.par,
          stroke_index: h.stroke_index, // Corrected from h.strokeIndex
          distance: h.yardage, // Ensure HoleInfo uses distance (map from yardage)
          tee_id: defaultTeeId // Associate with this tee
        }))
      };
      setHoles(formattedHoles);
    } else if (!hookLoading) {
      setHoles({}); // Clear holes if hookHoles is empty and not loading
    }

    // OpponentId logic removed for now, as hookMatchData was removed.
    // This will need to be revisited if opponentId is still required and
    // we determine how to get it from the hook's return values.

    // Sync opponentId
    if (hookMatchOpponentId !== undefined) { // Check if it's provided (could be null)
      setOpponentId(hookMatchOpponentId);
    }

  }, [hookPlayers, hookHoles, hookLoading, hookError, hookMatchOpponentId]);

  // Determine which 9 holes we're playing (front or back)
  const ninePlayed = players.find(p => p.player_id === playerId)?.nine_played || NinePlayed.Front;
  const holeNumberOffset = ninePlayed === NinePlayed.Front ? 0 : 9;

  // Get hole info for the current hole (for the current player)
  const currentPlayer = players.find(p => p.player_id === playerId);
  const playerActualTeeId = currentPlayer?.tee_id; // This is the tee_id assigned in loadMatchData

  const currentHoleInfo = useMemo(() => {
    // Ensure playerActualTeeId is valid and exists as a key in the holes object
    if (playerActualTeeId && holes[playerActualTeeId]) {
      return holes[playerActualTeeId].find(h => h.number === currentHole + holeNumberOffset);
    }
    // If the player's specific tee_id isn't in holes yet, or playerActualTeeId is null/undefined,
    // currentHoleInfo will be undefined. Child components (like ScorecardProfileView)
    // must be prepared to handle this (e.g., show loading or a placeholder).
    // This is safer than falling back to Object.keys(holes)[0] which could be an incorrect tee set.
    return undefined;
  }, [players, playerId, holes, currentHole, holeNumberOffset, playerActualTeeId]);

  // Helper: get a player's score for a hole
  const getScore = useCallback((pid: string, holeNum: number) => {
    return scores.find(s => s.player_id === pid && s.hole_number === holeNum)?.gross_score ?? 0;
  }, [scores]);

  // Load offline scores when matchId changes
  const loadOfflineScores = useCallback(async () => {
    if (!matchId) return;
    
    try {
      const offlineScores = await loadPendingScores(matchId);
      setPendingScores(offlineScores);
    } catch (error) {
      console.error('Error loading offline scores:', error);
    }
  }, [matchId]);

  useEffect(() => {
    loadOfflineScores();
  }, [loadOfflineScores]);

  // Sync pending scores with the server
  const syncPendingScores = useCallback(async () => {
    if (!isOnline || pendingScores.length === 0 || !matchId) return;
    
    try {
      setSaving(true);
      // Group by match ID to handle multiple matches
      const scoresByMatch = pendingScores.reduce((acc, score) => {
        if (!acc[score.match_id]) {
          acc[score.match_id] = [];
        }
        acc[score.match_id].push({
          match_id: score.match_id,
          player_id: score.player_id,
          hole_number: score.hole_number,
          gross_score: score.gross_score,
          opponent_id: score.opponent_id
        });
        return acc;
      }, {} as Record<string, any[]>);
      
      // Submit scores for each match
      for (const [pendingMatchId, scoresForMatch] of Object.entries(scoresByMatch)) {
        const { error } = await supabaseClient
          .from('scores')
          .upsert(scoresForMatch, { onConflict: 'match_id,player_id,hole_number' });
        if (error) throw error;
      }
      
      // Clear pending scores
      await removePendingScores(matchId);
      setPendingScores([]);
      Alert.alert('Sync Complete', 'Your offline scores have been synced successfully.');
    } catch (error) {
      console.error('Error syncing scores:', error);
      Alert.alert('Sync Failed', 'Unable to sync your offline scores. Please try again later.');
    } finally {
      setSaving(false);
    }
  }, [isOnline, pendingScores, matchId]);

  // Sync pending scores when back online
  useEffect(() => {
    if (isOnline && pendingScores.length > 0) {
      syncPendingScores();
    }
  }, [isOnline, pendingScores, syncPendingScores]);

  // Save a score for the current hole or for a specific hole (landscape mode)
  const saveScore = async (playerId: string, score: number, holeNumberOverride?: number) => {
    if (!matchId) return;
    
    try {
      setSaving(true);
      const holeNumber = holeNumberOverride !== undefined ? holeNumberOverride : (currentHole + holeNumberOffset);
      
      if (isOnline) {
        // Save to Supabase when online
        const { error: saveError } = await supabaseClient
          .from('scores')
          .upsert({
            match_id: matchId,
            player_id: playerId,
            hole_number: holeNumber,
            gross_score: score,
            opponent_id: opponentId
          }, { onConflict: 'match_id,player_id,hole_number' });
          
        if (saveError) throw saveError;
        
        // Remove from pending if it was there
        const updatedPendingScores = pendingScores.filter(
          s => !(s.player_id === playerId && s.hole_number === holeNumber)
        );
        
        if (updatedPendingScores.length !== pendingScores.length) {
          setPendingScores(updatedPendingScores);
          await savePendingScores(matchId, updatedPendingScores);
        }
      } else {
        // Save locally when offline
        const newPendingScore: PendingScore = {
          match_id: matchId,
          player_id: playerId,
          hole_number: holeNumber,
          gross_score: score,
          opponent_id: opponentId,
          timestamp: Date.now()
        };
        
        // Update pending scores
        const updatedPendingScores = [
          ...pendingScores.filter(s => !(s.player_id === playerId && s.hole_number === holeNumber)),
          newPendingScore
        ];
        
        setPendingScores(updatedPendingScores);
        await savePendingScores(matchId, updatedPendingScores);
        
        Alert.alert(
          'Offline Mode', 
          'Score saved locally and will sync when you reconnect to the internet.'
        );
      }
      
      // Update local state
      const newScores = [
        ...scores.filter(s => !(s.player_id === playerId && s.hole_number === holeNumber)),
        { 
          player_id: playerId, 
          hole_number: holeNumber, 
          gross_score: score, 
          opponent_id: opponentId 
        }
      ];
      
      setScores(newScores);

      // Check if all players displayed for the current hole have scores entered in the newScores array
      const allPlayersOnHoleHaveScores = players.every(p => {
        const scoreEntry = newScores.find(s => s.player_id === p.player_id && s.hole_number === holeNumber);
        // A score is considered entered if it exists and is not 0 (assuming 0 means not yet scored or cleared)
        return scoreEntry && scoreEntry.gross_score !== null && scoreEntry.gross_score !== 0;
      });
      
      // Move to next hole if:
      // - Not in landscape mode
      // - The score entered was for the current app user
      // - It's not the last hole of the nine
      // - All players on the current hole now have scores entered
      if (
        !orientation.isLandscape && 
        playerId === route.params?.playerId && 
        currentHole < 9 &&
        allPlayersOnHoleHaveScores // New condition
      ) {
        setCurrentHole(currentHole + 1);
      }
    } catch (error) {
      console.error('Error saving score:', error);
      Alert.alert('Error', 'Failed to save score.');
    } finally {
      setSaving(false);
    }
  };

  // Calculate points data
  const getPointsData = useCallback(() => {
    if (players.length !== 2) return null;
    
    const player1 = players[0];
    const player2 = players[1];
    const points: { hole: number, player1Points: number, player2Points: number }[] = [];
    
    let player1TotalGross = 0;
    let player2TotalGross = 0;
    let player1TotalNet = 0;
    let player2TotalNet = 0;
    
    const startHole = ninePlayed === NinePlayed.Front ? 1 : 10;
    const endHole = ninePlayed === NinePlayed.Front ? 9 : 18;
    
    for (let holeNumber = startHole; holeNumber <= endHole; holeNumber++) {
      // Find hole info from either player's tee
      let hole: HoleInfo | undefined;
      
      if (player1.tee_id && holes[player1.tee_id]) {
        hole = holes[player1.tee_id].find(h => h.number === holeNumber);
      }
      
      if (!hole && player2.tee_id && holes[player2.tee_id]) {
        hole = holes[player2.tee_id].find(h => h.number === holeNumber);
      }
      
      if (!hole) continue;
      
      const player1Score = getScore(player1.player_id, holeNumber);
      const player2Score = getScore(player2.player_id, holeNumber);
      
      if (player1Score === 0 && player2Score === 0) continue;
      
      const player1StrokesOnHole = player1.directStrokeCountPerHole?.[hole.number] ?? 0;
      const player2StrokesOnHole = player2.directStrokeCountPerHole?.[hole.number] ?? 0;

      const player1Net = calculateNetScore(player1Score, player1StrokesOnHole);
      const player2Net = calculateNetScore(player2Score, player2StrokesOnHole);
      
      const { player1Points, player2Points } = calculateHolePoints(player1Net, player2Net);
      
      points.push({ hole: holeNumber, player1Points, player2Points });
      
      player1TotalGross += player1Score;
      player2TotalGross += player2Score;
      player1TotalNet += player1Net;
      player2TotalNet += player2Net;
    }
    
    const totalPoints = calculateTotalPoints(points, player1TotalNet, player2TotalNet);
    
    return {
      holePoints: points,
      player1: {
        ...player1,
        totalGross: player1TotalGross,
        totalNet: player1TotalNet,
        totalPoints: totalPoints.player1Points
      },
      player2: {
        ...player2,
        totalGross: player2TotalGross,
        totalNet: player2TotalNet,
        totalPoints: totalPoints.player2Points
      }
    };
  }, [players, holes, scores, getScore, ninePlayed]);
  
  // Render based on conditions
  if (!matchId) {
    return <NoMatchIdView />;
  }
  
  // Use local state 'players'. 'error' (local state) is now guaranteed string | null.
  if (error && players.length === 0) { // Use 'players' local state
    // 'error' is a string here if not null, due to the refined useEffect logic.
    return <ErrorView error={error} onRetry={reloadData} />;
  }
  
  if (loading) {
    return <LoadingView />;
  }

  const pointsData = getPointsData();

  // Function to check if all scores are complete for all players and holes
  const areAllScoresComplete = (): boolean => {
    // If there are no players or holes, scores can't be complete
    if (players.length === 0) return false;
    
    // Get visible holes based on nine_played
    const startHole = ninePlayed === NinePlayed.Front ? 1 : 10;
    const endHole = ninePlayed === NinePlayed.Front ? 9 : 18;
    
    // Check if each player has a score for each hole
    for (const player of players) {
      for (let holeNum = startHole; holeNum <= endHole; holeNum++) {
        const score = getScore(player.player_id, holeNum);
        if (score === 0) {
          return false; // Found a hole without a score
        }
      }
    }
    
    return true;
  };
  
  // Handler for completing the round
  const handleCompleteRound = () => {
    // Show confirmation dialog
    Alert.alert(
      'Complete Round',
      'Are you sure you want to complete this round? This will finalize all scores.',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Complete',
          onPress: () => completeRound()
        }
      ]
    );
  };
  
  // Function to complete the round and update the database
  const completeRound = async () => {
    try {
      // Set loading state
      setLoading(true);
      
      // Update the match status to 'completed'
      const { error: matchError } = await supabaseClient
        .from('matches')
        .update({ status: 'completed' })
        .eq('id', matchId);
      
      if (matchError) throw matchError;
      
      // Calculate final scores and points for each player
      const finalPointsData = getPointsData();
      
      // Update player_matches with final scores and points
      for (const player of players) {
        // Determine points for this player
        let playerPoints = 0;
        if (finalPointsData) {
          // Check if this player is player1 or player2
          if (finalPointsData.player1.player_id === player.player_id) {
            playerPoints = finalPointsData.player1.totalPoints;
          } else if (finalPointsData.player2.player_id === player.player_id) {
            playerPoints = finalPointsData.player2.totalPoints;
          }
        }
        
        // Calculate gross and net totals
        let grossTotal = 0;
        let netTotal = 0;
        
        // Get visible holes based on nine_played
        const startHole = ninePlayed === NinePlayed.Front ? 1 : 10;
        const endHole = ninePlayed === NinePlayed.Front ? 9 : 18;
        
        for (let holeNum = startHole; holeNum <= endHole; holeNum++) {
          const holeInfo = player.tee_id && holes[player.tee_id] ? 
            holes[player.tee_id].find(h => h.number === holeNum) : null;
            
          if (holeInfo) {
            const grossScore = getScore(player.player_id, holeNum);
            const strokeCount = player.directStrokeCountPerHole?.[holeInfo.number] ?? 0;
            const netScore = calculateNetScore(grossScore, strokeCount);
            
            grossTotal += grossScore;
            netTotal += netScore;
          }
        }
        
        // Update player_matches record
        const { error: playerMatchError } = await supabaseClient
          .from('player_matches')
          .update({
            gross_score: grossTotal,
            net_score: netTotal,
            points: playerPoints,
            status: 'completed'
          })
          .eq('match_id', matchId)
          .eq('player_id', player.player_id);
          
        if (playerMatchError) throw playerMatchError;
      }
      
      // Show success message
      Alert.alert(
        'Round Completed',
        'The round has been successfully completed.',
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      );
    } catch (error) {
      console.error('Error completing round:', error);
      Alert.alert('Error', 'Failed to complete the round. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  
  // Format pointsData safely to avoid rendering issues
  const formatPointsData = (data) => {
    if (!data) return null;
    
    try {
      // Ensure holePoints is an array
      const holePoints = Array.isArray(data.holePoints) ? 
        data.holePoints : [];
      
      // Ensure player objects have all required properties
      const player1 = {
        ...data.player1,
        totalGross: typeof data.player1?.totalGross === 'number' ? data.player1.totalGross : 0,
        totalNet: typeof data.player1?.totalNet === 'number' ? data.player1.totalNet : 0,
        totalPoints: typeof data.player1?.totalPoints === 'number' ? data.player1.totalPoints : 0
      };
      
      const player2 = {
        ...data.player2,
        totalGross: typeof data.player2?.totalGross === 'number' ? data.player2.totalGross : 0,
        totalNet: typeof data.player2?.totalNet === 'number' ? data.player2.totalNet : 0,
        totalPoints: typeof data.player2?.totalPoints === 'number' ? data.player2.totalPoints : 0
      };
      
      return { holePoints, player1, player2 };
    } catch (error) {
      console.error('Error formatting pointsData:', error);
      return null;
    }
  };
  
  // --- Orientation split: LANDSCAPE = scorecard only ---
  if (orientation.isLandscape) {
    return (
      <SafeAreaView style={styles.container}>
        <OfflineBanner isOnline={isOnline} />
        <ScorecardTableView
          players={players}
          holes={holes}
          scores={scores}
          ninePlayed={ninePlayed}
          playerId={playerId}
          getScore={getScore}
          saveScore={saveScore}
          saving={saving}
          pointsData={formatPointsData(pointsData)}
        />
        <ButtonRow 
          onBack={() => navigation.goBack()} 
          onComplete={handleCompleteRound}
          canComplete={areAllScoresComplete()}
        />
      </SafeAreaView>
    );
  }
  
  // PORTRAIT: full UI with profile view
  logComponentRender('ScorecardScreen - Portrait Render');
  return (
    <SafeAreaView style={styles.container}>
      <OfflineBanner isOnline={isOnline} />
      <ScoreHeader
        matchId={matchId}
        players={players}
        ninePlayed={ninePlayed}
        currentHole={currentHole}
        pointsData={formatPointsData(pointsData)}
      />
      <Divider style={styles.divider} />
      {console.log('[DEBUG] ScorecardScreen: error state before ScorecardProfileView:', error)}
      <ScorecardProfileView
        players={players}
        currentHole={currentHole}
        holeNumberOffset={holeNumberOffset}
        currentHoleInfo={currentHoleInfo}
        getScore={getScore}
        saveScore={saveScore}
        playerId={playerId}
        saving={saving}
        setCurrentHole={setCurrentHole}
        ninePlayed={ninePlayed}
        pointsData={formatPointsData(pointsData)}
      />
      <ButtonRow 
        onBack={() => navigation.goBack()} 
        onComplete={handleCompleteRound}
        canComplete={areAllScoresComplete()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  offlineBanner: {
    backgroundColor: '#ff9800',
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offlineText: {
    color: 'white',
    fontWeight: 'bold',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  backButton: {
    flex: 1,
    marginRight: 8,
    backgroundColor: '#2196f3',
  },
  completeButton: {
    flex: 1,
    marginLeft: 8,
    backgroundColor: '#4caf50',
  },
  disabledButton: {
    backgroundColor: '#bdbdbd',
    opacity: 0.7,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  errorText: {
    fontSize: 16,
    color: 'red',
    marginBottom: 16,
  },
  retryButton: {
    marginTop: 16,
  },
  divider: {
    marginVertical: 8,
  },
});

export default ScorecardScreen;
