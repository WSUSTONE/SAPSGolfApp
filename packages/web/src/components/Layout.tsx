import { useState, useEffect } from 'react';
import { 
  Box, 
  CssBaseline, 
  Divider, 
  Drawer, 
  List, 
  ListItem, 
  ListItemButton, 
  ListItemIcon, 
  ListItemText, 
  Toolbar, 
  Typography,
  Tooltip,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import {
  Dashboard as DashboardIcon,
  People as PeopleIcon,
  EmojiEvents as EmojiEventsIcon,
  SportsGolf as SportsGolfIcon,
  Settings as SettingsIcon,
  Logout as LogoutIcon,
  Event as EventIcon,
  History as HistoryIcon,
  Description as DescriptionIcon,
  Gavel as GavelIcon,
  PersonSearch as PersonSearchIcon,
  MenuBook as MenuBookIcon,
  HowToReg as HowToRegIcon,
  PhoneIphone as PhoneIphoneIcon,
  HelpOutline as HelpOutlineIcon,
  AccessTime as AccessTimeIcon,
  TrendingUp as TrendingUpIcon,
  ListAlt as ListAltIcon,
} from '@mui/icons-material';
import { Link, useNavigate, Outlet, useLocation } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
import { useAuth } from '../contexts/AuthContext';
import { useLeague } from '../contexts/LeagueContext';
import { ChatWidget } from './ChatWidget';
import { FeedbackWidget } from './feedback/FeedbackWidget';
import { ImpersonationBanner } from './admin/ImpersonationBanner';
import { PlayerImpersonationDialog } from './admin/PlayerImpersonationDialog';
import MessageBanner from './MessageBanner';
import { useActiveBanner } from '../hooks/useActiveBanner';
import { LayoutProvider } from '../contexts/LayoutContext';

const drawerWidth = 240;

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [impersonationDialogOpen, setImpersonationDialogOpen] = useState(false);
  
  const theme = useTheme();
  const { player, signOut, isAdmin: hasAdminRole, adminModeEnabled, isImpersonating } = useAuth();
  const { pages, features, branding } = useLeague();
  const navigate = useNavigate();
  const location = useLocation();
  const { banner } = useActiveBanner();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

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
    ...(features.headToHeadMatchPlay ? [{ text: 'Weekly Tee Sheet', icon: <AccessTimeIcon />, path: '/weekly-tee-sheet' }] : []),
    ...(features.teams ? [{ text: 'Teams', icon: <PeopleIcon />, path: '/teams' }] : []),
    ...(features.headToHeadMatchPlay ? [{ text: 'Schedule', icon: <SportsGolfIcon />, path: '/schedule' }] : []),
    { text: 'Tournaments', icon: <EventIcon />, path: '/tournaments' },
    { text: 'Leaderboard', icon: <EmojiEventsIcon />, path: '/leaderboard' },
    ...(features.teams ? [{ text: 'Playoffs', icon: <EmojiEventsIcon />, path: '/playoffs' }] : []),
    { text: 'Index History', icon: <TrendingUpIcon />, path: '/index-history' },
    { text: 'Historical Stats', icon: <HistoryIcon />, path: '/historical-stats' },
    { text: 'Draft Guide', icon: <ListAltIcon />, path: '/draft-guide' },
    { text: 'Features', icon: <DescriptionIcon />, path: '/features' },
    { text: 'How-Tos', icon: <MenuBookIcon />, path: '/how-tos' },
    { text: 'Documents', icon: <DescriptionIcon />, path: '/flyers' },
    ...(pages.rulesAndBylaws ? [{ text: 'Rules & Bylaws', icon: <GavelIcon />, path: '/rulesandbylaws' }] : []),
    { text: 'Get Mobile App', icon: <PhoneIphoneIcon />, path: '/get-mobile-app' },
    { text: 'Support', icon: <HelpOutlineIcon />, path: '/support' },
  ];

  // Admin status is now handled by AuthContext

  // Admin menu is a single link now (no submenu)

  const isActive = (path: string) => location.pathname === path || location.pathname.startsWith(`${path}/`);

  const isDark = theme.palette.mode === 'dark';

  const getMenuItemStyles = (active: boolean) => ({
    minHeight: 44,
    borderRadius: 2,
    mx: 0.75,
    my: 0.3,
    px: 1.25,
    color: isDark
      ? (active ? '#e2e8f0' : '#94a3b8')
      : (active ? '#0f172a' : '#334155'),
    border: '1px solid',
    borderColor: active ? alpha('#2563eb', 0.35) : 'transparent',
    background: active
      ? isDark
        ? `linear-gradient(135deg, ${alpha('#1e3a5f', 0.9)} 0%, ${alpha('#1e40af', 0.5)} 100%)`
        : `linear-gradient(135deg, ${alpha('#dbeafe', 0.88)} 0%, ${alpha('#bfdbfe', 0.72)} 100%)`
      : 'transparent',
    boxShadow: active ? `0 8px 18px ${alpha('#2563eb', 0.18)}` : 'none',
    transition: 'all 180ms ease',
    '&:hover': {
      background: active
        ? isDark
          ? `linear-gradient(135deg, ${alpha('#1e3a5f', 1.0)} 0%, ${alpha('#1e40af', 0.6)} 100%)`
          : `linear-gradient(135deg, ${alpha('#dbeafe', 0.95)} 0%, ${alpha('#bfdbfe', 0.78)} 100%)`
        : isDark
          ? alpha('#334155', 0.6)
          : alpha('#e2e8f0', 0.48),
      borderColor: active ? alpha('#2563eb', 0.4) : alpha('#94a3b8', 0.24),
    },
  });

  const drawer = (
    <div>
      <Toolbar>
        <Typography variant="h6" noWrap component="div">
          {branding.appName}
        </Typography>
      </Toolbar>
      <Divider />
      <List sx={{ px: 0.75, py: 1 }}>
        {menuItems.map((item) => {
          const active = isActive(item.path);
          return (
            <Tooltip key={item.text} title={item.text} placement="right" arrow>
              <ListItem disablePadding component={Link} to={item.path}>
                <ListItemButton sx={getMenuItemStyles(active)}>
                  <ListItemIcon sx={{ minWidth: 34, color: 'inherit', justifyContent: 'center' }}>
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText 
                    primary={item.text} 
                    primaryTypographyProps={{
                      fontSize: '0.9rem',
                      fontWeight: active ? 700 : 500,
                      noWrap: true,
                    }}
                  />
                </ListItemButton>
              </ListItem>
            </Tooltip>
          );
        })}
        
        {hasAdminRole && adminModeEnabled && (
          <>
            <Divider sx={{ my: 0.9, mx: 0.5, opacity: 0.58 }} />
            <Tooltip title="Admin" placement="right" arrow>
              <ListItem disablePadding component={Link} to="/admin/courses">
                <ListItemButton sx={getMenuItemStyles(isActive('/admin/courses'))}>
                  <ListItemIcon sx={{ minWidth: 34, color: 'inherit', justifyContent: 'center' }}>
                    <SettingsIcon />
                  </ListItemIcon>
                  <ListItemText 
                    primary="Admin" 
                    primaryTypographyProps={{
                      fontSize: '0.9rem',
                      fontWeight: isActive('/admin/courses') ? 700 : 500,
                      noWrap: true,
                    }}
                  />
                </ListItemButton>
              </ListItem>
            </Tooltip>
            {pages.meetingMinutes && (
              <Tooltip title="Meeting Minutes" placement="right" arrow>
                <ListItem disablePadding component={Link} to="/admin/meeting-minutes">
                  <ListItemButton sx={getMenuItemStyles(isActive('/admin/meeting-minutes'))}>
                    <ListItemIcon sx={{ minWidth: 34, color: 'inherit', justifyContent: 'center' }}>
                      <DescriptionIcon />
                    </ListItemIcon>
                    <ListItemText 
                      primary="Meeting Minutes" 
                      primaryTypographyProps={{
                        fontSize: '0.9rem',
                        fontWeight: isActive('/admin/meeting-minutes') ? 700 : 500,
                        noWrap: true,
                      }}
                    />
                  </ListItemButton>
                </ListItem>
              </Tooltip>
            )}
            <Tooltip title="Impersonate" placement="right" arrow>
              <ListItem disablePadding>
                <ListItemButton 
                  onClick={() => setImpersonationDialogOpen(true)}
                  sx={getMenuItemStyles(false)}
                >
                  <ListItemIcon sx={{ minWidth: 34, color: 'inherit', justifyContent: 'center' }}>
                    <PersonSearchIcon />
                  </ListItemIcon>
                  <ListItemText 
                    primary="Impersonate" 
                    primaryTypographyProps={{
                      fontSize: '0.9rem',
                      fontWeight: 500,
                      noWrap: true,
                    }}
                  />
                </ListItemButton>
              </ListItem>
            </Tooltip>
          </>
        )}
      </List>
      <Divider sx={{ my: 0.9, mx: 1, opacity: 0.58 }} />
      <List sx={{ px: 0.75, py: 1 }}>
        <Tooltip title="Privacy Policy" placement="right" arrow>
          <ListItem disablePadding component={Link} to="/privacy">
            <ListItemButton sx={getMenuItemStyles(isActive('/privacy'))}>
              <ListItemIcon sx={{ minWidth: 34, color: 'inherit', justifyContent: 'center' }}>
                <SettingsIcon />
              </ListItemIcon>
              <ListItemText 
                primary="Privacy Policy" 
                primaryTypographyProps={{
                  fontSize: '0.9rem',
                  fontWeight: isActive('/privacy') ? 700 : 500,
                  noWrap: true,
                }}
              />
            </ListItemButton>
          </ListItem>
        </Tooltip>
        <Tooltip title="Sign Out" placement="right" arrow>
          <ListItem disablePadding>
            <ListItemButton 
              onClick={handleSignOut}
              sx={getMenuItemStyles(false)}
            >
              <ListItemIcon sx={{ minWidth: 34, color: 'inherit', justifyContent: 'center' }}>
                <LogoutIcon />
              </ListItemIcon>
              <ListItemText 
                primary="Sign Out" 
                primaryTypographyProps={{
                  fontSize: '0.9rem',
                  fontWeight: 500,
                  noWrap: true,
                }}
              />
            </ListItemButton>
          </ListItem>
        </Tooltip>
      </List>
    </div>
  );

  return (
    <LayoutProvider onMenuClick={handleDrawerToggle}>
      <Box sx={{ display: 'flex', pt: isImpersonating ? '48px' : 0 }}>
        <CssBaseline />
        {/* AppBar removed - navigation now handled by MainHero in each page */}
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
              keepMounted: true,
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
              '& .MuiDrawer-paper': {
                boxSizing: 'border-box',
                width: drawerWidth,
                overflowX: 'hidden',
                borderRightColor: isDark ? alpha('#475569', 0.3) : alpha('#1f2937', 0.1),
                background: isDark
                  ? `linear-gradient(180deg, ${alpha('#0f172a', 0.98)} 0%, ${alpha('#1e293b', 0.96)} 100%)`
                  : `linear-gradient(180deg, ${alpha('#f8fafc', 0.98)} 0%, ${alpha('#ffffff', 0.96)} 100%)`,
                boxShadow: `10px 0 28px -24px ${alpha('#0f172a', 0.4)}`,
              },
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
        }}>
          {/* Admin-managed banner */}
          {banner && (
            <MessageBanner
              message={banner.message}
              severity={banner.severity}
              storageKey={banner.storage_key || banner.id}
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
        
        {/* Impersonation Banner */}
        <ImpersonationBanner />
        
        {/* Impersonation Dialog */}
        <PlayerImpersonationDialog 
          open={impersonationDialogOpen} 
          onClose={() => setImpersonationDialogOpen(false)} 
        />
      </Box>
    </LayoutProvider>
  );
}
