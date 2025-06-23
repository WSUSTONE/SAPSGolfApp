import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card, Chip } from 'react-native-paper';
import { logComponentRender } from '../../utils/debugLogger';
import { PlayerScoringData } from '../../../../shared/src/types/player';
import { NinePlayed } from '@saps-golf/shared';

interface Player {
  player_id: string;
  name: string;
  team_name: string;
  handicap: number;
  totalGross?: number;
  totalNet?: number;
  totalPoints?: number;
}

interface PointsData {
  player1: Player;
  player2: Player;
  holePoints: Array<{
    hole: number;
    player1Points: number;
    player2Points: number;
  }>;
}

export interface ScoreData {
  player_id: string;
  opponent_id: string;
  hole_number: number;
  gross_score: number;
}

interface ScoreHeaderProps {
  matchId: string;
  players: PlayerScoringData[];
  ninePlayed: NinePlayed;
  currentHole: number;
  pointsData: PointsData | null;
}

const ScoreHeader: React.FC<ScoreHeaderProps> = ({
  matchId,
  players,
  ninePlayed,
  currentHole,
  pointsData
}) => {
  logComponentRender('ScoreHeader', { matchId, players, ninePlayed, currentHole, pointsData });
  if (players.length < 2) {
    return (
      <Card style={styles.headerCard}>
        <Text style={styles.headerText}>Match Details</Text>
        <Text>Insufficient player data</Text>
      </Card>
    );
  }

  return (
    <Card style={styles.headerCard}>
      <View style={styles.headerRow}>
        <Text style={styles.headerText}>
          {ninePlayed === NinePlayed.Front ? 'Front 9' : 'Back 9'} • Hole {ninePlayed === NinePlayed.Front ? currentHole : currentHole + 9}
        </Text>
        <Chip 
          mode="outlined" 
          style={[styles.chip, { paddingVertical: 4, paddingHorizontal: 8 }]}
        >
          <Text>{`${players[0].team_name} vs ${players[1].team_name}`}</Text>
        </Chip>
      </View>

      <View style={styles.playerRow}>
        <View style={styles.playerColumn}>
          <Text style={styles.playerName}>{players[0].name}</Text>
          <Text style={styles.handicap}>Handicap: {players[0].handicap}</Text>
          {pointsData && (
            <View style={styles.scoreRow}>
              <Text style={styles.scoreLabel}>Gross: </Text>
              <Text style={styles.scoreValue}>
                {pointsData.player1.totalGross || 0}
              </Text>
              <Text style={styles.scoreLabel}>Net: </Text>
              <Text style={styles.scoreValue}>
                {pointsData.player1.totalNet || 0}
              </Text>
              <Text style={styles.scoreLabel}>Points: </Text>
              <Text style={[styles.scoreValue, styles.pointsText]}>
                {pointsData.player1.totalPoints?.toFixed(1) || '0.0'}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.vsContainer}>
          <Text style={styles.vsText}>vs</Text>
        </View>

        <View style={styles.playerColumn}>
          <Text style={styles.playerName}>{players[1].name}</Text>
          <Text style={styles.handicap}>Handicap: {players[1].handicap}</Text>
          {pointsData && (
            <View style={styles.scoreRow}>
              <Text style={styles.scoreLabel}>Gross: </Text>
              <Text style={styles.scoreValue}>
                {pointsData.player2.totalGross || 0}
              </Text>
              <Text style={styles.scoreLabel}>Net: </Text>
              <Text style={styles.scoreValue}>
                {pointsData.player2.totalNet || 0}
              </Text>
              <Text style={styles.scoreLabel}>Points: </Text>
              <Text style={[styles.scoreValue, styles.pointsText]}>
                {pointsData.player2.totalPoints?.toFixed(1) || '0.0'}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Card>
  );
};

const styles = StyleSheet.create({
  headerCard: {
    padding: 12,
    marginBottom: 8,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  chip: {
    height: 28,
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 12,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  playerColumn: {
    flex: 1,
  },
  vsContainer: {
    width: 30,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
  },
  vsText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#757575',
  },
  playerName: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  handicap: {
    fontSize: 14,
    color: '#757575',
    marginBottom: 4,
  },
  scoreRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginTop: 4,
  },
  scoreLabel: {
    fontSize: 14,
    color: '#757575',
  },
  scoreValue: {
    fontSize: 14,
    fontWeight: 'bold',
    marginRight: 8,
  },
  pointsText: {
    color: '#4caf50',
  },
});

export default ScoreHeader;
