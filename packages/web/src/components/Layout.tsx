import React, { useState, useEffect } from 'react';
import { 
  AppBar, 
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
} from '@mui/icons-material';
import WeatherBadge from './WeatherBadge';
import { Link, useNavigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext.tsx';
import { AdminService } from '@saps-golf/shared/services/adminService';
import { useSupabase } from '../contexts/SupabaseContext';

const drawerWidth = 240;

export default function Layout() {
  const [isAdmin, setIsAdmin] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  
  const { user, signOut, isLinked, player } = useAuth();
  const { themeMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const adminService = React.useMemo(() => new AdminService(supabase), [supabase]);
  
  useEffect(() => {
    return () => {
      console.log('[LAYOUT] Layout component unmounted');
    };
  }, []);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/login');
  };

  const menuItems = [
    { text: 'Dashboard', icon: <DashboardIcon />, path: '/' },
    { text: 'Matches', icon: <SportsGolfIcon />, path: '/matches' },
    { text: 'Teams', icon: <PeopleIcon />, path: '/teams' },
    { text: 'Schedule', icon: <SportsGolfIcon />, path: '/schedule' },
    { text: 'Tournaments', icon: <EventIcon />, path: '/tournaments' },
    { text: 'Leaderboard', icon: <EmojiEventsIcon />, path: '/leaderboard' },
    { text: 'Historical Stats', icon: <HistoryIcon />, path: '/historical-stats' },
    { text: 'Information', icon: <SettingsIcon />, path: '/settings' },
  ];

  React.useEffect(() => {
    const checkAdmin = async () => {
      if (!user || !isLinked || !player?.id) {
        setIsAdmin(false);
        return;
      }
      try {
        const isAdminResult = await adminService.isAdmin(player.id);
        setIsAdmin(isAdminResult);
      } catch (error) {
        console.error('Failed to check admin status:', error);
        setIsAdmin(false); // Default to non-admin on error
      }
    };

    checkAdmin();
  }, [user, player, isLinked, adminService]);

  // Admin menu is a single link now (no submenu)

  const drawer = (
    <div>
      <Toolbar>
        <Typography variant="h6" noWrap component="div">
          SAPS Golf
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
        
        {isAdmin && (
          <ListItem disablePadding component={Link} to="/admin">
            <ListItemButton>
              <ListItemIcon>
                <SettingsIcon />
              </ListItemIcon>
              <ListItemText primary="Admin" />
            </ListItemButton>
          </ListItem>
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
    <Box sx={{ display: 'flex' }}>
      <CssBaseline />
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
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
          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            SAPS Golf App
          </Typography>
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
        <Box sx={{ 
          width: '100%', 
          flexGrow: 1,
          p: 0,
          m: 0
        }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
