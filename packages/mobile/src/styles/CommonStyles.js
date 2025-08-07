import { StyleSheet } from 'react-native';

// Common Colors
export const Colors = {
  // Primary Colors
  primary: '#34C759',        // Green - main app color
  secondary: '#007AFF',      // Blue - secondary actions
  accent: '#FF9500',         // Orange - highlights/warnings
  
  // Status Colors
  success: '#34C759',
  warning: '#FF9500',
  error: '#FF3B30',
  info: '#007AFF',
  
  // Neutral Colors
  white: '#ffffff',
  black: '#000000',
  gray100: '#f8f9fa',
  gray200: '#e9ecef',
  gray300: '#dee2e6',
  gray400: '#ced4da',
  gray500: '#adb5bd',
  gray600: '#6c757d',
  gray700: '#495057',
  gray800: '#343a40',
  gray900: '#212529',
  
  // Background Colors
  background: '#ffffff',
  backgroundSecondary: '#f8f9fa',
  backgroundCard: '#f9f9f9',
  backgroundInput: '#f5f5f5',
  
  // Border Colors
  border: '#e0e0e0',
  borderLight: '#f0f0f0',
  borderDark: '#d0d0d0',
  
  // Text Colors
  textPrimary: '#000000',
  textSecondary: '#333333',
  textMuted: '#666666',
  textLight: '#999999',
  textWhite: '#ffffff',
};

// Common Spacing
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

// Common Border Radius
export const BorderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  round: 20,
  circle: 50,
};

// Common Typography
export const Typography = {
  // Font Sizes
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 24,
  xxxl: 28,
  huge: 32,
  
  // Font Weights
  light: '300',
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  black: '900',
};

// Common Styles
export const CommonStyles = StyleSheet.create({
  // Layout Styles
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  
  scrollContent: {
    padding: Spacing.xl,
    paddingBottom: Spacing.xxxl,
  },
  
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  
  spaceBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  
  // Card Styles
  card: {
    backgroundColor: Colors.backgroundCard,
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  
  priorityCard: {
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
  },
  
  // Button Styles - Primary Actions
  button: {
    backgroundColor: Colors.secondary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  
  buttonPrimary: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  
  buttonSecondary: {
    backgroundColor: Colors.secondary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  
  buttonWarning: {
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  
  buttonError: {
    backgroundColor: Colors.error,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  
  // Specialized Button Styles
  startButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  
  continueButton: {
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.sm,
  },
  
  saveButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
  },
  
  // Close Button Styles
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.gray600,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  closeButtonLarge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.gray600,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  headerCloseButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  // Button Text Styles
  buttonText: {
    fontSize: Typography.md,
    fontWeight: Typography.semibold,
    color: Colors.textWhite,
  },
  
  buttonTextLarge: {
    fontSize: Typography.lg,
    fontWeight: Typography.semibold,
    color: Colors.textWhite,
  },
  
  closeButtonText: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.textWhite,
  },
  
  // Text Styles
  title: {
    fontSize: Typography.xxxl,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
    marginBottom: Spacing.xl,
  },
  
  subtitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.normal,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.xxxl,
  },
  
  sectionTitle: {
    fontSize: Typography.xl,
    fontWeight: Typography.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  
  cardTitle: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  
  priorityCardTitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  
  bodyText: {
    fontSize: Typography.md,
    fontWeight: Typography.normal,
    color: Colors.textSecondary,
    lineHeight: 24,
  },
  
  smallText: {
    fontSize: Typography.sm,
    fontWeight: Typography.normal,
    color: Colors.textMuted,
  },
  
  // Header Styles
  header: {
    backgroundColor: Colors.backgroundSecondary,
    paddingTop: 60, // Account for status bar
    paddingBottom: Spacing.xl,
    paddingHorizontal: Spacing.xl,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  
  headerText: {
    flex: 1,
  },
  
  headerTitle: {
    fontSize: Typography.xxl,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
  },
  
  headerSubtitle: {
    fontSize: Typography.md,
    fontWeight: Typography.medium,
    color: Colors.primary,
    marginTop: Spacing.xs,
  },
  
  headerSpacer: {
    width: 40, // Same as close button to center title
  },
  
  // Loading Styles
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
    marginTop: 60,
  },
  
  loadingText: {
    fontSize: Typography.md,
    color: Colors.textMuted,
    marginTop: Spacing.md,
  },
  
  // Filter Styles
  filterContainer: {
    marginBottom: Spacing.xl,
  },
  
  filterLabel: {
    fontSize: Typography.md,
    fontWeight: Typography.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  
  filterScroll: {
    flexDirection: 'row',
  },
  
  filterButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginRight: Spacing.md,
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: BorderRadius.round,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  
  filterButtonActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  
  filterButtonText: {
    fontSize: Typography.sm,
    color: Colors.textMuted,
    fontWeight: Typography.medium,
  },
  
  filterButtonTextActive: {
    color: Colors.textWhite,
    fontWeight: Typography.semibold,
  },
  
  // List Item Styles
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    marginBottom: Spacing.md,
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  
  listItemRank: {
    width: 50,
    alignItems: 'center',
  },
  
  listItemRankText: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.primary,
  },
  
  listItemInfo: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  
  listItemName: {
    fontSize: Typography.md,
    fontWeight: Typography.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  
  listItemDetails: {
    fontSize: Typography.sm,
    color: Colors.textMuted,
  },
  
  listItemPoints: {
    alignItems: 'center',
    minWidth: 60,
  },
  
  listItemPointsText: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
  },
  
  // Empty State Styles
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  
  emptyTitle: {
    fontSize: Typography.xxl,
    fontWeight: Typography.bold,
    color: Colors.textMuted,
    marginBottom: Spacing.md,
  },
  
  emptyText: {
    fontSize: Typography.md,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 24,
    paddingHorizontal: 40,
  },
});

export default CommonStyles;
