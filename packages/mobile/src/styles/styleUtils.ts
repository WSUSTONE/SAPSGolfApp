/**
 * SAPS Golf Mobile App - Style Utilities
 * Helper functions for consistent styling across components
 */

import { StyleSheet, ViewStyle, TextStyle } from 'react-native';
import theme, { Colors, Typography, Spacing, BorderRadius, Shadows } from './theme';

/**
 * Creates a standardized card style with optional variants
 */
export const createCardStyle = (variant: 'default' | 'elevated' | 'flat' = 'default'): ViewStyle => {
  const baseStyle = {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.base,
    padding: Spacing.base,
    marginBottom: Spacing.base,
  };

  switch (variant) {
    case 'elevated':
      return { ...baseStyle, ...Shadows.lg };
    case 'flat':
      return { ...baseStyle, borderWidth: 1, borderColor: Colors.border };
    default:
      return { ...baseStyle, ...Shadows.base };
  }
};

/**
 * Creates a standardized button style
 */
export const createButtonStyle = (
  variant: 'primary' | 'secondary' | 'outline' = 'primary',
  size: 'sm' | 'base' | 'lg' = 'base'
): ViewStyle => {
  const baseStyle: ViewStyle = {
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  };

  // Size variants
  const sizeStyles = {
    sm: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, minHeight: 32 },
    base: { paddingHorizontal: Spacing.base, paddingVertical: Spacing.sm, minHeight: 40 },
    lg: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.base, minHeight: 48 },
  };

  // Color variants
  const colorStyles = {
    primary: {
      backgroundColor: Colors.primary,
    },
    secondary: {
      backgroundColor: Colors.background,
      borderWidth: 1,
      borderColor: Colors.border,
    },
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: Colors.primary,
    },
  };

  return {
    ...baseStyle,
    ...sizeStyles[size],
    ...colorStyles[variant],
  };
};

/**
 * Creates standardized text styles
 */
export const createTextStyle = (
  variant: 'heading' | 'subheading' | 'body' | 'caption' | 'button' = 'body',
  color: keyof typeof Colors = 'textPrimary'
): TextStyle => {
  const variants = {
    heading: {
      fontSize: Typography.fontSize['2xl'],
      fontWeight: Typography.fontWeight.bold,
      lineHeight: Typography.lineHeight.tight,
    },
    subheading: {
      fontSize: Typography.fontSize.lg,
      fontWeight: Typography.fontWeight.semibold,
      lineHeight: Typography.lineHeight.normal,
    },
    body: {
      fontSize: Typography.fontSize.base,
      fontWeight: Typography.fontWeight.normal,
      lineHeight: Typography.lineHeight.normal,
    },
    caption: {
      fontSize: Typography.fontSize.sm,
      fontWeight: Typography.fontWeight.normal,
      lineHeight: Typography.lineHeight.normal,
    },
    button: {
      fontSize: Typography.fontSize.base,
      fontWeight: Typography.fontWeight.semibold,
      lineHeight: Typography.lineHeight.tight,
    },
  };

  return {
    ...variants[variant],
    color: Colors[color],
  };
};

/**
 * Creates spacing utilities similar to Tailwind
 */
export const spacing = {
  m: (value: keyof typeof Spacing) => ({ margin: Spacing[value] }),
  mt: (value: keyof typeof Spacing) => ({ marginTop: Spacing[value] }),
  mb: (value: keyof typeof Spacing) => ({ marginBottom: Spacing[value] }),
  ml: (value: keyof typeof Spacing) => ({ marginLeft: Spacing[value] }),
  mr: (value: keyof typeof Spacing) => ({ marginRight: Spacing[value] }),
  mx: (value: keyof typeof Spacing) => ({ marginHorizontal: Spacing[value] }),
  my: (value: keyof typeof Spacing) => ({ marginVertical: Spacing[value] }),
  
  p: (value: keyof typeof Spacing) => ({ padding: Spacing[value] }),
  pt: (value: keyof typeof Spacing) => ({ paddingTop: Spacing[value] }),
  pb: (value: keyof typeof Spacing) => ({ paddingBottom: Spacing[value] }),
  pl: (value: keyof typeof Spacing) => ({ paddingLeft: Spacing[value] }),
  pr: (value: keyof typeof Spacing) => ({ paddingRight: Spacing[value] }),
  px: (value: keyof typeof Spacing) => ({ paddingHorizontal: Spacing[value] }),
  py: (value: keyof typeof Spacing) => ({ paddingVertical: Spacing[value] }),
};

/**
 * Flex utilities
 */
export const flex = {
  row: { flexDirection: 'row' as const },
  col: { flexDirection: 'column' as const },
  center: { alignItems: 'center' as const, justifyContent: 'center' as const },
  centerX: { alignItems: 'center' as const },
  centerY: { justifyContent: 'center' as const },
  between: { justifyContent: 'space-between' as const },
  around: { justifyContent: 'space-around' as const },
  evenly: { justifyContent: 'space-evenly' as const },
  wrap: { flexWrap: 'wrap' as const },
  flex1: { flex: 1 },
};

/**
 * Common style combinations
 */
export const commonStyles = StyleSheet.create({
  screen: {
    ...theme.Layout.container,
  },
  
  screenWithPadding: {
    ...theme.Layout.container,
    padding: Spacing.base,
  },
  
  scrollContent: {
    ...theme.Layout.scrollContent,
  },
  
  card: createCardStyle(),
  
  cardElevated: createCardStyle('elevated'),
  
  cardFlat: createCardStyle('flat'),
  
  cardHeader: {
    ...theme.CommonStyles.cardHeader,
  },
  
  buttonPrimary: createButtonStyle('primary'),
  
  buttonSecondary: createButtonStyle('secondary'),
  
  buttonOutline: createButtonStyle('outline'),
  
  textHeading: createTextStyle('heading'),
  
  textSubheading: createTextStyle('subheading'),
  
  textBody: createTextStyle('body'),
  
  textCaption: createTextStyle('caption'),
  
  textButton: createTextStyle('button', 'textOnPrimary'),
  
  loading: {
    ...theme.Layout.loadingContainer,
  },
  
  error: {
    ...theme.CommonStyles.errorCard,
  },
  
  // Layout helpers
  row: flex.row,
  column: flex.col,
  center: flex.center,
  centerX: flex.centerX,
  centerY: flex.centerY,
  spaceBetween: { ...flex.row, ...flex.between },
  
  // Common margins/padding
  mb2: spacing.mb('sm'),
  mb4: spacing.mb('base'),
  mt2: spacing.mt('sm'),
  mt4: spacing.mt('base'),
  p4: spacing.p('base'),
  px4: spacing.px('base'),
  py2: spacing.py('sm'),
});

export default {
  createCardStyle,
  createButtonStyle,
  createTextStyle,
  spacing,
  flex,
  commonStyles,
};
