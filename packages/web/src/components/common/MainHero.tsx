import React from 'react';
import { Box, IconButton, Badge, Tooltip, useMediaQuery, useTheme as useMuiTheme } from '@mui/material';
import {
  NotificationsNone as NotificationsIcon,
  Brightness4 as DarkModeIcon,
  Brightness7 as LightModeIcon,
  Menu as MenuIcon,
} from '@mui/icons-material';
import { PageHero, PageHeroProps } from './PageHero';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useLayout } from '../../contexts/LayoutContext';
import { AdminModeToggle } from './AdminModeToggle';

interface MainHeroProps extends Omit<PageHeroProps, 'userName' | 'showWeather' | 'actions'> {
  showWeather?: boolean;
  weatherLocation?: string;
  showNotifications?: boolean;
  unreadCount?: number;
  onNotificationClick?: () => void;
  showAdminToggle?: boolean;
  showThemeToggle?: boolean;
  showMobileMenu?: boolean;
  customActions?: React.ReactNode;
}

const MainHero: React.FC<MainHeroProps> = ({
  title,
  subtitle,
  showWeather = true,
  weatherLocation = 'Portland, OR',
  showNotifications = true,
  unreadCount = 0,
  onNotificationClick,
  showAdminToggle = true,
  showThemeToggle = true,
  showMobileMenu = true,
  customActions,
  theme = 'primary',
  variant = 'simple',
  showBackButton = false,
  backHref,
  onBackClick,
  backButtonText,
}) => {
  const { user, player, isAdmin: hasAdminRole } = useAuth();
  const { themeMode, toggleTheme } = useTheme();
  const { onMenuClick } = useLayout();
  const muiTheme = useMuiTheme();
  const isMobile = useMediaQuery(muiTheme.breakpoints.down('sm'));
  
  // Get user name from player name or email username
  const userName = player?.name || user?.email?.split('@')[0] || undefined;

  // Build mobile menu button (left side)
  const mobileMenuButton = showMobileMenu && isMobile && onMenuClick ? (
    <IconButton
      onClick={onMenuClick}
      sx={{ 
        color: 'text.secondary',
        mr: 1,
        p: 0.5
      }}
      aria-label="Open menu"
    >
      <MenuIcon />
    </IconButton>
  ) : undefined;

  // Build admin toggle for left side (on desktop, next to mobile menu on mobile)
  const adminToggle = showAdminToggle && hasAdminRole ? (
    <AdminModeToggle size="sm" />
  ) : undefined;

  // Combine left-side elements
  const leftSideContent = (
    <>
      {mobileMenuButton}
      {adminToggle}
    </>
  );

  // Build right-side action buttons (without admin toggle)
  const actions = (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
      {/* Theme Toggle */}
      {showThemeToggle && (
        <Tooltip title={`Switch to ${themeMode === 'light' ? 'dark' : 'light'} mode`}>
          <IconButton
            size="small"
            onClick={toggleTheme}
            sx={{
              color: 'text.secondary',
              '&:hover': { color: 'text.primary' }
            }}
          >
            {themeMode === 'light' ? <DarkModeIcon fontSize="small" /> : <LightModeIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      )}

      {/* Notifications */}
      {showNotifications && (
        <Tooltip title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'No unread notifications'}>
          <IconButton
            size="small"
            onClick={onNotificationClick}
            sx={{
              color: unreadCount > 0 ? 'primary.main' : 'text.secondary',
              '&:hover': { color: 'primary.dark' }
            }}
          >
            <Badge
              color="error"
              overlap="circular"
              badgeContent={unreadCount > 99 ? '99+' : unreadCount}
              invisible={unreadCount === 0}
            >
              <NotificationsIcon fontSize="small" />
            </Badge>
          </IconButton>
        </Tooltip>
      )}

      {/* Custom actions passed from parent */}
      {customActions}
    </Box>
  );

  return (
    <PageHero
      title={title}
      subtitle={subtitle}
      userName={userName}
      showWeather={showWeather}
      weatherLocation={weatherLocation}
      actions={actions}
      theme={theme}
      variant={variant}
      showBackButton={showBackButton}
      backHref={backHref}
      onBackClick={onBackClick}
      backButtonText={backButtonText}
      menuButton={leftSideContent}
    />
  );
};

export default MainHero;
