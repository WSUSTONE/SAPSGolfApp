import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  Button,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Chip,
  Alert
} from '@mui/material';
import {
  Search as SearchIcon,
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Cancel as CancelIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { checkAdminStatus } from '../utils/auth';
import { generateTestData, simulateMatchResults } from '../utils/generateTestData';
import CourseSelector from '../components/CourseSelector';
import { useAuth } from '../contexts/AuthContext';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`admin-tabpanel-${index}`}
      aria-labelledby={`admin-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

const Admin = () => {
  // Test data generator state
  const [generating, setGenerating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string; error?: any } | null>(null);

  const { user } = useAuth();
  const navigate = useNavigate();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [players, setPlayers] = useState<any[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  
  // Dialog states
  const [playerDialog, setPlayerDialog] = useState(false);
  const [teamDialog, setTeamDialog] = useState(false);
  const [seasonDialog, setSeasonDialog] = useState(false);
  const [matchDialog, setMatchDialog] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState(false);
  
  // Form states
  const [playerForm, setPlayerForm] = useState({
    id: '',
    name: '',
    email: '',
    phone: '',
    index: 0,
    dateOfBirth: '',
    yearsActive: 0,
    isActive: true
  });
  
  const [teamForm, setTeamForm] = useState({
    id: '',
    name: '',
    seasonId: '',
    members: [] as any[]
  });
  
  const [seasonForm, setSeasonForm] = useState({
    id: '',
    name: '',
    startDate: '',
    endDate: '',
    isActive: true
  });
  
  const [deleteItemInfo, setDeleteItemInfo] = useState({
    type: '',
    id: '',
    name: ''
  });
  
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
        // Optionally, you can redirect or show a message here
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
        if (activeSeason) {
          // Fetch teams for active season
          const { data: teamsData, error: teamsError } = await supabase
            .from('teams')
            .select(`*, team_members(*, players(*))`)
            .eq('season_id', activeSeason.id)
            .order('rank');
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
      } finally {
        setLoading(false);
      }
    };

    fetchAdminData();
  }, [user]);

  const filterData = (data: any[], type: string) => {
    if (!searchQuery) return data;
    
    switch (type) {
      case 'players':
        return data.filter(player => 
          player.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          player.email.toLowerCase().includes(searchQuery.toLowerCase())
        );
      case 'teams':
        return data.filter(team => 
          team.name.toLowerCase().includes(searchQuery.toLowerCase())
        );
      case 'seasons':
        return data.filter(season => 
          season.name.toLowerCase().includes(searchQuery.toLowerCase())
        );
      default:
        return data;
    }
  };

  const handleOpenPlayerDialog = (player?: any) => {
    if (player) {
      setPlayerForm({
        id: player.id,
        name: player.name,
        email: player.email,
        phone: player.phone || '',
        index: player.index || 0,
        dateOfBirth: player.date_of_birth || '',
        yearsActive: player.years_active || 0,
        isActive: player.is_active
      });
    } else {
      setPlayerForm({
        id: '',
        name: '',
        email: '',
        phone: '',
        index: 0,
        dateOfBirth: '',
        yearsActive: 0,
        isActive: true
      });
    }
    setPlayerDialog(true);
  };

  const handleOpenTeamDialog = (team?: any) => {
    if (team) {
      setTeamForm({
        id: team.id,
        name: team.name,
        seasonId: team.season_id,
        members: team.team_members || []
      });
    } else {
      const activeSeason = seasons.find(season => season.is_active);
      setTeamForm({
        id: '',
        name: '',
        seasonId: activeSeason?.id || '',
        members: []
      });
    }
    setTeamDialog(true);
  };

  const handleOpenSeasonDialog = (season?: any) => {
    if (season) {
      setSeasonForm({
        id: season.id,
        name: season.name,
        startDate: season.start_date,
        endDate: season.end_date,
        isActive: season.is_active
      });
    } else {
      setSeasonForm({
        id: '',
        name: '',
        startDate: '',
        endDate: '',
        isActive: false
      });
    }
    setSeasonDialog(true);
  };

  const handleDeleteConfirm = (type: string, id: string, name: string) => {
    setDeleteItemInfo({ type, id, name });
    setConfirmDialog(true);
  };

  const handleDelete = async () => {
    setLoading(true);
    try {
      const { type, id } = deleteItemInfo;
      let error;
      
      switch (type) {
        case 'player':
          // Instead of deleting, set to inactive
          ({ error } = await supabase
            .from('players')
            .update({ is_active: false })
            .eq('id', id));
          break;
        case 'team':
          ({ error } = await supabase
            .from('teams')
            .delete()
            .eq('id', id));
          break;
        case 'season':
          ({ error } = await supabase
            .from('seasons')
            .delete()
            .eq('id', id));
          break;
      }
      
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

  const handleSavePlayer = async () => {
    setLoading(true);
    try {
      const { id, ...playerData } = playerForm;
      let error;
      
      if (id) {
        // Update existing player
        ({ error } = await supabase
          .from('players')
          .update({
            name: playerForm.name,
            email: playerForm.email,
            phone: playerForm.phone,
            index: playerForm.index,
            date_of_birth: playerForm.dateOfBirth,
            years_active: playerForm.yearsActive,
            is_active: playerForm.isActive
          })
          .eq('id', id));
      } else {
        // Create new player
        ({ error } = await supabase
          .from('players')
          .insert({
            name: playerForm.name,
            email: playerForm.email,
            phone: playerForm.phone,
            index: playerForm.index,
            date_of_birth: playerForm.dateOfBirth,
            years_active: playerForm.yearsActive,
            is_active: playerForm.isActive
          }));
      }
      
      if (error) throw error;
      
      setNotification({
        show: true,
        message: `Player ${id ? 'updated' : 'created'} successfully`,
        severity: 'success'
      });
      
      setPlayerDialog(false);
      // Refresh data
      window.location.reload();
    } catch (error: any) {
      console.error('Error saving player:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to save player',
        severity: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSeason = async () => {
    setLoading(true);
    try {
      const { id, ...seasonData } = seasonForm;
      let error;
      
      // If setting this season as active, deactivate all other seasons
      if (seasonForm.isActive) {
        await supabase
          .from('seasons')
          .update({ is_active: false })
          .neq('id', id || 'temp-id'); // Use a temp ID if creating new season
      }
      
      if (id) {
        // Update existing season
        ({ error } = await supabase
          .from('seasons')
          .update({
            name: seasonForm.name,
            start_date: seasonForm.startDate,
            end_date: seasonForm.endDate,
            is_active: seasonForm.isActive
          })
          .eq('id', id));
      } else {
        // Create new season
        ({ error } = await supabase
          .from('seasons')
          .insert({
            name: seasonForm.name,
            start_date: seasonForm.startDate,
            end_date: seasonForm.endDate,
            is_active: seasonForm.isActive
          }));
      }
      
      if (error) throw error;
      
      setNotification({
        show: true,
        message: `Season ${id ? 'updated' : 'created'} successfully`,
        severity: 'success'
      });
      
      setSeasonDialog(false);
      // Refresh data
      window.location.reload();
    } catch (error: any) {
      console.error('Error saving season:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to save season',
        severity: 'error'
      });
    } finally {
      setLoading(false);
    }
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
        <>
          <CourseSelector />
          <Paper sx={{ p: 2, mb: 2, backgroundColor: '#f5f5f5' }}>
            <Typography variant="h6" gutterBottom>
              Test Data Generator
            </Typography>
            <Button
              variant="contained"
              color="primary"
              onClick={async () => {
                setGenerating(true);
                setTestResult(null);
                try {
                  const result = await generateTestData();
                  setTestResult({ success: true, message: 'Test data generated successfully!' });
                } catch (error: any) {
                  setTestResult({ success: false, message: 'Failed to generate test data', error });
                } finally {
                  setGenerating(false);
                }
              }}
              disabled={generating}
              sx={{ mt: 1 }}
            >
              {generating ? <CircularProgress size={20} /> : 'Generate Test Data'}
            </Button>
            {testResult && (
              <Alert severity={testResult.success ? 'success' : 'error'} sx={{ mt: 2 }}>
                {testResult.message}
              </Alert>
            )}
          </Paper>
        </>
      )}

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="admin tabs">
            <Tab label="Players" id="admin-tab-0" aria-controls="admin-tabpanel-0" />
            <Tab label="Teams" id="admin-tab-1" aria-controls="admin-tabpanel-1" />
            <Tab label="Seasons" id="admin-tab-2" aria-controls="admin-tabpanel-2" />
            <Tab label="Matches" id="admin-tab-3" aria-controls="admin-tabpanel-3" />
          </Tabs>
        </Box>

        <Box sx={{ p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <TextField
            variant="outlined"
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
            sx={{ width: '300px' }}
          />
          
          {tabValue === 0 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => handleOpenPlayerDialog()}
            >
              Add Player
            </Button>
          )}
          
          {tabValue === 1 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => handleOpenTeamDialog()}
              disabled={!seasons.some(season => season.is_active)}
            >
              Add Team
            </Button>
          )}
          
          {tabValue === 2 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => handleOpenSeasonDialog()}
            >
              Add Season
            </Button>
          )}
          
          {tabValue === 3 && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => setMatchDialog(true)}
            >
              Schedule Match
            </Button>
          )}
        </Box>

        <TabPanel value={tabValue} index={0}>
          <List>
            {filterData(players, 'players').map((player) => (
              <React.Fragment key={player.id}>
                <ListItem>
                  <Box sx={{ flexGrow: 1 }}>
                    <Typography variant="body1">{player.name}</Typography>
                    <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                      Email: {player.email} | Index: {player.index} | Years Active: {player.years_active}
                    </Typography>
                    <Box sx={{ mt: 1 }}>
                      <Chip
                        label={player.is_active ? 'Active' : 'Inactive'}
                        color={player.is_active ? 'success' : 'default'}
                        size="small"
                      />
                    </Box>
                  </Box>
                  <ListItemSecondaryAction>
                    <IconButton edge="end" onClick={() => handleOpenPlayerDialog(player)}>
                      <EditIcon />
                    </IconButton>
                    <IconButton edge="end" onClick={() => handleDeleteConfirm('player', player.id, player.name)}>
                      <DeleteIcon />
                    </IconButton>
                  </ListItemSecondaryAction>
                </ListItem>
                <Divider />
              </React.Fragment>
            ))}
          </List>
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          {seasons.some(season => season.is_active) ? (
            <List>
              {filterData(teams, 'teams').map((team) => (
                <React.Fragment key={team.id}>
                  <ListItem>
                    <ListItemText
                      primary={team.name}
                      secondary={
                        <>
                          <Typography component="span" variant="body2">
                            Rank: {team.rank} | Members: {team.team_members?.length || 0}
                          </Typography>
                          <Box sx={{ mt: 1 }}>
                            {team.team_members?.map((member: any) => (
                              <Chip 
                                key={member.id}
                                label={`${member.players.name} (${member.rank})`}
                                size="small" 
                                sx={{ mr: 0.5, mb: 0.5 }} 
                              />
                            ))}
                          </Box>
                        </>
                      }
                    />
                    <ListItemSecondaryAction>
                      <IconButton edge="end" onClick={() => handleOpenTeamDialog(team)}>
                        <EditIcon />
                      </IconButton>
                      <IconButton edge="end" onClick={() => handleDeleteConfirm('team', team.id, team.name)}>
                        <DeleteIcon />
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItem>
                  <Divider />
                </React.Fragment>
              ))}
            </List>
          ) : (
            <Box textAlign="center" p={3}>
              <Typography component="span" variant="body2">
                No active season. Please create or activate a season first.
              </Typography>
            </Box>
          )}
        </TabPanel>

        <TabPanel value={tabValue} index={2}>
          <List>
            {filterData(seasons, 'seasons').map((season) => (
              <React.Fragment key={season.id}>
                <ListItem>
                  <ListItemText
                    primary={season.name}
                    secondary={
                      <>
                        <Typography component="span" variant="body2">
                          {new Date(season.start_date).toLocaleDateString()} to {new Date(season.end_date).toLocaleDateString()}
                        </Typography>
                        <br />
                        <Chip 
                          label={season.is_active ? 'Active' : 'Inactive'} 
                          color={season.is_active ? 'success' : 'default'} 
                          size="small" 
                          sx={{ mt: 1 }} 
                        />
                      </>
                    }
                  />
                  <ListItemSecondaryAction>
                    <IconButton edge="end" onClick={() => handleOpenSeasonDialog(season)}>
                      <EditIcon />
                    </IconButton>
                    <IconButton edge="end" onClick={() => handleDeleteConfirm('season', season.id, season.name)}>
                      <DeleteIcon />
                    </IconButton>
                  </ListItemSecondaryAction>
                </ListItem>
                <Divider />
              </React.Fragment>
            ))}
          </List>
        </TabPanel>

        <TabPanel value={tabValue} index={3}>
          <Box textAlign="center" p={3}>
            <Typography component="span" variant="body2">
              Match scheduling functionality is under development.
            </Typography>
          </Box>
        </TabPanel>
      </Paper>
      
      {/* Player Dialog */}
      <Dialog open={playerDialog} onClose={() => setPlayerDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{playerForm.id ? 'Edit Player' : 'Add Player'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Name"
                value={playerForm.name}
                onChange={(e) => setPlayerForm({ ...playerForm, name: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Email"
                value={playerForm.email}
                onChange={(e) => setPlayerForm({ ...playerForm, email: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Phone"
                value={playerForm.phone}
                onChange={(e) => setPlayerForm({ ...playerForm, phone: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Index"
                type="number"
                value={playerForm.index}
                onChange={(e) => setPlayerForm({ ...playerForm, index: parseFloat(e.target.value) })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Date of Birth"
                type="date"
                value={playerForm.dateOfBirth}
                onChange={(e) => setPlayerForm({ ...playerForm, dateOfBirth: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Years Active"
                type="number"
                value={playerForm.yearsActive}
                onChange={(e) => setPlayerForm({ ...playerForm, yearsActive: parseInt(e.target.value) })}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={playerForm.isActive}
                  label="Status"
                  onChange={(e) => setPlayerForm({ ...playerForm, isActive: e.target.value === 'true' })}
                >
                  <MenuItem value="true">Active</MenuItem>
                  <MenuItem value="false">Inactive</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPlayerDialog(false)} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button onClick={handleSavePlayer} color="primary" startIcon={<SaveIcon />}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Season Dialog */}
      <Dialog open={seasonDialog} onClose={() => setSeasonDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{seasonForm.id ? 'Edit Season' : 'Add Season'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Season Name"
                value={seasonForm.name}
                onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Start Date"
                type="date"
                value={seasonForm.startDate}
                onChange={(e) => setSeasonForm({ ...seasonForm, startDate: e.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="End Date"
                type="date"
                value={seasonForm.endDate}
                onChange={(e) => setSeasonForm({ ...seasonForm, endDate: e.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={seasonForm.isActive}
                  label="Status"
                  onChange={(e) => setSeasonForm({ ...seasonForm, isActive: e.target.value === 'true' })}
                >
                  <MenuItem value="true">Active</MenuItem>
                  <MenuItem value="false">Inactive</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSeasonDialog(false)} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button onClick={handleSaveSeason} color="primary" startIcon={<SaveIcon />}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
      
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
    </Box>
  );
};

export default Admin;
