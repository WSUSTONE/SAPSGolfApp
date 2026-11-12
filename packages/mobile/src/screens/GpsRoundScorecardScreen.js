import React, { useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useTheme } from '../contexts/ThemeContext';
import { Spacing, Typography, BorderRadius } from '../styles/CommonStyles';

function relToPar(score, par) {
  if (score == null || par == null) return '-';
  const diff = score - par;
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

export default function GpsRoundScorecardScreen({ route, navigation }) {
  const { scores, holePars, holeCount = 18, courseName, currentHole } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const holes = Array.from({ length: holeCount }, (_, i) => i + 1);
  const front = holes.slice(0, 9);
  const back = holes.slice(9, 18);

  const totalScore = holes.reduce((sum, h) => sum + (scores[h] ?? 0), 0);
  const totalPar = holes.reduce((sum, h) => sum + (holePars[h] ?? 0), 0);
  const enteredHoles = holes.filter((h) => scores[h] != null).length;

  const totalDiff = totalScore - totalPar;
  const totalDiffStr = totalDiff > 0 ? `+${totalDiff}` : totalDiff === 0 ? 'E' : `${totalDiff}`;

  const HoleRow = ({ hole }) => {
    const score = scores[hole];
    const par = holePars[hole];
    const diff = score != null && par != null ? score - par : null;
    const isActive = hole === currentHole;

    const cellBg = () => {
      if (score == null) return 'transparent';
      if (diff < -1) return colors.success;
      if (diff === -1) return colors.success + 'bb';
      if (diff === 0) return 'transparent';
      if (diff === 1) return colors.warning + '44';
      return colors.error + '44';
    };

    const scoreColor = () => {
      if (score == null) return colors.textLight;
      if (diff < 0) return colors.success;
      if (diff === 0) return colors.textPrimary;
      if (diff === 1) return colors.warning;
      return colors.error;
    };

    return (
      <TouchableOpacity
        style={[styles.holeRow, isActive && styles.holeRowActive]}
        onPress={() => navigation.goBack()}
        activeOpacity={0.6}
      >
        <View style={styles.holeCell}>
          <Text style={[styles.holeCellText, isActive && { color: colors.primary, fontWeight: '700' }]}>
            {hole}
          </Text>
        </View>
        <View style={styles.parCell}>
          <Text style={styles.parCellText}>{par ?? '-'}</Text>
        </View>
        <View style={[styles.scoreCell, { backgroundColor: cellBg() }]}>
          <Text style={[styles.scoreCellText, { color: scoreColor() }]}>
            {score ?? '-'}
          </Text>
        </View>
        <View style={styles.diffCell}>
          <Text style={[styles.diffCellText, { color: scoreColor() }]}>
            {score != null ? relToPar(score, par) : ''}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  const SectionTotal = ({ label, holeRange }) => {
    const s = holeRange.reduce((sum, h) => scores[h] != null ? sum + scores[h] : sum, 0);
    const p = holeRange.reduce((sum, h) => holePars[h] != null ? sum + holePars[h] : sum, 0);
    const entered = holeRange.filter((h) => scores[h] != null).length;
    const diff = s - p;
    const diffStr = entered === 0 ? '-' : diff > 0 ? `+${diff}` : diff === 0 ? 'E' : `${diff}`;
    return (
      <View style={styles.totalRow}>
        <View style={styles.holeCell}><Text style={styles.totalLabel}>{label}</Text></View>
        <View style={styles.parCell}><Text style={styles.totalValue}>{p || '-'}</Text></View>
        <View style={styles.scoreCell}><Text style={styles.totalValue}>{entered > 0 ? s : '-'}</Text></View>
        <View style={styles.diffCell}>
          <Text style={[styles.totalValue, {
            color: entered === 0 ? colors.textSecondary
              : diff < 0 ? colors.success
              : diff === 0 ? colors.textPrimary
              : colors.error
          }]}>{diffStr}</Text>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Course header */}
      <View style={styles.header}>
        <Text style={styles.courseName} numberOfLines={1}>{courseName}</Text>
        <View style={styles.summaryRow}>
          <View style={styles.summaryChip}>
            <Text style={styles.summaryChipLabel}>Score</Text>
            <Text style={styles.summaryChipValue}>{enteredHoles > 0 ? totalScore : '-'}</Text>
          </View>
          <View style={styles.summaryChip}>
            <Text style={styles.summaryChipLabel}>Par</Text>
            <Text style={styles.summaryChipValue}>{totalPar || '-'}</Text>
          </View>
          <View style={[styles.summaryChip, styles.summaryChipHighlight]}>
            <Text style={[styles.summaryChipLabel, { color: colors.textOnPrimary }]}>+/−</Text>
            <Text style={[styles.summaryChipValue, {
              color: colors.textOnPrimary,
              fontSize: Typography.xl,
            }]}>
              {enteredHoles > 0 ? totalDiffStr : '-'}
            </Text>
          </View>
          <View style={styles.summaryChip}>
            <Text style={styles.summaryChipLabel}>Holes</Text>
            <Text style={styles.summaryChipValue}>{enteredHoles}/{holeCount}</Text>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Column headers */}
        <View style={styles.colHeader}>
          <View style={styles.holeCell}><Text style={styles.colHeaderText}>HOLE</Text></View>
          <View style={styles.parCell}><Text style={styles.colHeaderText}>PAR</Text></View>
          <View style={styles.scoreCell}><Text style={styles.colHeaderText}>SCORE</Text></View>
          <View style={styles.diffCell}><Text style={styles.colHeaderText}>+/−</Text></View>
        </View>

        {/* Front 9 */}
        <View style={styles.table}>
          {front.map((h) => <HoleRow key={h} hole={h} />)}
          <SectionTotal label="OUT" holeRange={front} />
        </View>

        {/* Back 9 (only if 18 holes) */}
        {holeCount >= 18 && (
          <View style={[styles.table, { marginTop: Spacing.md }]}>
            {back.map((h) => <HoleRow key={h} hole={h} />)}
            <SectionTotal label="IN" holeRange={back} />
          </View>
        )}

        {/* Total */}
        {holeCount >= 18 && (
          <View style={[styles.table, { marginTop: Spacing.sm }]}>
            <SectionTotal label="TOT" holeRange={holes} />
          </View>
        )}

        {/* Back to round button */}
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
          <Text style={styles.backBtnText}>← Back to Round</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.backgroundSecondary },

  header: {
    backgroundColor: colors.cardBackground,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  courseName: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  summaryChip: {
    flex: 1,
    backgroundColor: colors.backgroundTertiary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
  },
  summaryChipHighlight: {
    backgroundColor: colors.primary,
  },
  summaryChipLabel: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryChipValue: {
    fontSize: Typography.lg,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 2,
  },

  scrollContent: { padding: Spacing.md, paddingBottom: Spacing.xxxl },

  colHeader: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  colHeaderText: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    textAlign: 'center',
  },

  table: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderLight,
  },
  holeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderLight,
  },
  holeRowActive: {
    backgroundColor: colors.primary + '12',
  },
  holeCell: { flex: 1, alignItems: 'center' },
  parCell: { flex: 1, alignItems: 'center' },
  scoreCell: { flex: 1, alignItems: 'center', borderRadius: 4, paddingVertical: 2 },
  diffCell: { flex: 1, alignItems: 'center' },
  holeCellText: { fontSize: Typography.md, fontWeight: '500', color: colors.textPrimary },
  parCellText: { fontSize: Typography.md, color: colors.textSecondary },
  scoreCellText: { fontSize: Typography.md, fontWeight: '700' },
  diffCellText: { fontSize: Typography.sm, fontWeight: '600' },

  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: Spacing.sm,
    backgroundColor: colors.backgroundTertiary,
  },
  totalLabel: { fontSize: Typography.sm, fontWeight: '800', color: colors.textSecondary, textAlign: 'center' },
  totalValue: { fontSize: Typography.md, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },

  backBtn: {
    marginTop: Spacing.xl,
    alignItems: 'center',
    paddingVertical: Spacing.md,
  },
  backBtnText: {
    fontSize: Typography.md,
    color: colors.primary,
    fontWeight: '600',
  },
});
