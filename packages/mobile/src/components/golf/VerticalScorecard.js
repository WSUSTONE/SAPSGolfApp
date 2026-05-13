import React, { useMemo } from 'react';
import { formatPlayerFirstName } from '../../utils/playerNameUtils';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

/**
 * Get score color based on relation to par
 */
const getScoreColor = (score, par) => {
  if (!score || !par) return Colors.textPrimary;
  const diff = score - par;
  if (diff <= -2) return Colors.info; // Eagle or better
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
  // First pass: holes with SI <= handicap get 1 stroke
  let strokes = courseHandicap >= strokeIndex ? 1 : 0;
  // Second pass: if handicap > 18, holes with SI <= (handicap - 18) get another stroke
  if (courseHandicap > 18 && strokeIndex <= (courseHandicap - 18)) {
    strokes += 1;
  }
  return strokes;
};

/**
 * VerticalScorecard - Mobile-optimized vertical hole-by-hole scorecard
 *
 * @param {Array} holes - Course hole data with par, yardage, stroke_index
 * @param {Array} players - Player data with scores
 * @param {Object} teeData - Tee information per player
 * @param {boolean} readOnly - If true, scores cannot be edited
 * @param {Function} onScoreChange - Callback when score changes (playerId, holeNumber, score)
 * @param {string} matchFormat - Match format for display purposes
 */
