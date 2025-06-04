import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import HoleScoreInput,{ HoleInfo, PlayerMatchInfo } from './HoleScoreInput';
import ScoreHeader,{ ScoreData } from './ScoreHeader';

interface ScorecardTableViewProps {
  players: PlayerMatchInfo[];
  holes: Record<string, HoleInfo[]>;
  scores: ScoreData[];
  ninePlayed: 'front' | 'back';
  playerId: string;
  getScore: (pid: string, holeNum: number) => number;
  saveScore: (playerId: string, score: number, holeNumberOverride?: number) => Promise<void>;
  playerGetsStroke: (handicap: number, strokeIndex: number) => number;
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
  playerGetsStroke,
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
    const startHole = ninePlayed === 'front' ? 1 : 10;
    const endHole = ninePlayed === 'front' ? 9 : 18;
    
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
              <Text style={styles.tableSubText}>Par {hole.par}</Text>
              <Text style={styles.tableSubText}>{hole.distance}y</Text>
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
                  {player.player_name.length > 14 ? player.player_name.substring(0, 14) + '...' : player.player_name}
                </Text>
                <Text style={styles.tableSubText}>
                  HCP: {player.handicap}
                </Text>
              </View>
              
              {visibleHoles.map((hole) => {
                const score = getScore(player.player_id, hole.number);
                const strokeCount = playerGetsStroke(player.handicap, hole.stroke_index);
                
                return (
                  <View 
                    key={`${player.player_id}-${hole.number}`} 
                    style={styles.tableCell}
                  >
                    <Text style={styles.tableScoreText}>
                      {score > 0 ? score : '-'}
                      {strokeCount === 1 ? '*' : ''}
                      {strokeCount === 2 ? '**' : ''}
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
