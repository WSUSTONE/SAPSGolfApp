import React, { ReactNode, useMemo, useState, useRef } from 'react';
import {
  Box,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
  Toolbar,
  Typography,
  CssBaseline,
  useMediaQuery,
  useTheme
} from '@mui/material';
import { alpha } from '@mui/material/styles';
// @ts-ignore - TypeScript false positive, used on line 331
import {
  Menu as MenuIcon,
  Close as CloseIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight as ChevronRightIcon,
} from '@mui/icons-material';
// @ts-ignore - TypeScript false positive, used on line 341
import { Link as RouterLink } from 'react-router-dom';
import { useAdmin } from '../../../contexts/AdminContext';
import { AdminLayoutProvider } from '../../../contexts/AdminLayoutContext';
import NotificationHandler from '../common/NotificationHandler';
import ConfirmDialog from '../common/ConfirmDialog';

// Constants
const DRAWER_EXPANDED_WIDTH = 268;
const DRAWER_COLLAPSED_WIDTH = 84;

const NAV_SECTIONS = [
  { key: 'league', label: 'League Setup' },
  { key: 'operations', label: 'Match Operations' },
  { key: 'people', label: 'People & Access' },
  { key: 'communication', label: 'Communication' },
  { key: 'other', label: 'Other' },
] as const;

const getSectionForSlug = (slug: string): (typeof NAV_SECTIONS)[number]['key'] => {
  if (['courses', 'seasons', 'tournaments', 'documents', 'drafts', 'historical-scores'].includes(slug)) {
    return 'league';
  }

  if (['teams', 'match-schedule', 'player-matches', 'score-entry', 'nine-side', 'weekly-results', 'pot-games', 'handicaps'].includes(slug)) {
    return 'operations';
  }

  if (['players', 'player-auth', 'active-users', 'board-members'].includes(slug)) {
    return 'people';
  }

  if (['notifications', 'feedback', 'banners'].includes(slug)) {
    return 'communication';
  }

  return 'other';
};

interface AdminTabConfig {
  label: string;
  icon: ReactNode;
  component: ReactNode;
  slug: string;
  showAppBarTitle?: boolean;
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
  const [desktopPinnedOpen, setDesktopPinnedOpen] = useState(false);
  const [desktopHoverOpen, setDesktopHoverOpen] = useState(false);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const collapseTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useAdmin();

  const activeTabIndex = Math.max(
    tabs.findIndex((tab) => tab.slug === activeSlug),
    0
  );
  const activeTab = tabs[activeTabIndex];
  // @ts-ignore - TypeScript false positive, used on line 333
  const showAppBarTitle = activeTab?.showAppBarTitle ?? true;
  const isDesktopExpanded = !isMobile && (desktopPinnedOpen || desktopHoverOpen);
  const drawerWidth = isDesktopExpanded ? DRAWER_EXPANDED_WIDTH : DRAWER_COLLAPSED_WIDTH;

  const tabsBySection = useMemo(() => {
    const grouped = new Map<string, AdminTabConfig[]>();
    tabs.forEach((tab) => {
      const section = getSectionForSlug(tab.slug);
      const existing = grouped.get(section) ?? [];
      grouped.set(section, [...existing, tab]);
    });
    return grouped;
  }, [tabs]);

  // Toggle mobile drawer
  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const toggleDesktopPinnedOpen = () => {
    setDesktopPinnedOpen((prev) => !prev);
  };

  const handleDesktopMouseEnter = () => {
    if (isMobile) return;
    
    // Clear any pending collapse
    if (collapseTimeoutRef.current) {
      clearTimeout(collapseTimeoutRef.current);
      collapseTimeoutRef.current = null;
    }
    
    // Only expand if not already expanded and no pending expand
    if (!desktopHoverOpen && !hoverTimeoutRef.current) {
      hoverTimeoutRef.current = setTimeout(() => {
        setDesktopHoverOpen(true);
        hoverTimeoutRef.current = null;
      }, 250); // 250ms delay
    }
  };

  const handleDesktopMouseLeave = () => {
    if (isMobile) return;
    
    // Clear any pending expand
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    
    // Only collapse if currently expanded and not pinned
    if (desktopHoverOpen && !desktopPinnedOpen && !collapseTimeoutRef.current) {
      collapseTimeoutRef.current = setTimeout(() => {
        setDesktopHoverOpen(false);
        collapseTimeoutRef.current = null;
      }, 400); // 400ms delay (hysteresis - longer than expand)
    }
  };

