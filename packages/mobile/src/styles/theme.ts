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
  background: '#f5f8f5',
  cardBackground: 'white',
  
  // Text Colors
  textPrimary: '#333',
  textSecondary: '#666',
  textLight: '#999',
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
  // Font Sizes
  fontSize: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 28,
    '4xl': 32,
  },
  
  // Font Weights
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
  xs: 4,
  sm: 8,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
};

export const BorderRadius = {
  xs: 4,
  sm: 6,
  base: 12,
  lg: 16,
  xl: 20,
  full: 9999,
};

export const Shadows = {
  sm: {
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  base: {
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3.84,
    elevation: 5,
  },
  lg: {
    shadowColor: Colors.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 8,
  },
};

export const Layout = {
  // Container styles
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  
  // Content padding
  screenPadding: Spacing.base,
  
  // Loading container
  loadingContainer: {
    flex: 1,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
  },
  
  // Scroll content
  scrollContent: {
    padding: Spacing.base,
  },
};

// Common component styles
export const CommonStyles = {
  // Card styles
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.base,
    padding: Spacing.base,
    marginBottom: Spacing.base,
    ...Shadows.base,
  },
  
  // Header styles
  header: {
    marginBottom: Spacing.lg,
    alignItems: 'center' as const,
  },
  
  // Card header
  cardHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    marginBottom: Spacing.sm + 4, // 12px
  },
  
  // Card icon
  cardIcon: {
    fontSize: Typography.fontSize.xl,
    marginRight: Spacing.sm,
  },
  
  // Card title
  cardTitle: {
    fontSize: Typography.fontSize.lg,
    fontWeight: Typography.fontWeight.bold,
    color: Colors.textPrimary,
  },
  
  // Welcome/main title
  welcomeText: {
    fontSize: Typography.fontSize['2xl'],
    fontWeight: Typography.fontWeight.bold,
    marginBottom: Spacing.xs,
    color: Colors.primary,
    textAlign: 'center' as const,
  },
  
  // Subtitle
  subtitle: {
    fontSize: Typography.fontSize.base,
    color: Colors.textSecondary,
    textAlign: 'center' as const,
  },
  
  // Loading text
  loadingText: {
    marginTop: Spacing.base,
    fontSize: Typography.fontSize.base,
    color: Colors.textSecondary,
  },
  
  // Button row
  buttonRow: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    gap: Spacing.sm,
  },
  
  // Action button
  actionButton: {
    marginTop: Spacing.sm,
  },
  
  // Quick action button
  quickActionButton: {
    flex: 1,
    marginHorizontal: Spacing.xs,
  },
  
  // Back button
  backButton: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    padding: Spacing.sm,
    marginBottom: Spacing.base,
  },
  
  // Back button text
  backButtonText: {
    fontSize: Typography.fontSize.base,
    color: Colors.primary,
    marginLeft: Spacing.xs,
  },
  
  // Error card
  errorCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.base,
    padding: Spacing.base,
    marginBottom: Spacing.base,
    borderLeftWidth: 4,
    borderLeftColor: Colors.error,
  },
  
  // Error text
  errorText: {
    color: Colors.error,
    fontSize: Typography.fontSize.base,
    marginBottom: Spacing.sm,
  },
};

// Screen-specific style helpers
export const ScreenStyles = {
  // Team-specific styles
  team: {
    teamName: {
      fontSize: Typography.fontSize.xl + 2, // 22px
      fontWeight: Typography.fontWeight.bold,
      color: Colors.primary,
      marginBottom: Spacing.xs,
    },
    teamDivision: {
      fontSize: Typography.fontSize.base,
      color: Colors.textSecondary,
      marginBottom: Spacing.xs,
    },
    teamPosition: {
      fontSize: Typography.fontSize.base,
      color: Colors.primary,
      fontWeight: Typography.fontWeight.semibold,
      marginBottom: Spacing.xs,
    },
  },
  
  // Match/Schedule styles
  match: {
    matchOpponent: {
      fontSize: Typography.fontSize.lg,
      fontWeight: Typography.fontWeight.semibold,
      color: Colors.textPrimary,
      marginBottom: Spacing.xs,
    },
    matchDate: {
      fontSize: Typography.fontSize.base,
      color: Colors.textSecondary,
      marginBottom: Spacing.xs,
    },
    matchLocation: {
      fontSize: Typography.fontSize.sm,
      color: Colors.textLight,
      fontStyle: 'italic' as const,
    },
  },
};

export default {
  Colors,
  Typography,
  Spacing,
  BorderRadius,
  Shadows,
  Layout,
  CommonStyles,
  ScreenStyles,
};
