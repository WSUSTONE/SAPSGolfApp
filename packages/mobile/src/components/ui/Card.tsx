import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';
import { Colors, BorderRadius, Spacing, Shadows } from '../../styles/theme';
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
  const cardStyle = createCardStyle(variant);
  
  const paddingStyle = padding ? { padding: Spacing[padding] } : {};

  return (
    <View style={[cardStyle, paddingStyle, style]}>
      {children}
    </View>
  );
};
