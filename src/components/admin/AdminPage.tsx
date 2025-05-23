import React, { useState, useEffect, useCallback, ReactNode } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../utils/enhancedSupabaseClient';
import { 
  Box, 
  Container, 
  CircularProgress,
  useTheme,
  Dialog, 
  DialogTitle, 
  DialogContent, 
  DialogActions,
  Button,
  DialogContentText,
  Snackbar,
  Alert,
  Tabs,
  Tab,
  Typography
} from '@mui/material';

// Import admin components
import PlayerManagement from './PlayerManagement';
import TeamManagement from './TeamManagement';
import SeasonManagement from './SeasonManagement';
import CourseManagement from './CourseManagement';
import ScheduleManagement from './ScheduleManagement';
import TestDataTools from './TestDataTools';
import UpdateTools from './UpdateTools';
import CleanupTools from './CleanupTools';
import AdminToolbar from './AdminToolbar';

// Import tournament components
import { default as TournamentsAdmin } from '../../pages/admin/Tournaments';
import { useNotification } from '../../hooks/useNotification';

// Types for notification
interface NotificationState {
  open: boolean;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

// Types
export interface Player {
  id: string;
  name: string;
  email?: string;
  handicap?: number;
  created_at?: string;
  updated_at?: string;
}

export interface Team {
  id: string;
  name: string;
  created_at?: string;
  updated_at?: string;
}

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Course {
  id: string;
  name: string;
  location?: string;
  holes?: any[];
  tee_settings?: any[];
  created_at?: string;
  updated_at?: string;
}

export interface Tournament {
  id: string;
  name: string;
  description?: string;
  season_id?: string;
  start_date: string;
  end_date: string;
  status?: string;
  scoring_type: string;
  team_size?: number;
  course_id?: string;
  created_at?: string;
  updated_at?: string;
}

type EntityType = 'players' | 'teams' | 'seasons' | 'courses' | 'tournaments';

interface ConfirmDialogState {
  open: boolean;
  title: string;
  content: string;
  type: EntityType;
  id: string;
}

interface DeleteItemInfo {
  type: keyof AdminPageState['data'];
  id: string;
  name: string;
}

interface TabItem {
  label: string;
  value: number;
  component: ReactNode;
}

interface TabPanelProps {
  children?: ReactNode;
  index: number;
  value: number;
  [key: string]: any;
}

interface AdminPageState {
  data: {
    players: Player[];
    teams: Team[];
    seasons: Season[];
    courses: Course[];
    tournaments: Tournament[];
  };
  loading: boolean;
  searchQuery: string;
  tabValue: number;
  confirmDialog: ConfirmDialogState;
  deleteItemInfo: DeleteItemInfo | null;
  isAdmin: boolean;
}

const TabPanel: React.FC<TabPanelProps> = ({ children, value, index, ...other }) => {
  const theme = useTheme();

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`admin-tabpanel-${index}`}
      aria-labelledby={`admin-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ 
          p: 3,
          bgcolor: theme.palette.mode === 'dark' ? 'background.paper' : 'background.default',
          borderRadius: 1
        }}>
          {children}
        </Box>
      )}
    </div>
  );
};

const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const theme = useTheme();
  const { notification, showNotification, clearNotification } = useNotification();
  
  // Fetch data on component mount and when user changes
  useEffect(() => {
    const checkAdminAndFetchData = async () => {
      try {
        // Check if user is admin
        const { data: { user: currentUser } } = await supabase.auth.getUser();
        if (!currentUser) {
          console.log('No user found, redirecting to login');
          navigate('/login');
          return;
        }
        
        // Check if user has admin role in their app_metadata
        console.log('Admin check - User metadata:', currentUser.app_metadata);
        
        if (!currentUser.app_metadata?.role || currentUser.app_metadata.role !== 'admin') {
          console.log('User is not an admin, redirecting to home');
          navigate('/');
          return;
        }
        
        // If we're here, the user is an admin
        console.log('User is admin, proceeding to admin dashboard');
        
        setIsAdmin(true);
        await fetchAdminData();
      } catch (error) {
        console.error('Error checking admin status:', error);
        showNotification('Failed to verify admin access', 'error');
        navigate('/');
      }
    };
    
    checkAdminAndFetchData();
  }, [navigate, showNotification]);
  
  // State for search and filtering
  const [searchQuery, setSearchQuery] = useState('');
  
  // State for confirm dialog
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    content: '',
    type: 'players',
    id: ''
  });
  
  // State for tab management
  const [tabValue, setTabValue] = useState(0);
  
  // State for data
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Handle tab change
  const handleTabChange = useCallback((_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  }, []);
  
  // Handle search input change
  const handleSearchChange = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
  }, []);
  
  // Handle notification close
  const handleCloseNotification = useCallback(() => {
    clearNotification();
  }, [clearNotification]);
  
  // Fetch admin data
  const fetchAdminData = useCallback(async () => {
    try {
      setLoading(true);
      
      // Fetch all data in parallel
      const [
        { data: playersData, error: playersError },
        { data: teamsData, error: teamsError },
        { data: seasonsData, error: seasonsError },
        { data: coursesData, error: coursesError },
        { data: tournamentsData, error: tournamentsError },
        { data: teamPlayersData, error: teamPlayersError }
      ] = await Promise.all([
        supabase.from('players').select('*'),
        supabase.from('teams').select('*'),
        supabase.from('seasons').select('*').order('start_date', { ascending: false }),
        supabase.from('courses').select('*'),
        supabase.from('tournaments').select('*'),
        supabase.from('team_players').select('*, players(*)')
      ]);

      // Handle errors
      if (playersError) throw new Error(playersError.message);
      if (teamsError) throw new Error(teamsError.message);
      if (seasonsError) throw new Error(seasonsError.message);
      if (coursesError) throw new Error(coursesError.message);
      if (tournamentsError) throw new Error(tournamentsError.message);
      if (teamPlayersError) throw new Error(teamPlayersError.message);

      // Process teams to include their players
      const teamsWithPlayers = (teamsData || []).map(team => {
        // Find all team_players for this team
        const teamPlayers = (teamPlayersData || []).filter(tp => tp.team_id === team.id);
        return {
          ...team,
          team_players: teamPlayers
        };
      });

      // Update state with fetched data
      setPlayers(playersData || []);
      setTeams(teamsWithPlayers);
      setSeasons(seasonsData || []);
      setCourses(coursesData || []);
      setTournaments(tournamentsData || []);
      
    } catch (error) {
      console.error('Error fetching admin data:', error);
      showNotification(`Failed to fetch data: ${error instanceof Error ? error.message : 'Unknown error'}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotification]);

  // Handle delete confirmation
  const handleDeleteConfirm = useCallback((type: string, id: string, name: string) => {
    setConfirmDialog({
      open: true,
      title: `Delete ${type}`,
      content: `Are you sure you want to delete ${name}?`,
      type: type as EntityType, // Cast to EntityType since we know the valid values
      id
    });
  }, []);
  
  // Handle refresh
  const handleRefresh = useCallback(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const handleConfirmDelete = useCallback(async () => {
    if (!confirmDialog.id || !confirmDialog.type) return;

    try {
      setLoading(true);
      const tableName = confirmDialog.type.endsWith('s') 
        ? confirmDialog.type 
        : `${confirmDialog.type}s`;
      
      const { error } = await supabase
        .from(tableName as string)
        .delete()
        .eq('id', confirmDialog.id);
      
      if (error) throw error;
      
      showNotification(`${confirmDialog.type} deleted successfully`, 'success');
      await fetchAdminData();
    } catch (error) {
      console.error(`Error deleting ${confirmDialog.type}:`, error);
      showNotification(
        `Failed to delete ${confirmDialog.type}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'error'
      );
    } finally {
      setLoading(false);
      setConfirmDialog(prev => ({ ...prev, open: false }));
    }
  }, [confirmDialog.id, confirmDialog.type, fetchAdminData, showNotification]);

  const tabs: TabItem[] = [
    { 
      label: 'Players', 
      value: 0, 
      component: (
        <PlayerManagement 
          players={players} 
          onPlayerUpdated={fetchAdminData}
          onDeleteConfirm={handleDeleteConfirm}
          setNotification={({ message, severity }) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Teams', 
      value: 1, 
      component: (
        <TeamManagement 
          teams={teams} 
          players={players}
          seasons={seasons}
          onTeamUpdated={fetchAdminData}
          onDeleteConfirm={handleDeleteConfirm}
          setNotification={({ message, severity }) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Seasons', 
      value: 2, 
      component: (
        <SeasonManagement 
          seasons={seasons} 
          onSeasonUpdated={fetchAdminData}
          onDeleteConfirm={handleDeleteConfirm}
          setNotification={({ message, severity }) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Courses', 
      value: 3, 
      component: (
        <CourseManagement 
          courses={courses} 
          onDeleteConfirm={handleDeleteConfirm}
        />
      ) 
    },
    { 
      label: 'Schedules', 
      value: 4, 
      component: (
        <ScheduleManagement 
          seasons={seasons}
          onScheduleUpdated={fetchAdminData}
          onNotification={(message, severity) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Tournaments', 
      value: 5, 
      component: (
        <TournamentsAdmin 
          tournaments={tournaments}
          seasons={seasons}
          courses={courses}
          onTournamentUpdated={fetchAdminData}
          onDeleteConfirm={handleDeleteConfirm}
          setNotification={({ message, severity }) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Test Data', 
      value: 6, 
      component: (
        <TestDataTools 
          setNotification={({ message, severity }) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Update Tools', 
      value: 7, 
      component: (
        <UpdateTools 
          setNotification={({ message, severity }) => showNotification(message, severity)}
        />
      ) 
    },
    { 
      label: 'Cleanup Tools', 
      value: 8, 
      component: (
        <CleanupTools />
      ) 
    },
  ];

  const a11yProps = (index: number) => ({
    id: `admin-tab-${index}`,
    'aria-controls': `admin-tabpanel-${index}`,
  });

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <AdminToolbar 
        title="Admin Dashboard"
        onRefresh={fetchAdminData}
      />
      <Box sx={{ width: '100%' }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs 
            value={tabValue} 
            onChange={handleTabChange}
            aria-label="admin tabs"
            variant="scrollable"
            scrollButtons="auto"
          >
            {tabs.map((tab) => (
              <Tab
                key={tab.value}
                label={tab.label}
                {...a11yProps(tab.value)}
                sx={{
                  color: tabValue === tab.value ? 'primary.main' : 'text.secondary',
                  borderBottom: tabValue === tab.value ? '2px solid' : 'none',
                  borderColor: 'primary.main',
                  borderRadius: 0,
                  px: 3,
                  py: 1.5,
                  mr: 1,
                  fontWeight: 'medium',
                  '&:hover': {
                    bgcolor: 'action.hover',
                  },
                }}
              />
            ))}
          </Tabs>
        </Box>
        {tabs.map((tab) => (
          <TabPanel key={tab.value} value={tabValue} index={tab.value}>
            {tab.component}
          </TabPanel>
        ))}
      </Box>

      {/* Confirm Delete Dialog */}
      <Dialog
        open={confirmDialog.open}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
        aria-labelledby="confirm-dialog-title"
      >
        <DialogTitle id="confirm-dialog-title">{confirmDialog.title}</DialogTitle>
        <DialogContent>
          <DialogContentText>{confirmDialog.content}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}>
            Cancel
          </Button>
          <Button
            onClick={handleConfirmDelete}
            color="error"
            variant="contained"
            disabled={loading}
          >
            {loading ? <CircularProgress size={24} /> : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notification Snackbar */}
      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={handleCloseNotification}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={handleCloseNotification}
          severity={notification.type}
          sx={{ width: '100%' }}
        >
          {notification.message}
        </Alert>
      </Snackbar>
      
      {/* Loading Overlay */}
      {loading && (
        <Box
          sx={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 9999
          }}
        >
          <CircularProgress color="primary" />
        </Box>
      )}
    </Container>
  );
};

export default AdminPage;

