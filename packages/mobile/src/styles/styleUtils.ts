/**
 * SAPS Golf Mobile App - Style Utilities
 * Helper functions for consistent styling across components
 */

import { StyleSheet, ViewStyle, TextStyle } from 'react-native';
import { Colors, Typography, Spacing, BorderRadius, Shadows } from './theme';

/**
 * Creates a standardized card style with optional variants
 */
export const createCardStyle = (variant: 'default' | 'elevated' | 'flat' = 'default'): ViewStyle => {
  const baseStyle = {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.md,
    padding: Spacing.cardPadding,
    marginBottom: Spacing.md,
  };

  switch (variant) {
    case 'elevated':
      return { ...baseStyle, ...Shadows.lg };
    case 'flat':
      return { ...baseStyle, borderWidth: 1, borderColor: Colors.border };
    default:
      return { ...baseStyle, ...Shadows.sm };
  }
};

/**
 * Creates a standardized button style
 */
export const createButtonStyle = (
  variant: 'primary' | 'secondary' | 'outline' = 'primary',
  size: 'sm' | 'md' | 'lg' = 'md'
): ViewStyle => {
  const baseStyle: ViewStyle = {
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  };

  // Size variants
  const sizeStyles = {
    sm: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, minHeight: 32 },
    md: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, minHeight: 40 },
    lg: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, minHeight: 48 },
  };

  // Color variants
  const colorStyles = {
    primary: {
      backgroundColor: Colors.primary,
    },
    secondary: {
      backgroundColor: Colors.primaryLight,
    },
    outline: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: Colors.primary,
    },
  };

  return { ...baseStyle, ...sizeStyles[size], ...colorStyles[variant] };
};

/**
 * Creates standardized text styles
 */
export const createTextStyle = (
  variant: 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'caption' | 'button',
  color: 'primary' | 'secondary' | 'textPrimary' | 'textSecondary' | 'white' | 'success' | 'warning' | 'error' | 'info' | 'textOnPrimary' | 'textLight' = 'textPrimary'
): TextStyle => {
  const baseStyle: TextStyle = {
    color: (Colors as Record<string, string>)[color] || Colors.textPrimary,
    fontFamily: 'System', // Use system font for guaranteed compatibility
  };

  switch (variant) {
    case 'h1':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize['3xl'],
        fontWeight: '700',
        lineHeight: Typography.lineHeight.tight,
      };
    case 'h2':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize['2xl'],
        fontWeight: '700',
        lineHeight: Typography.lineHeight.tight,
      };
    case 'h3':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize.xl,
        fontWeight: '600',
        lineHeight: Typography.lineHeight.normal,
      };
    case 'h4':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize.lg,
        fontWeight: '600',
        lineHeight: Typography.lineHeight.normal,
      };
    case 'body':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize.base,
        fontWeight: '400',
        lineHeight: Typography.lineHeight.normal,
      };
    case 'caption':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize.sm,
        fontWeight: '400',
        lineHeight: Typography.lineHeight.normal,
      };
    case 'button':
      return {
        ...baseStyle,
        fontSize: Typography.fontSize.base,
        fontWeight: '500',
        lineHeight: Typography.lineHeight.normal,
      };
    default:
      return baseStyle;
  }
};

/**
 * Creates spacing utilities similar to Tailwind
 */
export const spacing = {
  // Margin utilities
  m: (value: keyof typeof Spacing) => ({ margin: Spacing[value] }),
  mt: (value: keyof typeof Spacing) => ({ marginTop: Spacing[value] }),
  mb: (value: keyof typeof Spacing) => ({ marginBottom: Spacing[value] }),
  ml: (value: keyof typeof Spacing) => ({ marginLeft: Spacing[value] }),
  mr: (value: keyof typeof Spacing) => ({ marginRight: Spacing[value] }),
  mx: (value: keyof typeof Spacing) => ({ marginHorizontal: Spacing[value] }),
  my: (value: keyof typeof Spacing) => ({ marginVertical: Spacing[value] }),
  
  // Padding utilities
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
  center: {
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  centerX: {
    alignItems: 'center' as const,
  },
  centerY: {
    justifyContent: 'center' as const,
  },
  row: {
    flexDirection: 'row' as const,
  },
  rowCenter: {
    flexDirection: 'row' as const,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  rowBetween: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
  },
  rowAround: {
    flexDirection: 'row' as const,
    justifyContent: 'space-around' as const,
    alignItems: 'center' as const,
  },
  column: {
    flexDirection: 'column' as const,
  },
  columnCenter: {
    flexDirection: 'column' as const,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  wrap: {
    flexWrap: 'wrap' as const,
  },
  flex1: {
    flex: 1,
  },
};

/**
 * Common layout styles
 */
export const layout = {
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.screenPadding,
  },
  centered: {
    flex: 1,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    backgroundColor: Colors.background,
    padding: Spacing.screenPadding,
  },
};

/**
 * Creates a style object from utility functions
 */
export const createStyle = (...styles: any[]) => {
  return StyleSheet.flatten(styles);
};