export default function VerticalScorecard({
  holes = [],
  players = [],
  teeData = {},
  readOnly = true,
  onScoreChange,
  matchFormat = '',
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  // Calculate running totals for each player
  const calculateRunningTotal = (playerId, upToHole) => {
    const player = players.find(p => p.playerId === playerId);
    if (!player?.scores) return null;

    let total = 0;
    for (let i = 1; i <= upToHole; i++) {
      const score = player.scores[i];
      if (score) total += score;
    }
    return total > 0 ? total : null;
  };

  // Get front 9, back 9 totals
  const calculateNineTotals = (playerId, startHole, endHole) => {
    const player = players.find(p => p.playerId === playerId);
    if (!player?.scores) return { gross: null, net: null };

    let gross = 0;
    let net = 0;
    let hasScores = false;

    for (let i = startHole; i <= endHole; i++) {
      const score = player.scores[i];
      if (score) {
        hasScores = true;
        gross += score;

        // Calculate net (score minus handicap strokes)
        const hole = holes.find(h => h.hole_number === i);
        const strokes = getHandicapStrokes(hole?.stroke_index, player.courseHandicap);
        net += Math.max(0, score - strokes);
      }
    }

    return hasScores ? { gross, net } : { gross: null, net: null };
  };

  // Calculate par totals
  const frontPar = holes.filter(h => h.hole_number <= 9).reduce((sum, h) => sum + (h.par || 0), 0);
  const backPar = holes.filter(h => h.hole_number > 9).reduce((sum, h) => sum + (h.par || 0), 0);
  const totalPar = frontPar + backPar;

  if (holes.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>No hole data available</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header with player names */}
      <View style={styles.headerRow}>
        <View style={styles.holeInfoColumn}>
          <Text style={styles.headerLabel}>Hole</Text>
        </View>
        {players.map((player) => (
          <View key={player.playerId} style={styles.playerColumn}>
            <Text style={styles.playerName} numberOfLines={1}>
              {formatPlayerFirstName(player) || 'Player'}
            </Text>
            <Text style={styles.playerHandicap}>
              HCP: {player.courseHandicap ?? '-'}
            </Text>
          </View>
        ))}
      </View>

      {/* Hole rows */}
      {holes.map((hole) => {
        const isNineBreak = hole.hole_number === 10;

        return (
          <React.Fragment key={hole.hole_number}>
            {/* Front 9 summary before hole 10 */}
            {isNineBreak && (
              <View style={styles.summaryRow}>
                <View style={styles.holeInfoColumn}>
                  <Text style={styles.summaryLabel}>OUT</Text>
                  <Text style={styles.summaryPar}>Par {frontPar}</Text>
                </View>
                {players.map((player) => {
                  const totals = calculateNineTotals(player.playerId, 1, 9);
                  return (
                    <View key={player.playerId} style={styles.playerColumn}>
                      <Text style={styles.summaryScore}>
                        {totals.gross ?? '-'}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Hole row */}
            <View style={[styles.holeRow, hole.hole_number % 2 === 0 && styles.holeRowAlt]}>
              {/* Hole info */}
              <View style={styles.holeInfoColumn}>
                <View style={styles.holeNumberContainer}>
                  <Text style={styles.holeNumber}>{hole.hole_number}</Text>
                </View>
                <View style={styles.holeDetails}>
                  <Text style={styles.holePar}>Par {hole.par}</Text>
                  <Text style={styles.holeYardage}>{hole.yardage || '-'} yds</Text>
                  <Text style={styles.holeSI}>SI: {hole.stroke_index}</Text>
                </View>
              </View>

              {/* Player scores */}
              {players.map((player) => {
                const score = player.scores?.[hole.hole_number];
                const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);
                const netScore = score ? Math.max(0, score - strokes) : null;

                return (
                  <View key={player.playerId} style={styles.playerColumn}>
                    {/* Handicap dots */}
                    {strokes > 0 && (
                      <View style={styles.strokeDots}>
                        {Array.from({ length: strokes }).map((_, i) => (
                          <View key={i} style={styles.strokeDot} />
                        ))}
                      </View>
                    )}

                    {/* Score input/display */}
                    {readOnly ? (
                      <View style={[
                        styles.scoreDisplay,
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

                    {/* Net score */}
                    {netScore !== null && netScore !== score && (
                      <Text style={styles.netScore}>({netScore})</Text>
                    )}
                  </View>
                );
              })}
            </View>
          </React.Fragment>
        );
      })}

      {/* Back 9 summary */}
      <View style={styles.summaryRow}>
        <View style={styles.holeInfoColumn}>
          <Text style={styles.summaryLabel}>IN</Text>
          <Text style={styles.summaryPar}>Par {backPar}</Text>
        </View>
        {players.map((player) => {
          const totals = calculateNineTotals(player.playerId, 10, 18);
          return (
            <View key={player.playerId} style={styles.playerColumn}>
              <Text style={styles.summaryScore}>
                {totals.gross ?? '-'}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Total row */}
      <View style={[styles.summaryRow, styles.totalRow]}>
        <View style={styles.holeInfoColumn}>
          <Text style={styles.totalLabel}>TOTAL</Text>
          <Text style={styles.summaryPar}>Par {totalPar}</Text>
        </View>
        {players.map((player) => {
          const front = calculateNineTotals(player.playerId, 1, 9);
          const back = calculateNineTotals(player.playerId, 10, 18);
          const totalGross = (front.gross || 0) + (back.gross || 0);
          const totalNet = (front.net || 0) + (back.net || 0);
          const hasScores = front.gross !== null || back.gross !== null;

          return (
            <View key={player.playerId} style={styles.playerColumn}>
              <Text style={styles.totalScore}>
                {hasScores ? totalGross : '-'}
              </Text>
              {hasScores && totalNet !== totalGross && (
                <Text style={styles.totalNet}>Net: {totalNet}</Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  emptyContainer: {
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
  },

  // Header
  headerRow: {
    flexDirection: 'row',
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  holeInfoColumn: {
    width: 80,
    paddingHorizontal: Spacing.xs,
  },
  headerLabel: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textOnPrimary,
  },
  playerColumn: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
  },
  playerName: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: Colors.textOnPrimary,
  },
  playerHandicap: {
    fontSize: Typography.xs,
    color: Colors.textOnPrimary,
    opacity: 0.8,
  },

  // Hole rows
  holeRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
    alignItems: 'center',
  },
  holeRowAlt: {
    backgroundColor: Colors.gray50,
  },
  holeNumberContainer: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  holeNumber: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: Colors.textOnPrimary,
  },
  holeDetails: {
    marginTop: 2,
  },
  holePar: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  holeYardage: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
  },
  holeSI: {
    fontSize: Typography.xs,
    color: Colors.textTertiary,
  },

  // Stroke dots
  strokeDots: {
    flexDirection: 'row',
    marginBottom: 2,
    gap: 2,
  },
  strokeDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },

  // Score display/input
  scoreDisplay: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  scoreText: {
    fontSize: Typography.lg,
    fontWeight: '600',
  },
  scoreInput: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    textAlign: 'center',
    fontSize: Typography.lg,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.textPrimary,
  },
  netScore: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Summary rows
  summaryRow: {
    flexDirection: 'row',
    backgroundColor: Colors.gray100,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  summaryPar: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  summaryScore: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: colors.textPrimary,
  },

  // Total row
  totalRow: {
    backgroundColor: Colors.primaryLight,
  },
  totalLabel: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  totalScore: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.primary,
  },
  totalNet: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
});
