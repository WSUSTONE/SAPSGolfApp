import React, { useState, useEffect, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  ActivityIndicator,
  Alert
} from 'react-native';
import { Button, Card, Divider, IconButton } from 'react-native-paper';
import { useRoute, useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { 
  playerGetsStroke, 
  calculateNetScore, 
  calculateHolePoints,
  calculateTotalPoints
} from '@saps-golf/shared/src/utils/scoreCalculation';
import HoleScoreInput from '../../components/scoring/HoleScoreInput';
import ScoreHeader from '../../components/scoring/ScoreHeader';
import { supabase } from '../../services/supabase';
import { useNetworkStatus } from '../../services/networkService';
import { savePendingScores, loadPendingScores, removePendingScores, PendingScore } from '../../services/offlineStorage';

interface PlayerMatchInfo {
  id: string;
  player_id: string;
  player_name: string;
  team_id: string;
  team_name: string;
  handicap: number;
  nine_played: 'front' | 'back';
  rank: number;
}

interface HoleInfo {
  id: string;
  number: number;
  par: number;
  stroke_index: number;
  distance: number;
}

interface ScoreData {
  player_id: string;
  hole_number: number;
  score: number;
}

const ScorecardScreen = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const { matchId, playerId } = (route.params as { matchId: string; playerId: string }) || { matchId: '', playerId: '' };
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentHole, setCurrentHole] = useState(1);
  const [scores, setScores] = useState<ScoreData[]>([]);
  const [players, setPlayers] = useState<PlayerMatchInfo[]>([]);
  const [holes, setHoles] = useState<HoleInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pendingScores, setPendingScores] = useState<PendingScore[]>([]);
  const { isOnline } = useNetworkStatus();
  
  // Determine which 9 holes we're playing (front or back)
  const ninePlayed = players.find(p => p.player_id === playerId)?.nine_played || 'front';
  const holeNumberOffset = ninePlayed === 'front' ? 0 : 9;
  
  // Get hole info for the current hole
  const currentHoleInfo = holes.find(h => h.number === currentHole + holeNumberOffset);
  
  // Load pending scores from local storage
  useEffect(() => {
    const loadOfflineScores = async () => {
      try {
        const scores = await loadPendingScores(matchId);
        setPendingScores(scores);
      } catch (error) {
        console.error('Error loading offline scores:', error);
      }
    };
    
    loadOfflineScores();
  }, [matchId]);

  // Sync pending scores when back online
  useEffect(() => {
    if (isOnline && pendingScores.length > 0) {
      syncPendingScores();
    }
  }, [isOnline, pendingScores]);

  // Sync pending scores with the server
  const syncPendingScores = async () => {
    if (!isOnline || pendingScores.length === 0) return;
    
    try {
      setSaving(true);
      
      // Group by match ID to handle multiple matches
      const scoresByMatch = pendingScores.reduce((acc, score) => {
        if (!acc[score.match_id]) {
          acc[score.match_id] = [];
        }
        acc[score.match_id].push({
          player_id: score.player_id,
          hole_number: score.hole_number,
          score: score.score
        });
        return acc;
      }, {} as Record<string, { player_id: string, hole_number: number, score: number }[]>);
      
      // Submit scores for each match
      for (const [matchId, scores] of Object.entries(scoresByMatch)) {
        const { error } = await supabase
          .from('scores')
          .upsert(scores.map(s => ({
            ...s,
            match_id: matchId
          })), { onConflict: 'match_id,player_id,hole_number' });
        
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
  };

  // Load match and hole data
  const loadMatchData = async () => {
    try {
      setLoading(true);
      
      // Fetch match details with players
      const { data: matchData, error: matchError } = await supabase
        .from('player_matches')
        .select(`
          id,
          player_id,
          team_id,
          rank,
          nine_played,
          match:match_id(
            id,
            date,
            course:course_id(
              id,
              name
            )
          ),
          player:player_id(
            id,
            name,
            index
          ),
          team:team_id(
            id,
            name
          )
        `)
        .eq('match_id', matchId) as { data: SupabasePlayerMatchResult[] | null, error: any };
        
      if (matchError) throw matchError;
      
      if (!matchData || matchData.length === 0) {
        setError('Match not found');
        setLoading(false);
        return;
      }
      
      // Format player data
      const playerData: PlayerMatchInfo[] = matchData.map(pm => ({
        id: pm.id,
        player_id: pm.player_id,
        player_name: pm.player ? pm.player.name : 'Unknown Player',
        team_id: pm.team_id,
        team_name: pm.team ? pm.team.name : 'Unknown Team',
        handicap: Math.round(pm.player && pm.player.index ? pm.player.index : 0), // This would be the 9-hole handicap
        nine_played: pm.nine_played || 'front',
        rank: pm.rank
      }));
      
      setPlayers(playerData);
      
      // Fetch hole data for the course
      const courseId = matchData[0] && matchData[0].match && matchData[0].match.course ? matchData[0].match.course.id : null;
      
      if (courseId) {
        const { data: holeData, error: holeError } = await supabase
          .from('holes')
          .select('id, number, par, stroke_index, distance')
          .eq('course_id', courseId)
          .order('number');
          
        if (holeError) throw holeError;
        
        setHoles(holeData || []);
      }
      
      // Fetch existing scores
      const { data: scoreData, error: scoreError } = await supabase
        .from('scores')
        .select('player_id, hole_number, score')
        .eq('match_id', matchId);
        
      if (scoreError) throw scoreError;
      
      setScores(scoreData || []);
      
      // Set current hole based on scores for this player
      const playerScores = scoreData?.filter(s => s.player_id === playerId) || [];
      if (playerScores.length > 0) {
        // Find the first hole without a score, or the last hole if all have scores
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
  
  // Save a score for the current hole
  const saveScore = async (playerId: string, score: number) => {
    try {
      setSaving(true);
      
      const holeNumber = currentHole + holeNumberOffset;
      
      if (isOnline) {
        // Save to Supabase when online
        const { error: saveError } = await supabase
          .from('scores')
          .upsert({
            match_id: matchId,
            player_id: playerId,
            hole_number: holeNumber,
            score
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
          score,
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
      const newScores = [...scores.filter(
        s => !(s.player_id === playerId && s.hole_number === holeNumber)
      ), { player_id: playerId, hole_number: holeNumber, score }];
      
      setScores(newScores);
      
      // Move to next hole if current player
      if (playerId === (route.params as any)?.playerId) {
        if (currentHole < 9) {
          setCurrentHole(currentHole + 1);
        } else {
          Alert.alert('Round Complete', 'You have completed all 9 holes.');
        }
      }
      
    } catch (error) {
      console.error('Error saving score:', error);
      setError('Failed to save score. Please try again.');
    } finally {
      setSaving(false);
    }
  };
  
  // Calculate hole points
  const calculatePoints = () => {
    if (players.length !== 2) return null;
    
    const player1 = players[0];
    const player2 = players[1];
    
    const points: { hole: number, player1Points: number, player2Points: number }[] = [];
    let player1TotalGross = 0;
    let player2TotalGross = 0;
    let player1TotalNet = 0;
    let player2TotalNet = 0;
    
    // Calculate points for each hole
    const startHole = ninePlayed === 'front' ? 1 : 10;
    const endHole = ninePlayed === 'front' ? 9 : 18;
    
    for (let holeNumber = startHole; holeNumber <= endHole; holeNumber++) {
      const hole = holes.find(h => h.number === holeNumber);
      if (!hole) continue;
      
      const player1Score = scores.find(
        s => s.player_id === player1.player_id && s.hole_number === holeNumber
      )?.score || 0;
      
      const player2Score = scores.find(
        s => s.player_id === player2.player_id && s.hole_number === holeNumber
      )?.score || 0;
      
      const player1GetsStroke = playerGetsStroke(player1.handicap, hole.stroke_index);
      const player2GetsStroke = playerGetsStroke(player2.handicap, hole.stroke_index);
      
      const player1Net = calculateNetScore(player1Score, player1GetsStroke);
      const player2Net = calculateNetScore(player2Score, player2GetsStroke);
      
      const holePoints = calculateHolePoints(player1Net, player2Net);
      
      points.push({
        hole: holeNumber,
        ...holePoints
      });
      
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
  };
  
  // Get score for a specific player and hole
  const getScore = (playerId: string, holeNumber: number) => {
    return scores.find(
      s => s.player_id === playerId && s.hole_number === holeNumber
    )?.score || 0;
  };
  
  // Load data on mount
  useEffect(() => {
    loadMatchData();
  }, [matchId]);
  
  // Render loading state
  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#4caf50" />
        <Text style={styles.loadingText}>Loading scorecard...</Text>
      </View>
    );
  }
  
  // Render error state
  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>{error}</Text>
        <Button mode="contained" onPress={loadMatchData} style={styles.retryButton}>
          Retry
        </Button>
      </View>
    );
  }
  
  // Calculate points
  const pointsData = calculatePoints();
  
  return (
    <SafeAreaView style={styles.container}>
      <ScoreHeader 
        matchId={matchId} 
        players={players}
        ninePlayed={ninePlayed}
        currentHole={currentHole + holeNumberOffset}
        pointsData={pointsData}
      />
      
      <Card style={styles.holeCard}>
        <Card.Title 
          title={`Hole ${currentHole + holeNumberOffset}`}
          subtitle={`Par ${currentHoleInfo?.par || '?'} • SI ${currentHoleInfo?.stroke_index || '?'}`}
        />
        <Card.Content>
          <View style={styles.holeNav}>
            <IconButton
              icon="chevron-left"
              size={24}
              onPress={() => setCurrentHole(Math.max(1, currentHole - 1))}
              disabled={currentHole === 1}
            />
            <Text style={styles.holeNumber}>{currentHole + holeNumberOffset}</Text>
            <IconButton
              icon="chevron-right"
              size={24}
              onPress={() => setCurrentHole(Math.min(9, currentHole + 1))}
              disabled={currentHole === 9}
            />
          </View>
          
          <Divider style={styles.divider} />
          
          {players.map((player) => {
            const holeNumber = currentHole + holeNumberOffset;
            const hole = holes.find(h => h.number === holeNumber);
            const getsStroke = hole ? playerGetsStroke(player.handicap, hole.stroke_index) : false;
            
            return (
              <HoleScoreInput
                key={player.player_id}
                player={player}
                currentScore={getScore(player.player_id, holeNumber)}
                hole={hole}
                getsStroke={getsStroke}
                onSaveScore={(score) => saveScore(player.player_id, score)}
                isCurrentPlayer={player.player_id === playerId}
                saving={saving}
              />
            );
          })}
        </Card.Content>
      </Card>
      
      <View style={styles.holeNav}>
        {Array.from({ length: 9 }, (_, i) => (
          <TouchableOpacity
            key={i + 1}
            style={[
              styles.holeButton,
              currentHole === i + 1 && styles.currentHoleButton
            ]}
            onPress={() => setCurrentHole(i + 1)}
          >
            <Text style={[
              styles.holeButtonText,
              currentHole === i + 1 && styles.currentHoleText
            ]}>
              {i + 1 + holeNumberOffset}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
      
      <Button 
        mode="contained"
        onPress={() => navigation.goBack()}
        style={styles.doneButton}
      >
        Back to Match
      </Button>
    </SafeAreaView>
  );
};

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
  holeCard: {
    marginVertical: 16,
    elevation: 2,
  },
  holeNav: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 8,
  },
  holeNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    marginHorizontal: 16,
  },
  divider: {
    marginVertical: 16,
  },
  holeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
    margin: 4,
  },
  currentHoleButton: {
    backgroundColor: '#4caf50',
  },
  holeButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  currentHoleText: {
    color: 'white',
  },
  doneButton: {
    marginTop: 24,
    paddingVertical: 8,
  },
});

export default ScorecardScreen;
