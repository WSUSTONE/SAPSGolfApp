import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Alert,
} from 'react-native';
import { Colors, Typography, Spacing } from '../../styles/theme';
import { createTextStyle } from '../../styles/styleUtils';

interface Player {
  id: string;
  name: string;
  handicap: number;
}

interface Hole {
  number: number;
  par: number;
  strokeIndex: number;
  distance: number;
}

interface Score {
  holeNumber: number;
  playerId: string;
  strokes: number;
}

interface VerticalHoleViewProps {
  currentHole: Hole;
  players: Player[];
  scores: Score[];
  onScoreChange?: (holeNumber: number, playerId: string, strokes: number) => void;
  onNextHole?: () => void;
  onPreviousHole?: () => void;
}

export const VerticalHoleView: React.FC<VerticalHoleViewProps> = ({
  currentHole,
  players,
  scores,
  onScoreChange,
  onNextHole,
  onPreviousHole,
}) => {
  const screenHeight = Dimensions.get('window').height;
  
  const getScore = (playerId: string): number | null => {
    const score = scores.find(s => s.holeNumber === currentHole.number && s.playerId === playerId);
    return score ? score.strokes : null;
  };

  const getScoreColor = (strokes: number, par: number) => {
    const diff = strokes - par;
    if (diff <= -2) return Colors.success; // Eagle or better
    if (diff === -1) return Colors.info;   // Birdie
    if (diff === 0) return Colors.textPrimary; // Par
    if (diff === 1) return Colors.warning; // Bogey
    return Colors.error; // Double bogey or worse
  };

  const getParColor = (par: number) => {
    switch (par) {
      case 3: return Colors.info;
      case 4: return Colors.success;
      case 5: return Colors.warning;
      default: return Colors.textPrimary;
    }
  };

  const handleScorePress = (playerId: string) => {
    const currentScore = getScore(playerId);
    Alert.prompt(
      'Enter Score',
      `Enter strokes for ${players.find(p => p.id === playerId)?.name}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Save',
          onPress: (value) => {
            const strokes = parseInt(value || '0');
            if (strokes > 0 && strokes <= 15) {
              onScoreChange?.(currentHole.number, playerId, strokes);
            }
          }
        }
      ],
      'plain-text',
      currentScore?.toString() || ''
    );
  };

  return (
    <View style={styles.container}>
      {/* Hole Header */}
      <View style={[styles.holeHeader, { backgroundColor: getParColor(currentHole.par) }]}>
        <View style={styles.holeInfo}>
          <Text style={styles.holeNumber}>Hole {currentHole.number}</Text>
          <Text style={styles.holePar}>Par {currentHole.par}</Text>
        </View>
        <View style={styles.holeDetails}>
          <Text style={styles.holeDistance}>{currentHole.distance} yards</Text>
          <Text style={styles.strokeIndex}>Stroke Index: {currentHole.strokeIndex}</Text>
        </View>
      </View>

      {/* Navigation */}
      <View style={styles.navigation}>
        <TouchableOpacity 
          style={[styles.navButton, currentHole.number === 1 && styles.navButtonDisabled]}
          onPress={onPreviousHole}
          disabled={currentHole.number === 1}
        >
          <Text style={[styles.navButtonText, currentHole.number === 1 && styles.navButtonTextDisabled]}>
            ← Previous
          </Text>
        </TouchableOpacity>
        
        <TouchableOpacity 
          style={[styles.navButton, currentHole.number === 18 && styles.navButtonDisabled]}
          onPress={onNextHole}
          disabled={currentHole.number === 18}
        >
          <Text style={[styles.navButtonText, currentHole.number === 18 && styles.navButtonTextDisabled]}>
            Next →
          </Text>
        </TouchableOpacity>
      </View>

      {/* Player Scores */}
      <View style={styles.playersContainer}>
        {players.map(player => {
          const score = getScore(player.id);
          const getsStroke = player.handicap >= currentHole.strokeIndex;
          
          return (
            <TouchableOpacity
              key={player.id}
              style={styles.playerCard}
              onPress={() => handleScorePress(player.id)}
            >
              <View style={styles.playerInfo}>
                <Text style={styles.playerName}>{player.name}</Text>
                <Text style={styles.playerHandicap}>Handicap: {player.handicap}</Text>
                {getsStroke && (
                  <View style={styles.strokeBadge}>
                    <Text style={styles.strokeText}>Stroke</Text>
                  </View>
                )}
              </View>
              
              <View style={styles.scoreContainer}>
                {score ? (
                  <>
                    <Text style={[
                      styles.scoreDisplay,
                      { color: getScoreColor(score, currentHole.par) }
                    ]}>
                      {score}
                    </Text>
                    <Text style={[
                      styles.scoreDiff,
                      { color: getScoreColor(score, currentHole.par) }
                    ]}>
                      {score === currentHole.par ? 'Par' : 
                       score < currentHole.par ? `${score - currentHole.par}` :
                       `+${score - currentHole.par}`}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.noScore}>Tap to enter score</Text>
                )}
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Quick Score Buttons */}
      <View style={styles.quickScoreContainer}>
        <Text style={styles.quickScoreTitle}>Quick Entry</Text>
        <View style={styles.quickScoreButtons}>
          {[currentHole.par - 2, currentHole.par - 1, currentHole.par, currentHole.par + 1, currentHole.par + 2].map(strokes => (
            <TouchableOpacity
              key={strokes}
              style={[
                styles.quickScoreButton,
                strokes === currentHole.par && styles.quickScoreButtonPar
              ]}
              onPress={() => {
                // For demo, just alert - in real app would set score for current player
                Alert.alert('Quick Score', `Would set score to ${strokes} for current player`);
              }}
            >
              <Text style={[
                styles.quickScoreButtonText,
                strokes === currentHole.par && styles.quickScoreButtonTextPar
              ]}>
                {strokes}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  holeHeader: {
    padding: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  holeInfo: {
    alignItems: 'flex-start',
  },
  holeNumber: {
    ...createTextStyle('h1', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  holePar: {
    ...createTextStyle('h2', 'textOnPrimary'),
    marginTop: Spacing.xs,
  },
  holeDetails: {
    alignItems: 'flex-end',
  },
  holeDistance: {
    ...createTextStyle('h3', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.semibold,
  },
  strokeIndex: {
    ...createTextStyle('body', 'textOnPrimary'),
    marginTop: Spacing.xs,
  },
  navigation: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: Spacing.md,
    backgroundColor: Colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  navButton: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    backgroundColor: Colors.primary,
    borderRadius: 8,
    minWidth: 100,
    alignItems: 'center',
  },
  navButtonDisabled: {
    backgroundColor: Colors.borderLight,
  },
  navButtonText: {
    ...createTextStyle('body', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.semibold,
  },
  navButtonTextDisabled: {
    color: Colors.textLight,
  },
  playersContainer: {
    flex: 1,
    padding: Spacing.md,
  },
  playerCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    minHeight: 80,
  },
  playerInfo: {
    flex: 1,
  },
  playerName: {
    ...createTextStyle('h2', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  playerHandicap: {
    ...createTextStyle('body', 'textSecondary'),
    marginTop: Spacing.xs,
  },
  strokeBadge: {
    backgroundColor: Colors.warning,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: 12,
    marginTop: Spacing.xs,
    alignSelf: 'flex-start',
  },
  strokeText: {
    ...createTextStyle('caption', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  scoreContainer: {
    alignItems: 'center',
    minWidth: 80,
  },
  scoreDisplay: {
    ...createTextStyle('h1', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
    fontSize: 48,
  },
  scoreDiff: {
    ...createTextStyle('body', 'textPrimary'),
    fontWeight: Typography.fontWeight.semibold,
    marginTop: Spacing.xs,
  },
  noScore: {
    ...createTextStyle('body', 'textLight'),
    textAlign: 'center',
  },
  quickScoreContainer: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  quickScoreTitle: {
    ...createTextStyle('body', 'textSecondary'),
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  quickScoreButtons: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  quickScoreButton: {
    backgroundColor: Colors.borderLight,
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickScoreButtonPar: {
    backgroundColor: Colors.primary,
  },
  quickScoreButtonText: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  quickScoreButtonTextPar: {
    color: Colors.textOnPrimary,
  },
});
