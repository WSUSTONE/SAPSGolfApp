import React, { useMemo } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';
import { Spacing, Typography, BorderRadius } from '../../styles/CommonStyles';
import { useHoleDistance } from '../../hooks/useHoleDistance';

function bearingToArrow(deg) {
  const dirs = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  return dirs[Math.round(deg / 45) % 8];
}

export default function HoleDistanceStrip({ courseId, holeNumber }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { status, distance, accuracy } = useHoleDistance(courseId, holeNumber);

  if (!courseId || status === 'no-greens') return null;

  const distColor = () => {
    if (!distance) return colors.textSecondary;
    if (distance.yards < 100) return colors.error;
    if (distance.yards < 150) return colors.warning;
    return colors.primary;
  };

  let content;
  if (status === 'ready' && distance) {
    content = (
      <>
        <Text style={[styles.arrow, { color: distColor() }]}>{bearingToArrow(distance.bearing)}</Text>
        <Text style={[styles.yards, { color: distColor() }]}>{distance.yards}</Text>
        <Text style={styles.unit}>yds to green</Text>
        {accuracy != null && <Text style={styles.meta}>±{Math.round(accuracy)}m</Text>}
      </>
    );
  } else if (status === 'no-permission') {
    content = <Text style={styles.message}>Location off · enable in Settings for distance</Text>;
  } else if (status === 'no-green') {
    content = <Text style={styles.message}>No green mapped for hole {holeNumber}</Text>;
  } else if (status === 'error') {
    content = <Text style={styles.message}>Distance unavailable</Text>;
  } else {
    content = (
      <>
        <ActivityIndicator size="small" color={colors.primary} />
        <Text style={styles.message}>Getting distance…</Text>
      </>
    );
  }

  return <View style={styles.bar}>{content}</View>;
}

const makeStyles = (colors) => StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    backgroundColor: colors.cardBackground,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  arrow: { fontSize: 22, fontWeight: '300' },
  yards: { fontSize: 26, fontWeight: '800' },
  unit: { fontSize: Typography.sm, color: colors.textSecondary, fontWeight: '600' },
  meta: { fontSize: Typography.xs, color: colors.textLight },
  message: { fontSize: Typography.sm, color: colors.textSecondary },
});
