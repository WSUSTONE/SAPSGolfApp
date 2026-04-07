import React, { useMemo } from 'react';
import { View, Text, TextInput, ScrollView, StyleSheet } from 'react-native';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * Get score color based on relation to par
 */
const getScoreColor = (score, par) => {
  if (!score || !par) return Colors.textPrimary;
  const diff = score - par;
  if (diff <= -2) return Colors.info;
  if (diff === -1) return Colors.success;
  if (diff === 0) return Colors.textPrimary;
  if (diff === 1) return Colors.warning;
  return Colors.error;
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
 * HorizontalScorecard - Traditional horizontal golf scorecard with scrolling
 *
 * @param {Array} holes - Course hole data
 * @param {Array} players - Player data with scores
 * @param {Object} teeData - Tee information per player
 * @param {boolean} readOnly - If true, scores cannot be edited
 * @param {Function} onScoreChange - Callback when score changes
 * @param {string} matchFormat - Match format for display
 */
export default function HorizontalScorecard({
  holes = [],
  players = [],
  teeData = {},
  readOnly = true,
  onScoreChange,
  matchFormat = '',
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Split holes into front and back 9
  const frontNine = holes.filter(h => h.hole_number <= 9).sort((a, b) => a.hole_number - b.hole_number);
  const backNine = holes.filter(h => h.hole_number > 9).sort((a, b) => a.hole_number - b.hole_number);

  // Calculate totals
  const calculateTotals = (playerId, holeList) => {
    const player = players.find(p => p.playerId === playerId);
    if (!player?.scores) return { gross: null, net: null };

    let gross = 0;
    let net = 0;
    let hasScores = false;

    holeList.forEach(hole => {
      const score = player.scores[hole.hole_number];
      if (score) {
        hasScores = true;
        gross += score;
        const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);
        net += Math.max(0, score - strokes);
      }
    });

    return hasScores ? { gross, net } : { gross: null, net: null };
  };

  const frontPar = frontNine.reduce((sum, h) => sum + (h.par || 0), 0);
  const backPar = backNine.reduce((sum, h) => sum + (h.par || 0), 0);
  const totalPar = frontPar + backPar;

  if (holes.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No hole data available</Text>
      </View>
    );
  }

  // Render a nine-hole section
  const renderNineSection = (holeList, label, par) => (
    <View style={styles.nineSection}>
      {/* Header row with hole numbers */}
      <View style={styles.headerRow}>
        <View style={styles.labelCell}>
          <Text style={styles.labelText}>{label}</Text>
        </View>
        {holeList.map(hole => (
          <View key={hole.hole_number} style={styles.holeCell}>
            <Text style={styles.holeNumber}>{hole.hole_number}</Text>
          </View>
        ))}
        <View style={styles.totalCell}>
          <Text style={styles.totalHeaderText}>OUT</Text>
        </View>
      </View>

      {/* Par row */}
      <View style={styles.dataRow}>
        <View style={styles.labelCell}>
          <Text style={styles.rowLabel}>Par</Text>
        </View>
        {holeList.map(hole => (
          <View key={hole.hole_number} style={styles.holeCell}>
            <Text style={styles.parText}>{hole.par}</Text>
          </View>
        ))}
        <View style={styles.totalCell}>
          <Text style={styles.parTotalText}>{par}</Text>
        </View>
      </View>

      {/* Yardage row */}
      <View style={styles.dataRow}>
        <View style={styles.labelCell}>
          <Text style={styles.rowLabel}>Yards</Text>
        </View>
        {holeList.map(hole => (
          <View key={hole.hole_number} style={styles.holeCell}>
            <Text style={styles.yardageText}>{hole.yardage || '-'}</Text>
          </View>
        ))}
        <View style={styles.totalCell}>
          <Text style={styles.yardageTotalText}>
            {holeList.reduce((sum, h) => sum + (h.yardage || 0), 0)}
          </Text>
        </View>
      </View>

      {/* Stroke Index row */}
      <View style={[styles.dataRow, styles.siRow]}>
        <View style={styles.labelCell}>
          <Text style={styles.rowLabel}>SI</Text>
        </View>
        {holeList.map(hole => (
          <View key={hole.hole_number} style={styles.holeCell}>
            <Text style={styles.siText}>{hole.stroke_index}</Text>
          </View>
        ))}
        <View style={styles.totalCell}>
          <Text style={styles.siText}>-</Text>
        </View>
      </View>

      {/* Player score rows */}
      {players.map((player, playerIdx) => {
        const totals = calculateTotals(player.playerId, holeList);

        return (
          <View
            key={player.playerId}
            style={[styles.playerRow, playerIdx % 2 === 1 && styles.playerRowAlt]}
          >
            <View style={styles.labelCell}>
              <Text style={styles.playerName} numberOfLines={1}>
                {player.name?.split(' ')[0] || 'Player'}
              </Text>
              <Text style={styles.playerHcp}>({player.courseHandicap ?? '-'})</Text>
            </View>

            {holeList.map(hole => {
              const score = player.scores?.[hole.hole_number];
              const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);

              return (
                <View key={hole.hole_number} style={styles.holeCell}>
                  {/* Stroke indicator */}
                  {strokes > 0 && (
                    <View style={styles.strokeIndicator}>
                      {strokes >= 2 && <View style={styles.strokeDotSmall} />}
                      <View style={styles.strokeDotSmall} />
                    </View>
                  )}

                  {readOnly ? (
                    <View style={[
                      styles.scoreBox,
                      { backgroundColor: getScoreBgColor(score, hole.par) }
                    ]}>
                      <Text style={[
                        styles.scoreText,
                        { color: getScoreColor(score, hole.par) }
                      ]}>
                        {score ?? '-'}
                      </Text>
                    </View>
                  ) : (
                    <TextInput
                      style={[
                        styles.scoreInput,
                        { backgroundColor: getScoreBgColor(score, hole.par) }
                      ]}
                      value={score?.toString() || ''}
                      onChangeText={(text) => {
                        const newScore = parseInt(text, 10);
                        if (!isNaN(newScore) && newScore > 0 && newScore <= 15) {
                          onScoreChange?.(player.playerId, hole.hole_number, newScore);
                        } else if (text === '') {
                          onScoreChange?.(player.playerId, hole.hole_number, null);
                        }
                      }}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                    />
                  )}
                </View>
              );
            })}

            <View style={styles.totalCell}>
              <Text style={styles.totalScoreText}>
                {totals.gross ?? '-'}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={true}
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
    >
      <View style={styles.scorecardWrapper}>
        {/* Front 9 */}
        {frontNine.length > 0 && renderNineSection(frontNine, 'FRONT', frontPar)}

        {/* Back 9 */}
        {backNine.length > 0 && (
          <View style={styles.backNineContainer}>
            {renderNineSection(backNine, 'BACK', backPar)}
          </View>
        )}

        {/* Grand Total Column */}
        <View style={styles.grandTotalSection}>
          <View style={styles.headerRow}>
            <View style={styles.grandTotalCell}>
              <Text style={styles.totalHeaderText}>TOT</Text>
            </View>
          </View>
          <View style={styles.dataRow}>
            <View style={styles.grandTotalCell}>
              <Text style={styles.parTotalText}>{totalPar}</Text>
            </View>
          </View>
          <View style={styles.dataRow}>
            <View style={styles.grandTotalCell}>
              <Text style={styles.yardageTotalText}>
                {holes.reduce((sum, h) => sum + (h.yardage || 0), 0)}
              </Text>
            </View>
          </View>
          <View style={[styles.dataRow, styles.siRow]}>
            <View style={styles.grandTotalCell}>
              <Text style={styles.siText}>-</Text>
            </View>
          </View>

          {players.map((player, playerIdx) => {
            const frontTotals = calculateTotals(player.playerId, frontNine);
            const backTotals = calculateTotals(player.playerId, backNine);
            const totalGross = (frontTotals.gross || 0) + (backTotals.gross || 0);
            const totalNet = (frontTotals.net || 0) + (backTotals.net || 0);
            const hasScores = frontTotals.gross !== null || backTotals.gross !== null;

            return (
              <View
                key={player.playerId}
                style={[styles.playerRow, playerIdx % 2 === 1 && styles.playerRowAlt]}
              >
                <View style={styles.grandTotalCell}>
                  <Text style={styles.grandTotalScore}>
                    {hasScores ? totalGross : '-'}
                  </Text>
                  {hasScores && totalNet !== totalGross && (
                    <Text style={styles.grandTotalNet}>({totalNet})</Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}

const CELL_WIDTH = 36;
const LABEL_WIDTH = 70;
const TOTAL_WIDTH = 44;

const makeStyles = (colors) => StyleSheet.create({
  container: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  contentContainer: {
    paddingVertical: Spacing.xs,
  },
  scorecardWrapper: {
    flexDirection: 'row',
  },
  emptyContainer: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
  },

  // Nine section
  nineSection: {
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  backNineContainer: {
    borderLeftWidth: 2,
    borderLeftColor: Colors.primary,
  },

  // Header row
  headerRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.xs,
  },
  labelCell: {
    width: LABEL_WIDTH,
    paddingHorizontal: Spacing.xs,
    justifyContent: 'center',
  },
  labelText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.textOnPrimary,
  },
  holeCell: {
    width: CELL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  holeNumber: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textOnPrimary,
  },
  totalCell: {
    width: TOTAL_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  totalHeaderText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.textOnPrimary,
  },

  // Data rows
  dataRow: {
    flexDirection: 'row',
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  siRow: {
    backgroundColor: Colors.gray50,
  },
  rowLabel: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  parText: {
    fontSize: Typography.sm,
    color: colors.textPrimary,
    fontWeight: '500',
  },
  parTotalText: {
    fontSize: Typography.sm,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  yardageText: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  yardageTotalText: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  siText: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
  },

  // Player rows
  playerRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
    alignItems: 'center',
  },
  playerRowAlt: {
    backgroundColor: Colors.gray50,
  },
  playerName: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  playerHcp: {
    fontSize: 10,
    color: colors.textSecondary,
  },

  // Stroke indicator
  strokeIndicator: {
    flexDirection: 'row',
    position: 'absolute',
    top: 0,
    gap: 1,
  },
  strokeDotSmall: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.primary,
  },

  // Score box
  scoreBox: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderLight,
  },
  scoreText: {
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  scoreInput: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm,
    textAlign: 'center',
    fontSize: Typography.sm,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: colors.border,
    padding: 0,
  },

  // Totals
  totalScoreText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },

  // Grand total section
  grandTotalSection: {
    backgroundColor: Colors.primaryLight,
    borderLeftWidth: 2,
    borderLeftColor: Colors.primary,
  },
  grandTotalCell: {
    width: TOTAL_WIDTH + 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  grandTotalScore: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: Colors.primary,
  },
  grandTotalNet: {
    fontSize: 10,
    color: colors.textSecondary,
  },
});
