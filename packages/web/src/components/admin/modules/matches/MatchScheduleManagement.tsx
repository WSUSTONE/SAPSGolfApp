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
  DialogContentText,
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
  FormControlLabel,
  Switch,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Schedule as ScheduleIcon,
  Refresh as RefreshIcon,
  AccessTime as TimeIcon,
  LocationOn as LocationIcon,
  People as PeopleIcon,
  AutoFixHigh as TrueUpIcon,
} from '@mui/icons-material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { TeamMatch, Team, Course, Season } from '@saps-golf/shared';

interface MatchFormData {
  id?: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course_id: string;
  match_date: Date | null;
  tee_time?: string;
  nine_played: 'front' | 'back';
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  is_playoff: boolean;
  playoff_round?: string;
  week_number?: number;
  notes?: string;
}

const MatchScheduleManagement: React.FC = () => {
  const { seasons, teams, courses, showNotification, showConfirmDialog } = useAdmin();
  const serviceFactory = useServiceFactory();
  
  // Tab state
  const [tabValue, setTabValue] = useState(0);
  
  // State management
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState<TeamMatch[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [seasonTeams, setSeasonTeams] = useState<Team[]>([]);
  
  // Dialog states
  const [matchDialog, setMatchDialog] = useState(false);
  const [generateDialog, setGenerateDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentMatch, setCurrentMatch] = useState<MatchFormData>({
    season_id: '',
    home_team_id: '',
    away_team_id: '',
    course_id: '',
    match_date: null,
    nine_played: 'front',
    status: 'scheduled',
    is_playoff: false
  });
  
  // Search and filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Load data on component mount and season change
  useEffect(() => {
    if (selectedSeason) {
      loadSeasonData();
    }
  }, [selectedSeason]);

  useEffect(() => {
    // Set default season to active season
    const activeSeason = seasons.find(s => s.is_active);
    if (activeSeason && !selectedSeason) {
      setSelectedSeason(activeSeason.id);
    }
  }, [seasons, selectedSeason]);

  const loadSeasonData = async () => {
    if (!selectedSeason) return;
    
    setLoading(true);
    try {
      // Load season details
      const season = seasons.find(s => s.id === selectedSeason);
      setCurrentSeason(season || null);

      // Load teams for this season
      const seasonTeamsData = teams.filter(t => t.season_id === selectedSeason);
      setSeasonTeams(seasonTeamsData);

      // Load matches
      await loadMatches();
    } catch (error) {
      console.error('Error loading season data:', error);
      showNotification('Error loading season data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadMatches = async () => {
    if (!selectedSeason) return;
    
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
    }
  };

  // ==================== SCHEDULE TAB FUNCTIONS ====================

  const handleOpenGenerateDialog = () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    if (seasonTeams.length < 2) {
      showNotification('At least 2 teams are required to generate a schedule', 'warning');
      return;
    }

    setGenerateDialog(true);
  };

  const handleGenerateSchedule = async () => {
    if (!selectedSeason || !currentSeason) {
      showNotification('Missing required data to generate schedule', 'error');
      return;
    }

    setLoading(true);
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      const season = { id: currentSeason.id, start_date: currentSeason.start_date };
      
      const result = await matchesService.generateSchedule(season, seasonTeams);
      
      if (result.success) {
        showNotification(`Successfully generated ${result.data?.length || 0} matches`, 'success');
        await loadMatches();
      } else {
        throw new Error(result.error || 'Failed to generate schedule');
      }
      
      setGenerateDialog(false);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to generate schedule';
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAllMatches = async () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const confirmed = await showConfirmDialog(
      'Delete All Matches',
      'Are you sure you want to delete all matches for this season? This action cannot be undone.',
      'Delete',
      'Cancel'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.deleteMatchesForSeason(selectedSeason);
      
      if (result.success) {
        showNotification('All matches deleted successfully', 'success');
        await loadMatches();
      } else {
        throw new Error(result.error || 'Failed to delete matches');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete matches';
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ==================== MATCH EDITOR TAB FUNCTIONS ====================

  const handleCreateMatch = () => {
    setCurrentMatch({
      season_id: selectedSeason,
      home_team_id: '',
      away_team_id: '',
      course_id: '',
      match_date: null,
      nine_played: 'front',
      status: 'scheduled',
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
      match_date: match.date ? new Date(match.date) : null,
      tee_time: match.tee_time || '',
      nine_played: match.nine_played as 'front' | 'back',
      status: match.status as any,
      is_playoff: match.is_playoff || false,
      playoff_round: match.playoff_round || '',
      week_number: match.week_number,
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
          date: currentMatch.match_date?.toISOString(),
          tee_time: currentMatch.tee_time || undefined,
          nine_played: currentMatch.nine_played,
          status: currentMatch.status,
          is_playoff: currentMatch.is_playoff,
          playoff_round: currentMatch.playoff_round || undefined,
          week_number: currentMatch.week_number,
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
          date: currentMatch.match_date?.toISOString(),
          tee_time: currentMatch.tee_time || undefined,
          nine_played: currentMatch.nine_played,
          status: currentMatch.status,
          is_playoff: currentMatch.is_playoff,
          playoff_round: currentMatch.playoff_round || undefined,
          week_number: currentMatch.week_number,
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
      showNotification(error instanceof Error ? error.message : 'Error saving match', 'error');
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    const confirmed = await showConfirmDialog(
      'Delete Match',
      'Are you sure you want to delete this match?'
    );

    if (!confirmed) return;

    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.deleteMatch(matchId);
      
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
  };

  // ==================== PLAYER ASSIGNMENTS TAB FUNCTIONS ====================

  const handleTrueUpMatch = async (matchId: string) => {
    const confirmed = await showConfirmDialog(
      'True Up Player Matches',
      'This will rebuild player-vs-opponent pairings for this match based on current team rosters and initialize scores. Continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.trueUpPlayerMatches(matchId);
      
      if (result.success) {
        showNotification('Player matches successfully rebuilt', 'success');
      } else {
        throw new Error(result.error || 'Failed to true up player matches');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to true up player matches';
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleTrueUpAllMatches = async () => {
    const confirmed = await showConfirmDialog(
      'True Up All Matches',
      'This will rebuild player-vs-opponent pairings for ALL matches in this season based on current team rosters. Continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.trueUpAllMatchesForSeason(selectedSeason);
      
      if (result.success) {
        const details = result.data;
        showNotification(
          `Successfully rebuilt ${details?.successful || 0} of ${details?.total || 0} matches`, 
          'success'
        );
      } else {
        throw new Error(result.error || 'Failed to true up matches');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to true up matches';
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ==================== UTILITY FUNCTIONS ====================

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'TBD';
    return new Date(dateString).toLocaleDateString();
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return 'TBD';
    return timeString;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'info';
      case 'cancelled': return 'error';
      default: return 'default';
    }
  };

  // Filter matches based on search and filters
  const filteredMatches = matches.filter(match => {
    const matchesSearch = searchTerm === '' || 
      match.home_team_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      match.away_team_name?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || match.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  // ==================== RENDER ====================

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <Box>
        <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="h5">Match & Schedule Management</Typography>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadSeasonData}
            disabled={loading || !selectedSeason}
          >
            Refresh
          </Button>
        </Box>

        {/* Season selector */}
        <FormControl fullWidth margin="normal" sx={{ mb: 3 }}>
          <InputLabel id="season-select-label">Select Season</InputLabel>
          <Select
            labelId="season-select-label"
            value={selectedSeason}
            label="Select Season"
            onChange={(e) => setSelectedSeason(e.target.value)}
          >
            <MenuItem value="">
              <em>Select a season</em>
            </MenuItem>
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active ? '(Active)' : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {/* Tabs */}
        <Tabs value={tabValue} onChange={(_, newValue) => setTabValue(newValue)} sx={{ mb: 3 }}>
          <Tab label="Season Schedule" icon={<ScheduleIcon />} iconPosition="start" />
          <Tab label="Match Editor" icon={<EditIcon />} iconPosition="start" />
          <Tab label="Player Assignments" icon={<PeopleIcon />} iconPosition="start" />
        </Tabs>

        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {/* TAB 1: SEASON SCHEDULE */}
        {tabValue === 0 && !loading && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Season Overview</Typography>
                <Box>
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={handleOpenGenerateDialog}
                    disabled={!selectedSeason || seasonTeams.length < 2}
                    sx={{ mr: 1 }}
                  >
                    Generate Schedule
                  </Button>
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteIcon />}
                    onClick={handleDeleteAllMatches}
                    disabled={!selectedSeason || matches.length === 0}
                  >
                    Clear Schedule
                  </Button>
                </Box>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>
                        Teams
                      </Typography>
                      <Typography variant="h4">
                        {seasonTeams.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>
                        Total Matches
                      </Typography>
                      <Typography variant="h4">
                        {matches.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>
                        Completed
                      </Typography>
                      <Typography variant="h4">
                        {matches.filter(m => m.status === 'completed').length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>

              {seasonTeams.length < 2 && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  At least 2 teams are needed to generate a schedule. Please add more teams to this season.
                </Alert>
              )}
            </Paper>

            {/* Matches table */}
            {selectedSeason && (
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Week</TableCell>
                      <TableCell>Date</TableCell>
                      <TableCell>Time</TableCell>
                      <TableCell>Home Team</TableCell>
                      <TableCell>Away Team</TableCell>
                      <TableCell>Course</TableCell>
                      <TableCell>Nine</TableCell>
                      <TableCell>Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {matches.length > 0 ? (
                      matches.map((match) => (
                        <TableRow key={match.id}>
                          <TableCell>{match.week_number || '-'}</TableCell>
                          <TableCell>{formatDate(match.date)}</TableCell>
                          <TableCell>{formatTime(match.tee_time)}</TableCell>
                          <TableCell>{match.home_team_name}</TableCell>
                          <TableCell>{match.away_team_name}</TableCell>
                          <TableCell>{match.course_name || 'TBD'}</TableCell>
                          <TableCell>{match.nine_played}</TableCell>
                          <TableCell>
                            <Chip 
                              label={match.status} 
                              color={getStatusColor(match.status) as any}
                              size="small"
                            />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell colSpan={8} align="center">
                          No matches found for this season
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}

        {/* TAB 2: MATCH EDITOR */}
        {tabValue === 1 && !loading && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Match Details</Typography>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={handleCreateMatch}
                  disabled={!selectedSeason}
                >
                  Create Match
                </Button>
              </Box>

              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    label="Search matches"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by team name..."
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <FormControl fullWidth>
                    <InputLabel>Status Filter</InputLabel>
                    <Select
                      value={statusFilter}
                      label="Status Filter"
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <MenuItem value="all">All Statuses</MenuItem>
                      <MenuItem value="scheduled">Scheduled</MenuItem>
                      <MenuItem value="in_progress">In Progress</MenuItem>
                      <MenuItem value="completed">Completed</MenuItem>
                      <MenuItem value="cancelled">Cancelled</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
            </Paper>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Week</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Teams</TableCell>
                    <TableCell>Course</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredMatches.length > 0 ? (
                    filteredMatches.map((match) => (
                      <TableRow key={match.id}>
                        <TableCell>{match.week_number || '-'}</TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2">{formatDate(match.date)}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {formatTime(match.tee_time)}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {match.home_team_name} vs {match.away_team_name}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2">{match.course_name || 'TBD'}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {match.nine_played === 'front' ? 'Front 9' : 'Back 9'}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell>
                          <Chip 
                            label={match.status} 
                            color={getStatusColor(match.status) as any}
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={() => handleEditMatch(match)}
                            color="primary"
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => handleDeleteMatch(match.id)}
                            color="error"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        No matches found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* TAB 3: PLAYER ASSIGNMENTS */}
        {tabValue === 2 && !loading && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Player Match Assignments</Typography>
                <Button
                  variant="contained"
                  startIcon={<TrueUpIcon />}
                  onClick={handleTrueUpAllMatches}
                  disabled={!selectedSeason || matches.length === 0}
                >
                  True Up All Matches
                </Button>
              </Box>

              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  About True-Up
                </Typography>
                <Typography variant="body2">
                  The "True Up" function rebuilds player-vs-opponent pairings for matches based on current team rosters.
                  This is useful when:
                </Typography>
                <ul style={{ marginTop: 8, marginBottom: 0 }}>
                  <li>Team rosters have changed</li>
                  <li>Player rankings have been updated</li>
                  <li>You need to reset player assignments</li>
                </ul>
              </Alert>
            </Paper>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Week</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Match</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {matches.length > 0 ? (
                    matches.map((match) => (
                      <TableRow key={match.id}>
                        <TableCell>{match.week_number || '-'}</TableCell>
                        <TableCell>{formatDate(match.date)}</TableCell>
                        <TableCell>
                          {match.home_team_name} vs {match.away_team_name}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            label={match.status} 
                            color={getStatusColor(match.status) as any}
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<TrueUpIcon />}
                            onClick={() => handleTrueUpMatch(match.id)}
                          >
                            True Up
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No matches found for this season
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* Generate Schedule Dialog */}
        <Dialog
          open={generateDialog}
          onClose={() => setGenerateDialog(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Generate Schedule</DialogTitle>
          <DialogContent>
            <DialogContentText>
              This will create a round-robin schedule for {seasonTeams.length} teams in {currentSeason?.name || 'this season'}.
              Any existing matches for this season will be deleted.
            </DialogContentText>
            <Alert severity="info" sx={{ mt: 2 }}>
              The generated schedule will:
              <ul>
                <li>Create matches for all teams in a round-robin format</li>
                <li>Assign week numbers starting from the season start date</li>
                <li>You can edit match details (courses, times) after generation</li>
              </ul>
            </Alert>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setGenerateDialog(false)}>Cancel</Button>
            <Button onClick={handleGenerateSchedule} variant="contained" color="primary">
              Generate
            </Button>
          </DialogActions>
        </Dialog>

        {/* Match Editor Dialog */}
        <Dialog
          open={matchDialog}
          onClose={() => setMatchDialog(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            {editMode ? 'Edit Match' : 'Create Match'}
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Home Team</InputLabel>
                  <Select
                    value={currentMatch.home_team_id}
                    label="Home Team"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, home_team_id: e.target.value })}
                  >
                    {seasonTeams.map((team) => (
                      <MenuItem key={team.id} value={team.id}>
                        {team.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Away Team</InputLabel>
                  <Select
                    value={currentMatch.away_team_id}
                    label="Away Team"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, away_team_id: e.target.value })}
                  >
                    {seasonTeams.map((team) => (
                      <MenuItem key={team.id} value={team.id}>
                        {team.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Course</InputLabel>
                  <Select
                    value={currentMatch.course_id}
                    label="Course"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, course_id: e.target.value })}
                  >
                    {courses.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Nine Played</InputLabel>
                  <Select
                    value={currentMatch.nine_played}
                    label="Nine Played"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, nine_played: e.target.value as 'front' | 'back' })}
                  >
                    <MenuItem value="front">Front 9</MenuItem>
                    <MenuItem value="back">Back 9</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <DateTimePicker
                  label="Match Date & Time"
                  value={currentMatch.match_date}
                  onChange={(newValue) => setCurrentMatch({ ...currentMatch, match_date: newValue })}
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Week Number"
                  type="number"
                  value={currentMatch.week_number || ''}
                  onChange={(e) => setCurrentMatch({ ...currentMatch, week_number: parseInt(e.target.value) || undefined })}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={currentMatch.status}
                    label="Status"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, status: e.target.value as any })}
                  >
                    <MenuItem value="scheduled">Scheduled</MenuItem>
                    <MenuItem value="in_progress">In Progress</MenuItem>
                    <MenuItem value="completed">Completed</MenuItem>
                    <MenuItem value="cancelled">Cancelled</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={currentMatch.is_playoff}
                      onChange={(e) => setCurrentMatch({ ...currentMatch, is_playoff: e.target.checked })}
                    />
                  }
                  label="Playoff Match"
                />
              </Grid>
              {currentMatch.is_playoff && (
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Playoff Round"
                    value={currentMatch.playoff_round || ''}
                    onChange={(e) => setCurrentMatch({ ...currentMatch, playoff_round: e.target.value })}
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
                  onChange={(e) => setCurrentMatch({ ...currentMatch, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setMatchDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleSaveMatch} 
              variant="contained" 
              color="primary"
              disabled={!currentMatch.home_team_id || !currentMatch.away_team_id}
            >
              {editMode ? 'Update' : 'Create'}
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </LocalizationProvider>
  );
};

export default MatchScheduleManagement;
