/**
 * SAPS Golf — Theme Definitions
 * Each theme provides a full color palette consumed by useTheme().
 * Keys match the static Colors/CommonStyles tokens so components can
 * swap them in without renaming anything.
 */

const shared = {
  // Status colors are the same across all themes
  success: '#4CAF50',
  warning: '#FF9800',
  error: '#F44336',
  info: '#2196F3',
  shadow: '#000',
  white: '#FFFFFF',
  black: '#000000',
};

export const themes = {
  // ─── Classic (current green/white) ───────────────────────────────────────
  light: {
    name: 'Classic',
    isDark: false,
    colors: {
      ...shared,
      primary: '#356935',
      primaryLight: '#4a8a4a',
      primaryDark: '#2d5a2d',
      accent: '#356935',

      background: '#ffffff',
      backgroundSecondary: '#f8f9fa',
      backgroundTertiary: '#f0f0f0',
      cardBackground: '#ffffff',

      textPrimary: '#1a1a1a',
      textSecondary: '#4a4a4a',
      textLight: '#757575',
      textOnPrimary: '#ffffff',
      textOnAccent: '#ffffff',

      border: '#e0e0e0',
      borderLight: '#f0f0f0',

      headerBackground: '#356935',
      headerText: '#ffffff',
      headerBorder: 'transparent',

      tabBarBackground: '#ffffff',
      tabBarBorder: '#e5e5ea',
      tabBarActive: '#356935',
      tabBarInactive: '#8e8e93',
    },
  },

  // ─── Night Round (dark navy) ─────────────────────────────────────────────
  dark: {
    name: 'Night Round',
    isDark: true,
    colors: {
      ...shared,
      success: '#86efac',
      warning: '#fbbf24',
      error: '#f87171',
      info: '#60a5fa',

      primary: '#86efac',
      primaryLight: '#bbf7d0',
      primaryDark: '#4ade80',
      accent: '#86efac',

      background: '#0f172a',
      backgroundSecondary: '#0f172a',
      backgroundTertiary: '#1e293b',
      cardBackground: '#1e293b',

      textPrimary: '#f1f5f9',
      textSecondary: '#94a3b8',
      textLight: '#64748b',
      textOnPrimary: '#0f172a',
      textOnAccent: '#0f172a',

      border: '#334155',
      borderLight: '#1e293b',

      headerBackground: '#1e293b',
      headerText: '#f1f5f9',
      headerBorder: '#334155',

      tabBarBackground: '#1e293b',
      tabBarBorder: '#334155',
      tabBarActive: '#86efac',
      tabBarInactive: '#64748b',
    },
  },

  // ─── Augusta (navy + gold) ────────────────────────────────────────────────
  heritage: {
    name: 'Augusta',
    isDark: false,
    colors: {
      ...shared,
      success: '#2e7d32',
      warning: '#c9a84c',
      error: '#c62828',
      info: '#1565c0',

      primary: '#1a2e4a',
      primaryLight: '#2d4a6e',
      primaryDark: '#0f1e33',
      accent: '#c9a84c',

      background: '#ffffff',
      backgroundSecondary: '#f8f7f4',
      backgroundTertiary: '#f0ece0',
      cardBackground: '#ffffff',

      textPrimary: '#1a1a1a',
      textSecondary: '#4a4a4a',
      textLight: '#757575',
      textOnPrimary: '#ffffff',
      textOnAccent: '#1a2e4a',

      border: '#e0d9c8',
      borderLight: '#f0ece0',

      headerBackground: '#1a2e4a',
      headerText: '#ffffff',
      headerBorder: 'transparent',

      tabBarBackground: '#1a2e4a',
      tabBarBorder: '#2d4a6e',
      tabBarActive: '#c9a84c',
      tabBarInactive: 'rgba(255,255,255,0.4)',
    },
  },
};

export const themeOrder = ['light', 'dark', 'heritage'];
