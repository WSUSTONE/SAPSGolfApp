import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Dimensions, Platform, Alert, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Divider, Button, ActivityIndicator, IconButton } from 'react-native-paper';
import { supabase } from '../../services/supabase';
import { useNavigation, useRoute } from '@react-navigation/native';
import ScoreHeader, { ScoreData } from '../../components/scoring/ScoreHeader';
import ScorecardTableView from '../../components/scoring/ScorecardTableView';
import ScorecardProfileView from '../../components/scoring/ScorecardProfileView';
import HoleScoreInput, { HoleInfo, PlayerMatchInfo } from '../../components/scoring/HoleScoreInput';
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
// Implement scoring utility functions
const calculateNetScore = (grossScore: number, strokeCount: number): number => {
  if (grossScore === 0) return 0;
  // Subtract the number of strokes (0, 1, or 2) from the gross score
  return grossScore - strokeCount;
};

const playerGetsStroke = (handicap: number, strokeIndex: number): number => {
  // For handicaps 1-18, give strokes where stroke index <= handicap
  if (handicap <= 18) {
    // Return 1 if they get a stroke, 0 if not
    return handicap >= strokeIndex ? 1 : 0;
  }
  
  // For handicaps above 18, first give one stroke on all holes
  let strokes = 1;
  
  // Calculate how many double-stroke holes they get (handicap - 18)
  const doubleStrokeCount = handicap - 18;
  
  // Add a second stroke if this hole's stroke index is <= doubleStrokeCount
  // (since stroke index 1 is hardest, 2 is second hardest, etc.)
  if (strokeIndex <= doubleStrokeCount) {
    strokes = 2;
  }
  
  return strokes;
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
  const [players, setPlayers] = useState<PlayerMatchInfo[]>([]);
  const [holes, setHoles] = useState<Record<string, HoleInfo[]>>({});
  const [scores, setScores] = useState<ScoreData[]>([]);
  const [currentHole, setCurrentHole] = useState(1);
  const [saving, setSaving] = useState(false);
  const [pendingScores, setPendingScores] = useState<PendingScore[]>([]);
  const [opponentId, setOpponentId] = useState<string | null>(null);

  // Extract matchId from route params
  const matchId = route?.params?.matchId as string | undefined;
  const playerId = route?.params?.playerId as string | undefined;

  // Determine which 9 holes we're playing (front or back)
  const ninePlayed = players.find(p => p.player_id === playerId)?.nine_played || 'front';
  const holeNumberOffset = ninePlayed === 'front' ? 0 : 9;

  // Get hole info for the current hole (for the current player)
  const currentPlayer = players.find(p => p.player_id === playerId);
  const currentTeeId = currentPlayer?.tee_id || Object.keys(holes)[0];
  const currentHoleInfo = (holes[currentTeeId] || []).find(h => h.number === currentHole + holeNumberOffset);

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
        const { error } = await supabase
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

  // Load match and hole data
  const loadMatchData = async () => {
    if (!matchId || !playerId) {
      setError('Missing match ID or player ID');
      setLoading(false);
      return;
    }
    
    try {
      setLoading(true);
      // 1. Fetch match info
      const { data: match, error: matchError } = await supabase
        .from('matches')
        .select('*')
        .eq('id', matchId)
        .single();
      
      if (matchError) throw matchError;
      
      // Check if required fields exist
      if (!match.home_team_id || !match.away_team_id) {
        throw new Error('Match data is missing team information');
      }
      
      const { home_team_id, away_team_id, course } = match;
      
      // Note: According to the database schema, the matches table uses a 'course' string field directly
      // We need to use this course name/string when fetching related data
      
      // 2. Fetch team players for both teams
      const { data: homePlayers, error: homePlayersError } = await supabase
        .from('team_players')
        .select('player_id, team_id, rank')
        .eq('team_id', home_team_id);
      if (homePlayersError) throw homePlayersError;
      
      const { data: awayPlayers, error: awayPlayersError } = await supabase
        .from('team_players')
        .select('player_id, team_id, rank')
        .eq('team_id', away_team_id);
      if (awayPlayersError) throw awayPlayersError;
      
      const allTeamPlayers = [...(homePlayers || []), ...(awayPlayers || [])];
      
      // 3. Fetch player details
      const playerIds = allTeamPlayers.map(tp => tp.player_id);
      const { data: playerDetails, error: playerDetailsError } = await supabase
        .from('players')
        .select('id, name, index')
        .in('id', playerIds);
      if (playerDetailsError) throw playerDetailsError;
      
      // 4. Fetch team names
      const { data: teamDetails, error: teamDetailsError } = await supabase
        .from('teams')
        .select('id, name')
        .in('id', [home_team_id, away_team_id]);
      if (teamDetailsError) throw teamDetailsError;
      
      // 5. Compose player data for scorecard
      const playerData = allTeamPlayers.map(tp => {
        const player = playerDetails?.find(p => p.id === tp.player_id);
        const team = teamDetails?.find(t => t.id === tp.team_id);
        return {
          id: `${tp.team_id}_${tp.player_id}`,
          player_id: tp.player_id,
          player_name: player ? player.name : 'Unknown Player',
          team_id: tp.team_id,
          team_name: team ? team.name : 'Unknown Team',
          handicap: player ? Math.round(player.index || 0) : 0,
          nine_played: 'front' as 'front', // TODO: determine logic for nine_played if needed
          rank: tp.rank,
          tee_id: null, // will be set after tee data is fetched
        };
      });
      
      // Find the opponent for this player (first player that's not this player)
      const foundOpponent = playerData.find(p => p.player_id !== playerId);
      const foundOpponentId = foundOpponent?.player_id || null;
      setOpponentId(foundOpponentId);
      
      // Only show the player and their opponent in the scorecard
      const filteredPlayers = playerData.filter(p => 
        p.player_id === playerId || p.player_id === foundOpponentId
      );
      
      setPlayers(filteredPlayers);
      
      // Helper function to validate UUIDs
      const isValidUuid = (id: string | null): boolean => {
        if (!id) return false;
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        return uuidRegex.test(id);
      };
      
      // 6. Fetch tee data for the course
      let blueTeeId = null;
      let whiteTeeId = null;
      let courseId = null;

      try {
        // First, get the course ID from the courses table
        const { data: courseData, error: courseError } = await supabase
          .from('courses')
          .select('id')
          .or(`name.eq.${course},name.ilike.%${course}%`);
          
        if (courseError) {
          console.error('Error finding course by name:', courseError);
        } else if (courseData && courseData.length > 0) {
          // Use the first matching course
          courseId = courseData[0].id;
          console.log('Found course ID:', courseId);
          
          // Now get tees using the course ID
          const { data: courseTeeData, error: courseTeeError } = await supabase
            .from('tees')
            .select('id, name, course_id')
            .eq('course_id', courseId);
            
          if (courseTeeError) {
            console.error('Error fetching tees by course ID:', courseTeeError);
          } else if (courseTeeData && courseTeeData.length > 0) {
            console.log('Found tees for course:', courseTeeData.length);
            blueTeeId = courseTeeData.find(t => t.name.toLowerCase().includes('blue'))?.id;
            whiteTeeId = courseTeeData.find(t => t.name.toLowerCase().includes('white'))?.id;
          }
        } else {
          console.log('No courses found with name:', course);
        }
        
        // Fallback to name-based search if needed
        if (!blueTeeId || !whiteTeeId) {
          console.log('Fetching tees by name only...');
          const { data: teeData, error: teeError } = await supabase
            .from('tees')
            .select('id, name')
            .or('name.ilike.%BLUE%,name.ilike.%WHITE%');
            
          if (teeError) {
            console.error('Error fetching tees by name:', teeError);
          } else if (teeData && teeData.length > 0) {
            console.log('Found tees by name search:', teeData.length);
            if (!blueTeeId) {
              blueTeeId = teeData.find(t => t.name.toLowerCase().includes('blue'))?.id;
            }
            if (!whiteTeeId) {
              whiteTeeId = teeData.find(t => t.name.toLowerCase().includes('white'))?.id;
            }
          }
        }
      } catch (error) {
        console.error('Error in tee lookup:', error);
      }

      console.log('Using tee IDs:', { blueTeeId, whiteTeeId });
      
      // Assign tee_id to each player based on rank
      const getTeeIdForRank = (rank: number) => {
        // For ranks 1-3, use blue tee if valid, otherwise default
        if ([1, 2, 3].includes(rank)) {
          return isValidUuid(blueTeeId) ? blueTeeId : DEFAULT_TEE_KEY;
        }
        // For ranks 4-6, use white tee if valid, otherwise default
        if ([4, 5, 6].includes(rank)) {
          return isValidUuid(whiteTeeId) ? whiteTeeId : DEFAULT_TEE_KEY;
        }
        // Default case
        return isValidUuid(blueTeeId) ? blueTeeId : DEFAULT_TEE_KEY;
      };
      
      // Update playerData with tee_id
      const updatedFilteredPlayers = filteredPlayers.map(p => ({
        ...p,
        tee_id: getTeeIdForRank(p.rank)
      }));
      
      setPlayers(updatedFilteredPlayers);

      // 7. Fetch hole data for both tees
      let holeData = [];
      
      try {
        // First try with tee_ids if they are valid UUIDs
        const validTeeIds = [blueTeeId, whiteTeeId].filter(id => isValidUuid(id));
        
        if (validTeeIds.length > 0) {
          console.log('Fetching hole data with valid tee_ids:', validTeeIds);
          const { data, error } = await supabase
            .from('course_data')
            .select('id, hole_number, par, stroke_index, yardage, tee_id')
            .in('tee_id', validTeeIds)
            .order('hole_number');
            
          if (!error && data && data.length > 0) {
            holeData = data;
            console.log(`Found ${data.length} holes with tee_ids`);
          } else if (error) {
            console.error('Error fetching hole data by tee_ids:', error);
          }
        } else {
          console.log('No valid tee IDs available for hole data query');
        }
        
        // If we didn't get hole data and have a valid course ID, try with course_id as a fallback
        if (!holeData.length && courseId && isValidUuid(courseId)) {
          console.log('Trying to fetch hole data with course ID:', courseId);
          const { data, error } = await supabase
            .from('course_data')
            .select('id, hole_number, par, stroke_index, yardage, tee_id')
            .eq('course_id', courseId)
            .order('hole_number');
            
          if (!error && data && data.length > 0) {
            holeData = data;
            console.log(`Found ${data.length} holes with course_id`);
          } else if (error) {
            console.error('Error fetching hole data by course_id:', error);
          }
        }
        
        // If we still don't have hole data, create default data
        if (!holeData.length) {
          console.log('Generating default hole data');
          // Create realistic default hole data based on typical par 72 course
          const defaultPars = [4, 4, 5, 3, 4, 5, 4, 3, 4]; // Front 9 pars
          const defaultYardages = [380, 410, 520, 170, 390, 510, 400, 180, 420]; // Realistic yardages
          
          holeData = Array.from({ length: 9 }, (_, i) => ({
            id: `default-${i + 1}`,
            hole_number: i + 1,
            par: defaultPars[i],
            stroke_index: i + 1,
            yardage: defaultYardages[i],
            tee_id: null // Don't use invalid UUID strings
          }));
        }
      } catch (error) {
        console.error('Failed to fetch hole data:', error);
        // Generate default hole data as fallback
        holeData = Array.from({ length: 9 }, (_, i) => ({
          id: `default-${i + 1}`,
          hole_number: i + 1,
          par: 4,
          stroke_index: i + 1,
          yardage: 400,
          tee_id: null
        }));
      }
      
      // Group holes by tee_id
      const holesByTee: Record<string, HoleInfo[]> = {};
      
      // Create a default key for holes with no tee_id
      const DEFAULT_TEE_KEY = 'default-tee';
      holesByTee[DEFAULT_TEE_KEY] = [];
      
      if (blueTeeId) holesByTee[blueTeeId] = [];
      if (whiteTeeId) holesByTee[whiteTeeId] = [];
      
      (holeData || []).forEach(h => {
        // If tee_id is null or not in our map, use the default key
        const teeKey = (h.tee_id && holesByTee[h.tee_id]) ? h.tee_id : DEFAULT_TEE_KEY;
        
        holesByTee[teeKey].push({
          id: h.id,
          number: h.hole_number,
          par: h.par,
          stroke_index: h.stroke_index,
          distance: h.yardage,
        });
      });
      
      setHoles(holesByTee);
      
      // 8. Fetch existing scores
      const { data: scoreData, error: scoreError } = await supabase
        .from('scores')
        .select('player_id, opponent_id, hole_number, gross_score')
        .eq('match_id', matchId)
        .in('player_id', [playerId, foundOpponentId]);
      
      if (scoreError) throw scoreError;
      setScores(scoreData || []);
      
      // Set current hole based on scores for this player
      const playerScores = scoreData?.filter(s => s.player_id === playerId) || [];
      if (playerScores.length > 0) {
        const lastScoredHole = Math.max(...playerScores.map(s => s.hole_number));
        const nextHole = lastScoredHole < 9 ? lastScoredHole + 1 : lastScoredHole;
        setCurrentHole(nextHole - holeNumberOffset);
      }
      
    } catch (error) {
      console.error('Error loading match data:', error);
      setError('Failed to load match data');
    } finally {
      setLoading(false);
    }
  };

  // Save a score for the current hole or for a specific hole (landscape mode)
  const saveScore = async (playerId: string, score: number, holeNumberOverride?: number) => {
    if (!matchId) return;
    
    try {
      setSaving(true);
      const holeNumber = holeNumberOverride !== undefined ? holeNumberOverride : (currentHole + holeNumberOffset);
      
      if (isOnline) {
        // Save to Supabase when online
        const { error: saveError } = await supabase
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
      
      // Move to next hole if current player and not in landscape mode
      if (
        !orientation.isLandscape && 
        playerId === route.params?.playerId && 
        currentHole < 9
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
    
    const startHole = ninePlayed === 'front' ? 1 : 10;
    const endHole = ninePlayed === 'front' ? 9 : 18;
    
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
      
      const player1GetsStroke = playerGetsStroke(player1.handicap, hole.stroke_index);
      const player2GetsStroke = playerGetsStroke(player2.handicap, hole.stroke_index);
      
      const player1Net = calculateNetScore(player1Score, player1GetsStroke);
      const player2Net = calculateNetScore(player2Score, player2GetsStroke);
      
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
  
  // Load data on mount
  useEffect(() => {
    loadMatchData();
  }, []);

  // Render based on conditions
  if (!matchId) {
    return <NoMatchIdView />;
  }
  
  if (error) {
    return <ErrorView error={error} onRetry={loadMatchData} />;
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
    const startHole = ninePlayed === 'front' ? 1 : 10;
    const endHole = ninePlayed === 'front' ? 9 : 18;
    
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
      const { error: matchError } = await supabase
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
        const startHole = ninePlayed === 'front' ? 1 : 10;
        const endHole = ninePlayed === 'front' ? 9 : 18;
        
        for (let holeNum = startHole; holeNum <= endHole; holeNum++) {
          const holeInfo = player.tee_id && holes[player.tee_id] ? 
            holes[player.tee_id].find(h => h.number === holeNum) : null;
            
          if (holeInfo) {
            const grossScore = getScore(player.player_id, holeNum);
            const strokeCount = playerGetsStroke(player.handicap, holeInfo.stroke_index);
            const netScore = calculateNetScore(grossScore, strokeCount);
            
            grossTotal += grossScore;
            netTotal += netScore;
          }
        }
        
        // Update player_matches record
        const { error: playerMatchError } = await supabase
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
          playerGetsStroke={playerGetsStroke}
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
        playerGetsStroke={playerGetsStroke}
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
