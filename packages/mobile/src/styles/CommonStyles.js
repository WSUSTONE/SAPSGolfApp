import { StyleSheet } from 'react-native';

// Enhanced Color Palette - Modern Golf App Theme
export const Colors = {
  // Primary Golf Theme Colors
  primary: '#2E7D32',        // Deep Golf Green - main app color
  primaryLight: '#4CAF50',   // Lighter green for highlights
  primaryDark: '#1B5E20',    // Darker green for depth
  secondary: '#1976D2',      // Professional Blue - secondary actions
  secondaryLight: '#42A5F5', // Light blue for accents
  accent: '#FF8F00',         // Golf Orange - highlights/warnings
  accentLight: '#FFB74D',    // Light orange for subtle accents
  
  // Status Colors (Enhanced)
  success: '#2E7D32',        // Consistent with primary
  successLight: '#C8E6C9',   // Light success background
  warning: '#F57C00',        // Refined warning orange
  warningLight: '#FFE0B2',   // Light warning background
  error: '#D32F2F',          // Professional red
  errorLight: '#FFCDD2',     // Light error background
  info: '#1976D2',           // Consistent with secondary
  infoLight: '#E3F2FD',      // Light info background
  
  // Neutral Colors (Enhanced)
  white: '#FFFFFF',
  black: '#000000',
  gray50: '#FAFAFA',         // Ultra light
  gray100: '#F5F5F5',        // Very light
  gray200: '#EEEEEE',        // Light
  gray300: '#E0E0E0',        // Medium light
  gray400: '#BDBDBD',        // Medium
  gray500: '#9E9E9E',        // Medium dark
  gray600: '#757575',        // Dark
  gray700: '#616161',        // Very dark
  gray800: '#424242',        // Ultra dark
  gray900: '#212121',        // Almost black
  
  // Background Colors (Enhanced)
  background: '#FFFFFF',
  backgroundSecondary: '#FAFAFA',
  backgroundTertiary: '#F5F5F5',
  backgroundCard: '#FFFFFF',
  backgroundCardElevated: '#FFFFFF',
  backgroundInput: '#F5F5F5',
  backgroundOverlay: 'rgba(0, 0, 0, 0.5)',
  
  // Border Colors (Enhanced)
  border: '#E0E0E0',
  borderLight: '#EEEEEE',
  borderMedium: '#BDBDBD',
  borderDark: '#9E9E9E',
  borderFocus: '#1976D2',
  
  // Text Colors (Enhanced)
  textPrimary: '#212121',
  textSecondary: '#424242',
  textTertiary: '#757575',
  textMuted: '#9E9E9E',
  textLight: '#BDBDBD',
  textWhite: '#FFFFFF',
  textOnPrimary: '#FFFFFF',
  textOnSecondary: '#FFFFFF',
  textSuccess: '#2E7D32',
  textWarning: '#F57C00',
  textError: '#D32F2F',
  textInfo: '#1976D2',
  
  // Golf Course Theme Colors
  courseGreen: '#4CAF50',
  fairwayGreen: '#66BB6A',
  roughGreen: '#388E3C',
  sandTrap: '#D7CCC8',
  water: '#2196F3',
  teeBox: '#8BC34A',
};

// Enhanced Spacing System - 8pt Grid
export const Spacing = {
  xs: 4,    // 0.25rem
  sm: 8,    // 0.5rem
  md: 12,   // 0.75rem
  lg: 16,   // 1rem
  xl: 20,   // 1.25rem
  xxl: 24,  // 1.5rem
  xxxl: 32, // 2rem
  huge: 40, // 2.5rem
  massive: 48, // 3rem
  
  // Semantic spacing
  cardPadding: 18,
  sectionSpacing: 24,
  screenPadding: 20,
  buttonPadding: 12,
  inputPadding: 16,
};

// Enhanced Border Radius System
export const BorderRadius = {
  none: 0,
  xs: 2,
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 20,
  round: 50, // For circular elements
  full: 9999, // For pill-shaped elements
  
  // Semantic border radius
  button: 8,
  card: 12,
  input: 8,
  modal: 16,
};

// Enhanced Typography System
export const Typography = {
  // Font Sizes (Enhanced)
  xs: 12,     // Caption text
  sm: 14,     // Small text
  base: 15,   // Body text (base)
  md: 15,     // Default body
  lg: 18,     // Large body
  xl: 20,     // Small heading
  xxl: 24,    // Medium heading
  xxxl: 28,   // Large heading
  huge: 32,   // Extra large heading
  massive: 36, // Hero text
  
  // Font Weights
  thin: '100',
  light: '300',
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
  
  // Line Heights
  lineHeightTight: 1.2,
  lineHeightNormal: 1.4,
  lineHeightRelaxed: 1.6,
  lineHeightLoose: 1.8,
  
  // Letter Spacing
  letterSpacingTight: -0.5,
  letterSpacingNormal: 0,
  letterSpacingWide: 0.5,
};

