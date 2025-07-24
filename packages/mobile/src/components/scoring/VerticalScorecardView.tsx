import React from 'react';
import {
  View,
  Text,
  StyleSheet,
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

interface VerticalScorecardViewProps {
  playerMatch: PlayerMatchExtended;
  playerScores: PlayerScores;
  opponentScores: PlayerScores;
  holes: Hole[];
  currentHole: number; // 0-based index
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
  onPreviousHole: () => void;
  onNextHole: () => void;
}

const VerticalScorecardView: React.FC<VerticalScorecardViewProps> = ({
  playerMatch,
  playerScores,
  opponentScores,
  holes,
  currentHole,
  playerStrokeCounts,
  opponentStrokeCounts,
  canEditScores,
  editingScore,
  saving,
  onScoreClick,
  onScoreChange,
  onScoreSave,
  onEditCancel,
  onPreviousHole,
  onNextHole,
}) => {
  const hole = holes[currentHole];
  if (!hole) return null;

  const holeNumber = hole.number;
  const playerScore = playerScores[holeNumber as HoleNumber];
  const opponentScore = opponentScores[holeNumber as HoleNumber];
  
  const playerStrokeCount = playerStrokeCounts.get(holeNumber) || 0;
  const opponentStrokeCount = opponentStrokeCounts.get(holeNumber) || 0;
  const isPlayerStrokeHole = playerStrokeCount > 0;
  const isOpponentStrokeHole = opponentStrokeCount > 0;
  
  // Debug stroke hole detection in UI component
  console.log(`🎯 VerticalScorecardView DEBUG - Hole ${holeNumber}:`);
  console.log(`🎯 Player: ${playerMatch.player_name} - Stroke Count: ${playerStrokeCount}`);
  console.log(`🎯 Opponent: ${playerMatch.opponent_name} - Stroke Count: ${opponentStrokeCount}`);
  console.log(`🎯 playerStrokeCounts Map:`, Object.fromEntries(playerStrokeCounts));
  console.log(`🎯 opponentStrokeCounts Map:`, Object.fromEntries(opponentStrokeCounts));

  // Calculate net scores and points for this hole
  const playerNet = playerScore ? calculateNetScore(playerScore, playerStrokeCount) : null;
  const opponentNet = opponentScore ? calculateNetScore(opponentScore, opponentStrokeCount) : null;
  
  let holePoints = { playerPoints: 0, opponentPoints: 0 };
  if (playerNet !== null && opponentNet !== null) {
    const points = calculateHolePoints(playerNet, opponentNet);
    holePoints = {
      playerPoints: points.player1Points,
      opponentPoints: points.player2Points,
    };
  }

  // Calculate running totals up to current hole
  const calculateRunningTotal = (scores: PlayerScores, strokeCounts: Map<number, number>) => {
    let grossTotal = 0;
    let netTotal = 0;
    let pointsTotal = 0;
    
    for (let i = 0; i <= currentHole; i++) {
      const h = holes[i];
      if (!h) continue;
      
      const score = scores[h.number as HoleNumber];
      if (score) {
        grossTotal += score;
        const strokeCount = strokeCounts.get(h.number) || 0;
        netTotal += calculateNetScore(score, strokeCount);
      }
    }

    // Calculate points total up to current hole
    for (let i = 0; i <= currentHole; i++) {
      const h = holes[i];
      if (!h) continue;
      
      const pScore = playerScores[h.number as HoleNumber];
      const oScore = opponentScores[h.number as HoleNumber];
      
      if (pScore && oScore) {
        const pStrokeCount = playerStrokeCounts.get(h.number) || 0;
        const oStrokeCount = opponentStrokeCounts.get(h.number) || 0;
        
        const pNet = calculateNetScore(pScore, pStrokeCount);
        const oNet = calculateNetScore(oScore, oStrokeCount);
        
        const points = calculateHolePoints(pNet, oNet);
        if (strokeCounts === playerStrokeCounts) {
          pointsTotal += points.player1Points;
        } else {
          pointsTotal += points.player2Points;
        }
      }
    }
    
    return { gross: grossTotal, net: netTotal, points: pointsTotal };
  };

  const playerRunningTotal = calculateRunningTotal(playerScores, playerStrokeCounts);
  const opponentRunningTotal = calculateRunningTotal(opponentScores, opponentStrokeCounts);

  // Render score input
  const renderScoreInput = (
    score: number | undefined,
    playerId: string,
    strokeCount: number,
    holeNumber: number,
    scoreText: string
  ) => {
    const isEditing = editingScore?.holeNumber === holeNumber && editingScore?.playerId === playerId;

    if (isEditing) {
      return (
        <View style={styles.editingInputContainer}>
          <TextInput
            style={styles.editingInput}
            value={editingScore.score}
            onChangeText={onScoreChange}
            keyboardType="numeric"
            autoFocus
            selectTextOnFocus
            placeholder="Score"
            onSubmitEditing={() => {
              if (editingScore) {
                onScoreSave(editingScore.holeNumber, editingScore.score, playerId);
              }
            }}
          />
          <View style={styles.editingButtons}>
            <TouchableOpacity style={styles.cancelButton} onPress={onEditCancel}>
              <Text style={styles.cancelButtonText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.saveButton}
              onPress={() => {
                if (editingScore) {
                  onScoreSave(editingScore.holeNumber, editingScore.score, playerId);
                }
              }}
            >
              <Text style={styles.saveButtonText}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return (
      <TouchableOpacity
        style={[
          styles.scoreButton,
          strokeCount > 0 && styles.strokeHoleButton,
          !canEditScores && styles.disabledButton,
        ]}
        onPress={() => {
          if (canEditScores && !saving) {
            onScoreClick(holeNumber, scoreText, playerId);
          }
        }}
        disabled={!canEditScores || saving}
      >
        <Text style={[
          styles.scoreButtonText,
          strokeCount && styles.strokeHoleButtonText,
        ]}>
          {scoreText || 'Tap to score'}
        </Text>

        {/* Stroke badge - only shown when stroke count > 1 */}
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
    <View style={styles.container}>
      {/* Hole Navigation */}
      <View style={styles.navigation}>
        <TouchableOpacity
          style={[styles.navButton, currentHole === 0 && styles.disabledNavButton]}
          onPress={onPreviousHole}
          disabled={currentHole === 0}
        >
          <Text style={[styles.navButtonText, currentHole === 0 && styles.disabledNavButtonText]}>
            ← Previous
          </Text>
        </TouchableOpacity>
        
        <View style={styles.holeIndicator}>
          <Text style={styles.holeIndicatorText}>
            Hole {hole.number} of {playerMatch.nine_played === 'back' ? '18' : '9'}
          </Text>
        </View>
        
        <TouchableOpacity
          style={[styles.navButton, currentHole === holes.length - 1 && styles.disabledNavButton]}
          onPress={onNextHole}
          disabled={currentHole === holes.length - 1}
        >
          <Text style={[styles.navButtonText, currentHole === holes.length - 1 && styles.disabledNavButtonText]}>
            Next →
          </Text>
        </TouchableOpacity>
      </View>

      {/* Hole Information */}
      <View style={styles.holeInfo}>
        <View style={styles.holeHeader}>
          <Text style={styles.holeTitle}>Hole {holeNumber}</Text>
          <Text style={styles.holePar}>Par {hole.par}</Text>
        </View>
        <Text style={styles.strokeIndex}>Stroke Index: {hole.strokeIndex}</Text>
      </View>

      {/* Consolidated Scoring Card */}
      <View style={styles.scoringCard}>
        {/* Player Row */}
        <View style={styles.playerRow}>
          <View style={styles.playerInfo}>
            <Text style={styles.playerName}>{playerMatch.player_name}</Text>
            <Text style={styles.playerHandicap}>HCP: {playerMatch.player_handicap || 0}</Text>
            {isPlayerStrokeHole && <Text style={styles.strokeIndicator}>⭐</Text>}
          </View>
          <View style={styles.scoreInputContainer}>
            {renderScoreInput(
              playerScore,
              playerMatch.player_id,
              playerStrokeCount,
              holeNumber,
              playerScore ? playerScore.toString() : ''
            )}
          </View>
          <View style={styles.scoreResults}>
            {playerScore && (
              <>
                <Text style={styles.netScore}>Net: {playerNet}</Text>
                <Text style={styles.holePoints}>Pts: {holePoints.playerPoints}</Text>
              </>
            )}
          </View>
        </View>

        {/* Opponent Row */}
        {playerMatch.opponent_id && (
          <View style={styles.playerRow}>
            <View style={styles.playerInfo}>
              <Text style={styles.playerName}>{playerMatch.opponent_name}</Text>
              <Text style={styles.playerHandicap}>HCP: {playerMatch.opponent_handicap || 0}</Text>
              {isOpponentStrokeHole && <Text style={styles.strokeIndicator}>⭐</Text>}
            </View>
            <View style={styles.scoreInputContainer}>
              {renderScoreInput(
                opponentScore,
                playerMatch.opponent_id,
                opponentStrokeCount,
                holeNumber,
                opponentScore ? opponentScore.toString() : ''
              )}
            </View>
            <View style={styles.scoreResults}>
              {opponentScore && (
                <>
                  <Text style={styles.netScore}>Net: {opponentNet}</Text>
                  <Text style={styles.holePoints}>Pts: {holePoints.opponentPoints}</Text>
                </>
              )}
            </View>
          </View>
        )}

        {/* Running Totals Section */}
        <View style={styles.totalsSection}>
          <Text style={styles.totalsHeader}>Running Totals</Text>
          <View style={styles.totalsRow}>
            <View style={styles.playerTotals}>
              <Text style={styles.totalsPlayerName}>{playerMatch.player_name}</Text>
              <Text style={styles.totalText}>Gross: {playerRunningTotal.gross} | Net: {playerRunningTotal.net} | Pts: {playerRunningTotal.points}</Text>
            </View>
          </View>
          {playerMatch.opponent_id && (
            <View style={styles.totalsRow}>
              <View style={styles.playerTotals}>
                <Text style={styles.totalsPlayerName}>{playerMatch.opponent_name}</Text>
                <Text style={styles.totalText}>Gross: {opponentRunningTotal.gross} | Net: {opponentRunningTotal.net} | Pts: {opponentRunningTotal.points}</Text>
              </View>
            </View>
          )}
        </View>
      </View>

      {/* Hole Result */}
      {playerScore && opponentScore && (
        <View style={styles.holeResult}>
          <Text style={styles.holeResultTitle}>Hole Result:</Text>
          <Text style={styles.holeResultText}>
            {holePoints.playerPoints > holePoints.opponentPoints
              ? `${playerMatch.player_name} wins hole`
              : holePoints.opponentPoints > holePoints.playerPoints
              ? `${playerMatch.opponent_name} wins hole`
              : 'Hole tied'}
          </Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  navButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#356935',
    borderRadius: 6,
    minWidth: 80,
  },
  disabledNavButton: {
    backgroundColor: '#ccc',
  },
  navButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  disabledNavButtonText: {
    color: '#999',
  },
  holeIndicator: {
    flex: 1,
    alignItems: 'center',
  },
  holeIndicatorText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  holeInfo: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  holeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  holeTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  holePar: {
    fontSize: 18,
    fontWeight: '600',
    color: '#356935',
  },
  strokeIndex: {
    fontSize: 14,
    color: '#666',
  },
  scoringCard: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  playerInfo: {
    flex: 2,
    paddingRight: 12,
  },
  scoreInputContainer: {
    flex: 1,
    alignItems: 'center',
  },
  scoreResults: {
    flex: 1.5,
    alignItems: 'flex-end',
  },
  playerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  playerName: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    flex: 1,
  },
  playerHandicap: {
    fontSize: 14,
    color: '#666',
    marginRight: 12,
  },
  strokeIndicator: {
    fontSize: 12,
    color: '#356935',
    fontWeight: '600',
  },
  scoreSection: {
    marginBottom: 16,
  },
  scoreLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  scoreButton: {
    flex: 1,
    backgroundColor: '#f0f0f0',
    borderRadius: 6,
    padding: 16,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 56,
    position: 'relative',
  },
  strokeHoleButton: {
    backgroundColor: '#e8f5e8',
    borderColor: '#356935',
  },
  disabledButton: {
    opacity: 0.6,
  },
  scoreButtonText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  strokeHoleButtonText: {
    color: '#356935',
  },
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
  editingInputContainer: {
    gap: 12,
  },
  editingInput: {
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#356935',
    borderRadius: 8,
    paddingVertical: 16,
    paddingHorizontal: 20,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  editingButtons: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: '#ccc',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  saveButton: {
    flex: 1,
    backgroundColor: '#356935',
    paddingVertical: 12,
    borderRadius: 6,
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: '600',
  },
  saveButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  calculatedScores: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  netScore: {
    fontSize: 16,
    color: '#666',
  },
  holePoints: {
    fontSize: 16,
    fontWeight: '600',
    color: '#356935',
  },
  totalsSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  totalsHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
  },
  totalsRow: {
    marginBottom: 8,
  },
  playerTotals: {
    backgroundColor: '#f9f9f9',
    padding: 10,
    borderRadius: 6,
  },
  totalsPlayerName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 4,
  },
  totalText: {
    fontSize: 12,
    color: '#666',
  },
  holeResult: {
    backgroundColor: '#fff',
    margin: 16,
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  holeResultTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  holeResultText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#356935',
  },
});

export default VerticalScorecardView;
