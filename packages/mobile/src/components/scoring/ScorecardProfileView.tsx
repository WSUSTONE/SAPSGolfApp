import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Button, Card, Divider } from 'react-native-paper';
import HoleScoreInput, { HoleInfo, PlayerMatchInfo } from './HoleScoreInput';

interface ScorecardProfileViewProps {
  players: PlayerMatchInfo[];
  currentHole: number;
  holeNumberOffset: number;
  currentHoleInfo?: HoleInfo;
  getScore: (pid: string, holeNum: number) => number;
  saveScore: (playerId: string, score: number, holeNumberOverride?: number) => Promise<void>;
  playerGetsStroke: (handicap: number, strokeIndex: number) => number;
  playerId: string;
  saving: boolean;
  setCurrentHole: (hole: number) => void;
  ninePlayed: 'front' | 'back';
  pointsData: any;
}

const ScorecardProfileView: React.FC<ScorecardProfileViewProps> = ({
  players,
  currentHole,
  holeNumberOffset,
  currentHoleInfo,
  getScore,
  saveScore,
  playerGetsStroke,
  playerId,
  saving,
  setCurrentHole,
  ninePlayed,
  pointsData
}) => {
  const actualHoleNumber = currentHole + holeNumberOffset;
  const currentPlayer = players.find(p => p.player_id === playerId);
  
  if (!currentPlayer) {
    return (
      <View style={styles.centered}>
        <Text>Player not found</Text>
      </View>
    );
  }
  
  const startHole = ninePlayed === 'front' ? 1 : 10;
  const endHole = ninePlayed === 'front' ? 9 : 18;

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
          title={`Hole ${actualHoleNumber}`} 
          subtitle={currentHoleInfo ? 
            `Par ${currentHoleInfo.par} • ${currentHoleInfo.distance}y • SI ${currentHoleInfo.stroke_index}` : 
            'Hole info not available'
          }
        />
        <Card.Content>
          
          {/* Score inputs row */}
          <View style={styles.scoreInputsRow}>
            {players.map((player) => {
              const isCurrentPlayer = player.player_id === playerId;
              const score = getScore(player.player_id, actualHoleNumber);
              const strokeCount = currentHoleInfo ? 
                playerGetsStroke(player.handicap, currentHoleInfo.stroke_index) : 
                0;
              
              return (
                <View key={player.player_id} style={styles.scoreInputContainer}>
                  <HoleScoreInput
                    player={player}
                    currentScore={score}
                    hole={currentHoleInfo}
                    getsStroke={strokeCount > 0}
                    strokeCount={strokeCount}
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
        
        <View style={styles.holeIndicator}>
          {Array.from({ length: 9 }, (_, i) => (
            <Button
              key={i + 1}
              mode={currentHole === i + 1 ? "contained" : "text"}
              compact
              onPress={() => setCurrentHole(i + 1)}
              style={styles.holeButton}
              labelStyle={styles.holeButtonLabel}
            >
              {i + 1 + holeNumberOffset}
            </Button>
          ))}
        </View>
        
        <Button 
          mode="outlined" 
          onPress={handleNextHole}
          disabled={currentHole >= 9}
          style={styles.navButton}
        >
          Next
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
