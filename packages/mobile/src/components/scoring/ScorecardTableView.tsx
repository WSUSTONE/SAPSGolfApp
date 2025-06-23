import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import HoleScoreInput,{ HoleInfo } from './HoleScoreInput';
import ScoreHeader,{ ScoreData } from './ScoreHeader';
import { PlayerScoringData, PlayerMatchInfo } from '../../../../shared/src/types/player';
import { NinePlayed } from '@saps-golf/shared';

interface ScorecardTableViewProps {
  players: PlayerScoringData[];
  holes: Record<string, HoleInfo[]>;
  scores: ScoreData[];
  ninePlayed: NinePlayed;
  playerId: string;
  getScore: (pid: string, holeNum: number) => number;
  saveScore: (playerId: string, score: number, holeNumberOverride?: number) => Promise<void>;
  saving: boolean;
  pointsData: any;
}

const ScorecardTableView: React.FC<ScorecardTableViewProps> = ({
  players,
  holes,
  scores,
  ninePlayed,
  playerId,
  getScore,
  saveScore,
  saving,
  pointsData
}) => {
  if (!players || players.length < 1) {
    return (
      <View style={styles.centered}>
        <Text>No players found for this match</Text>
      </View>
    );
  }

  // Filter holes based on nine_played
  const getVisibleHoles = () => {
    // Get holes for first player with available tee data
    const playerWithTee = players.find(p => p.tee_id && holes[p.tee_id]?.length > 0);
    if (!playerWithTee) return [];
    
    const playerHoles = holes[playerWithTee.tee_id] || [];
    const startHole = ninePlayed === NinePlayed.Front ? 1 : 10;
    const endHole = ninePlayed === NinePlayed.Front ? 9 : 18;
    
    return playerHoles
      .filter(h => h.number >= startHole && h.number <= endHole)
      .sort((a, b) => a.number - b.number);
  };

  const visibleHoles = getVisibleHoles();

  return (
    <ScrollView horizontal>
      <View>
        {/* Table Header */}
        <View style={styles.tableRow}>
          <View style={[styles.tableCell, styles.playerNameCell]}>
            <Text style={styles.tableHeaderText}>Player</Text>
          </View>
          {visibleHoles.map((hole) => (
            <View key={`header_${hole.number}`} style={styles.tableCell}>
              <Text style={styles.tableHeaderText}>{hole.number}</Text>
              <Text style={styles.tableSubText}>{hole.distance}y</Text>
              <Text style={styles.tableSubText}>Par {hole.par}</Text>
              <Text style={styles.tableSubText}>{hole.stroke_index}</Text>
            </View>
          ))}
          <View style={[styles.tableCell, styles.totalCell]}>
            <Text style={styles.tableHeaderText}>Total</Text>
          </View>
          <View style={[styles.tableCell, styles.pointsCell]}>
            <Text style={styles.tableHeaderText}>Points</Text>
          </View>
        </View>

        {/* Player Rows */}
        {players.map((player, index) => {
          const isCurrentPlayer = player.player_id === playerId;
          const playerPoints = pointsData ? 
            (index === 0 ? pointsData.player1 : pointsData.player2) : null;
          
          const playerHandicap = typeof player.handicap === 'number' ? player.handicap : 0;
          let SIsEntitledToStroke_Differential: number[] = [];

          // Determine which SIs get strokes for this player in a 2-player match
          if (players.length === 2) {
            const opponent = players.find(p => p.player_id !== player.player_id);
            if (opponent) {
              const opponentHandicap = typeof opponent.handicap === 'number' ? opponent.handicap : 0;
              const handicapDifference = playerHandicap - opponentHandicap;
              const playerEffectiveStrokes = handicapDifference > 0 ? handicapDifference : 0;

              if (playerEffectiveStrokes > 0 && visibleHoles.length > 0) {
                // Get the SIs of the holes visible on this nine, then sort them to find the hardest ones
                const SIsOnThisNineSorted = [...visibleHoles].map(h => h.stroke_index).sort((a, b) => a - b);
                // The player gets strokes on the 'playerEffectiveStrokes' hardest holes of this nine
                SIsEntitledToStroke_Differential = SIsOnThisNineSorted.slice(0, playerEffectiveStrokes);
              }
            }
          }
          
          return (
            <View 
              key={`player_${player.player_id}`} 
              style={[
                styles.tableRow, 
                isCurrentPlayer ? styles.currentPlayerRow : null
              ]}
            >
              <View style={[styles.tableCell, styles.playerNameCell]}>
                <Text style={styles.tablePlayerText} numberOfLines={1} ellipsizeMode="tail">
                  {player.name.length > 14 ? player.name.substring(0, 14) + '...' : player.name}
                </Text>
                <Text style={styles.tableSubText}>
                  HCP: {player.handicap}
                </Text>
              </View>
              
              {visibleHoles.map((hole) => {
                const score = getScore(player.player_id, hole.number);
                let displayStrokeCount = 0;

                // player object here is from the outer loop over players (not shown in this snippet but assumed)
                if (players.length === 2) {
                  // Differential match: check if player is entitled to a stroke on this hole's SI
                  if (player.entitledSIsForDifferential?.includes(hole.stroke_index)) {
                    displayStrokeCount = 1;
                  }
                } else if (players.length === 1) {
                  // Solo player: use direct stroke count for the hole
                  displayStrokeCount = player.directStrokeCountPerHole?.[hole.number] ?? 0;
                }
                
                return (
                  <View 
                    key={`${player.player_id}-${hole.number}`} 
                    style={styles.tableCell}
                  >
                    <Text style={styles.tableScoreText}>
                      {score > 0 ? score : '-'}
                      {displayStrokeCount === 1 ? '*' : ''}
                      {displayStrokeCount === 2 ? '**' : ''} {/* Retained for solo player if playerGetsStroke returns 2 */}
                    </Text>
                    {pointsData && pointsData.holePoints && (
                      <Text style={styles.tablePointsText}>
                        {(() => {
                          const holePoint = pointsData.holePoints.find(p => p.hole === hole.number);
                          if (!holePoint) return '-';
                          return holePoint[index === 0 ? 'player1Points' : 'player2Points'] || '-';
                        })()}
                      </Text>
                    )}
                  </View>
                );
              })}
              
              <View style={[styles.tableCell, styles.totalCell]}>
                <Text style={styles.tableTotalText}>
                  {playerPoints && typeof playerPoints.totalGross !== 'undefined' ? playerPoints.totalGross : '-'}
                </Text>
                <Text style={styles.tableSubText}>
                  Net: {playerPoints && typeof playerPoints.totalNet !== 'undefined' ? playerPoints.totalNet : '-'} 
                </Text>
              </View>
              
              <View style={[styles.tableCell, styles.pointsCell]}>
                <Text style={[styles.tableTotalText, styles.pointsText]}>
                  {playerPoints && typeof playerPoints.totalPoints !== 'undefined' ? playerPoints.totalPoints : '-'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: '#ddd',
    height: 60, // Fixed height for all rows
    alignItems: 'center',
  },
  tableCell: {
    width: 60,  // Fixed width instead of minWidth
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerNameCell: {
    width: 100,  // Reduced width to better fit with truncated names
    alignItems: 'flex-start',
  },
  tableHeaderText: {
    fontWeight: 'bold',
    fontSize: 14,
    textAlign: 'center',
  },
  tableSubText: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  tablePlayerText: {
    fontWeight: 'bold',
    fontSize: 13,
    width: '100%', // Take full width of the cell
  },
  tableScoreText: {
    fontWeight: 'bold',
    fontSize: 15,
    textAlign: 'center',
    width: '100%', // Ensure consistent width
  },
  tablePointsText: {
    fontSize: 12,
    color: '#007b00',
  },
  tableTotalText: {
    fontWeight: 'bold',
    fontSize: 15,
  },
  pointsText: {
    color: '#1b5e20',
  },
  currentPlayerRow: {
    backgroundColor: '#f0f8ff',
  },
  totalCell: {
    width: 70,  // Slightly wider to accommodate totals
  },
  pointsCell: {
    width: 65,  // Width for the points column
  },
});

export default ScorecardTableView;
