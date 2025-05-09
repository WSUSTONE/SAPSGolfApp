import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  CircularProgress,
  Alert,
  Snackbar,
  Grid,
  Chip
} from '@mui/material';
import {
  Add as AddIcon,
  Refresh as RefreshIcon,
  Delete as DeleteIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';
import { generateAndSaveSchedule } from '../../utils/scheduleGenerator';
import { format } from 'date-fns';

const ScheduleManagement: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [teams, setTeams] = useState<any[]>([]);
  const [matches, setMatches] = useState<any[]>([]);
  const [weeklySchedule, setWeeklySchedule] = useState<any[]>([]);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' as 'success' | 'error' });
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        // Fetch seasons
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('*')
          .order('start_date', { ascending: false });
        
        if (seasonsError) throw seasonsError;
        setSeasons(seasonsData || []);
        
        // Set active season as default
        const activeSeason = seasonsData?.find(season => season.is_active);
        if (activeSeason) {
          setSelectedSeason(activeSeason.id);
          await fetchTeamsAndMatches(activeSeason.id);
        }
      } catch (error) {
        console.error('Error fetching data:', error);
        setSnackbar({
          open: true,
          message: 'Error fetching data. Please try again.',
          severity: 'error'
        });
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  const fetchTeamsAndMatches = async (seasonId: string) => {
    try {
      // Fetch teams for the season
      const { data: teamsData, error: teamsError } = await supabase
        .from('teams')
        .select('*')
        .eq('season_id', seasonId)
        .order('name');
      
      if (teamsError) throw teamsError;
      setTeams(teamsData || []);
      
      // Fetch matches for the season
      const { data: matchesData, error: matchesError } = await supabase
        .from('matches')
        .select(`
          *,
          home_team:home_team_id(id, name),
          away_team:away_team_id(id, name)
        `)
        .eq('season_id', seasonId)
        .order('week_number', { ascending: true })
        .order('date', { ascending: true });
      
      if (matchesError) throw matchesError;
      setMatches(matchesData || []);
      
      // Organize matches by week
      organizeByWeek(matchesData || []);
    } catch (error) {
      console.error('Error fetching teams and matches:', error);
      setSnackbar({
        open: true,
        message: 'Error fetching teams and matches. Please try again.',
        severity: 'error'
      });
    }
  };

  const organizeByWeek = (matches: any[]) => {
    const weekMap = new Map<number, any[]>();
    
    matches.forEach(match => {
      const week = match.week_number || 0;
      if (!weekMap.has(week)) {
        weekMap.set(week, []);
      }
      weekMap.get(week)?.push(match);
    });
    
    const weeklyData = Array.from(weekMap.entries())
      .sort(([weekA], [weekB]) => weekA - weekB)
      .map(([week, matches]) => ({
        week,
        matches: matches.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      }));
    
    setWeeklySchedule(weeklyData);
  };

  const handleSeasonChange = (event: React.ChangeEvent<{ value: unknown }>) => {
    const seasonId = event.target.value as string;
    setSelectedSeason(seasonId);
    fetchTeamsAndMatches(seasonId);
  };

  const handleGenerateSchedule = async () => {
    setConfirmDialogOpen(true);
  };

  const confirmGenerateSchedule = async () => {
    setConfirmDialogOpen(false);
    setGenerating(true);
    
    try {
      // Get the selected season
      const season = seasons.find(s => s.id === selectedSeason);
      if (!season) throw new Error('Season not found');
      
      // Delete existing matches for this season
      const { error: deleteError } = await supabase
        .from('matches')
        .delete()
        .eq('season_id', selectedSeason);
      
      if (deleteError) throw deleteError;
      
      // Generate and save new schedule
      const newMatches = await generateAndSaveSchedule(
        { id: season.id, start_date: season.start_date },
        teams
      );
      
      // Refresh the matches
      await fetchTeamsAndMatches(selectedSeason);
      
      setSnackbar({
        open: true,
        message: `Successfully generated ${newMatches.length} matches for the season.`,
        severity: 'success'
      });
    } catch (error) {
      console.error('Error generating schedule:', error);
      setSnackbar({
        open: true,
        message: 'Error generating schedule. Please try again.',
        severity: 'error'
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleCloseSnackbar = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>Schedule Management</Typography>
      
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2 }}>
          <Box sx={{ flex: 1 }}>
            <FormControl fullWidth>
              <InputLabel>Season</InputLabel>
              <Select
                value={selectedSeason}
                onChange={handleSeasonChange as any}
                label="Season"
              >
                {seasons.map(season => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active && '(Active)'}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<RefreshIcon />}
              onClick={handleGenerateSchedule}
              disabled={!selectedSeason || teams.length < 2 || generating}
              fullWidth
            >
              {generating ? <CircularProgress size={24} /> : 'Generate Round-Robin Schedule'}
            </Button>
          </Box>
        </Box>
      </Paper>
      
      <Typography variant="h5" gutterBottom>Current Schedule</Typography>
      
      {weeklySchedule.length > 0 ? (
        weeklySchedule.map(week => (
          <Paper key={week.week} sx={{ mb: 3, overflow: 'hidden' }}>
            <Box sx={{ p: 2, bgcolor: 'primary.main', color: 'white' }}>
              <Typography variant="h6">
                Week {week.week}
              </Typography>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Teams</TableCell>
                    <TableCell>Course</TableCell>
                    <TableCell>Tee Time</TableCell>
                    <TableCell align="center">Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {week.matches.map((match: any) => (
                    <TableRow 
                      key={match.id}
                      sx={{ '&:hover': { bgcolor: 'rgba(0, 0, 0, 0.04)' } }}
                    >
                      <TableCell>
                        {format(new Date(match.date), 'MMM dd, yyyy')}
                      </TableCell>
                      <TableCell>
                        <Box display="flex" alignItems="center">
                          <Typography variant="body2">
                            {match.home_team?.name || `Team ${match.home_team_id?.substring(0, 8)}`}
                          </Typography>
                          <Typography variant="body2" sx={{ mx: 1 }}>vs</Typography>
                          <Typography variant="body2">
                            {match.away_team?.name || `Team ${match.away_team_id?.substring(0, 8)}`}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>{match.course || 'TBD'}</TableCell>
                      <TableCell>{match.tee_time || 'TBD'}</TableCell>
                      <TableCell align="center">
                        <Box display="flex" justifyContent="center" alignItems="center">
                          {match.status === 'completed' ? (
                            <Chip label="Completed" color="success" size="small" />
                          ) : match.status === 'in_progress' ? (
                            <Chip label="In Progress" color="warning" size="small" />
                          ) : (
                            <Chip label="Scheduled" color="primary" size="small" />
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        ))
      ) : (
        <Paper sx={{ p: 3, textAlign: 'center' }}>
          <Typography variant="body1">
            No schedule found for this season. Click "Generate Round-Robin Schedule" to create a new schedule.
          </Typography>
        </Paper>
      )}
      
      {/* Confirmation Dialog */}
      <Dialog
        open={confirmDialogOpen}
        onClose={() => setConfirmDialogOpen(false)}
      >
        <DialogTitle>Generate New Schedule?</DialogTitle>
        <DialogContent>
          <Typography>
            This will delete all existing matches for this season and generate a new round-robin schedule.
            This action cannot be undone. Do you want to continue?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmDialogOpen(false)}>Cancel</Button>
          <Button onClick={confirmGenerateSchedule} color="primary" variant="contained">
            Generate New Schedule
          </Button>
        </DialogActions>
      </Dialog>
      
      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={handleCloseSnackbar}
      >
        <Alert onClose={handleCloseSnackbar} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default ScheduleManagement;