  // Cleanup timeouts on unmount
  React.useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      if (collapseTimeoutRef.current) clearTimeout(collapseTimeoutRef.current);
    };
  }, []);

  // Drawer content
  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 1.25, minHeight: '64px !important' }}>
        <Typography
          variant="subtitle1"
          noWrap
          sx={{
            flexGrow: 1,
            fontWeight: 700,
            opacity: isDesktopExpanded || isMobile ? 1 : 0,
            transition: 'opacity 180ms ease',
            px: isDesktopExpanded || isMobile ? 0.5 : 0,
          }}
        >
          Admin Panel
        </Typography>

        {!isMobile && (
          <Tooltip title={desktopPinnedOpen ? 'Collapse navigation' : 'Pin expanded navigation'} placement="right">
            <IconButton onClick={toggleDesktopPinnedOpen} size="small" sx={{ ml: 0.5 }}>
              {isDesktopExpanded ? <ChevronLeftIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}

        <IconButton onClick={handleDrawerToggle} sx={{ display: { sm: 'none' } }}>
          <CloseIcon />
        </IconButton>
      </Toolbar>

      <Divider />

      <Box sx={{ px: 0.75, py: 1, overflowY: 'auto', flex: 1 }}>
        {NAV_SECTIONS.map((section, sectionIndex) => {
          const sectionTabs = tabsBySection.get(section.key) ?? [];
          if (sectionTabs.length === 0) return null;

          return (
            <Box key={section.key} sx={{ mb: 0.75 }}>
              {(isDesktopExpanded || isMobile) && (
                <Typography
                  variant="overline"
                  sx={{
                    px: 1.5,
                    color: theme.palette.mode === 'dark'
                      ? alpha('#94a3b8', 0.82)
                      : alpha('#334155', 0.82),
                    letterSpacing: 1.2,
                    fontSize: '0.62rem',
                    fontWeight: 700,
                  }}
                >
                  {section.label}
                </Typography>
              )}

              <List disablePadding>
                {sectionTabs.map((tab) => {
                  const selected = tabs.findIndex((t) => t.slug === tab.slug) === activeTabIndex;

                  return (
                    <ListItem key={tab.label} disablePadding sx={{ mb: 0.3 }}>
                      <Tooltip
                        key={`tooltip-${tab.slug}-${isDesktopExpanded ? 'expanded' : 'collapsed'}`}
                        title={tab.label}
                        placement="right"
                        disableHoverListener={isDesktopExpanded || isMobile}
                        enterDelay={100}
                        leaveDelay={0}
                      >
                        <ListItemButton
                          onClick={() => {
                            onTabChange(tab.slug);
                            if (isMobile) setMobileOpen(false);
                          }}
                          selected={selected}
                          sx={{
                            minHeight: 44,
                            borderRadius: 2,
                            justifyContent: isDesktopExpanded || isMobile ? 'flex-start' : 'center',
                            px: isDesktopExpanded || isMobile ? 1.25 : 1,
                            color: theme.palette.mode === 'dark'
                              ? (selected ? '#e2e8f0' : '#94a3b8')
                              : (selected ? '#0f172a' : '#334155'),
                            border: '1px solid',
                            borderColor: selected ? alpha('#2563eb', 0.35) : 'transparent',
                            background: selected
                              ? theme.palette.mode === 'dark'
                                ? `linear-gradient(135deg, ${alpha('#1e3a5f', 0.9)} 0%, ${alpha('#1e40af', 0.5)} 100%)`
                                : `linear-gradient(135deg, ${alpha('#dbeafe', 0.88)} 0%, ${alpha('#bfdbfe', 0.72)} 100%)`
                              : 'transparent',
                            boxShadow: selected
                              ? `0 8px 18px ${alpha('#2563eb', 0.18)}`
                              : 'none',
                            transition: 'all 180ms ease',
                            '&:hover': {
                              background: selected
                                ? theme.palette.mode === 'dark'
                                  ? `linear-gradient(135deg, ${alpha('#1e3a5f', 1.0)} 0%, ${alpha('#1e40af', 0.6)} 100%)`
                                  : `linear-gradient(135deg, ${alpha('#dbeafe', 0.95)} 0%, ${alpha('#bfdbfe', 0.78)} 100%)`
                                : theme.palette.mode === 'dark'
                                  ? alpha('#334155', 0.6)
                                  : alpha('#e2e8f0', 0.48),
                              borderColor: selected ? alpha('#2563eb', 0.4) : alpha('#94a3b8', 0.24),
                            },
                          }}
                        >
                          <ListItemIcon
                            sx={{
                              minWidth: isDesktopExpanded || isMobile ? 34 : 0,
                              color: 'inherit',
                              justifyContent: 'center',
                            }}
                          >
                            {tab.icon}
                          </ListItemIcon>
                          <ListItemText
                            primary={tab.label}
                            primaryTypographyProps={{
                              fontSize: '0.9rem',
                              fontWeight: selected ? 700 : 500,
                              noWrap: true,
                            }}
                            sx={{
                              opacity: isDesktopExpanded || isMobile ? 1 : 0,
                              maxWidth: isDesktopExpanded || isMobile ? 180 : 0,
                              transition: 'opacity 160ms ease, max-width 180ms ease',
                            }}
                          />
                        </ListItemButton>
                      </Tooltip>
                    </ListItem>
                  );
                })}
              </List>

              {sectionIndex !== NAV_SECTIONS.length - 1 && (
                <Divider sx={{ my: 0.9, mx: isDesktopExpanded || isMobile ? 1 : 0.5, opacity: 0.58 }} />
              )}
            </Box>
          );
        })}
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-start' }}>
      <CssBaseline />
      
      {/* App Bar - Removed since AdminHero now handles navigation */}
      {/* <AppBar
        position="fixed"
        sx={{
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          ml: { sm: `${drawerWidth}px` },
          transition: theme.transitions.create(['width', 'margin-left'], {
            easing: theme.transitions.easing.easeOut,
            duration: 320, // Match drawer transition
          }),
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
          {showAppBarTitle && (
            <Typography variant="h6" noWrap component="div">
              {activeTab?.label || 'Admin'}
            </Typography>
          )}
          <Box sx={{ flexGrow: 1 }} />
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
      </AppBar> */}

      {/* Navigation Drawer */}
      <Box
        component="nav"
        sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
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
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: DRAWER_EXPANDED_WIDTH },
          }}
        >
          {drawer}
        </Drawer>
        
        {/* Desktop drawer */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              overflowX: 'hidden',
              borderRightColor: theme.palette.mode === 'dark' ? alpha('#475569', 0.3) : alpha('#1f2937', 0.1),
              background: theme.palette.mode === 'dark'
                ? `linear-gradient(180deg, ${alpha('#0f172a', 0.98)} 0%, ${alpha('#1e293b', 0.96)} 100%)`
                : `linear-gradient(180deg, ${alpha('#f8fafc', 0.98)} 0%, ${alpha('#ffffff', 0.96)} 100%)`,
              boxShadow: `10px 0 28px -24px ${alpha('#0f172a', 0.4)}`,
              transition: theme.transitions.create('width', {
                easing: theme.transitions.easing.easeOut,
                duration: 320, // Slightly longer for smoother feel
              }),
            },
          }}
          open
          onMouseEnter={handleDesktopMouseEnter}
          onMouseLeave={handleDesktopMouseLeave}
        >
          {drawer}
        </Drawer>
      </Box>

      {/* Main content */}
      <AdminLayoutProvider onMenuClick={handleDrawerToggle}>
        <Box
          component="main"
          sx={{
            // flexGrow: 1, // Remove to prevent vertical centering
            p: 3,
            pt: 0, // Remove top padding to let AdminHero control spacing
            width: '100%',
            mt: 0, // Removed margin since AppBar is gone
            maxWidth: '100%',
            overflow: 'auto',
            // Prevent layout shift when scrollbar appears/disappears
            scrollbarGutter: 'stable',
            '&::-webkit-scrollbar': {
              width: '8px',
            },
            '&::-webkit-scrollbar-track': {
              backgroundColor: 'transparent',
            },
            '&::-webkit-scrollbar-thumb': {
              backgroundColor: 'rgba(0, 0, 0, 0.2)',
              borderRadius: '4px',
            },
            '&::-webkit-scrollbar-thumb:hover': {
              backgroundColor: 'rgba(0, 0, 0, 0.3)',
            },
            transition: theme.transitions.create('margin-left', {
              easing: theme.transitions.easing.easeOut,
              duration: theme.transitions.duration.shorter,
            }),
          }}
        >
          <div key={activeSlug} style={{ width: '100%' }}>
            {tabs[activeTabIndex]?.component}
          </div>
        </Box>
      </AdminLayoutProvider>
      
      {/* Notification and Dialog components */}
      <NotificationHandler />
      <ConfirmDialog />
    </Box>
  );
};

export default AdminLayout;
