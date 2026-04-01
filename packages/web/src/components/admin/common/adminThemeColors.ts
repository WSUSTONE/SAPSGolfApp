// Centralized admin theme colors
// Update these colors to change the entire admin theme

import { alpha } from '@mui/material/styles';

export const ADMIN_THEME_COLORS = {
  // Green theme (default)
  green: {
    accent: '#356935',
    accentLight: '#4a8a4a',
    buttonBorder: '#2d5a2d',
    buttonText: '#d1fae5',
    heroBackground: '#356935',
    shadowColor: '#2d5a2d',
    // Button styling colors
    containedButtonBackground: 'linear-gradient(135deg, #ffffff 0%, #f0fdf4 95%)',
    containedButtonText: '#356935',
    containedButtonHoverBackground: 'linear-gradient(135deg, #ffffff 0%, #e8f5e8 100%)',
    outlinedButtonText: '#ffffff',
    outlinedButtonBorder: 'rgba(255, 255, 255, 0.7)',
    outlinedButtonHoverBackground: 'rgba(255, 255, 255, 0.1)',
  },
  
  // Additional themes can be added here
  purple: {
    accent: '#7c3aed',
    accentLight: '#8b5cf6',
    buttonBorder: '#6b21a8',
    buttonText: '#e9d5ff',
    heroBackground: '#7c3aed',
    shadowColor: '#6b21a8',
    containedButtonBackground: 'linear-gradient(135deg, #ffffff 0%, #faf5ff 95%)',
    containedButtonText: '#7c3aed',
    containedButtonHoverBackground: 'linear-gradient(135deg, #ffffff 0%, #f3e8ff 100%)',
    outlinedButtonText: '#ffffff',
    outlinedButtonBorder: 'rgba(255, 255, 255, 0.7)',
    outlinedButtonHoverBackground: 'rgba(255, 255, 255, 0.1)',
  },
  
  orange: {
    accent: '#ea580c',
    accentLight: '#f97316',
    buttonBorder: '#c2410c',
    buttonText: '#fed7aa',
    heroBackground: '#ea580c',
    shadowColor: '#c2410c',
    containedButtonBackground: 'linear-gradient(135deg, #ffffff 0%, #fff7ed 95%)',
    containedButtonText: '#ea580c',
    containedButtonHoverBackground: 'linear-gradient(135deg, #ffffff 0%, #fed7aa 100%)',
    outlinedButtonText: '#ffffff',
    outlinedButtonBorder: 'rgba(255, 255, 255, 0.7)',
    outlinedButtonHoverBackground: 'rgba(255, 255, 255, 0.1)',
  },
};

// Helper function to get theme colors
export const getAdminThemeColors = (theme: keyof typeof ADMIN_THEME_COLORS = 'green') => {
  return ADMIN_THEME_COLORS[theme] || ADMIN_THEME_COLORS.green;
};

// Common button styling functions
export const getAdminButtonStyles = (theme: keyof typeof ADMIN_THEME_COLORS = 'green') => {
  const colors = getAdminThemeColors(theme);
  
  return {
    // Common button base styles
    base: {
      minWidth: 140,
      fontWeight: 600,
      textTransform: 'none' as const,
      borderRadius: 2,
      px: 3,
      py: 1, // Increased back to 1 to make text visible
      fontSize: '0.75rem',
      minHeight: '32px', // Ensure minimum height
    },
    
    // Contained button styles
    contained: {
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.1)',
      border: 'none',
      background: `${colors.containedButtonBackground} !important`,
      color: `${colors.containedButtonText} !important`,
      '&:hover': {
        background: `${colors.containedButtonHoverBackground} !important`,
        boxShadow: '0 6px 16px rgba(0, 0, 0, 0.2), 0 3px 6px rgba(0, 0, 0, 0.15) !important',
        transform: 'translateY(-1px) !important',
        color: `${colors.containedButtonText} !important`,
      },
      '&:active': {
        transform: 'translateY(0) !important',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15), 0 1px 2px rgba(0, 0, 0, 0.1) !important',
      },
    },
    
    // Outlined button styles
    outlined: {
      background: 'transparent !important',
      color: `${colors.outlinedButtonText} !important`,
      borderColor: `${colors.outlinedButtonBorder} !important`,
      '&:hover': {
        background: `${colors.outlinedButtonHoverBackground} !important`,
        borderColor: '#ffffff !important',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.1) !important',
        transform: 'translateY(-1px) !important',
        color: `${colors.outlinedButtonText} !important`,
      },
      '&:active': {
        background: 'rgba(255, 255, 255, 0.15) !important',
        transform: 'translateY(0) !important',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05) !important',
        color: `${colors.outlinedButtonText} !important`,
      },
    },
  };
};

// Common form control styling functions
export const getAdminFormStyles = (theme: keyof typeof ADMIN_THEME_COLORS = 'green') => {
  const colors = getAdminThemeColors(theme);
  
  return {
    // FormControl styles for dropdowns
    formControl: {
      minWidth: 150,
      '& .MuiOutlinedInput-root': {
        backgroundColor: 'rgba(255, 255, 255, 0.95)', // More opaque for better contrast
        border: '2px solid rgba(255, 255, 255, 0.8)', // Thicker, more visible border
        borderRadius: 2,
        minHeight: '32px', // Reduced from 40px to match smaller buttons
        '&:hover': {
          backgroundColor: 'rgba(255, 255, 255, 1)',
          borderColor: '#ffffff !important',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
        },
        '&.Mui-focused': {
          backgroundColor: 'rgba(255, 255, 255, 1)',
          borderColor: '#ffffff !important',
          boxShadow: '0 0 0 3px rgba(255, 255, 255, 0.3)',
        },
      },
      '& .MuiInputLabel-root': {
        display: 'none', // Hide the label completely
      },
      '& .MuiSelect-select': {
        color: '#2d5a2d', // Dark green text for readability
        fontWeight: 600,
        fontSize: '0.75rem', // Match button text size
        paddingTop: '6px', // Reduced padding for smaller height
        paddingBottom: '6px',
        backgroundColor: 'transparent',
      },
      '& .MuiSvgIcon-root': {
        color: '#356935', // Dark green icon
        top: 'calc(50% - 8px)', // Adjusted for smaller height
        fontSize: '1rem',
      },
      '& .MuiMenuItem-root': {
        color: '#2d5a2d', // Dark green for menu items
        fontSize: '0.75rem', // Match button text size
        '&:hover': {
          backgroundColor: 'rgba(53, 105, 53, 0.1)',
          color: '#356935',
        },
        '&.Mui-selected': {
          backgroundColor: 'rgba(53, 105, 53, 0.15)',
          color: '#356935',
          fontWeight: 600,
        },
      },
    },
  };
};
