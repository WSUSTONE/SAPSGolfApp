import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  IconButton,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import { useNavigate } from 'react-router-dom';
import { alpha } from '@mui/material/styles';
import { useAdminLayout } from '../../../contexts/AdminLayoutContext';

interface AdminHeroProps {
  title: string;
  subtitle: string;
  actions?: React.ReactNode;
  showReturnButton?: boolean;
  returnHref?: string;
  theme?: 'green' | 'blue' | 'purple' | 'orange' | 'red' | 'teal' | 'indigo' | 'gray';
}

const AdminHero: React.FC<AdminHeroProps> = ({
  title,
  subtitle,
  actions,
  showReturnButton = true,
  returnHref = '/',
  theme = 'green',
}) => {
  const navigate = useNavigate();
  const muiTheme = useTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('sm'));
  const { onMenuClick } = useAdminLayout();
  const getThemeColors = (theme: string) => {
    switch (theme) {
      case 'green':
        return {
          accent: '#356935',
          accentLight: '#4a8a4a',
          buttonBorder: '#2d5a2d',
          buttonText: '#d1fae5',
          buttonHover: {
            borderColor: '#356935',
            backgroundColor: 'rgba(53, 105, 53, 0.04)',
            color: '#ecfdf5'
          },
          bgGradient: `linear-gradient(180deg, ${alpha('#f0fdf4', 0.8)} 0%, ${alpha('#ffffff', 1)} 100%)`, // Simple green-tinted background
          heroBackground: '#356935', // Original mobile green
          shadowColor: '#2d5a2d'
        };
      case 'purple':
        return {
          accent: '#7c3aed',
          accentLight: '#a78bfa',
          buttonBorder: '#6b21a8',
          buttonText: '#e9d5ff',
          buttonHover: {
            borderColor: '#7c3aed',
            backgroundColor: 'rgba(124, 58, 237, 0.04)',
            color: '#f3e8ff'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#a78bfa', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#faf5ff', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#7c3aed', // Solid purple
          shadowColor: '#6b21a8'
        };
      case 'orange':
        return {
          accent: '#ea580c',
          accentLight: '#f97316',
          buttonBorder: '#c2410c',
          buttonText: '#fed7aa',
          buttonHover: {
            borderColor: '#ea580c',
            backgroundColor: 'rgba(234, 88, 12, 0.04)',
            color: '#fff7ed'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#f97316', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#fff7ed', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#ea580c', // Solid orange
          shadowColor: '#c2410c'
        };
      case 'red':
        return {
          accent: '#dc2626',
          accentLight: '#ef4444',
          buttonBorder: '#b91c1c',
          buttonText: '#fecaca',
          buttonHover: {
            borderColor: '#dc2626',
            backgroundColor: 'rgba(220, 38, 38, 0.04)',
            color: '#fef2f2'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#ef4444', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#fef2f2', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#dc2626', // Solid red
          shadowColor: '#b91c1c'
        };
      case 'teal':
        return {
          accent: '#0d9488',
          accentLight: '#14b8a6',
          buttonBorder: '#0f766e',
          buttonText: '#ccfbf1',
          buttonHover: {
            borderColor: '#0d9488',
            backgroundColor: 'rgba(13, 148, 136, 0.04)',
            color: '#f0fdfa'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#14b8a6', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f0fdfa', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#0d9488', // Solid teal
          shadowColor: '#0f766e'
        };
      case 'indigo':
        return {
          accent: '#4f46e5',
          accentLight: '#6366f1',
          buttonBorder: '#4338ca',
          buttonText: '#e0e7ff',
          buttonHover: {
            borderColor: '#4f46e5',
            backgroundColor: 'rgba(79, 70, 229, 0.04)',
            color: '#eef2ff'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#6366f1', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#eef2ff', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#4f46e5', // Solid indigo
          shadowColor: '#4338ca'
        };
      case 'gray':
        return {
          accent: '#374151',
          accentLight: '#4b5563',
          buttonBorder: '#1f2937',
          buttonText: '#f3f4f6',
          buttonHover: {
            borderColor: '#374151',
            backgroundColor: 'rgba(55, 65, 81, 0.04)',
            color: '#f9fafb'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#4b5563', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f9fafb', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#374151', // Solid gray
          shadowColor: '#1f2937'
        };
      default: // blue
        return {
          accent: '#1d4ed8',
          accentLight: '#0ea5e9',
          buttonBorder: '#475569',
          buttonText: '#e2e8f0',
          buttonHover: {
            borderColor: '#64748b',
            backgroundColor: 'rgba(100, 116, 139, 0.04)',
            color: '#f1f5f9'
          },
          bgGradient: `radial-gradient(circle at top right, ${alpha('#0ea5e9', 0.12)} 0%, ${alpha('#ffffff', 0)} 52%), linear-gradient(180deg, ${alpha('#f8fafc', 0.96)} 0%, ${alpha('#ffffff', 0.98)} 100%)`,
          heroBackground: '#1d4ed8', // Solid blue
          shadowColor: '#1e293b'
        };
    }
  };

  const colors = getThemeColors(theme);
  
  // Professional button styling for hero actions
  const getActionButtonSx = (variant: 'contained' | 'outlined' = 'contained') => ({
    minWidth: 140,
    fontWeight: 600,
    textTransform: 'none',
    borderRadius: 2,
    px: 3,
    py: 1.5,
    fontSize: '0.875rem',
    boxShadow: variant === 'contained' 
      ? `0 4px 12px ${alpha('#000000', 0.15)}, 0 2px 4px ${alpha('#000000', 0.1)}`
      : 'none',
    border: variant === 'outlined' ? `2px solid ${alpha('#ffffff', 0.3)}` : 'none',
    ...(variant === 'contained' && {
      background: `linear-gradient(135deg, ${alpha('#ffffff', 1)} 0%, ${alpha('#f0fdf4', 0.95)} 100%) !important`, // Light green background
      color: `${colors.heroBackground} !important`, // Green text
      '&:hover': {
        background: `linear-gradient(135deg, ${alpha('#ffffff', 1)} 0%, ${alpha('#e8f5e8', 1)} 100%) !important`, // Lighter green on hover
        boxShadow: `0 6px 16px ${alpha('#000000', 0.2)}, 0 3px 6px ${alpha('#000000', 0.15)} !important`,
        transform: 'translateY(-1px) !important',
        color: `${colors.heroBackground} !important`,
      },
      '&:active': {
        transform: 'translateY(0) !important',
        boxShadow: `0 2px 8px ${alpha('#000000', 0.15)}, 0 1px 2px ${alpha('#000000', 0.1)} !important`,
      },
    }),
    ...(variant === 'outlined' && {
      background: 'transparent !important',
      color: '#ffffff !important', // White text so it's visible against green background
      borderColor: 'rgba(255, 255, 255, 0.7) !important', // White border
      '&:hover': {
        background: 'rgba(255, 255, 255, 0.1) !important', // Light white background on hover
        borderColor: '#ffffff !important',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15), 0 2px 4px rgba(0, 0, 0, 0.1) !important',
        transform: 'translateY(-1px) !important',
        color: '#ffffff !important',
      },
      '&:active': {
        background: 'rgba(255, 255, 255, 0.15) !important', // Slightly darker white background
        transform: 'translateY(0) !important',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05) !important',
        color: '#ffffff !important',
      },
    }),
  });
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
          boxShadow: 'none', // Remove shadow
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
            {onMenuClick && isMobile && (
              <IconButton
                onClick={onMenuClick}
                sx={{ 
                  color: '#ffffff',
                  mr: 1,
                  p: 0.5
                }}
                aria-label="Open menu"
              >
                <MenuIcon />
              </IconButton>
            )}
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
              <Typography 
                sx={{
                  color: alpha('#ffffff', 0.86),
                  mt: 0.5,
                  fontSize: { xs: '0.75rem', sm: '0.875rem' }
                }}
              >
                {subtitle}
              </Typography>
            </Box>
          </Box>
          
          {showReturnButton && (
            <Button
              variant="outlined"
              onClick={() => navigate(returnHref)}
              sx={{
                ...getActionButtonSx('outlined'),
                alignSelf: { xs: 'flex-start', sm: 'flex-start' },
                whiteSpace: 'nowrap',
                minWidth: { xs: 'auto', sm: 140 }
              }}
              size={isMobile ? "small" : "medium"}
            >
              ← Return to App
            </Button>
          )}
        </Box>
        
        {actions && (
          <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            {React.Children.map(React.Children.toArray(actions), (child) => {
              if (React.isValidElement(child) && child.type === Button) {
                // Clone the button and apply professional styling
                const variant = child.props.variant || 'contained';
                return React.cloneElement(child, {
                  ...child.props,
                  sx: {
                    ...child.props.sx,
                    ...getActionButtonSx(variant),
                  },
                });
              }
              return child;
            })}
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default AdminHero;
