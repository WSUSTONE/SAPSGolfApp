import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import ScorePad from './ScorePad';

/**
 * Get handicap format from match format string
 */
const getHandicapFormat = (matchFormat) => {
  const lower = (matchFormat || '').toLowerCase();
  if (lower === 'shamble') return 'shamble';
  if (lower.includes('scramble')) return 'scramble';
  if (lower.includes('best_ball') || lower.includes('fourball')) return 'best_ball';
  return 'individual';
};

/**
 * Get score color based on relation to par
 */
const getScoreColor = (score, par) => {
  if (!score || !par) return Colors.textPrimary;
  const diff = score - par;
  if (diff <= -2) return Colors.info;    // Eagle or better
  if (diff === -1) return Colors.success; // Birdie
  if (diff === 0) return Colors.textPrimary; // Par
  if (diff === 1) return Colors.warning; // Bogey
  return Colors.error; // Double bogey or worse
};

/**
 * Get score background color
 */
const getScoreBgColor = (score, par) => {
  if (!score || !par) return 'transparent';
  const diff = score - par;
  if (diff <= -2) return Colors.infoLight;
  if (diff === -1) return Colors.successLight;
  if (diff === 0) return 'transparent';
  if (diff === 1) return Colors.warningLight;
  return Colors.errorLight;
};

/**
 * Calculate handicap strokes for a hole
 */
const getHandicapStrokes = (strokeIndex, courseHandicap) => {
  if (!strokeIndex || courseHandicap === undefined) return 0;
  let strokes = courseHandicap >= strokeIndex ? 1 : 0;
  if (courseHandicap > 18 && strokeIndex <= (courseHandicap - 18)) {
    strokes += 1;
  }
  return strokes;
};

/**
 * TournamentHorizontalView - Traditional horizontal scorecard for tournament matches
 * Supports multiple players per team and various match formats
 */
