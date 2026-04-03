import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  useWindowDimensions,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { formatTeeTime } from '../../utils/dateUtils';
import ScorePad from './ScorePad';
import { useTheme } from '../../contexts/ThemeContext';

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
 * Get format display label
 */
const getFormatLabel = (matchFormat) => {
  const format = getHandicapFormat(matchFormat);
  switch (format) {
    case 'best_ball': return 'Best Ball (Best Net Wins)';
    case 'shamble': return 'Shamble (Best Drive, Individual Play)';
    case 'scramble': return 'Scramble (Team Score)';
    default: return 'Individual Match Play';
  }
};

/**
 * Get score color based on relation to par
 * Standard golf colors:
 *  - Under par: red
 *  - Par: blue
 *  - Over par: black
 */
const getScoreColor = (score, par) => {
  if (!score || !par) return Colors.textPrimary;
  const diff = score - par;
  if (diff < 0) return Colors.error;     // Under par = red
  if (diff === 0) return Colors.info;    // Par = blue
  return Colors.textPrimary;             // Over par = black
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
  teamColors = null,
  readOnly = false,
  renderFooter,
  teeTime,
  courseName,
  homeShambleDrives = {},
  awayShambleDrives = {},
  onShambleDriveChange,
  showSaveButton = false,
  onSave,
  saving = false,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [selectedCell, setSelectedCell] = useState(null); // { playerId, holeNumber }
  const [scorePadVisible, setScorePadVisible] = useState(false);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isLandscape = screenWidth > screenHeight;

  // Calculate dynamic cell widths based on screen size
  const { cellWidth, nameCellWidth, totalCellWidth } = useMemo(() => {
    const numHoles = holes.length || 9;
    // Account for safe area insets in landscape, plus extra padding for info bar
    const horizontalPadding = isLandscape 
      ? Math.max(insets.left, 16) + Math.max(insets.right, 16) + 16
      : 0;
    const availableWidth = screenWidth - horizontalPadding;
    
    // Reserve space for name column and total column
    const nameWidth = isLandscape ? 50 : 80;
    const totalWidth = isLandscape ? 36 : 50;
    const remainingWidth = availableWidth - nameWidth - totalWidth;
    
    // Calculate cell width to fit all holes exactly (no max cap to avoid extra space)
    const calculatedCellWidth = Math.floor(remainingWidth / numHoles);
    // Minimum cell width of 26
    const finalCellWidth = Math.max(26, calculatedCellWidth);
    
    return {
      cellWidth: finalCellWidth,
      nameCellWidth: nameWidth,
      totalCellWidth: totalWidth,
    };
  }, [screenWidth, screenHeight, holes.length, isLandscape, insets]);

  const handicapFormat = getHandicapFormat(matchFormat);
  const isTeamFormat = handicapFormat !== 'individual';
  const showTeamBestRow = handicapFormat === 'best_ball' || handicapFormat === 'shamble';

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
    
    // Get team color (from database or defaults)
    const teamColor = isHome 
      ? (teamColors?.home?.primary || Colors.teamHome) 
      : (teamColors?.away?.primary || Colors.teamAway);

    return (
      <View key={player.playerId} style={styles.playerRow}>
        {/* Player name cell - use team color */}
        <View style={[styles.nameCell, { width: nameCellWidth, backgroundColor: teamColor + '15' }]}>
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
          const isSelected =
            selectedCell?.playerId === player.playerId &&
            selectedCell?.holeNumber === hole.hole_number;

          return (
            <TouchableOpacity
              key={hole.hole_number}
              style={[styles.scoreCell, { width: cellWidth }]}
              onPress={() => handleCellPress(player.playerId, hole.hole_number)}
              disabled={readOnly}
            >
              {score ? (
                <View
                  style={[
                    styles.scoreCellContent,
                    isBest && styles.bestScoreCell,
                    isSelected && styles.selectedCell,
                  ]}
                >
                  <Text
                    style={[
                      styles.scoreText,
                      isLandscape && styles.scoreTextCompact,
                      { color: getScoreColor(score, hole.par) },
                    ]}
                  >
                    {score}
                  </Text>
                  {strokes > 0 && net != null && (
                    <Text
                      style={[
                        styles.netCornerText,
                        { color: getScoreColor(net, hole.par) },
                      ]}
                    >
                      {net}
                    </Text>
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

  // Render combined shamble drive selection row for both teams
  const renderCombinedDrivesRow = () => {
    if (handicapFormat !== 'shamble') return null;
    if (homePlayers.length < 2 && awayPlayers.length < 2) return null;
    
    // Get team colors
    const homeColor = teamColors?.home?.primary || Colors.teamHome;
    const awayColor = teamColors?.away?.primary || Colors.teamAway;

    return (
      <View style={styles.driveRow}>
        <View style={[styles.nameCell, { width: nameCellWidth }]}>
          <Text style={styles.driveLabel}>Drive</Text>
        </View>
        {holes.map((hole) => {
          const homeValue = homeShambleDrives?.[hole.hole_number];
          const awayValue = awayShambleDrives?.[hole.hole_number];
          const homeIdx = homeValue ? homePlayers.findIndex((p) => p.playerId === homeValue) : -1;
          const awayIdx = awayValue ? awayPlayers.findIndex((p) => p.playerId === awayValue) : -1;

          const handleHomePress = () => {
            if (readOnly || !onShambleDriveChange || homePlayers.length < 2) return;
            const nextIdx = (homeIdx + 1) % (homePlayers.length + 1);
            const nextValue = nextIdx < homePlayers.length ? homePlayers[nextIdx].playerId : null;
            onShambleDriveChange('home', hole.hole_number, nextValue);
          };

          const handleAwayPress = () => {
            if (readOnly || !onShambleDriveChange || awayPlayers.length < 2) return;
            const nextIdx = (awayIdx + 1) % (awayPlayers.length + 1);
            const nextValue = nextIdx < awayPlayers.length ? awayPlayers[nextIdx].playerId : null;
            onShambleDriveChange('away', hole.hole_number, nextValue);
          };

          return (
            <View key={hole.hole_number} style={[styles.driveCell, { width: cellWidth }]}>
              {/* Home drive indicator */}
              <TouchableOpacity 
                onPress={handleHomePress} 
                disabled={readOnly || homePlayers.length < 2}
                style={styles.driveHalf}
              >
                <Text style={[styles.driveTextCompact, { color: homeColor }]}>
                  {homeIdx >= 0 ? homeIdx + 1 : '—'}
                </Text>
              </TouchableOpacity>
              {/* Away drive indicator */}
              <TouchableOpacity 
                onPress={handleAwayPress} 
                disabled={readOnly || awayPlayers.length < 2}
                style={styles.driveHalf}
              >
                <Text style={[styles.driveTextCompact, { color: awayColor }]}>
                  {awayIdx >= 0 ? awayIdx + 1 : '—'}
                </Text>
              </TouchableOpacity>
            </View>
          );
        })}
        <View style={[styles.totalCell, { width: totalCellWidth }]} />
      </View>
    );
  };

  // Render team best ball row
  const renderTeamBestRow = (teamPlayers, isHome) => {
    const teamTotals = calculateTeamBestBall(teamPlayers);
    const displayName = getTeamDisplayName(teamPlayers, isHome);
    
    // Get team color (from database or defaults)
    const teamColor = isHome 
      ? (teamColors?.home?.primary || Colors.teamHome) 
      : (teamColors?.away?.primary || Colors.teamAway);

    return (
      <View style={[styles.teamBestRow, { backgroundColor: teamColor + '15' }]}>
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

  const formattedTeeTime = formatTeeTime(teeTime);

  // Calculate match status text and color
  const getMatchStatus = () => {
    if (!isTeamFormat || !holeResults) return null;
    const diff = holeResults.homeWins - holeResults.awayWins;
    if (diff === 0) {
      return { text: 'All Square', color: Colors.textSecondary };
    }
    const isHomeLeading = diff > 0;
    const leadingTeamName = isHomeLeading 
      ? (teams.home?.name || 'Home') 
      : (teams.away?.name || 'Away');
    const leadingTeamColor = isHomeLeading 
      ? (teamColors?.home?.primary || Colors.teamHome) 
      : (teamColors?.away?.primary || Colors.teamAway);
    return { text: `${leadingTeamName} +${Math.abs(diff)}`, color: leadingTeamColor };
  };

  const matchStatus = getMatchStatus();

  return (
    <View style={styles.container}>
      {/* Info bar - all on one row: tee time | course | format | match status | icons */}
      <View style={[
        styles.infoBar, 
        { 
          paddingLeft: Math.max(insets.left, Spacing.md) + Spacing.sm, 
          paddingRight: Math.max(insets.right, Spacing.md) + Spacing.sm,
        }
      ]}>
        {formattedTeeTime && (
          <Text style={styles.infoBarText}>⏰ {formattedTeeTime}</Text>
        )}
        {courseName && (
          <Text style={styles.infoBarText} numberOfLines={1}>📍 {courseName}</Text>
        )}
        <Text style={styles.infoBarText} numberOfLines={1}>{getFormatLabel(matchFormat)}</Text>
        {matchStatus && (
          <Text style={[styles.infoBarMatchStatus, { color: matchStatus.color }]}>
            {matchStatus.text}
          </Text>
        )}
        {showSaveButton && onSave ? (
          <TouchableOpacity 
            style={[styles.infoBarSaveButton, saving && styles.infoBarSaveButtonDisabled]} 
            onPress={onSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color={Colors.textOnPrimary} />
            ) : (
              <Text style={styles.infoBarSaveText}>Save</Text>
            )}
          </TouchableOpacity>
        ) : (
          <Text style={styles.rotateHintText}>📱↔️</Text>
        )}
      </View>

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
            {holes.map((hole) => (
              <View key={hole.hole_number} style={[styles.holeCell, { width: cellWidth }]}>
                <Text style={[styles.holeNumber, isLandscape && styles.holeNumberCompact]}>
                  {hole.hole_number}
                </Text>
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
            {holes.map((hole) => (
              <View key={hole.hole_number} style={[styles.parCell, { width: cellWidth }]}>
                <Text style={[styles.parText, isLandscape && styles.parTextCompact]}>{hole.par}</Text>
              </View>
            ))}
            <View style={[styles.totalCell, { width: totalCellWidth }]}>
              <Text style={[styles.parTotal, isLandscape && styles.parTotalCompact]}>{totalPar}</Text>
            </View>
          </View>

          {/* SI row */}
          <View style={styles.siRow}>
            <View style={[styles.nameCell, { width: nameCellWidth }]}>
              <Text style={styles.siLabel}>SI</Text>
            </View>
            {holes.map((hole) => (
              <View key={hole.hole_number} style={[styles.siCell, { width: cellWidth }]}>
                <Text style={styles.siText}>{hole.stroke_index}</Text>
              </View>
            ))}
            <View style={[styles.totalCell, { width: totalCellWidth }]} />
          </View>

          {/* Home team section */}
          {showTeamBestRow && homePlayers.length > 0 && renderTeamBestRow(homePlayers, true)}
          {homePlayers.map((player) => renderPlayerRow(player, true))}

          {/* Away team section */}
          {showTeamBestRow && awayPlayers.length > 0 && renderTeamBestRow(awayPlayers, false)}
          {awayPlayers.map((player) => renderPlayerRow(player, false))}

          {/* Combined drive row for both teams */}
          {renderCombinedDrivesRow()}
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

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background || Colors.background,
  },
  // Info bar - matches hole-by-hole view
  infoBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.backgroundSecondary || Colors.gray100,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight || Colors.borderLight,
    gap: Spacing.sm,
  },
  infoBarText: {
    fontSize: Typography.xs,
    color: colors.textSecondary || Colors.textSecondary,
    fontWeight: '500',
  },
  infoBarMatchStatus: {
    fontSize: Typography.xs,
    fontWeight: '700',
  },
  rotateHintText: {
    fontSize: 14,
    opacity: 0.5,
  },
  infoBarSaveButton: {
    backgroundColor: colors.warning || Colors.warning,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.sm,
  },
  infoBarSaveButtonDisabled: {
    opacity: 0.7,
  },
  infoBarSaveText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: colors.textOnPrimary || Colors.textOnPrimary,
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
    backgroundColor: colors.backgroundSecondary || Colors.backgroundSecondary,
  },
  playerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight || Colors.borderLight,
  },
  teamBestRow: {
    flexDirection: 'row',
    borderBottomWidth: 2,
    borderBottomColor: colors.border || Colors.border,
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
    borderLeftColor: colors.borderLight || Colors.borderLight,
  },
  totalCell: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xs,
    backgroundColor: colors.backgroundSecondary || Colors.backgroundSecondary,
    borderLeftWidth: 1,
    borderLeftColor: colors.border || Colors.border,
  },
  teamDivider: {
    backgroundColor: colors.cardBackground || Colors.cardBackground,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border || Colors.border,
  },
  teamDividerText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: colors.textSecondary || Colors.textSecondary,
    textTransform: 'uppercase',
  },
  headerLabel: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: colors.textOnPrimary || Colors.white,
  },
  holeNumber: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: Colors.white,
  },
  parLabel: {
    fontSize: Typography.xs,
    fontWeight: '500',
    color: colors.primary || Colors.primary,
  },
  parText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.primary || Colors.primary,
  },
  parTotal: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: colors.primary || Colors.primary,
  },
  siLabel: {
    fontSize: 10,
    color: colors.textSecondary || Colors.textSecondary,
  },
  siText: {
    fontSize: 10,
    color: colors.textSecondary || Colors.textSecondary,
  },
  playerName: {
    fontSize: Typography.sm,
    fontWeight: '500',
    color: colors.textPrimary || Colors.textPrimary,
  },
  playerHcp: {
    fontSize: 10,
    color: colors.textSecondary || Colors.textSecondary,
  },
  scoreCellContent: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    position: 'relative',
  },
  scoreText: {
    fontSize: Typography.md,
    fontWeight: '600',
  },
  netCornerText: {
    fontSize: 9,
    position: 'absolute',
    right: 2,
    bottom: 1,
  },
  strokeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.warning || Colors.warning,
    marginTop: 1,
  },
  emptyScore: {
    fontSize: Typography.sm,
    color: colors.textSecondary || Colors.textSecondary,
  },
  totalText: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.textPrimary || Colors.textPrimary,
  },
  netText: {
    fontSize: 10,
    color: colors.textSecondary || Colors.textSecondary,
  },
  driveRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight || Colors.borderLight,
  },
  driveLabel: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: colors.textSecondary || Colors.textSecondary,
  },
  driveCell: {
    width: CELL_WIDTH,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
    borderLeftWidth: 1,
    borderLeftColor: colors.borderLight || Colors.borderLight,
  },
  driveHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 2,
  },
  driveTextCompact: {
    fontSize: 10,
    fontWeight: '700',
  },
  driveText: {
    fontSize: Typography.xs,
    color: colors.textSecondary || Colors.textSecondary,
  },
  driveTextSelected: {
    color: colors.primary || Colors.primary,
    fontWeight: '700',
  },
  bestScoreCell: {
    borderWidth: 2,
    borderColor: colors.success || Colors.success,
    borderRadius: 4,
    marginHorizontal: 1,
  },
  selectedCell: {
    borderWidth: 2,
    borderColor: colors.primary || Colors.primary,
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
    color: colors.textPrimary || Colors.textPrimary,
  },
  teamBestSubLabel: {
    fontSize: 9,
    color: colors.textSecondary || Colors.textSecondary,
  },
  teamBestCell: {
    backgroundColor: colors.backgroundSecondary || Colors.backgroundSecondary,
  },
  teamBestScore: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: colors.textPrimary || Colors.textPrimary,
  },
  winCell: {
    backgroundColor: colors.successLight || Colors.successLight,
  },
  tieCell: {
    backgroundColor: colors.warningLight || Colors.warningLight,
  },
  winText: {
    color: colors.success || Colors.success,
  },
  teamBestTotalCell: {
    backgroundColor: colors.cardBackground || Colors.cardBackground,
  },
  teamBestTotal: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.textPrimary || Colors.textPrimary,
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
    borderTopColor: colors.borderLight || Colors.borderLight,
  },
  footerContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
});
