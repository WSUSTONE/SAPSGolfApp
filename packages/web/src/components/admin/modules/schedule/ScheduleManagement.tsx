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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Alert,
} from '@mui/material';
import {
  Delete as DeleteIcon,
  Add as AddIcon,
} from '@mui/icons-material';
import { useAdmin } from '../../../../contexts/AdminContext';
import { TeamMatch, Season, Team } from '@saps-golf/shared';

const ScheduleManagement: React.FC = () => {
  const { adminService, seasons, showNotification, showConfirmDialog, setLoading } = useAdmin();

  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [matches, setMatches] = useState<TeamMatch[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [openGenerateDialog, setOpenGenerateDialog] = useState(false);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);

  // Fetch data when selected season changes
  useEffect(() => {
    const fetchScheduleData = async () => {
      if (!adminService || !selectedSeason) return;

      setLoading(true);
      try {
        // Get the season details
        const seasonResult = await adminService.getSeasonById(selectedSeason);
        if (!seasonResult.success || !seasonResult.data) {
          throw new Error(seasonResult.error?.message || 'Failed to fetch season details');
        }
        setCurrentSeason(seasonResult.data);

        // Get teams for the selected season
        const teamsResult = await adminService.getTeamsBySeason(selectedSeason);
        if (!teamsResult.success) {
          throw new Error(teamsResult.error?.message || 'Failed to fetch teams');
        }
        setTeams(teamsResult.data || []);

        // Get matches for the selected season
        const matchesResult = await adminService.getMatchesBySeason(selectedSeason);
        if (!matchesResult.success) {
          throw new Error(matchesResult.error?.message || 'Failed to fetch matches');
        }
        setMatches(matchesResult.data || []);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Failed to load schedule data';
        showNotification(errorMessage, 'error');
      } finally {
        setLoading(false);
      }
    };

    fetchScheduleData();
  }, [adminService, selectedSeason, setLoading, showNotification]);

  // Handle generating schedule
  const handleOpenGenerateDialog = () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    if (teams.length < 2) {
      showNotification('At least 2 teams are required to generate a schedule', 'warning');
      return;
    }

    setOpenGenerateDialog(true);
  };

  const handleCloseGenerateDialog = () => {
    setOpenGenerateDialog(false);
  };

  const handleGenerateSchedule = async () => {
    if (!adminService || !selectedSeason || !currentSeason) {
      showNotification('Missing required data to generate schedule', 'error');
      return;
    }

    setLoading(true);
    
    try {
      // First delete any existing matches
      const deleteResult = await adminService.deleteMatchesForSeason(selectedSeason);
      if (!deleteResult.success) {
        throw new Error(deleteResult.error?.message || 'Failed to clear existing matches');
      }

      // Generate and save new schedule
      const season = { id: currentSeason.id, start_date: currentSeason.start_date };
      await adminService.generateAndSaveSchedule(season, teams);
      
      // Refresh matches list
      const matchesResult = await adminService.getMatchesBySeason(selectedSeason);
      if (matchesResult.success) {
        setMatches(matchesResult.data || []);
      }

      setOpenGenerateDialog(false);
      showNotification('Schedule generated successfully', 'success');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to generate schedule';
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Handle true-up for a single match
  const handleTrueUpMatch = async (matchId: string) => {
    if (!adminService) return;

    const confirmed = await showConfirmDialog(
      'True Up Player Matches',
      'This will rebuild player-vs-opponent pairings for this match based on current team rosters and initialize scores. Continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const result = await adminService.populatePlayerMatchesForMatch(matchId);
      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to true up player matches');
      }
      showNotification('Player matches successfully rebuilt for the selected match.', 'success');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to true up player matches';
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Handle deleting all matches for a season
  const handleDeleteAllMatches = async () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const confirmed = await showConfirmDialog(
      'Delete All Matches',
      'Are you sure you want to delete all matches for this season? This action cannot be undone.'
    );

    if (!confirmed) return;

    await handleConfirmDeleteMatches();
  };

  const handleConfirmDeleteMatches = async () => {
    if (!adminService || !selectedSeason) return;

    setLoading(true);
    try {
      const result = await adminService.deleteMatchesForSeason(selectedSeason);
      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to delete matches');
      }
      
      setMatches([]);
      showNotification('All matches deleted successfully', 'success');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete matches';
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Format match date for display
  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'TBD';
    return new Date(dateString).toLocaleDateString();
  };

  const formatTimeFromDate = (dateString: string | null) => {
    if (!dateString) return 'TBD';
    const d = new Date(dateString);
    return Number.isNaN(d.getTime())
      ? 'TBD'
      : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const getTeamName = (teamId: string) => teams.find((t) => t.id === teamId)?.name ?? 'TBD';

  const getCourseName = (match: TeamMatch) => match.course || 'TBD';

  return (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5">Schedule Management</Typography>
        <Box>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={handleOpenGenerateDialog}
            disabled={!selectedSeason || teams.length < 2}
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

      {/* Season selector */}
      <FormControl fullWidth margin="normal" sx={{ mb: 3 }}>
        <InputLabel id="schedule-season-select-label">Select Season</InputLabel>
        <Select
          labelId="schedule-season-select-label"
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

      {/* Teams info */}
      {selectedSeason && (
        <Paper sx={{ p: 2, mb: 3 }}>
          <Typography variant="subtitle1" gutterBottom>
            Teams in this season: {teams.length}
          </Typography>
          <Grid container spacing={1}>
            {teams.map((team) => (
              <Grid item key={team.id}>
                <Typography variant="body2" component="span" sx={{ mr: 1 }}>
                  • {team.name}
                </Typography>
              </Grid>
            ))}
          </Grid>
          {teams.length < 2 && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              At least 2 teams are needed to generate a schedule. Please add more teams to this season.
            </Alert>
          )}
        </Paper>
      )}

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
                <TableCell align="right">Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {matches.length > 0 ? (
                matches.map((match) => (
                  <TableRow key={match.id}>
                    <TableCell>{match.week_number}</TableCell>
                    <TableCell>{formatDate(match.date)}</TableCell>
                    <TableCell>{formatTimeFromDate(match.date)}</TableCell>
                    <TableCell>{getTeamName(match.home_team_id)}</TableCell>
                    <TableCell>{getTeamName(match.away_team_id)}</TableCell>
                    <TableCell>{getCourseName(match)}</TableCell>
                    <TableCell align="right">{match.status}</TableCell>
                    <TableCell align="right">
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleTrueUpMatch(match.id)}
                      >
                        True Up
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} align="center">
                    No matches found for this season
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Generate Schedule Dialog */}
      <Dialog
        open={openGenerateDialog}
        onClose={handleCloseGenerateDialog}
      >
        <DialogTitle>Generate Schedule</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This will create a round-robin schedule for {teams.length} teams in {currentSeason?.name || 'this season'}.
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
          <Button onClick={handleCloseGenerateDialog}>Cancel</Button>
          <Button onClick={handleGenerateSchedule} variant="contained" color="primary">
            Generate
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default ScheduleManagement;
