/**
 * SAPS Golf Mobile App - Unified Theme System
 * Centralized styling constants for consistent UI across all screens
 */

export const Colors = {
  // Primary Colors
  primary: '#356935',
  primaryLight: '#4a8a4a',
  primaryDark: '#2d5a2d',
  
  // Background Colors
  background: '#ffffff',
  cardBackground: '#ffffff',
  
  // Text Colors
  textPrimary: '#1a1a1a',
  textSecondary: '#4a4a4a',
  textLight: '#757575',
  textOnPrimary: 'white',
  
  // Status Colors
  success: '#4CAF50',
  warning: '#FF9800',
  error: '#F44336',
  info: '#2196F3',
  
  // Border Colors
  border: '#e0e0e0',
  borderLight: '#f0f0f0',
  
  // Shadow
  shadow: '#000',
};

export const Typography = {
  // Font Family - Use system fonts for guaranteed compatibility
  fontFamily: {
    regular: 'System',
    medium: 'System',
    bold: 'System',
  },
  
  // Font Sizes - Increased for better mobile readability
  fontSize: {
    xs: 16,
    sm: 18,
    base: 20,
    lg: 22,
    xl: 24,
    '2xl': 28,
    '3xl': 34,
    '4xl': 42,
  },
  
  // Font Weights - Use proper React Native literal types
  fontWeight: {
    normal: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },
  
  // Line Heights
  lineHeight: {
    tight: 1.2,
    normal: 1.4,
    relaxed: 1.6,
  },
};

export const Spacing = {
  // Base spacing unit (4px)
  unit: 4,
  
  // Common spacing values
  xs: 6,
  sm: 12,
  md: 20,
  lg: 28,
  xl: 36,
  '2xl': 52,
  '3xl': 72,
  
  // Screen padding
  screenPadding: 20,
  cardPadding: 20,
  
  // Component spacing
  buttonPadding: 16,
  inputPadding: 16,
};

export const BorderRadius = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
};

export const Shadows = {
  sm: {
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  lg: {
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
};

// Common component styles
export const ComponentStyles = {
  // Card styles
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.md,
    padding: Spacing.cardPadding,
    ...Shadows.sm,
  },
  
  // Button styles
  button: {
    primary: {
      backgroundColor: Colors.primary,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.buttonPadding,
      paddingHorizontal: Spacing.lg,
    },
    secondary: {
      backgroundColor: 'transparent',
      borderWidth: 1,
      borderColor: Colors.primary,
      borderRadius: BorderRadius.md,
      paddingVertical: Spacing.buttonPadding,
      paddingHorizontal: Spacing.lg,
    },
  },
  
  // Input styles
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.inputPadding,
    paddingHorizontal: Spacing.md,
    fontSize: Typography.fontSize.base,
    color: Colors.textPrimary,
  },
  
  // Text styles
  text: {
    h1: {
      fontSize: Typography.fontSize['4xl'],
      fontWeight: Typography.fontWeight.bold,
      color: Colors.textPrimary,
      lineHeight: Typography.lineHeight.tight,
    },
    h2: {
      fontSize: Typography.fontSize['3xl'],
      fontWeight: Typography.fontWeight.bold,
      color: Colors.textPrimary,
      lineHeight: Typography.lineHeight.tight,
    },
    h3: {
      fontSize: Typography.fontSize['2xl'],
      fontWeight: Typography.fontWeight.semibold,
      color: Colors.textPrimary,
      lineHeight: Typography.lineHeight.normal,
    },
    body: {
      fontSize: Typography.fontSize.base,
      fontWeight: Typography.fontWeight.normal,
      color: Colors.textPrimary,
      lineHeight: Typography.lineHeight.normal,
    },
    caption: {
      fontSize: Typography.fontSize.sm,
      fontWeight: Typography.fontWeight.normal,
      color: Colors.textSecondary,
      lineHeight: Typography.lineHeight.normal,
    },
  },
};

// Screen-specific styles
export const ScreenStyles = {
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.screenPadding,
  },
  
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
    padding: Spacing.screenPadding,
  },
  
  header: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.screenPadding,
  },
};
