import { StyleSheet } from 'react-native';
import { Colors as ThemeColors } from './theme';

// Enhanced Color Palette - Modern Golf App Theme
export const Colors = {
  // Inherit primary palette and core tokens from theme.ts
  ...ThemeColors,

  // Extended/alias tokens expected by Enhanced UI components
  secondary: ThemeColors.info,
  secondaryLight: '#42A5F5',
  accent: ThemeColors.warning,
  accentLight: '#FFB74D',

  // Status variants (light tints for backgrounds)
  successLight: '#C8E6C9',
  warningLight: '#FFE0B2',
  errorLight: '#FFCDD2',
  infoLight: '#E3F2FD',

  // Neutral scale
  white: '#FFFFFF',
  black: '#000000',
  gray50: '#FAFAFA',
  gray100: '#F5F5F5',
  gray200: '#EEEEEE',
  gray300: '#E0E0E0',
  gray400: '#BDBDBD',
  gray500: '#9E9E9E',
  gray600: '#757575',
  gray700: '#616161',
  gray800: '#424242',
  gray900: '#212121',

  // Backgrounds
  background: ThemeColors.background,
  backgroundSecondary: '#FAFAFA',
  backgroundTertiary: '#F5F5F5',
  backgroundCard: ThemeColors.cardBackground,
  backgroundCardElevated: ThemeColors.cardBackground,
  backgroundInput: '#F5F5F5',
  backgroundOverlay: 'rgba(0, 0, 0, 0.5)',

  // Borders
  border: ThemeColors.border,
  borderLight: ThemeColors.borderLight,
  borderMedium: '#BDBDBD',
  borderDark: '#9E9E9E',
  borderFocus: ThemeColors.info,

  // Text
  textPrimary: ThemeColors.textPrimary,
  textSecondary: ThemeColors.textSecondary,
  textTertiary: ThemeColors.textLight,
  textMuted: '#9E9E9E',
  textLight: '#BDBDBD',
  textWhite: '#FFFFFF',
  textOnPrimary: ThemeColors.textOnPrimary,
  textOnSecondary: '#FFFFFF',
  textSuccess: ThemeColors.success,
  textWarning: ThemeColors.warning,
  textError: ThemeColors.error,
  textInfo: ThemeColors.info,

  // Golf course theme aliases
  courseGreen: ThemeColors.primaryLight,
  fairwayGreen: '#66BB6A',
  roughGreen: ThemeColors.primaryDark,
  sandTrap: '#D7CCC8',
  water: ThemeColors.info,
  teeBox: '#8BC34A',

  // Team colors (matching web: primary = blue for home, secondary = purple for away)
  teamHome: '#1976D2',        // MUI primary.main (blue)
  teamHomeLight: '#BBDEFB',   // MUI primary.light
  teamAway: '#9C27B0',        // MUI secondary.main (purple)
  teamAwayLight: '#E1BEE7',   // MUI secondary.light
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
    backgroundColor: Colors.primary, // Original mobile green
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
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
    color: '#FFFFFF', // White text for dark green background
    textAlign: 'center',
  },
  
  headerSubtitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.normal,
    color: 'rgba(255, 255, 255, 0.86)', // Slightly transparent white for subtitle
    textAlign: 'center',
    marginTop: Spacing.xs,
  },
  
  headerButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.round,
    backgroundColor: 'rgba(255, 255, 255, 0.12)', // Semi-transparent white button
    alignItems: 'center',
    justifyContent: 'center',
  },
  
  headerSpacer: {
    width: 40,
    height: 40,
  },
  
  headerButtonText: {
    fontSize: Typography.lg,
    color: '#FFFFFF', // White text for dark green background
  },
  
  headerCloseButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.round,
    backgroundColor: 'rgba(255, 255, 255, 0.12)', // Semi-transparent white button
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
