import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Card } from '../ui/Card';
import { Colors, Typography, Spacing } from '../../styles/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { createTextStyle, spacing } from '../../styles/styleUtils';

interface HoleInfoProps {
  holeNumber: number;
  par: number;
  strokeIndex?: number;
  distance?: number;
  isCurrentHole?: boolean;
}

export const HoleInfo: React.FC<HoleInfoProps> = ({
  holeNumber,
  par,
  strokeIndex,
  distance,
  isCurrentHole = false,
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const getParColor = (par: number) => {
    switch (par) {
      case 3: return colors.info;
      case 4: return colors.success;
      case 5: return colors.warning;
      default: return colors.textPrimary;
    }
  };

  return (
    <Card
      variant={isCurrentHole ? "elevated" : "flat"}
      style={{
        ...styles.container,
        ...(isCurrentHole && styles.currentHole)
      }}
    >
      <View style={styles.header}>
        <Text style={styles.holeNumber}>
          Hole {holeNumber}
        </Text>
        <View style={[styles.parBadge, { backgroundColor: getParColor(par) }]}>
          <Text style={styles.parText}>Par {par}</Text>
        </View>
      </View>

      <View style={styles.details}>
        {strokeIndex !== undefined && (
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>SI</Text>
            <Text style={styles.detailValue}>{strokeIndex}</Text>
          </View>
        )}

        {distance !== undefined && (
          <View style={styles.detailItem}>
            <Text style={styles.detailLabel}>Distance</Text>
            <Text style={styles.detailValue}>{distance}y</Text>
          </View>
        )}
      </View>
    </Card>
  );
};

const makeStyles = (colors: any) => StyleSheet.create({
  container: {
    marginBottom: Spacing.sm,
    minHeight: 80,
  },
  currentHole: {
    borderColor: colors.primary,
    borderWidth: 2,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  holeNumber: {
    ...createTextStyle('h2', 'textPrimary'),
    color: colors.textPrimary,
  },
  parBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: 12,
  },
  parText: {
    ...createTextStyle('body', 'textOnPrimary'),
    fontWeight: Typography.fontWeight.bold,
  },
  details: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  detailItem: {
    alignItems: 'center',
  },
  detailLabel: {
    ...createTextStyle('body', 'textSecondary'),
    color: colors.textSecondary,
    marginBottom: 4,
  },
  detailValue: {
    ...createTextStyle('h3', 'textPrimary'),
    color: colors.textPrimary,
    fontWeight: Typography.fontWeight.bold,
  },
});
