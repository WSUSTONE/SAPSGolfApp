import { useState, useEffect, useCallback } from 'react';
import { 
  AppBar, 
  Badge,
  Box, 
  CssBaseline, 
  Divider, 
  Drawer, 
  IconButton, 
  List, 
  ListItem, 
  ListItemButton, 
  ListItemIcon, 
  ListItemText, 
  Toolbar, 
  Typography, 
  Button,
  Tooltip,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Dashboard as DashboardIcon,
  People as PeopleIcon,
  EmojiEvents as EmojiEventsIcon,
  SportsGolf as SportsGolfIcon,
  Settings as SettingsIcon,
  Logout as LogoutIcon,
  Event as EventIcon,
  History as HistoryIcon,
  Brightness4 as DarkModeIcon,
  Brightness7 as LightModeIcon,
  Description as DescriptionIcon,
  Gavel as GavelIcon,
  PersonSearch as PersonSearchIcon,
  MenuBook as MenuBookIcon,
  HowToReg as HowToRegIcon,
  PhoneIphone as PhoneIphoneIcon,
  HelpOutline as HelpOutlineIcon,
  NotificationsNone as NotificationsIcon,
} from '@mui/icons-material';
import WeatherBadge from './WeatherBadge';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useLeague } from '../contexts/LeagueContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { AdminModeToggle } from './common/AdminModeToggle';
import { ChatWidget } from './ChatWidget';
import { FeedbackWidget } from './feedback/FeedbackWidget';
import { ImpersonationBanner } from './admin/ImpersonationBanner';
import { PlayerImpersonationDialog } from './admin/PlayerImpersonationDialog';
import MessageBanner from './MessageBanner';
import { useActiveBanner } from '../hooks/useActiveBanner';

