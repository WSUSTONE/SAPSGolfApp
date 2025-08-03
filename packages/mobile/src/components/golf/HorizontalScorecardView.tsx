import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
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

interface HorizontalScorecardViewProps {
  players: Player[];
  holes: Hole[];
  scores: Score[];
  onScorePress?: (holeNumber: number, playerId: string) => void;
}

export const HorizontalScorecardView: React.FC<HorizontalScorecardViewProps> = ({
  players,
  holes,
  scores,
  onScorePress,
}) => {
  const screenWidth = Dimensions.get('window').width;
  const holeColumnWidth = Math.max(50, (screenWidth - 120) / holes.length);

  const getScore = (holeNumber: number, playerId: string): number | null => {
    const score = scores.find(s => s.holeNumber === holeNumber && s.playerId === playerId);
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

  const calculateTotal = (playerId: string, type: 'gross' | 'net') => {
    let total = 0;
    holes.forEach(hole => {
      const score = getScore(hole.number, playerId);
      if (score) {
        if (type === 'gross') {
          total += score;
        } else {
          // Net calculation would need handicap logic
          total += score;
        }
      }
    });
    return total;
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Scorecard</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.scorecard}>
          {/* Hole Headers */}
          <View style={styles.headerRow}>
            <View style={styles.playerColumn}>
              <Text style={styles.headerText}>Player</Text>
            </View>
            {holes.map(hole => (
              <View key={hole.number} style={[styles.holeColumn, { width: holeColumnWidth }]}>
                <Text style={styles.holeNumber}>{hole.number}</Text>
                <Text style={styles.holePar}>Par {hole.par}</Text>
                <Text style={styles.holeDistance}>{hole.distance}y</Text>
                <Text style={styles.strokeIndex}>SI {hole.strokeIndex}</Text>
              </View>
            ))}
            <View style={styles.totalColumn}>
              <Text style={styles.headerText}>Total</Text>
            </View>
          </View>

          {/* Player Rows */}
          {players.map(player => (
            <View key={player.id} style={styles.playerRow}>
              <View style={styles.playerColumn}>
                <Text style={styles.playerName}>{player.name}</Text>
                <Text style={styles.playerHandicap}>HCP: {player.handicap}</Text>
              </View>
              
              {holes.map(hole => {
                const score = getScore(hole.number, player.id);
                return (
                  <TouchableOpacity
                    key={hole.number}
                    style={[styles.scoreCell, { width: holeColumnWidth }]}
                    onPress={() => onScorePress?.(hole.number, player.id)}
                  >
                    {score ? (
                      <Text style={[
                        styles.scoreText,
                        { color: getScoreColor(score, hole.par) }
                      ]}>
                        {score}
                      </Text>
                    ) : (
                      <Text style={styles.emptyScore}>-</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
              
              <View style={styles.totalColumn}>
                <Text style={styles.totalText}>{calculateTotal(player.id, 'gross')}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    padding: Spacing.md,
    backgroundColor: Colors.primary,
    alignItems: 'center',
  },
  title: {
    ...createTextStyle('h1', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  scorecard: {
    backgroundColor: Colors.cardBackground,
    margin: Spacing.sm,
    borderRadius: 8,
    elevation: 2,
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primaryLight,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  playerColumn: {
    width: 120,
    padding: Spacing.sm,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    justifyContent: 'center',
  },
  holeColumn: {
    padding: Spacing.xs,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
    alignItems: 'center',
    minHeight: 80,
    justifyContent: 'center',
  },
  totalColumn: {
    width: 80,
    padding: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    ...createTextStyle('body', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
    textAlign: 'center',
  },
  holeNumber: {
    ...createTextStyle('h3', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  holePar: {
    ...createTextStyle('caption', 'textOnPrimary'),
    marginTop: 2,
  },
  holeDistance: {
    ...createTextStyle('caption', 'textOnPrimary'),
    fontSize: 11,
  },
  strokeIndex: {
    ...createTextStyle('caption', 'textOnPrimary'),
    fontSize: 10,
  },
  playerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    minHeight: 60,
  },
  playerName: {
    ...createTextStyle('body', 'textPrimary'),
    fontWeight: Typography.fontWeight.semibold,
  },
  playerHandicap: {
    ...createTextStyle('caption', 'textSecondary'),
    marginTop: 2,
  },
  scoreCell: {
    padding: Spacing.sm,
    borderRightWidth: 1,
    borderRightColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 60,
  },
  scoreText: {
    ...createTextStyle('h3', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  emptyScore: {
    ...createTextStyle('h3', 'textLight'),
  },
  totalText: {
    ...createTextStyle('h2', 'textPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
});
