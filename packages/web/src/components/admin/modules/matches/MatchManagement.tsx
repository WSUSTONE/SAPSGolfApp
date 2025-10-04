import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
  Tabs,
  Tab,
  Divider,
  Card,
  CardContent,
  CardHeader,
  FormControlLabel,
  Switch,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Schedule as ScheduleIcon,
  Sports as SportsIcon,
  Event as EventIcon,
  Search as SearchIcon,
  Refresh as RefreshIcon,
  AccessTime as TimeIcon,
  LocationOn as LocationIcon,
} from '@mui/icons-material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { TeamMatch, Team, Course, Season, NinePlayed, MatchStatus } from '@saps-golf/shared';

interface MatchFormData {
  id?: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course_id: string;
  match_date: Date | null;
  tee_time?: string;
  nine_played: NinePlayed;
  status: MatchStatus;
  is_playoff: boolean;
  playoff_round?: string;
  notes?: string;
}

const MatchManagement: React.FC = () => {
  const { seasons, teams, courses, showNotification, showConfirmDialog } = useAdmin();
  const serviceFactory = useServiceFactory();
  
  // State management
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState<TeamMatch[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  
  // Dialog states
  const [matchDialog, setMatchDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentMatch, setCurrentMatch] = useState<MatchFormData>({
    season_id: '',
    home_team_id: '',
    away_team_id: '',
    course_id: '',
    match_date: null,
    nine_played: NinePlayed.Front,
    status: MatchStatus.Scheduled,
    is_playoff: false
  });
  
  // Search and filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [playoffFilter, setPlayoffFilter] = useState<string>('all');

  // Load data on component mount and season change
  useEffect(() => {
    if (selectedSeason) {
      loadMatches();
    }
  }, [selectedSeason]);

  useEffect(() => {
    // Set default season to active season
    const activeSeason = seasons.find(s => s.is_active);
    if (activeSeason && !selectedSeason) {
      setSelectedSeason(activeSeason.id);
    }
  }, [seasons, selectedSeason]);

  const loadMatches = async () => {
    if (!selectedSeason) return;
    
    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getMatchesBySeason(selectedSeason);
      if (result.success && result.data) {
        setMatches(result.data);
      } else {
        showNotification('Error loading matches', 'error');
      }
    } catch (error) {
      console.error('Error loading matches:', error);
      showNotification('Error loading matches', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMatch = () => {
    setCurrentMatch({
      season_id: selectedSeason,
      home_team_id: '',
      away_team_id: '',
      course_id: '',
      match_date: null,
      nine_played: NinePlayed.Front,
      status: MatchStatus.Scheduled,
      is_playoff: false
    });
    setEditMode(false);
    setMatchDialog(true);
  };

  const handleEditMatch = (match: TeamMatch) => {
    setCurrentMatch({
      id: match.id,
      season_id: match.season_id,
      home_team_id: match.home_team_id,
      away_team_id: match.away_team_id,
      course_id: match.course_id || '',
      match_date: match.match_date ? new Date(match.match_date) : null,
      tee_time: match.tee_time || '',
      nine_played: match.nine_played,
      status: match.status as any,
      is_playoff: match.is_playoff || false,
      playoff_round: match.playoff_round || '',
      notes: match.notes || ''
    });
    setEditMode(true);
    setMatchDialog(true);
  };

  const handleSaveMatch = async () => {
    try {
      const matchesService = serviceFactory.getMatchesService();
      
      if (editMode && currentMatch.id) {
        // Update existing match
        const result = await matchesService.updateMatch(currentMatch.id, {
          home_team_id: currentMatch.home_team_id,
          away_team_id: currentMatch.away_team_id,
          course_id: currentMatch.course_id || undefined,
          match_date: currentMatch.match_date?.toISOString(),
          tee_time: currentMatch.tee_time || undefined,
          nine_played: currentMatch.nine_played,
          status: currentMatch.status,
          is_playoff: currentMatch.is_playoff,
          playoff_round: currentMatch.playoff_round || undefined,
          notes: currentMatch.notes || undefined
        });

        if (result.success) {
          showNotification('Match updated successfully', 'success');
        } else {
          throw new Error(result.error || 'Failed to update match');
        }
      } else {
        // Create new match
        const result = await matchesService.createMatch({
          season_id: currentMatch.season_id,
          home_team_id: currentMatch.home_team_id,
          away_team_id: currentMatch.away_team_id,
          course_id: currentMatch.course_id || undefined,
          match_date: currentMatch.match_date?.toISOString(),
          tee_time: currentMatch.tee_time || undefined,
          nine_played: currentMatch.nine_played,
          status: currentMatch.status,
          is_playoff: currentMatch.is_playoff,
          playoff_round: currentMatch.playoff_round || undefined,
          notes: currentMatch.notes || undefined
        });

        if (result.success) {
          showNotification('Match created successfully', 'success');
        } else {
          throw new Error(result.error || 'Failed to create match');
        }
      }

      setMatchDialog(false);
      await loadMatches();
    } catch (error) {
      console.error('Error saving match:', error);
      showNotification('Error saving match', 'error');
    }
  };

  const handleDeleteMatch = async (match: TeamMatch) => {
    showConfirmDialog(
      'Delete Match',
      `Are you sure you want to delete the match between ${match.home_team_name} and ${match.away_team_name}?`,
      async () => {
        try {
          const matchesService = serviceFactory.getMatchesService();
          const result = await matchesService.deleteMatch(match.id);

          if (result.success) {
            showNotification('Match deleted successfully', 'success');
            await loadMatches();
          } else {
            throw new Error(result.error || 'Failed to delete match');
          }
        } catch (error) {
          console.error('Error deleting match:', error);
          showNotification('Error deleting match', 'error');
        }
      }
    );
  };

  // Filter matches based on search and filters
  const filteredMatches = matches.filter(match => {
    const matchesSearch = !searchTerm || 
      match.home_team_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      match.away_team_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      match.course_name?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || match.status === statusFilter;
    const matchesPlayoff = playoffFilter === 'all' || 
      (playoffFilter === 'playoff' && match.is_playoff) ||
      (playoffFilter === 'regular' && !match.is_playoff);
    
    return matchesSearch && matchesStatus && matchesPlayoff;
  });

  // Get teams for the selected season
  const seasonTeams = teams.filter(team => team.season_id === selectedSeason);

  // Get available teams for match creation (exclude already selected team)
  const getAvailableTeams = (excludeTeamId?: string) => {
    return seasonTeams.filter(team => team.id !== excludeTeamId);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'scheduled': return 'primary';
      case 'in_progress': return 'warning';
      case 'completed': return 'success';
      case 'cancelled': return 'error';
      default: return 'default';
    }
  };

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box>
        <Typography variant="h5" gutterBottom>
          Match Management
        </Typography>
        
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
          Manage regular season matches, create custom playoff matches, and adjust tee times.
        </Typography>

        {/* Season Selection */}
        <Paper sx={{ p: 2, mb: 3 }}>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={4}>
              <FormControl fullWidth>
                <InputLabel>Select Season</InputLabel>
                <Select
                  value={selectedSeason}
                  onChange={(e) => setSelectedSeason(e.target.value)}
                  label="Select Season"
                >
                  {seasons.map((season) => (
                    <MenuItem key={season.id} value={season.id}>
                      {season.name} {season.is_active && '(Active)'}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={8}>
              <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={handleCreateMatch}
                  disabled={!selectedSeason}
                >
                  Create Custom Match
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<RefreshIcon />}
                  onClick={loadMatches}
                  disabled={loading || !selectedSeason}
                >
                  Refresh
                </Button>
              </Box>
            </Grid>
          </Grid>
        </Paper>

        {selectedSeason && (
          <Paper sx={{ p: 3 }}>
            {/* Filters */}
            <Box sx={{ mb: 3 }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} sm={4}>
                  <TextField
                    fullWidth
                    size="small"
                    placeholder="Search matches..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    InputProps={{
                      startAdornment: <SearchIcon sx={{ mr: 1, color: 'text.secondary' }} />
                    }}
                  />
                </Grid>
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      label="Status"
                    >
                      <MenuItem value="all">All Statuses</MenuItem>
                      <MenuItem value="scheduled">Scheduled</MenuItem>
                      <MenuItem value="in_progress">In Progress</MenuItem>
                      <MenuItem value="completed">Completed</MenuItem>
                      <MenuItem value="cancelled">Cancelled</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Type</InputLabel>
                    <Select
                      value={playoffFilter}
                      onChange={(e) => setPlayoffFilter(e.target.value)}
                      label="Type"
                    >
                      <MenuItem value="all">All Matches</MenuItem>
                      <MenuItem value="regular">Regular Season</MenuItem>
                      <MenuItem value="playoff">Playoffs</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={2}>
                  <Typography variant="body2" color="text.secondary">
                    {filteredMatches.length} matches
                  </Typography>
                </Grid>
              </Grid>
            </Box>

            {/* Matches Table */}
            <TableContainer>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Date/Time</TableCell>
                    <TableCell>Teams</TableCell>
                    <TableCell>Course</TableCell>
                    <TableCell>Nine</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center">
                        <CircularProgress />
                      </TableCell>
                    </TableRow>
                  ) : filteredMatches.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} align="center">
                        <Typography color="text.secondary">
                          No matches found
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredMatches.map((match) => (
                      <TableRow key={match.id}>
                        <TableCell>
                          <Box>
                            <Typography variant="body2">
                              {match.match_date ? new Date(match.match_date).toLocaleDateString() : 'TBD'}
                            </Typography>
                            {match.tee_time && (
                              <Typography variant="caption" color="text.secondary">
                                <TimeIcon sx={{ fontSize: 12, mr: 0.5 }} />
                                {match.tee_time}
                              </Typography>
                            )}
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2" fontWeight="bold">
                              {match.home_team_name} vs {match.away_team_name}
                            </Typography>
                            {match.home_team_score !== null && match.away_team_score !== null && (
                              <Typography variant="caption" color="text.secondary">
                                Score: {match.home_team_score} - {match.away_team_score}
                              </Typography>
                            )}
                          </Box>
                        </TableCell>
                        <TableCell>
                          {match.course_name ? (
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                              <LocationIcon sx={{ fontSize: 14 }} />
                              <Typography variant="body2">{match.course_name}</Typography>
                            </Box>
                          ) : (
                            <Typography variant="body2" color="text.secondary">TBD</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={match.nine_played === 'front' ? 'Front 9' : 'Back 9'}
                            size="small"
                            variant="outlined"
                          />
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={match.status}
                            color={getStatusColor(match.status) as any}
                            size="small"
                          />
                        </TableCell>
                        <TableCell>
                          {match.is_playoff ? (
                            <Chip
                              label={match.playoff_round || 'Playoff'}
                              color="secondary"
                              size="small"
                              icon={<SportsIcon />}
                            />
                          ) : (
                            <Typography variant="body2" color="text.secondary">
                              Regular
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Box sx={{ display: 'flex', gap: 0.5 }}>
                            <IconButton
                              size="small"
                              onClick={() => handleEditMatch(match)}
                              title="Edit match"
                            >
                              <EditIcon />
                            </IconButton>
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleDeleteMatch(match)}
                              title="Delete match"
                            >
                              <DeleteIcon />
                            </IconButton>
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        )}

        {/* Match Dialog */}
        <Dialog open={matchDialog} onClose={() => setMatchDialog(false)} maxWidth="md" fullWidth>
          <DialogTitle>
            {editMode ? 'Edit Match' : 'Create Custom Match'}
          </DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 1 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>Home Team</InputLabel>
                    <Select
                      value={currentMatch.home_team_id}
                      onChange={(e) => setCurrentMatch({...currentMatch, home_team_id: e.target.value})}
                      label="Home Team"
                    >
                      {getAvailableTeams(currentMatch.away_team_id).map((team) => (
                        <MenuItem key={team.id} value={team.id}>
                          {team.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>Away Team</InputLabel>
                    <Select
                      value={currentMatch.away_team_id}
                      onChange={(e) => setCurrentMatch({...currentMatch, away_team_id: e.target.value})}
                      label="Away Team"
                    >
                      {getAvailableTeams(currentMatch.home_team_id).map((team) => (
                        <MenuItem key={team.id} value={team.id}>
                          {team.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>Course</InputLabel>
                    <Select
                      value={currentMatch.course_id}
                      onChange={(e) => setCurrentMatch({...currentMatch, course_id: e.target.value})}
                      label="Course"
                    >
                      <MenuItem value="">
                        <em>TBD</em>
                      </MenuItem>
                      {courses.map((course) => (
                        <MenuItem key={course.id} value={course.id}>
                          {course.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <DateTimePicker
                    label="Match Date & Time"
                    value={currentMatch.match_date}
                    onChange={(date) => setCurrentMatch({...currentMatch, match_date: date})}
                    slotProps={{
                      textField: {
                        fullWidth: true
                      }
                    }}
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <TextField
                    fullWidth
                    label="Tee Time"
                    value={currentMatch.tee_time || ''}
                    onChange={(e) => setCurrentMatch({...currentMatch, tee_time: e.target.value})}
                    placeholder="e.g., 8:00 AM"
                  />
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>Nine Played</InputLabel>
                    <Select
                      value={currentMatch.nine_played}
                      onChange={(e) => setCurrentMatch({...currentMatch, nine_played: e.target.value as 'front' | 'back'})}
                      label="Nine Played"
                    >
                      <MenuItem value="front">Front 9</MenuItem>
                      <MenuItem value="back">Back 9</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12} sm={6}>
                  <FormControl fullWidth>
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={currentMatch.status}
                      onChange={(e) => setCurrentMatch({...currentMatch, status: e.target.value as any})}
                      label="Status"
                    >
                      <MenuItem value="scheduled">Scheduled</MenuItem>
                      <MenuItem value="in_progress">In Progress</MenuItem>
                      <MenuItem value="completed">Completed</MenuItem>
                      <MenuItem value="cancelled">Cancelled</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
                <Grid item xs={12}>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={currentMatch.is_playoff}
                        onChange={(e) => setCurrentMatch({...currentMatch, is_playoff: e.target.checked})}
                      />
                    }
                    label="Playoff Match"
                  />
                </Grid>
                {currentMatch.is_playoff && (
                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      label="Playoff Round"
                      value={currentMatch.playoff_round || ''}
                      onChange={(e) => setCurrentMatch({...currentMatch, playoff_round: e.target.value})}
                      placeholder="e.g., Quarterfinals, Semifinals, Finals"
                    />
                  </Grid>
                )}
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Notes"
                    multiline
                    rows={3}
                    value={currentMatch.notes || ''}
                    onChange={(e) => setCurrentMatch({...currentMatch, notes: e.target.value})}
                    placeholder="Additional notes about the match..."
                  />
                </Grid>
              </Grid>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setMatchDialog(false)}>Cancel</Button>
            <Button
              variant="contained"
              onClick={handleSaveMatch}
              disabled={!currentMatch.home_team_id || !currentMatch.away_team_id}
            >
              {editMode ? 'Update Match' : 'Create Match'}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </LocalizationProvider>
  );
};

export default MatchManagement;
