import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button, Card, Divider } from 'react-native-paper';
import HoleScoreInput, { HoleInfo } from './HoleScoreInput';
import { logComponentRender } from '../../utils/debugLogger';
import { PlayerScoringData } from '../../types';
import { NinePlayed } from '@saps-golf/shared';

interface ScorecardProfileViewProps {
  players: PlayerScoringData[];
  currentHole: number;
  holeNumberOffset: number;
  currentHoleInfo?: HoleInfo;
  getScore: (pid: string, holeNum: number) => number;
  saveScore: (playerId: string, score: number, holeNumberOverride?: number) => Promise<void>;
  playerId: string;
  saving: boolean;
  setCurrentHole: (hole: number) => void;
  ninePlayed: NinePlayed;
  pointsData: any;
}

const ScorecardProfileView: React.FC<ScorecardProfileViewProps> = ({
  players,
  currentHole,
  holeNumberOffset,
  currentHoleInfo,
  getScore,
  saveScore,
  playerId,
  saving,
  setCurrentHole,
  ninePlayed,
  pointsData
}) => {
  logComponentRender('ScorecardProfileView', { players, currentHole, holeNumberOffset, currentHoleInfo, playerId, saving, ninePlayed, pointsData });
  const actualHoleNumber = currentHole + holeNumberOffset;
  const currentPlayer = players.find(p => p.player_id === playerId);
  
  if (!currentPlayer) {
    return (
      <View style={styles.centered}>
        <Text>Player not found</Text>
      </View>
    );
  }
  
  const startHole = ninePlayed === NinePlayed.Front ? 1 : 10;
  const endHole = ninePlayed === NinePlayed.Front ? 9 : 18;

  const handlePrevHole = () => {
    if (currentHole > 1) {
      setCurrentHole(currentHole - 1);
    }
  };

  const handleNextHole = () => {
    if (currentHole < 9) {
      setCurrentHole(currentHole + 1);
    }
  };

  return (
    <View style={styles.container}>
      {/* Player Score Card */}
      <Card style={styles.scoreCard}>
        <Card.Title 
          title={<Text>{`Hole ${actualHoleNumber}`}</Text>} 
          subtitle={currentHoleInfo ? (
            <Text>
              {`Par ${currentHoleInfo.par} • ${currentHoleInfo.distance}y • SI ${currentHoleInfo.stroke_index}`}
            </Text>
          ) : (
            <Text>Hole info not available</Text>
          )}
        />
        <Card.Content>
          
          {/* Score inputs row */}
          <View style={styles.scoreInputsRow}>
            {players.map((player) => {
              const isCurrentPlayer = player.player_id === playerId;
              const score = getScore(player.player_id, actualHoleNumber);
              let newStrokeCount = 0;
              if (currentHoleInfo && players.length === 2) {
                // Differential match: check if player is entitled to a stroke on this hole's SI
                if (player.entitledSIsForDifferential?.includes(currentHoleInfo.stroke_index)) {
                  newStrokeCount = 1;
                }
              } else if (currentHoleInfo && players.length === 1) {
                // Solo player: use direct stroke count for the hole
                // actualHoleNumber is defined earlier as currentHole + holeNumberOffset
                newStrokeCount = player.directStrokeCountPerHole?.[actualHoleNumber] ?? 0;
              }
              // Note: The HoleScoreInput component expects strokeCount to be 0, 1, or 2.
              // directStrokeCountPerHole already provides this. For differential, it's 0 or 1.
              // --- End New Differential Handicap Logic ---
              
              return (
                <View key={player.player_id} style={styles.scoreInputContainer}>
                  <HoleScoreInput
                    player={player}
                    currentScore={score}
                    hole={currentHoleInfo}
                    getsStroke={newStrokeCount > 0} // Use newStrokeCount
                    strokeCount={newStrokeCount}    // Use newStrokeCount
                    onSaveScore={(newScore) => saveScore(player.player_id, newScore)}
                    isCurrentPlayer={isCurrentPlayer}
                    saving={saving}
                  />
                </View>
              );
            })}
          </View>
        </Card.Content>
      </Card>
      
      {/* Hole Navigation */}
      <View style={styles.holeNav}>
        <Button 
          mode="outlined" 
          onPress={handlePrevHole}
          disabled={currentHole <= 1}
          style={styles.navButton}
        >
          Previous
        </Button>
        

        
        <Button 
          mode="outlined" 
          onPress={handleNextHole}
          disabled={currentHole >= 9}
          style={styles.navButton}
        >
          <Text key={`next-text-${currentHole}`}>Next</Text>
        </Button>
      </View>
      
      {/* Note: Match Summary removed - already shown in ScoreHeader */}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreCard: {
    marginBottom: 16,
  },
  strokeIndicatorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  strokeIndicator: {
    fontSize: 14,
    color: '#666',
    paddingHorizontal: 8,
  },
  scoreInputsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  scoreInputContainer: {
    alignItems: 'center',
    minWidth: 80,
  },
  playerName: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  currentPlayerName: {
    color: '#2196f3',
  },
  scoreDisplay: {
    width: 60,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreText: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  holeNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  navButton: {
    minWidth: 100,
  },
  holeIndicator: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    flex: 1,
  },
  holeButton: {
    margin: 2,
    minWidth: 30,
  },
  holeButtonLabel: {
    fontSize: 12,
    margin: 0,
  },
  divider: {
    marginVertical: 8,
  },
});

export default ScorecardProfileView;
