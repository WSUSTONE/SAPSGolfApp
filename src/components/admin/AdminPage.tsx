import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Snackbar,
  Alert,
  useTheme
} from '@mui/material';
import { Search as SearchIcon, Event as EventIcon } from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../utils/supabaseClient';
import { checkAdminStatus } from '../../utils/auth';
import { useAuth } from '../../contexts/AuthContext';

// Import admin components
import PlayerManagement from './PlayerManagement';
import TeamManagement from './TeamManagement';
import SeasonManagement from './SeasonManagement';
import CourseManagement from './CourseManagement';
import ScheduleManagement from './ScheduleManagement';
import TestDataTools from './TestDataTools';
import UpdateTools from './UpdateTools';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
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
}

const AdminPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const theme = useTheme();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Dialog states
  const [confirmDialog, setConfirmDialog] = useState(false);
  
  // Delete confirmation state
  const [deleteItemInfo, setDeleteItemInfo] = useState({
    type: '',
    id: '',
    name: ''
  });
  
  // Notification state
  const [notification, setNotification] = useState({
    show: false,
    message: '',
    severity: 'success' as 'success' | 'error' | 'info' | 'warning'
  });

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  useEffect(() => {
    const checkAdmin = async () => {
      const isAdminResult = user ? await checkAdminStatus(user) : false;
      setIsAdmin(isAdminResult);
      if (!isAdminResult) {
        console.log('Access denied: not an admin');
      }
    };
    checkAdmin();

    const fetchAdminData = async () => {
      setLoading(true);
      try {
        // Fetch players
        const { data: playersData, error: playersError } = await supabase
          .from('players')
          .select('*')
          .order('name');
        
        if (playersError) throw playersError;
        setPlayers(playersData || []);
        
        // Fetch seasons
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('*')
          .order('start_date', { ascending: false });
        
        if (seasonsError) throw seasonsError;
        setSeasons(seasonsData || []);
        
        // Fetch active season
        const activeSeason = seasonsData?.find(season => season.is_active);
        
        // Courses will be fetched below
        if (activeSeason) {
          // Fetch teams for active season
          const { data: teamsData, error: teamsError } = await supabase
            .from('teams')
            .select(`*, team_players(*, players(*))`)
            .eq('season_id', activeSeason.id);
          if (teamsError) throw teamsError;
          setTeams(teamsData || []);
        }
        // Fetch courses
        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('*')
          .order('name');
        if (coursesError) throw coursesError;
        setCourses(coursesData || []);
      } catch (error) {
        console.error('Error fetching admin data:', error);
        setNotification({
          show: true,
          message: 'Error loading data. Please try again.',
          severity: 'error'
        });
      } finally {
        setLoading(false);
      }
    };

    fetchAdminData();
  }, [user]);

  const handleDeleteConfirm = (type: string, id: string, name: string) => {
    setDeleteItemInfo({ type, id, name });
    setConfirmDialog(true);
  };

  const handleDelete = async () => {
    setLoading(true);
    try {
      const { type, id } = deleteItemInfo;
      let table = '';
      
      switch (type) {
        case 'player':
          table = 'players';
          break;
        case 'team':
          table = 'teams';
          break;
        case 'season':
          table = 'seasons';
          break;
        case 'course':
          table = 'courses';
          break;
        default:
          throw new Error('Invalid delete type');
      }
      
      const { error } = await supabase
        .from(table)
        .delete()
        .eq('id', id);
      if (error) throw error;
      
      setNotification({
        show: true,
        message: `${type.charAt(0).toUpperCase() + type.slice(1)} deleted successfully`,
        severity: 'success'
      });
      
      // Refresh data
      window.location.reload();
    } catch (error: any) {
      console.error(`Error deleting ${deleteItemInfo.type}:`, error);
      setNotification({
        show: true,
        message: error.message || `Failed to delete ${deleteItemInfo.type}`,
        severity: 'error'
      });
    } finally {
      setLoading(false);
      setConfirmDialog(false);
    }
  };

  const handleCloseNotification = () => {
    setNotification({ ...notification, show: false });
  };

  const refreshData = () => {
    window.location.reload();
  };

  if (loading && !players.length && !teams.length && !seasons.length) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  if (!isAdmin) {
    return (
      <Box textAlign="center" p={3}>
        <Typography component="span" variant="h5" gutterBottom>
          Access Denied
        </Typography>
        <Typography component="span" variant="body2">
          You do not have administrator privileges to access this page.
        </Typography>
        <Button 
          variant="contained" 
          onClick={() => navigate('/')}
          sx={{ mt: 2 }}
        >
          Return to Dashboard
        </Button>
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Admin Dashboard
      </Typography>

      {/* Admin-only tools */}
      {isAdmin && (
        <TestDataTools 
          setNotification={(notification) => setNotification({ ...notification, show: true })} 
        />
      )}

      <Paper 
        sx={{ 
          width: '100%', 
          mb: 2,
          bgcolor: theme.palette.mode === 'dark' ? 'background.paper' : 'background.default',
          boxShadow: theme.palette.mode === 'dark' ? 2 : 1,
        }}
      >
        <Tabs
          value={tabValue}
          onChange={handleTabChange}
          indicatorColor="primary"
          textColor="primary"
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Players" />
          <Tab label="Teams" />
          <Tab label="Seasons" />
          <Tab label="Schedule" />
          <Tab label="Courses" />
          <Tab label="Tournaments" />
          <Tab label="Update" />
        </Tabs>

        <Box sx={{ 
          p: 2, 
          borderBottom: 1, 
          borderColor: 'divider',
          bgcolor: theme.palette.mode === 'dark' ? 'background.paper' : 'background.default' 
        }}>
          <TextField
            fullWidth
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
            size="small"
          />
        </Box>

        <TabPanel value={tabValue} index={0}>
          <PlayerManagement 
            players={players.filter(player => 
              !searchQuery || 
              player.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
              player.email.toLowerCase().includes(searchQuery.toLowerCase())
            )}
            onPlayerUpdated={refreshData}
            onDeleteConfirm={handleDeleteConfirm}
            setNotification={(notification) => setNotification({ ...notification, show: true })}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <TeamManagement 
            teams={teams.filter(team => 
              !searchQuery || 
              team.name.toLowerCase().includes(searchQuery.toLowerCase())
            )}
            players={players}
            seasons={seasons}
            onTeamUpdated={refreshData}
            onDeleteConfirm={handleDeleteConfirm}
            setNotification={(notification) => setNotification({ ...notification, show: true })}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <SeasonManagement 
            seasons={seasons.filter(season => 
              !searchQuery || 
              season.name.toLowerCase().includes(searchQuery.toLowerCase())
            )}
            onSeasonUpdated={refreshData}
            onDeleteConfirm={handleDeleteConfirm}
            setNotification={(notification) => setNotification({ ...notification, show: true })}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={3}>
          <ScheduleManagement />
        </TabPanel>

        <TabPanel value={tabValue} index={4}>
          <CourseManagement 
            courses={courses.filter(course => 
              !searchQuery || 
              course.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
              (course.city && course.city.toLowerCase().includes(searchQuery.toLowerCase())) ||
              (course.state && course.state.toLowerCase().includes(searchQuery.toLowerCase()))
            )}
            onDeleteConfirm={handleDeleteConfirm}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={5}>
          <Box sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Tournament Management
            </Typography>
            <Typography paragraph>
              Manage golf tournaments including setup, player assignments, round creation, and scores.
            </Typography>
            <Button
              variant="contained"
              color="primary"
              startIcon={<EventIcon />}
              onClick={() => navigate('/admin/tournaments')}
              sx={{ mt: 2 }}
            >
              Manage Tournaments
            </Button>
          </Box>
        </TabPanel>

        <TabPanel value={tabValue} index={6}>
          <UpdateTools
            setNotification={(notification) => setNotification({ ...notification, show: true })}
          />
        </TabPanel>
      </Paper>
      
      {/* Confirm Delete Dialog */}
      <Dialog open={confirmDialog} onClose={() => setConfirmDialog(false)}>
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete {deleteItemInfo.name}?
            {deleteItemInfo.type === 'player' && ' This will set the player to inactive rather than deleting them.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialog(false)}>
            Cancel
          </Button>
          <Button onClick={handleDelete} color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notification */}
      <Snackbar 
        open={notification.show} 
        autoHideDuration={6000} 
        onClose={handleCloseNotification}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert 
          onClose={handleCloseNotification} 
          severity={notification.severity}
          variant="filled"
        >
          {notification.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default AdminPage;
