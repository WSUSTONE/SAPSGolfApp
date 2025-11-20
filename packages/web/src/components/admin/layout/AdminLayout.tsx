import React, { ReactNode, useState } from 'react';
import {
  Box,
  Divider,
  Drawer,
  IconButton,
  Button,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Typography,
  AppBar,
  CssBaseline,
  useMediaQuery,
  useTheme
} from '@mui/material';
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  Home as HomeIcon
} from '@mui/icons-material';
import { Link as RouterLink } from 'react-router-dom';
import { useAdmin } from '../../../contexts/AdminContext';
import NotificationHandler from '../common/NotificationHandler';
import ConfirmDialog from '../common/ConfirmDialog';

// Constants
const DRAWER_WIDTH = 240;

interface AdminTabConfig {
  label: string;
  icon: ReactNode;
  component: ReactNode;
  slug: string;
}

interface AdminLayoutProps {
  tabs: AdminTabConfig[];
  activeSlug: string;
  onTabChange: (slug: string) => void;
}

const AdminLayout: React.FC<AdminLayoutProps> = ({ tabs, activeSlug, onTabChange }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const [mobileOpen, setMobileOpen] = useState(false);
  const { loading } = useAdmin();

  const activeTabIndex = Math.max(
    tabs.findIndex((tab) => tab.slug === activeSlug),
    0
  );

  // Toggle mobile drawer
  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  // Drawer content
  const drawer = (
    <div>
      <Toolbar>
        <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
          Admin Panel
        </Typography>
        <IconButton onClick={handleDrawerToggle} sx={{ display: { sm: 'none' } }}>
          <CloseIcon />
        </IconButton>
      </Toolbar>
      <Divider />
      <List>
        {tabs.map((tab, index) => (
          <ListItem
            button
            key={tab.label}
            onClick={() => {
              onTabChange(tab.slug);
              if (isMobile) setMobileOpen(false);
            }}
            selected={activeTabIndex === index}
          >
            <ListItemIcon>
              {tab.icon}
            </ListItemIcon>
            <ListItemText primary={tab.label} />
          </ListItem>
        ))}
      </List>
    </div>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <CssBaseline />
      
      {/* App Bar */}
      <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { sm: `${DRAWER_WIDTH}px` },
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
            {tabs[activeTabIndex]?.label || 'Admin'}
          </Typography>
          {/* Spacer to push actions to the right */}
          <Box sx={{ flexGrow: 1 }} />
          {/* Back to main dashboard */}
          <Button
            color="inherit"
            component={RouterLink}
            to="/"
            startIcon={<HomeIcon />}
            aria-label="Back to Dashboard"
            sx={{ textTransform: 'none' }}
          >
            Back to Dashboard
          </Button>
          {loading && (
            <Typography variant="body2" sx={{ ml: 2 }}>
              Loading...
            </Typography>
          )}
        </Toolbar>
      </AppBar>

      {/* Navigation Drawer */}
      <Box
        component="nav"
        sx={{ width: { sm: DRAWER_WIDTH }, flexShrink: { sm: 0 } }}
      >
        {/* Mobile drawer */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true, // Better open performance on mobile
          }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH },
          }}
        >
          {drawer}
        </Drawer>
        
        {/* Desktop drawer */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_WIDTH },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      {/* Main content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 2,
          width: '100%',
          mt: ['56px', '64px'],
          maxWidth: '100%',
          overflow: 'hidden'
        }}
      >
        {tabs[activeTabIndex]?.component}
      </Box>
      
      {/* Notification and Dialog components */}
      <NotificationHandler />
      <ConfirmDialog />
    </Box>
  );
};

export default AdminLayout;
