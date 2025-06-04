import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { IconButton, Divider, Badge } from 'react-native-paper';
import { maxScore } from '@saps-golf/shared/utils/scoreCalculation';
import { logComponentRender } from '../../utils/debugLogger';
interface Player {
  player_id: string;
  player_name: string;
  team_name: string;
  handicap: number;
  rank: number;
}

export interface PlayerMatchInfo {
  id: string;
  player_id: string;
  player_name: string;
  team_id: string;
  team_name: string;
  handicap: number;
  nine_played: 'front' | 'back';
  rank: number;
  tee_id: string | null;
}

export interface PointsData {
  holePoints: { hole: number; player1Points: number; player2Points: number }[];
  player1: PlayerMatchInfo & { totalGross: number; totalNet: number; totalPoints: number };
  player2: PlayerMatchInfo & { totalGross: number; totalNet: number; totalPoints: number };
}

export interface HoleInfo {
  id: string;
  number: number;
  par: number;
  stroke_index: number;
  distance: number;
}

interface HoleScoreInputProps {
  player: PlayerMatchInfo;
  currentScore: number;
  hole?: HoleInfo;
  getsStroke: boolean;
  strokeCount?: number; // Optional for backward compatibility
  onSaveScore: (score: number) => void;
  isCurrentPlayer: boolean;
  saving: boolean;
}

