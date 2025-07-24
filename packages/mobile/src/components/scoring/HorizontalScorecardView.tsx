import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import {
  PlayerMatchExtended,
  PlayerScores,
  HoleNumber,
  Hole,
  calculateNetScore,
  calculateHolePoints,
} from '@saps-golf/shared';

interface HorizontalScorecardViewProps {
  playerMatch: PlayerMatchExtended;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  holes: Hole[];
  playerStrokeCounts: Map<number, number>;
  opponentStrokeCounts: Map<number, number>;
  canEditScores: boolean;
  editingScore: {
    holeNumber: HoleNumber;
    score: string;
    playerId?: string;
  } | null;
  saving: boolean;
  onScoreClick: (holeNumber: number, score: string, playerId: string) => void;
  onScoreChange: (value: string) => void;
  onScoreSave: (holeNumber: HoleNumber, score: string, playerId: string) => void;
  onEditCancel: () => void;
}

const HorizontalScorecardView: React.FC<HorizontalScorecardViewProps> = ({
  playerMatch,
  playerScores,
  opponentScores,
  holes,
  playerStrokeCounts,
  opponentStrokeCounts,
  canEditScores,
  editingScore,
  saving,
  onScoreClick,
  onScoreChange,
  onScoreSave,
  onEditCancel,
}) => {
  // Calculate totals
  const calculateTotal = (scores: PlayerScores, strokeCounts: Map<number, number>) => {
    let grossTotal = 0;
    let netTotal = 0;
    
    holes.forEach(hole => {
      const score = scores[hole.number as HoleNumber];
      if (score) {
        grossTotal += score;
        const strokeCount = strokeCounts.get(hole.number) || 0;
        netTotal += calculateNetScore(score, strokeCount);
      }
    });
    
    return { gross: grossTotal, net: netTotal };
  };

  const playerTotal = calculateTotal(playerScores, playerStrokeCounts);
  const opponentTotal = calculateTotal(opponentScores, opponentStrokeCounts);

  // Calculate points for each hole
  const calculateHolePointsData = () => {
    return holes.map(hole => {
      const playerScore = playerScores[hole.number as HoleNumber];
      const opponentScore = opponentScores[hole.number as HoleNumber];
      
      if (!playerScore || !opponentScore) {
        return { hole: hole.number, playerPoints: 0, opponentPoints: 0 };
      }

      const playerStrokeCount = playerStrokeCounts.get(hole.number) || 0;
      const opponentStrokeCount = opponentStrokeCounts.get(hole.number) || 0;
      
      const playerNet = calculateNetScore(playerScore, playerStrokeCount);
      const opponentNet = calculateNetScore(opponentScore, opponentStrokeCount);
      
      const points = calculateHolePoints(playerNet, opponentNet);
      
      return {
        hole: hole.number,
        playerPoints: points.player1Points,
        opponentPoints: points.player2Points,
      };
    });
  };

  const holePointsData = calculateHolePointsData();
  const totalPlayerPoints = holePointsData.reduce((sum, hole) => sum + hole.playerPoints, 0);
  const totalOpponentPoints = holePointsData.reduce((sum, hole) => sum + hole.opponentPoints, 0);

  // Render score cell
  const renderScoreCell = (
    holeNumber: number,
    score: number | undefined,
    playerId: string,
    strokeCount: number
  ) => {
    const isEditing = editingScore?.holeNumber === holeNumber && editingScore?.playerId === playerId;
    const scoreText = score ? score.toString() : '';

    if (isEditing) {
      return (
        <View style={styles.editingContainer}>
          <TextInput
            style={styles.scoreInput}
            value={editingScore.score}
            onChangeText={onScoreChange}
            keyboardType="numeric"
            autoFocus
            selectTextOnFocus
            onSubmitEditing={() => {
              if (editingScore) {
                onScoreSave(editingScore.holeNumber, editingScore.score, playerId);
              }
            }}
            onBlur={onEditCancel}
          />
        </View>
      );
    }

    return (
      <TouchableOpacity
        style={[
          styles.scoreCell,
          strokeCount > 0 && styles.strokeHoleCell,
          !canEditScores && styles.disabledCell,
        ]}
        onPress={() => {
          if (canEditScores && !saving) {
            onScoreClick(holeNumber, scoreText, playerId);
          }
        }}
        disabled={!canEditScores || saving}
      >
        <Text style={[
          styles.scoreText,
          strokeCount > 0 && styles.strokeHoleText,
        ]}>
          {scoreText || '-'}
        </Text>
        
        {/* Stroke count badge - only show when stroke count is greater than 1 */}
        {strokeCount > 1 && (
          <View style={styles.strokeBadge}>
            <Text style={styles.strokeBadgeText}>
              {strokeCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView style={styles.container} horizontal showsHorizontalScrollIndicator={false}>
      <View style={styles.table}>
        {/* Header Row */}
        <View style={styles.headerRow}>
          <View style={styles.playerNameCell}>
            <Text style={styles.headerText}>Player</Text>
          </View>
          {holes.map(hole => (
            <View key={hole.number} style={styles.holeHeaderCell}>
              <Text style={styles.holeNumber}>{hole.number}</Text>
              <Text style={styles.holePar}>Par {hole.par}</Text>
            </View>
          ))}
          <View style={styles.totalCell}>
            <Text style={styles.headerText}>Total</Text>
          </View>
        </View>

        {/* Stroke Index Row */}
        <View style={styles.strokeIndexRow}>
          <View style={styles.playerNameCell}>
            <Text style={styles.strokeIndexLabel}>SI</Text>
          </View>
          {holes.map(hole => (
            <View key={hole.number} style={styles.strokeIndexCell}>
              <Text style={styles.strokeIndexText}>{hole.strokeIndex}</Text>
            </View>
          ))}
          <View style={styles.totalCell}>
            <Text style={styles.strokeIndexText}>-</Text>
          </View>
        </View>

        {/* Player Score Row */}
        <View style={styles.scoreRow}>
          <View style={styles.playerNameCell}>
            <Text style={styles.playerName}>{playerMatch.player_name}</Text>
            <Text style={styles.playerHandicap}>HCP: {playerMatch.player_handicap || 0}</Text>
          </View>
          {holes.map(hole => (
            <View key={hole.number} style={styles.scoreCellContainer}>
              {renderScoreCell(
                hole.number,
                playerScores[hole.number as HoleNumber],
                playerMatch.player_id,
                playerStrokeCounts.get(hole.number) || 0
              )}
            </View>
          ))}
          <View style={styles.totalCell}>
            <Text style={styles.totalText}>{playerTotal.gross || 0}</Text>
            <Text style={styles.netText}>Net: {playerTotal.net || 0}</Text>
          </View>
        </View>

        {/* Player Points Row */}
        <View style={styles.pointsRow}>
          <View style={styles.playerNameCell}>
            <Text style={styles.pointsLabel}>Pts</Text>
          </View>
          {holePointsData.map(hole => (
            <View key={hole.hole} style={styles.pointsCell}>
              <Text style={styles.pointsText}>{hole.playerPoints}</Text>
            </View>
          ))}
          <View style={styles.totalCell}>
            <Text style={styles.totalPointsText}>{totalPlayerPoints}</Text>
          </View>
        </View>

        {/* Opponent Score Row */}
        {playerMatch.opponent_id && (
          <>
            <View style={styles.scoreRow}>
              <View style={styles.playerNameCell}>
                <Text style={styles.playerName}>{playerMatch.opponent_name}</Text>
                <Text style={styles.playerHandicap}>HCP: {playerMatch.opponent_handicap || 0}</Text>
              </View>
              {holes.map(hole => (
                <View key={hole.number} style={styles.scoreCellContainer}>
                  {renderScoreCell(
                    hole.number,
                    opponentScores[hole.number as HoleNumber],
                    playerMatch.opponent_id!,
                    opponentStrokeCounts.get(hole.number) || 0
                  )}
                </View>
              ))}
              <View style={styles.totalCell}>
                <Text style={styles.totalText}>{opponentTotal.gross || 0}</Text>
                <Text style={styles.netText}>Net: {opponentTotal.net || 0}</Text>
              </View>
            </View>

            {/* Opponent Points Row */}
            <View style={styles.pointsRow}>
              <View style={styles.playerNameCell}>
                <Text style={styles.pointsLabel}>Pts</Text>
              </View>
              {holePointsData.map(hole => (
                <View key={hole.hole} style={styles.pointsCell}>
                  <Text style={styles.pointsText}>{hole.opponentPoints}</Text>
                </View>
              ))}
              <View style={styles.totalCell}>
                <Text style={styles.totalPointsText}>{totalOpponentPoints}</Text>
              </View>
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  strokeBadge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: '#e74c3c',
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  strokeBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  table: {
    minWidth: 800, // Ensure table is wide enough for horizontal scrolling
  },
  headerRow: {
    flexDirection: 'row',
    backgroundColor: '#f5f5f5',
    borderBottomWidth: 2,
    borderBottomColor: '#356935',
  },
  strokeIndexRow: {
    flexDirection: 'row',
    backgroundColor: '#fafafa',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  scoreRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  pointsRow: {
    flexDirection: 'row',
    backgroundColor: '#f9f9f9',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  playerNameCell: {
    width: 120,
    padding: 6,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
  },
  holeHeaderCell: {
    width: 60,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
  },
  strokeIndexCell: {
    width: 60,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
  },
  scoreCellContainer: {
    width: 60,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
  },
  pointsCell: {
    width: 60,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: '#e0e0e0',
  },
  totalCell: {
    width: 80,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreCell: {
    width: 40,
    height: 40,
    borderRadius: 4,
    backgroundColor: '#f5f5f5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ddd',
  },
  strokeHoleCell: {
    backgroundColor: '#e8f5e8',
    borderColor: '#356935',
  },
  disabledCell: {
    opacity: 0.6,
  },
  editingContainer: {
    width: 40,
    height: 40,
  },
  scoreInput: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    backgroundColor: '#fff',
    borderRadius: 4,
    borderWidth: 2,
    borderColor: '#356935',
  },
  headerText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  holeNumber: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  holePar: {
    fontSize: 12,
    color: '#666',
  },
  strokeIndexLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
  },
  strokeIndexText: {
    fontSize: 12,
    color: '#666',
  },
  playerName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  playerHandicap: {
    fontSize: 12,
    color: '#666',
  },
  pointsLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#356935',
  },
  scoreText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  strokeHoleText: {
    color: '#356935',
  },
  pointsText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#356935',
  },
  totalText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  netText: {
    fontSize: 12,
    color: '#666',
  },
  totalPointsText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#356935',
  },
});

export default HorizontalScorecardView;
