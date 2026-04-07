import React, { useMemo } from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Colors, BorderRadius, Spacing, Shadows } from '../../styles/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { createCardStyle } from '../../styles/styleUtils';

interface CardProps {
  children: React.ReactNode;
  variant?: 'default' | 'elevated' | 'flat';
  style?: ViewStyle;
  padding?: keyof typeof Spacing;
}

export const Card: React.FC<CardProps> = ({
  children,
  variant = 'default',
  style,
  padding,
}) => {
  const { colors } = useTheme();
  const cardStyle = createCardStyle(variant);
  const paddingStyle = padding ? { padding: Spacing[padding] } : {};

  return (
    <View style={[cardStyle, { backgroundColor: colors.cardBackground }, paddingStyle, style]}>
      {children}
    </View>
  );
};