// Shadow System
export const Shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  md: {
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  lg: {
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  xl: {
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 8,
  },
};

// Common Styles
export const CommonStyles = StyleSheet.create({
  // Layout Styles (Enhanced)
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  
  scrollContent: {
    padding: Spacing.screenPadding,
    paddingBottom: Spacing.huge,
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
  
  section: {
    marginBottom: Spacing.sectionSpacing,
  },
  
  // Enhanced Card Styles
  card: {
    backgroundColor: Colors.backgroundCard,
    padding: Spacing.cardPadding,
    borderRadius: BorderRadius.card,
    marginBottom: Spacing.lg,
    ...Shadows.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  
  cardHeader: {
    marginBottom: Spacing.md,
  },
  
  cardElevated: {
    backgroundColor: Colors.backgroundCardElevated,
    padding: Spacing.cardPadding,
    borderRadius: BorderRadius.card,
    marginBottom: Spacing.lg,
    ...Shadows.lg,
    borderWidth: 0,
  },
  
  priorityCard: {
    backgroundColor: Colors.backgroundCard,
    padding: Spacing.cardPadding,
    borderRadius: BorderRadius.card,
    marginBottom: Spacing.lg,
    ...Shadows.md,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    borderLeftWidth: 4,
    borderLeftColor: Colors.primary,
  },
  
  // Enhanced Button Styles
  button: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.buttonPadding,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
    ...Shadows.sm,
    minHeight: 44, // Better touch target
  },
  
  buttonSecondary: {
    backgroundColor: Colors.secondary,
    paddingVertical: Spacing.buttonPadding,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
    ...Shadows.sm,
    minHeight: 44,
  },
  
  buttonOutline: {
    backgroundColor: 'transparent',
    paddingVertical: Spacing.buttonPadding,
    paddingHorizontal: Spacing.xl,
    borderRadius: BorderRadius.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: Colors.primary,
    minHeight: 44,
  },
  
  buttonSmall: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: Spacing.xs,
    ...Shadows.sm,
    minHeight: 32,
  },
  
  // Button Text Styles
  buttonText: {
    fontSize: Typography.md,
    fontWeight: Typography.semibold,
    color: Colors.textOnPrimary,
  },
  
  buttonTextSmall: {
    fontSize: Typography.sm,
    fontWeight: Typography.semibold,
    color: Colors.textOnPrimary,
  },
  
  // Header Styles
  header: {
    paddingTop: Spacing.huge,
    paddingBottom: Spacing.xl,
    paddingHorizontal: Spacing.screenPadding,
    backgroundColor: Colors.background,
  },
  
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  
  headerText: {
    flex: 1,
    alignItems: 'center',
  },
  
  headerTitle: {
    fontSize: Typography.xxl,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  
  headerSubtitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.normal,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.gray200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  headerSpacer: {
    width: 40,
    height: 40,
  },
  
  headerButtonText: {
    fontSize: Typography.lg,
    color: Colors.textPrimary,
  },
  
  headerCloseButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.round,
    backgroundColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  closeButtonText: {
    fontSize: Typography.md,
    color: Colors.textWhite,
    fontWeight: Typography.bold,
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
  
  // Card Text
  cardTitle: {
    fontSize: Typography.xl,
    fontWeight: Typography.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  
  cardSubtitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.medium,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
    lineHeight: 24,
  },
  
  cardDetail: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
    lineHeight: 22,
  },

  // Standardized Info Row for icon + text
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  infoText: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
    lineHeight: 22,
  },
  
  cardValue: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.primary,
  },
  
  // List Styles
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    backgroundColor: Colors.backgroundCard,
    borderRadius: BorderRadius.card,
    marginBottom: Spacing.sm,
    ...Shadows.sm,
  },
  
  listItemName: {
    fontSize: Typography.md,
    fontWeight: Typography.semibold,
    color: Colors.textPrimary,
  },
  
  listItemDetails: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  
  listItemPointsText: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: Colors.primary,
  },
  
  // Filter Styles
  filterContainer: {
    marginBottom: Spacing.xl,
  },
  
  filterLabel: {
    fontSize: Typography.md,
    fontWeight: Typography.semibold,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  
  filterScroll: {
    flexDirection: 'row',
  },
  
  // Button Row
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  
  // Loading Styles
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.huge,
  },
  
  loadingText: {
    fontSize: Typography.md,
    color: Colors.textMuted,
    marginTop: Spacing.md,
  },
  
  // Empty State
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.huge,
  },
  
  emptyTitle: {
    fontSize: Typography.xl,
    fontWeight: Typography.bold,
    color: Colors.textPrimary,
    textAlign: 'center',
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
