import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Chip,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useNavigate } from 'react-router-dom';
import { alpha } from '@mui/material/styles';
import WeatherBadge from '../WeatherBadge';

export interface PageHeroProps {
  title: string;
  subtitle?: string;
  userName?: string;
  showWeather?: boolean;
  weatherLocation?: string;
  actions?: React.ReactNode;
  statsRow?: React.ReactNode;
  theme?: 'green' | 'blue' | 'purple' | 'orange' | 'red' | 'teal' | 'indigo' | 'gray' | 'primary' | 'secondary';
  variant?: 'hero' | 'simple';
  showBackButton?: boolean;
  backHref?: string;
  onBackClick?: () => void;
  backButtonText?: string;
  menuButton?: React.ReactNode;
}

const themeColors: Record<string, {
  accent: string;
  accentLight: string;
  buttonBorder: string;
  buttonText: string;
  bgGradient: string;
  heroBackground: string;
  shadowColor: string;
}> = {
  green: {
    accent: '#356935',
    accentLight: '#4a8a4a',
    buttonBorder: '#2d5a2d',
    buttonText: '#d1fae5',
    bgGradient: `linear-gradient(180deg, ${alpha('#f0fdf4', 0.8)} 0%, ${alpha('#ffffff', 1)} 100%)`,
    heroBackground: '#356935',
    shadowColor: '#2d5a2d',
  },
  blue: {
    accent: '#1d4ed8',
    accentLight: '#0ea5e9',
    buttonBorder: '#475569',
    buttonText: '#e2e8f0',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#0ea5e9', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f8fafc', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#1d4ed8',
    shadowColor: '#1e293b',
  },
  purple: {
    accent: '#7c3aed',
    accentLight: '#a78bfa',
    buttonBorder: '#6b21a8',
    buttonText: '#e9d5ff',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#a78bfa', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#faf5ff', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#7c3aed',
    shadowColor: '#6b21a8',
  },
  orange: {
    accent: '#ea580c',
    accentLight: '#f97316',
    buttonBorder: '#c2410c',
    buttonText: '#fed7aa',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#f97316', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#fff7ed', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#ea580c',
    shadowColor: '#c2410c',
  },
  red: {
    accent: '#dc2626',
    accentLight: '#ef4444',
    buttonBorder: '#b91c1c',
    buttonText: '#fecaca',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#ef4444', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#fef2f2', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#dc2626',
    shadowColor: '#b91c1c',
  },
  teal: {
    accent: '#0d9488',
    accentLight: '#14b8a6',
    buttonBorder: '#0f766e',
    buttonText: '#ccfbf1',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#14b8a6', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f0fdfa', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#0d9488',
    shadowColor: '#0f766e',
  },
  indigo: {
    accent: '#4f46e5',
    accentLight: '#6366f1',
    buttonBorder: '#4338ca',
    buttonText: '#e0e7ff',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#6366f1', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#eef2ff', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#4f46e5',
    shadowColor: '#4338ca',
  },
  gray: {
    accent: '#374151',
    accentLight: '#4b5563',
    buttonBorder: '#1f2937',
    buttonText: '#f3f4f6',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#4b5563', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f9fafb', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#374151',
    shadowColor: '#1f2937',
  },
  primary: {
    accent: '#1976d2',
    accentLight: '#42a5f5',
    buttonBorder: '#1565c0',
    buttonText: '#e3f2fd',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#42a5f5', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#e3f2fd', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#1976d2',
    shadowColor: '#1565c0',
  },
  secondary: {
    accent: '#9c27b0',
    accentLight: '#ba68c8',
    buttonBorder: '#7b1fa2',
    buttonText: '#f3e5f5',
    bgGradient: `radial-gradient(circle at top right, ${alpha('#ba68c8', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f3e5f5', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
    heroBackground: '#9c27b0',
    shadowColor: '#7b1fa2',
  },
};

export const PageHero: React.FC<PageHeroProps> = ({
  title,
  subtitle,
  userName,
  showWeather,
  weatherLocation = 'Portland, OR',
  actions,
  statsRow,
  theme = 'primary',
  variant = 'simple',
  showBackButton = false,
  backHref,
  onBackClick,
  backButtonText,
  menuButton,
}) => {
  const navigate = useNavigate();
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('sm'));
  const colors = themeColors[theme] || themeColors.primary;

  const getActionButtonSx = (buttonVariant: 'contained' | 'outlined' = 'contained') => ({
    minWidth: 140,
    fontWeight: 600,
    textTransform: 'none',
    borderRadius: 2,
    px: 3,
    py: 1.5,
    fontSize: '0.875rem',
    boxShadow: buttonVariant === 'contained'
      ? `0 4px 12px ${alpha('#000000', 0.15)}, 0 2px 4px ${alpha('#000000', 0.1)}`
      : 'none',
    border: buttonVariant === 'outlined' ? `2px solid ${alpha('#ffffff', 0.3)}` : 'none',
    ...(buttonVariant === 'contained' && {
      background: `linear-gradient(135deg, ${alpha('#ffffff', 1)} 0%, ${alpha('#f0fdf4', 0.95)} 100%) !important`,
      color: `${colors.heroBackground} !important`,
      '&:hover': {
        background: `linear-gradient(135deg, ${alpha('#ffffff', 1)} 0%, ${alpha('#e8f5e8', 1)} 100%) !important`,
        boxShadow: `0 6px 16px ${alpha('#000000', 0.2)}, 0 3px 6px ${alpha('#000000', 0.15)} !important`,
        transform: 'translateY(-1px) !important',
        color: `${colors.heroBackground} !important`,
      },
      '&:active': {
        transform: 'translateY(0) !important',
        boxShadow: `0 2px 8px ${alpha('#000000', 0.15)}, 0 1px 2px ${alpha('#000000', 0.1)} !important`,
      },
    }),
    ...(buttonVariant === 'outlined' && {
      background: 'transparent !important',
      color: '#ffffff !important',
      borderColor: 'rgba(255, 255, 255, 0.7) !important',
      '&:hover': {
        background: 'rgba(255, 255, 255, 0.1) !important',
        borderColor: '#ffffff !important',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.1) !important',
        transform: 'translateY(-1px) !important',
        color: '#ffffff !important',
      },
      '&:active': {
        background: 'rgba(255, 255, 255, 0.15) !important',
        transform: 'translateY(0) !important',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05) !important',
        color: '#ffffff !important',
      },
    }),
  });

  const handleBackClick = () => {
    if (onBackClick) {
      onBackClick();
    } else if (backHref) {
      navigate(backHref);
    }
  };

  // Simple variant - clean card background
  if (variant === 'simple') {
    return (
      <Paper 
        elevation={1}
        sx={{ 
          mb: { xs: 2, sm: 3 },
          p: { xs: 2, sm: 3 },
          borderRadius: 2,
          background: `linear-gradient(135deg, ${alpha(colors.accentLight, 0.08)} 0%, ${alpha('#ffffff', 1)} 100%)`,
          border: '1px solid',
          borderColor: alpha(colors.accent, 0.15),
        }}
      >
        <Box sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between', 
          alignItems: { xs: 'flex-start', sm: 'center' }, 
          gap: { xs: 2, sm: 0 },
        }}>
          <Box sx={{ 
            flex: 1, 
            display: 'flex', 
            alignItems: 'center', 
            gap: 1,
            width: { xs: '100%', sm: 'auto' }
          }}>
            {menuButton}
            <Box sx={{ flex: 1 }}>
              {userName && (
                <Chip 
                  label={`Welcome, ${userName}`}
                  size="small"
                  sx={{ 
                    mb: 0.5,
                    backgroundColor: alpha(colors.accent, 0.1),
                    color: colors.accent,
                    fontWeight: 600,
                    border: `1px solid ${alpha(colors.accent, 0.2)}`
                  }}
                />
              )}
              <Typography 
                variant={isMobile ? "h5" : "h4"}
                sx={{
                  fontWeight: 700,
                  lineHeight: 1.2,
                  fontSize: { xs: '1.25rem', sm: '1.75rem', md: '2rem' },
                  color: colors.accent
                }}
              >
                {title}
              </Typography>
              {subtitle && (
                <Typography 
                  variant="body2"
                  sx={{ 
                    mt: 0.5,
                    color: 'text.secondary',
                    maxWidth: 600
                  }}
                >
                  {subtitle}
                </Typography>
              )}
            </Box>
          </Box>
          
          {(showBackButton || actions || showWeather) && (
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
              {showWeather && (
                <WeatherBadge location={weatherLocation} />
              )}
              {showBackButton && backButtonText && (
                <Button
                  variant="outlined"
                  startIcon={<ArrowBackIcon />}
                  onClick={handleBackClick}
                  size={isMobile ? "small" : "medium"}
                  sx={{
                    borderColor: colors.accent,
                    color: colors.accent,
                    '&:hover': {
                      borderColor: colors.accent,
                      backgroundColor: alpha(colors.accent, 0.04),
                    }
                  }}
                >
                  {backButtonText}
                </Button>
              )}
              {actions}
            </Box>
          )}
        </Box>
        {statsRow && (
          <Box sx={{ mt: 1.5, pt: 1.5, borderTop: '1px solid', borderColor: alpha(colors.accent, 0.12) }}>
            {statsRow}
          </Box>
        )}
      </Paper>
    );
  }

  // Hero variant - colored background with gradient
  return (
    <Box sx={{
      p: { xs: 1.25, md: 2 },
      borderRadius: 4,
      background: colors.bgGradient,
    }}>
      <Paper 
        elevation={0} 
        sx={{
          mb: 2,
          px: { xs: 2, md: 3 },
          py: { xs: 2, md: 2.5 },
          borderRadius: 3,
          border: '1px solid',
          borderColor: alpha('#1f2937', 0.1),
          background: colors.heroBackground,
          boxShadow: 'none',
        }}
      >
        <Box sx={{ 
          display: 'flex', 
          flexDirection: { xs: 'column', sm: 'row' },
          justifyContent: 'space-between', 
          alignItems: { xs: 'flex-start', sm: 'flex-start' }, 
          gap: { xs: 2, sm: 0 },
          mb: 2 
        }}>
          <Box sx={{ 
            flex: 1, 
            display: 'flex', 
            alignItems: 'center', 
            gap: 1,
            width: { xs: '100%', sm: 'auto' }
          }}>
            {menuButton}
            <Box sx={{ flex: 1 }}>
              <Typography 
                variant={isMobile ? "h5" : "h3"}
                sx={{
                  color: '#ffffff',
                  fontWeight: 700,
                  lineHeight: 1.2,
                  fontSize: { xs: '1.25rem', sm: '1.5rem', md: '2rem' }
                }}
              >
                {title}
              </Typography>
              {subtitle && (
                <Typography 
                  sx={{
                    color: alpha('#ffffff', 0.86),
                    mt: 0.5,
                    fontSize: { xs: '0.75rem', sm: '0.875rem' }
                  }}
                >
                  {subtitle}
                </Typography>
              )}
            </Box>
          </Box>
          
          {(showBackButton || actions) && (
            <Button
              variant="outlined"
              startIcon={<ArrowBackIcon />}
              onClick={handleBackClick}
              sx={{
                ...getActionButtonSx('outlined'),
                alignSelf: { xs: 'flex-start', sm: 'flex-start' },
                whiteSpace: 'nowrap',
                minWidth: { xs: 'auto', sm: 140 }
              }}
              size={isMobile ? "small" : "medium"}
            >
              {backButtonText}
            </Button>
          )}
        </Box>
        
        {actions && (
          <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            {React.Children.map(React.Children.toArray(actions), (child) => {
              if (React.isValidElement(child) && child.type === Button) {
                const actionVariant = child.props.variant || 'contained';
                return React.cloneElement(child, {
                  ...child.props,
                  sx: {
                    ...child.props.sx,
                    ...getActionButtonSx(actionVariant),
                  },
                });
              }
              return child;
            })}
          </Box>
        )}
        {statsRow && (
          <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${alpha('#ffffff', 0.2)}` }}>
            {statsRow}
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default PageHero;
