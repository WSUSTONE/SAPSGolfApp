import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../../contexts/ThemeContext';

interface PositionBadgeProps {
  position: number | null | undefined;
  size?: 'small' | 'medium';
}

/**
 * Mobile position badge — circular chip showing a player's lineup position (1–6).
 * Pulls its background/text from the active theme's `primary` / `textOnPrimary`,
 * so it adapts across Classic, Night Round, and Augusta themes automatically.
 * Mirrors packages/web/src/components/match/PositionBadge.tsx.
 */
const PositionBadge: React.FC<PositionBadgeProps> = ({ position, size = 'small' }) => {
  if (position == null) return null;

  const { colors } = useTheme() as { colors: { primary: string; textOnPrimary: string } };

  const dims = size === 'medium'
    ? { width: 28, height: 28, fontSize: 14 }
    : { width: 22, height: 22, fontSize: 12 };

  return (
    <View
      style={[
        styles.badge,
        {
          width: dims.width,
          height: dims.height,
          borderRadius: dims.width / 2,
          backgroundColor: colors.primary,
        },
      ]}
      accessibilityLabel={`Position ${position}`}
    >
      <Text style={[styles.text, { fontSize: dims.fontSize, color: colors.textOnPrimary }]}>
        {position}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 1,
    elevation: 1,
  },
  text: {
    fontWeight: '700',
  },
});

export { PositionBadge };
export default PositionBadge;