const HoleScoreInput: React.FC<HoleScoreInputProps> = ({
  player,
  currentScore,
  hole,
  getsStroke,
  strokeCount = 0, // Default to 0 if not provided
  onSaveScore,
  isCurrentPlayer,
  saving
}) => {
  logComponentRender('HoleScoreInput', { player, currentScore, hole, getsStroke, strokeCount, isCurrentPlayer, saving });
  const [score, setScore] = useState(currentScore);
  
  // Update score when currentScore changes (e.g., when changing holes)
  useEffect(() => {
    setScore(currentScore);
  }, [currentScore, hole?.number]);
  
  // Handle score increment/decrement
  const adjustScore = (amount: number) => {
    // Prevent negative scores
    let newScore = Math.max(0, score + amount);
    
    // Cap score at max allowed (triple bogey)
    if (hole) {
      // strokeCount is already a number, which is compatible with maxScore's parameter type
      // Instead of using strokeCount directly, we need to ensure it's a valid number
      const strokeValue = typeof strokeCount === 'number' ? strokeCount : 0;
      const maxAllowedScore = maxScore(hole.par, strokeValue) + 1; // +1 to allow triple bogey
      newScore = Math.min(newScore, maxAllowedScore);
    }
    
    setScore(newScore);
  };
  
  // Handle score submission
  const submitScore = () => {
    if (score > 0) {
      onSaveScore(score);
    }
  };
  
  // Determine score background color based on relation to par
  const getScoreColor = () => {
    if (!hole || score === 0) return styles.scoreNeutral;
    
    // Calculate strokes in relation to par
    const netScore = getsStroke ? score - 1 : score;
    const relativeToPar = netScore - hole.par;
    
    if (relativeToPar < -1) return styles.scoreEagle;
    if (relativeToPar === -1) return styles.scoreBirdie;
    if (relativeToPar === 0) return styles.scorePar;
    if (relativeToPar === 1) return styles.scoreBogey;
    if (relativeToPar === 2) return styles.scoreDoubleBogey;
    return styles.scoreTriplePlus;
  };
  
  // Use the same control layout for all players, just style differently
  return (
    <View style={[styles.container, isCurrentPlayer ? styles.currentPlayer : styles.nonCurrentPlayer]}>
      {/* Player name first */}
      <Text style={isCurrentPlayer ? styles.currentPlayerLabel : styles.nonCurrentPlayerLabel}>
        {player.player_name}
      </Text>
      
      {/* Score controls: -, score, + */}
      <View style={styles.scoreContainer}>
        <IconButton
          icon="minus"
          size={20}
          onPress={() => adjustScore(-1)}
          disabled={score <= 0 || saving}
          style={styles.scoreButton}
        />
        
        <View>
          {/* Display stroke count if player gets strokes */}
          {(strokeCount && strokeCount > 0) ? (
            <View style={styles.customStrokeBadge}>
              <Text style={styles.customStrokeBadgeText}>{strokeCount}</Text>
            </View>
          ) : null}
          
          <TouchableOpacity
            style={[styles.scoreDisplay, getScoreColor(), getsStroke ? styles.strokeRing : {}]}
            onPress={submitScore}
            disabled={saving || score === 0}
          >
            <Text style={styles.scoreText}>
              {score > 0 ? score : '-'}
            </Text>
          </TouchableOpacity>
        </View>
        
        <IconButton
          icon="plus"
          size={20}
          onPress={() => adjustScore(1)}
          disabled={saving || (hole && score >= maxScore(hole.par, typeof strokeCount === 'number' ? strokeCount : 0) + 1)}
          style={styles.scoreButton}
        />
      </View>
      
      {/* Quick score options */}
      <View style={styles.quickScores}>
        {hole && [
          { value: hole.par - 2, label: 'Eagle' },
          { value: hole.par - 1, label: 'Birdie' },
          { value: hole.par, label: 'Par' },
          { value: hole.par + 1, label: 'Bogey' },
          { value: hole.par + 2, label: 'Dbl' }
        ].map((option) => {
          const handlePress = () => {
            setScore(option.value);
            setTimeout(() => onSaveScore(option.value), 300);
          };
          
          return (
            <TouchableOpacity
              key={option.label}
              style={styles.quickScore}
              onPress={handlePress}
              disabled={saving}
            >
              <Text style={styles.quickScoreText}>
                {option.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 4,
    borderRadius: 8,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
  },
  currentPlayer: {
    backgroundColor: '#e3f2fd',
    borderWidth: 1,
    borderColor: '#bbdefb',
  },
  customStrokeBadge: {
    position: 'absolute',
    top: -8, // Adjust to position correctly over the score display or nearby
    right: -8, // Adjust to position correctly
    backgroundColor: 'tomato', // Example color, similar to Paper Badge default
    borderRadius: 8, // Makes it round
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1, // Ensure it's above other elements
  },
  customStrokeBadgeText: {
    color: 'white',
    fontSize: 10,
    fontWeight: 'bold',
  },
  nonCurrentPlayer: {
    backgroundColor: '#f5f5f5',
    padding: 2,
  },
  nonCurrentPlayerScore: {
    width: 40,
    height: 40,
    marginVertical: 4,
  },
  nonCurrentPlayerLabel: {
    fontSize: 10,
    color: '#666',
    marginTop: 2,
    marginBottom: 4,
  },
  currentPlayerLabel: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 2,
    marginBottom: 4,
  },
  strokeRing: {
    borderWidth: 2,
    borderColor: '#2196f3',
  },
  strokeBadge: {
    backgroundColor: '#2196f3',
    alignSelf: 'center',
    marginBottom: 4,
  },
  strokeCountBadge: {
    position: 'absolute',
    top: -8,
    right: -8,
    zIndex: 10,
    backgroundColor: '#2196f3',
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 4,
  },
  scoreButton: {
    margin: 0,
  },
  scoreDisplay: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 4,
  },
  scoreText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#fff',
  },
  quickScores: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    flexWrap: 'wrap',
    marginVertical: 4,
  },
  quickScore: {
    paddingVertical: 2,
    paddingHorizontal: 4,
    margin: 2,
    borderRadius: 4,
    backgroundColor: '#e0e0e0',
  },
  quickScoreText: {
    fontSize: 10,
  },
  scoreNeutral: {
    backgroundColor: '#9e9e9e',
  },
  scoreEagle: {
    backgroundColor: '#7b1fa2', // Purple for eagle or better
  },
  scoreBirdie: {
    backgroundColor: '#c2185b', // Pink for birdie
  },
  scorePar: {
    backgroundColor: '#388e3c', // Green for par
  },
  scoreBogey: {
    backgroundColor: '#f57c00', // Orange for bogey
  },
  scoreDoubleBogey: {
    backgroundColor: '#e64a19', // Deep orange for double bogey
  },
  scoreTriplePlus: {
    backgroundColor: '#d32f2f', // Red for triple bogey or worse
  },
  divider: {
    marginTop: 8,
  },
});

export default HoleScoreInput;
