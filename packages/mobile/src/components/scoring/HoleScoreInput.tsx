import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { IconButton, Divider, Badge } from 'react-native-paper';
import { maxScore } from '@saps-golf/shared/src/utils/scoreCalculation';

interface Player {
  player_id: string;
  player_name: string;
  team_name: string;
  handicap: number;
  rank: number;
}

interface Hole {
  id: string;
  number: number;
  par: number;
  stroke_index: number;
  distance: number;
}

interface HoleScoreInputProps {
  player: Player;
  currentScore: number;
  hole: Hole | undefined;
  getsStroke: boolean;
  onSaveScore: (score: number) => void;
  isCurrentPlayer: boolean;
  saving: boolean;
}

const HoleScoreInput: React.FC<HoleScoreInputProps> = ({
  player,
  currentScore,
  hole,
  getsStroke,
  onSaveScore,
  isCurrentPlayer,
  saving
}) => {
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
      const maxAllowedScore = maxScore(hole.par, getsStroke) + 1; // +1 to allow triple bogey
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
  
  return (
    <View style={[styles.container, isCurrentPlayer ? styles.currentPlayer : {}]}>
      <View style={styles.playerInfo}>
        <Text style={styles.playerName}>{player.player_name}</Text>
        {getsStroke && (
          <Badge size={20} style={styles.strokeBadge}>*</Badge>
        )}
      </View>
      
      <View style={styles.scoreContainer}>
        <IconButton
          icon="minus"
          size={20}
          onPress={() => adjustScore(-1)}
          disabled={score <= 0 || saving}
          style={styles.scoreButton}
        />
        
        <TouchableOpacity
          style={[styles.scoreDisplay, getScoreColor()]}
          onPress={submitScore}
          disabled={saving || score === 0}
        >
          <Text style={styles.scoreText}>
            {score > 0 ? score : '-'}
          </Text>
        </TouchableOpacity>
        
        <IconButton
          icon="plus"
          size={20}
          onPress={() => adjustScore(1)}
          disabled={saving || (hole && score >= maxScore(hole.par, getsStroke) + 1)}
          style={styles.scoreButton}
        />
      </View>
      
      <View style={styles.quickScores}>
        {hole && [
          { value: hole.par - 2, label: 'Eagle' },
          { value: hole.par - 1, label: 'Birdie' },
          { value: hole.par, label: 'Par' },
          { value: hole.par + 1, label: 'Bogey' },
          { value: hole.par + 2, label: 'Dbl' }
        ].map((option) => (
          <TouchableOpacity
            key={option.label}
            style={styles.quickScore}
            onPress={() => {
              setScore(option.value);
              // Auto-submit after a short delay
              setTimeout(() => onSaveScore(option.value), 300);
            }}
            disabled={saving}
          >
            <Text style={styles.quickScoreText}>{option.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      
      <Divider style={styles.divider} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 8,
    padding: 8,
    borderRadius: 8,
  },
  currentPlayer: {
    backgroundColor: 'rgba(76, 175, 80, 0.1)',
  },
  playerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  playerName: {
    fontSize: 16,
    fontWeight: 'bold',
    marginRight: 8,
  },
  strokeBadge: {
    backgroundColor: '#2196f3',
  },
  scoreContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  scoreButton: {
    margin: 0,
  },
  scoreDisplay: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 8,
  },
  scoreText: {
    fontSize: 24,
    fontWeight: 'bold',
    color: 'white',
  },
  scoreNeutral: {
    backgroundColor: '#9e9e9e',
  },
  scoreEagle: {
    backgroundColor: '#f57f17', // dark orange
  },
  scoreBirdie: {
    backgroundColor: '#f44336', // red
  },
  scorePar: {
    backgroundColor: '#4caf50', // green
  },
  scoreBogey: {
    backgroundColor: '#2196f3', // blue
  },
  scoreDoubleBogey: {
    backgroundColor: '#673ab7', // deep purple
  },
  scoreTriplePlus: {
    backgroundColor: '#000000', // black
  },
  quickScores: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  quickScore: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 4,
    backgroundColor: '#e0e0e0',
  },
  quickScoreText: {
    fontSize: 12,
  },
  divider: {
    marginTop: 8,
  },
});

export default HoleScoreInput;