export default function TournamentHorizontalView({
  holes = [],
  players = [],
  onScoreChange,
  onClose,
  onToggleView,
  matchFormat = 'singles',
  teams = {},
  readOnly = false,
  renderFooter,
}) {
  const [selectedCell, setSelectedCell] = useState(null); // { playerId, holeNumber }
  const [scorePadVisible, setScorePadVisible] = useState(false);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isLandscape = screenWidth > screenHeight;

  // Calculate dynamic cell widths based on screen size
  const { cellWidth, nameCellWidth, totalCellWidth } = useMemo(() => {
    const numHoles = holes.length || 9;
    // Account for safe area insets in landscape
    const availableWidth = screenWidth - (isLandscape ? insets.left + insets.right : 0);
    
    // Reserve space for name column and total column
    const nameWidth = isLandscape ? 70 : 80;
    const totalWidth = isLandscape ? 40 : 50;
    const remainingWidth = availableWidth - nameWidth - totalWidth;
    
    // Calculate cell width to fit all holes
    const calculatedCellWidth = Math.floor(remainingWidth / numHoles);
    // Minimum cell width of 28, maximum of 40
    const finalCellWidth = Math.max(28, Math.min(40, calculatedCellWidth));
    
    return {
      cellWidth: finalCellWidth,
      nameCellWidth: nameWidth,
      totalCellWidth: totalWidth,
    };
  }, [screenWidth, screenHeight, holes.length, isLandscape, insets]);

  const handicapFormat = getHandicapFormat(matchFormat);
  const isTeamFormat = handicapFormat !== 'individual';

  // Split players by team
  const homePlayers = players.filter(p => p.isHome);
  const awayPlayers = players.filter(p => !p.isHome);

  // Get display name for a team/side - use player names if available
  const getTeamDisplayName = (teamPlayers, isHome) => {
    if (teamPlayers.length > 0) {
      if (teamPlayers.length === 1) {
        return teamPlayers[0].name;
      } else {
        // Multiple players - show first names
        return teamPlayers.map(p => p.name?.split(' ')[0] || 'Player').join(' & ');
      }
    }
    const teamName = isHome ? teams.home?.name : teams.away?.name;
    return teamName || (isHome ? 'Home' : 'Away');
  };

  const homeDisplayName = getTeamDisplayName(homePlayers, true);
  const awayDisplayName = getTeamDisplayName(awayPlayers, false);

  // Calculate totals for a player
  const calculateTotals = (player) => {
    let gross = 0;
    let net = 0;
    let hasScores = false;

    holes.forEach(hole => {
      const score = player.scores?.[hole.hole_number];
      if (score) {
        hasScores = true;
        gross += score;
        const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);
        net += Math.max(1, score - strokes);
      }
    });

    return hasScores ? { gross, net } : { gross: null, net: null };
  };

  // Calculate team best ball totals
  const calculateTeamBestBall = (teamPlayers) => {
    let totalBestNet = 0;
    let totalBestGross = 0;
    let hasScores = false;

    holes.forEach(hole => {
      let bestNet = null;
      let bestGross = null;

      teamPlayers.forEach(player => {
        const score = player.scores?.[hole.hole_number];
        if (score) {
          hasScores = true;
          const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);
          const net = Math.max(1, score - strokes);
          if (bestNet === null || net < bestNet) {
            bestNet = net;
            bestGross = score;
          }
        }
      });

      if (bestNet !== null) {
        totalBestNet += bestNet;
        totalBestGross += bestGross;
      }
    });

    return hasScores ? { gross: totalBestGross, net: totalBestNet } : { gross: null, net: null };
  };

  // Get best net for a team on a specific hole
  const getTeamBestNetForHole = (teamPlayers, holeNumber) => {
    let bestNet = null;
    let bestPlayerId = null;

    teamPlayers.forEach(player => {
      const score = player.scores?.[holeNumber];
      if (score) {
        const hole = holes.find(h => h.hole_number === holeNumber);
        const strokes = getHandicapStrokes(hole?.stroke_index, player.courseHandicap);
        const net = Math.max(1, score - strokes);
        if (bestNet === null || net < bestNet) {
          bestNet = net;
          bestPlayerId = player.playerId;
        }
      }
    });

    return { bestNet, bestPlayerId };
  };

  // Calculate hole-by-hole results
  const calculateHoleResults = () => {
    const results = [];
    let homeWins = 0;
    let awayWins = 0;

    holes.forEach(hole => {
      const homeBest = getTeamBestNetForHole(homePlayers, hole.hole_number);
      const awayBest = getTeamBestNetForHole(awayPlayers, hole.hole_number);

      if (homeBest.bestNet !== null && awayBest.bestNet !== null) {
        if (homeBest.bestNet < awayBest.bestNet) {
          results.push('home');
          homeWins++;
        } else if (awayBest.bestNet < homeBest.bestNet) {
          results.push('away');
          awayWins++;
        } else {
          results.push('tie');
        }
      } else {
        results.push(null);
      }
    });

    return { results, homeWins, awayWins };
  };

  const handleCellPress = (playerId, holeNumber) => {
    if (readOnly) return;
    setSelectedCell({ playerId, holeNumber });
    setScorePadVisible(true);
  };

  const confirmScore = (strokes) => {
    if (selectedCell && onScoreChange) {
      onScoreChange(selectedCell.playerId, selectedCell.holeNumber, strokes);
    }
    setScorePadVisible(false);
    setSelectedCell(null);
  };

  const getSelectedScore = () => {
    if (!selectedCell) return null;
    const player = players.find(p => p.playerId === selectedCell.playerId);
    return player?.scores?.[selectedCell.holeNumber] || null;
  };

  // Calculate par totals
  const totalPar = holes.reduce((sum, h) => sum + (h.par || 0), 0);
  const holeResults = isTeamFormat ? calculateHoleResults() : null;

  // Render player row
  const renderPlayerRow = (player, isHome) => {
    const totals = calculateTotals(player);
    const teamPlayers = isHome ? homePlayers : awayPlayers;

    return (
      <View key={player.playerId} style={styles.playerRow}>
        {/* Player name cell */}
        <View style={[styles.nameCell, { width: nameCellWidth }, isHome ? styles.homeBg : styles.awayBg]}>
          <Text style={[styles.playerName, isLandscape && styles.playerNameCompact]} numberOfLines={1}>
            {player.name?.split(' ')[0] || 'Player'}
          </Text>
          <Text style={styles.playerHcp}>({player.courseHandicap ?? '-'})</Text>
        </View>

        {/* Score cells */}
        {holes.map(hole => {
          const score = player.scores?.[hole.hole_number];
          const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);
          const net = score ? Math.max(1, score - strokes) : null;
          const isBest = isTeamFormat && 
            getTeamBestNetForHole(teamPlayers, hole.hole_number).bestPlayerId === player.playerId;

          return (
            <TouchableOpacity
              key={hole.hole_number}
              style={[
                styles.scoreCell,
                { width: cellWidth, backgroundColor: getScoreBgColor(score, hole.par) },
                isBest && styles.bestScoreCell,
                selectedCell?.playerId === player.playerId && 
                  selectedCell?.holeNumber === hole.hole_number && styles.selectedCell,
              ]}
              onPress={() => handleCellPress(player.playerId, hole.hole_number)}
              disabled={readOnly}
            >
              {score ? (
                <View style={styles.scoreCellContent}>
                  <Text style={[styles.scoreText, isLandscape && styles.scoreTextCompact, { color: getScoreColor(score, hole.par) }]}>
                    {score}
                  </Text>
                  {strokes > 0 && (
                    <View style={styles.strokeDot} />
                  )}
                </View>
              ) : (
                <Text style={styles.emptyScore}>-</Text>
              )}
            </TouchableOpacity>
          );
        })}

        {/* Total cell */}
        <View style={[styles.totalCell, { width: totalCellWidth }]}>
          <Text style={[styles.totalText, isLandscape && styles.totalTextCompact]}>{totals.gross ?? '-'}</Text>
          {totals.net !== null && totals.net !== totals.gross && (
            <Text style={styles.netText}>{totals.net}</Text>
          )}
        </View>
      </View>
    );
  };

  // Render team best ball row
  const renderTeamBestRow = (teamPlayers, isHome) => {
    const teamTotals = calculateTeamBestBall(teamPlayers);
    const displayName = getTeamDisplayName(teamPlayers, isHome);

    return (
      <View style={[styles.teamBestRow, isHome ? styles.homeBg : styles.awayBg]}>
        <View style={[styles.nameCell, { width: nameCellWidth }]}>
          <Text style={[styles.teamBestLabel, isLandscape && styles.teamBestLabelCompact]} numberOfLines={1}>{displayName}</Text>
          <Text style={styles.teamBestSubLabel}>Best Ball</Text>
        </View>

        {holes.map(hole => {
          const { bestNet } = getTeamBestNetForHole(teamPlayers, hole.hole_number);
          const result = holeResults?.results[hole.hole_number - 1];
          const isWin = result === (isHome ? 'home' : 'away');
          const isTie = result === 'tie';

          return (
            <View
              key={hole.hole_number}
              style={[
                styles.scoreCell,
                { width: cellWidth },
                styles.teamBestCell,
                isWin && styles.winCell,
                isTie && styles.tieCell,
              ]}
            >
              <Text style={[styles.teamBestScore, isLandscape && styles.teamBestScoreCompact, isWin && styles.winText]}>
                {bestNet ?? '-'}
              </Text>
            </View>
          );
        })}

        <View style={[styles.totalCell, { width: totalCellWidth }, styles.teamBestTotalCell]}>
          <Text style={[styles.teamBestTotal, isLandscape && styles.teamBestTotalCompact]}>{teamTotals.net ?? '-'}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Header - compact in landscape */}
      <View style={[styles.header, isLandscape && styles.headerCompact, { paddingLeft: insets.left + Spacing.md, paddingRight: insets.right + Spacing.md }]}>
        {/* Toggle to Hole View */}
        {onToggleView && (
          <TouchableOpacity onPress={onToggleView} style={styles.toggleButton}>
            <Text style={styles.toggleButtonText}>⛳ Hole</Text>
          </TouchableOpacity>
        )}
        
        <Text style={[styles.headerTitle, isLandscape && styles.headerTitleCompact, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>
          {homeDisplayName} vs {awayDisplayName}
          {isTeamFormat && holeResults && ` (${holeResults.homeWins}-${holeResults.awayWins})`}
        </Text>
        
        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
          <Text style={styles.closeButtonText}>Done</Text>
        </TouchableOpacity>
      </View>

      {/* Match Status - hide in landscape, shown in header */}
      {!isLandscape && isTeamFormat && holeResults && (
        <View style={styles.matchStatus}>
          <Text style={styles.matchStatusText}>
            Holes: {holeResults.homeWins} - {holeResults.awayWins}
          </Text>
        </View>
      )}

      <ScrollView 
        horizontal={!isLandscape} 
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={isLandscape && styles.landscapeContent}
      >
        <View style={isLandscape && { paddingHorizontal: insets.left }}>
          {/* Hole numbers row */}
          <View style={styles.holeRow}>
            <View style={[styles.nameCell, { width: nameCellWidth }]}>
              <Text style={styles.headerLabel}>Hole</Text>
            </View>
            {holes.map(hole => (
              <View key={hole.hole_number} style={[styles.holeCell, { width: cellWidth }]}>
                <Text style={[styles.holeNumber, isLandscape && styles.holeNumberCompact]}>{hole.hole_number}</Text>
              </View>
            ))}
            <View style={[styles.totalCell, { width: totalCellWidth }]}>
              <Text style={styles.headerLabel}>Tot</Text>
            </View>
          </View>

          {/* Par row */}
          <View style={styles.parRow}>
            <View style={[styles.nameCell, { width: nameCellWidth }]}>
              <Text style={styles.parLabel}>Par</Text>
            </View>
            {holes.map(hole => (
              <View key={hole.hole_number} style={[styles.parCell, { width: cellWidth }]}>
                <Text style={[styles.parText, isLandscape && styles.parTextCompact]}>{hole.par}</Text>
              </View>
            ))}
            <View style={[styles.totalCell, { width: totalCellWidth }]}>
              <Text style={[styles.parTotal, isLandscape && styles.parTotalCompact]}>{totalPar}</Text>
            </View>
          </View>

          {/* SI row - hide in landscape to save space */}
          
          <View style={styles.siRow}>
            <View style={[styles.nameCell, { width: nameCellWidth }]}>
              <Text style={styles.siLabel}>SI</Text>
            </View>
            {holes.map(hole => (
              <View key={hole.hole_number} style={[styles.siCell, { width: cellWidth }]}>
                <Text style={styles.siText}>{hole.stroke_index}</Text>
              </View>
            ))}
            <View style={[styles.totalCell, { width: totalCellWidth }]} />
          </View>
        

          {/* Home team section */}
          {homePlayers.map(player => renderPlayerRow(player, true))}
          {isTeamFormat && homePlayers.length > 1 && renderTeamBestRow(homePlayers, true)}

          {/* Away team section */}
          {awayPlayers.map(player => renderPlayerRow(player, false))}
          {isTeamFormat && awayPlayers.length > 1 && renderTeamBestRow(awayPlayers, false)}
        </View>
      </ScrollView>

      {/* Footer (e.g., confirmation section) */}
      {renderFooter && (
        <ScrollView style={styles.footerContainer} contentContainerStyle={styles.footerContent}>
          {renderFooter()}
        </ScrollView>
      )}

      {/* ScorePad Modal */}
      <ScorePad
        visible={scorePadVisible}
        initialValue={getSelectedScore()}
        onConfirm={confirmScore}
        onCancel={() => { setScorePadVisible(false); setSelectedCell(null); }}
      />
    </View>
  );
}

const CELL_WIDTH = 36;
const NAME_CELL_WIDTH = 80;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.primary,
  },
  headerTitle: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.white,
  },
  closeButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
  },
  closeButtonText: {
    fontSize: Typography.md,
    color: Colors.white,
    fontWeight: '600',
  },
  toggleButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: BorderRadius.sm,
  },
  toggleButtonText: {
    fontSize: Typography.sm,
    color: Colors.white,
    fontWeight: '600',
  },
  matchStatus: {
    backgroundColor: Colors.cardBackground,
    paddingVertical: Spacing.xs,
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  matchStatusText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  holeRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
  },
  parRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primaryLight,
  },
  siRow: {
    flexDirection: 'row',
    backgroundColor: Colors.backgroundSecondary,
  },
  playerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  teamBestRow: {
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: Colors.border,
  },
  nameCell: {
    width: NAME_CELL_WIDTH,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
    justifyContent: 'center',
  },
  holeCell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
  },
  parCell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
  },
  siCell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  scoreCell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
    borderLeftWidth: 1,
    borderLeftColor: Colors.borderLight,
  },
  totalCell: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.backgroundSecondary,
    borderLeftWidth: 1,
    borderLeftColor: Colors.border,
  },
  teamDivider: {
    backgroundColor: Colors.cardBackground,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  teamDividerText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
  },
  headerLabel: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.white,
  },
  holeNumber: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: Colors.white,
  },
  parLabel: {
    fontSize: Typography.xs,
    fontWeight: '500',
    color: Colors.primary,
  },
  parText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.primary,
  },
  parTotal: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: Colors.primary,
  },
  siLabel: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  siText: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  playerName: {
    fontSize: Typography.sm,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  playerHcp: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  scoreCellContent: {
    alignItems: 'center',
  },
  scoreText: {
    fontSize: Typography.md,
    fontWeight: '600',
  },
  strokeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.warning,
    marginTop: 1,
  },
  emptyScore: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  totalText: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  netText: {
    fontSize: 10,
    color: Colors.textSecondary,
  },
  bestScoreCell: {
    backgroundColor: Colors.successLight,
  },
  selectedCell: {
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  homeBg: {
    backgroundColor: 'rgba(59, 130, 246, 0.05)',
  },
  awayBg: {
    backgroundColor: 'rgba(239, 68, 68, 0.05)',
  },
  teamBestLabel: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  teamBestSubLabel: {
    fontSize: 9,
    color: Colors.textSecondary,
  },
  teamBestCell: {
    backgroundColor: Colors.backgroundSecondary,
  },
  teamBestScore: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  winCell: {
    backgroundColor: Colors.successLight,
  },
  tieCell: {
    backgroundColor: Colors.warningLight,
  },
  winText: {
    color: Colors.success,
  },
  teamBestTotalCell: {
    backgroundColor: Colors.cardBackground,
  },
  teamBestTotal: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },

  // Landscape/compact styles
  headerCompact: {
    paddingVertical: 6,
  },
  headerTitleCompact: {
    fontSize: 13,
  },
  landscapeContent: {
    flexGrow: 1,
  },
  holeNumberCompact: {
    fontSize: 11,
  },
  parTextCompact: {
    fontSize: 11,
  },
  parTotalCompact: {
    fontSize: 11,
  },
  playerNameCompact: {
    fontSize: 11,
  },
  scoreTextCompact: {
    fontSize: 13,
  },
  totalTextCompact: {
    fontSize: 13,
  },
  teamBestLabelCompact: {
    fontSize: 10,
  },
  teamBestScoreCompact: {
    fontSize: 11,
  },
  teamBestTotalCompact: {
    fontSize: 13,
  },
  footerContainer: {
    maxHeight: 200,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  footerContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
});