const drawerWidth = 240;

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [impersonationDialogOpen, setImpersonationDialogOpen] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  
  const { user, player, signOut, isAdmin: hasAdminRole, adminModeEnabled, isImpersonating } = useAuth();
  const { pages, features, branding } = useLeague();
  const supabase = useSupabase();
  const { themeMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { banner } = useActiveBanner();

  const fetchUnreadNotificationCount = useCallback(async () => {
    if (!player?.id) {
      setUnreadNotificationCount(0);
      return;
    }

    try {
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .or(`player_id.eq.${player.id},player_id.is.null`)
        .is('read_at', null)
        .is('dismissed_at', null);

      if (error) {
        throw error;
      }

      setUnreadNotificationCount(count || 0);
    } catch (err) {
      console.error('Failed to fetch unread notifications:', err);
    }
  }, [player?.id, supabase]);
  
  useEffect(() => {
    return () => {
      // cleanup on unmount
    };
  }, []);

  useEffect(() => {
    fetchUnreadNotificationCount();

    if (!player?.id) {
      return undefined;
    }

    const channel = supabase
      .channel(`web-notifications-unread-${player.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
        },
        () => {
          fetchUnreadNotificationCount();
        }
      )
      .subscribe();

    const handleFocus = () => {
      fetchUnreadNotificationCount();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchUnreadNotificationCount();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      supabase.removeChannel(channel);
    };
  }, [fetchUnreadNotificationCount, player?.id, supabase]);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const menuItems = [
    { text: 'Dashboard', icon: <DashboardIcon />, path: '/' },
    ...(player?.id ? [{ text: 'My Profile', icon: <PersonSearchIcon />, path: `/players/${player.id}` }] : []),
    { text: 'Players', icon: <PeopleIcon />, path: '/players' },
    ...(pages.seasonSignup ? [{ text: 'Season Signup', icon: <HowToRegIcon />, path: '/season' }] : []),
    ...(features.headToHeadMatchPlay ? [{ text: 'Matches', icon: <SportsGolfIcon />, path: '/matches' }] : []),
    ...(features.teams ? [{ text: 'Teams', icon: <PeopleIcon />, path: '/teams' }] : []),
    ...(features.headToHeadMatchPlay ? [{ text: 'Schedule', icon: <SportsGolfIcon />, path: '/schedule' }] : []),
    { text: 'Tournaments', icon: <EventIcon />, path: '/tournaments' },
    { text: 'Leaderboard', icon: <EmojiEventsIcon />, path: '/leaderboard' },
    { text: 'Historical Stats', icon: <HistoryIcon />, path: '/historical-stats' },
    { text: 'Features', icon: <DescriptionIcon />, path: '/features' },
    { text: 'How-Tos', icon: <MenuBookIcon />, path: '/how-tos' },
    ...(pages.rulesAndBylaws ? [{ text: 'Rules & Bylaws', icon: <GavelIcon />, path: '/rulesandbylaws' }] : []),
    { text: 'Get Mobile App', icon: <PhoneIphoneIcon />, path: '/get-mobile-app' },
    { text: 'Support', icon: <HelpOutlineIcon />, path: '/support' },
    { text: 'Settings', icon: <SettingsIcon />, path: '/settings' },
  ];

  // Admin status is now handled by AuthContext

  // Admin menu is a single link now (no submenu)

  const drawer = (
    <div>
      <Toolbar>
        <Typography variant="h6" noWrap component="div">
          {branding.appName}
        </Typography>
      </Toolbar>
      <Divider />
      <List>
        {menuItems.map((item) => (
          <ListItem key={item.text} disablePadding component={Link} to={item.path}>
            <ListItemButton onClick={() => {
            }}>
              <ListItemIcon>
                {item.icon}
              </ListItemIcon>
              <ListItemText primary={item.text} />
            </ListItemButton>
          </ListItem>
        ))}
        
        {hasAdminRole && adminModeEnabled && (
          <>
            <ListItem disablePadding component={Link} to="/admin/courses">
              <ListItemButton>
                <ListItemIcon>
                  <SettingsIcon />
                </ListItemIcon>
                <ListItemText primary="Admin" />
              </ListItemButton>
            </ListItem>
            {pages.meetingMinutes && (
              <ListItem disablePadding component={Link} to="/admin/meeting-minutes">
                <ListItemButton>
                  <ListItemIcon>
                    <DescriptionIcon />
                  </ListItemIcon>
                  <ListItemText primary="Meeting Minutes" />
                </ListItemButton>
              </ListItem>
            )}
            <ListItem disablePadding>
              <ListItemButton onClick={() => setImpersonationDialogOpen(true)}>
                <ListItemIcon>
                  <PersonSearchIcon />
                </ListItemIcon>
                <ListItemText primary="Impersonate" />
              </ListItemButton>
            </ListItem>
          </>
        )}
      </List>
      <Divider />
      <List>
        <ListItem disablePadding component={Link} to="/privacy">
          <ListItemButton>
            <ListItemIcon>
              <SettingsIcon />
            </ListItemIcon>
            <ListItemText primary="Privacy Policy" />
          </ListItemButton>
        </ListItem>
        <ListItem disablePadding>
          <ListItemButton onClick={handleSignOut}>
            <ListItemIcon>
              <LogoutIcon />
            </ListItemIcon>
            <ListItemText primary="Sign Out" />
          </ListItemButton>
        </ListItem>
      </List>
    </div>
  );

  return (
    <Box sx={{ display: 'flex', pt: isImpersonating ? '48px' : 0 }}>
      <CssBaseline />
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
          top: isImpersonating ? '48px' : 0,
        }}
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" noWrap component="div">
            SAPS Golf App
          </Typography>
          
          {/* Admin Mode Toggle - Far Left, Extra Small */}
          <Box sx={{ ml: 2, mr: 'auto' }}>
            <AdminModeToggle size="xs" />
          </Box>
          
          {/* Theme toggle button */}
          <Tooltip title={`Switch to ${themeMode === 'light' ? 'dark' : 'light'} mode`}>
            <IconButton color="inherit" onClick={toggleTheme} sx={{ ml: 1 }}>
              {themeMode === 'light' ? <DarkModeIcon /> : <LightModeIcon />}
            </IconButton>
          </Tooltip>
          {/* Weather badge in the AppBar */}
          <Box sx={{ display: 'flex', alignItems: 'center', mr: 2 }}>
            <WeatherBadge location="Portland, OR" />
          </Box>

          <Tooltip title={unreadNotificationCount > 0 ? `${unreadNotificationCount} unread notifications` : 'No unread notifications'}>
            <Box sx={{ display: 'flex', alignItems: 'center', mr: 2 }}>
              <Badge
                color="error"
                overlap="circular"
                badgeContent={unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
                invisible={unreadNotificationCount === 0}
              >
                <NotificationsIcon />
              </Badge>
            </Box>
          </Tooltip>
          
          {user ? (
            <Typography variant="body1" sx={{ mr: 2 }}>
              {user.email}
            </Typography>
          ) : (
            <Button color="inherit" component={Link} to="/login">
              Login
            </Button>
          )}
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
        aria-label="navigation menu"
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true, // Better open performance on mobile.
          }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>
      <Box component="main" sx={{ 
        flexGrow: 1, 
        width: '100%',
        maxWidth: '100%',
        p: 0,
        m: 0,
        display: 'flex',
        flexDirection: 'column',
        '& > .MuiToolbar-root': {
          mb: 2
        }
      }}>
        <Toolbar />
        {/* Admin-managed banner */}
        {banner && (
          <MessageBanner
            message={banner.message}
            severity={banner.severity}
            storageKey={banner.storage_key || undefined}
            autoHideDuration={banner.auto_hide_duration || undefined}
          />
        )}
        <Box sx={{ 
          width: '100%', 
          flexGrow: 1,
          p: 0,
          m: 0
        }}>
          <Outlet />
        </Box>
      </Box>
      
      {/* Chatbot Widget */}
      <ChatWidget persona={adminModeEnabled ? 'admin' : 'web_golfer'} />
      <FeedbackWidget />
      
      {/* Impersonation Banner - shows when admin is viewing as another player */}
      <ImpersonationBanner />
      
      {/* Impersonation Dialog */}
      <PlayerImpersonationDialog 
        open={impersonationDialogOpen} 
        onClose={() => setImpersonationDialogOpen(false)} 
      />
    </Box>
  );
}
