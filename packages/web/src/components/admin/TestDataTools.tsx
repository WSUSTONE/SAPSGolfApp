import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Grid,
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Stack,
  SelectChangeEvent
} from '@mui/material';
import { 
  AddCircle as AddIcon, 
  People as PeopleIcon, 
  Flag as FlagIcon, 
  SportsSoccer as TeamIcon, 
  Delete as DeleteIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAdmin } from '../../contexts/AdminContext';
import { TestDataManagementService } from '@saps-golf/shared/services/TestDataManagementService';
import type { Season } from '@saps-golf/shared/types/team';

const TestDataTools: React.FC = () => {
  const supabase = useSupabase();
  const { showNotification } = useAdmin();
  const [loading, setLoading] = useState<string>('');
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [teams, setTeams] = useState<any[]>([]);
  const [playerCount, setPlayerCount] = useState<number>(6);
  const [teamCount, setTeamCount] = useState<number>(8);
  const [courseCount, setCourseCount] = useState<number>(3);
  const [operationResult, setOperationResult] = useState<{
    success: boolean;
    message: string;
    details?: string;
  } | null>(null);

  // Initialize the TestDataManagementService
  const testDataService = new TestDataManagementService(supabase);

  // Fetch seasons on component mount
  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        const { data, error } = await supabase
          .from('seasons')
          .select('*')
          .order('created_at', { ascending: false });
        
        if (error) throw error;
        if (data) {
          setSeasons(data);
          if (data.length > 0) {
            setSelectedSeason(data[0].id);
            fetchTeams(data[0].id);
          }
        }
      } catch (error: any) {
        console.error('Error fetching seasons:', error);
        showNotification('Failed to load seasons: ' + (error.message || 'Unknown error'), 'error');
      }
    };

    fetchSeasons();
  }, [supabase, showNotification]);

  // Fetch teams when selected season changes
  const fetchTeams = async (seasonId: string) => {
    try {
      const { data, error } = await supabase
        .from('teams')
        .select('*')
        .eq('season_id', seasonId)
        .order('name');
      
      if (error) throw error;
      setTeams(data || []);
      if (data && data.length > 0) {
        setSelectedTeam(data[0].id);
      } else {
        setSelectedTeam('');
      }
    } catch (error: any) {
      console.error('Error fetching teams:', error);
    }
  };

  const handleSeasonChange = (event: SelectChangeEvent) => {
    const newSeasonId = event.target.value as string;
    setSelectedSeason(newSeasonId);
    if (newSeasonId) {
      fetchTeams(newSeasonId);
    } else {
      setTeams([]);
      setSelectedTeam('');
    }
  };

  const handleTeamChange = (event: SelectChangeEvent) => {
    setSelectedTeam(event.target.value as string);
  };

  const handleGenerateTestPlayers = async () => {
    setLoading('generatePlayers');
    setOperationResult(null);
    
    try {
      const result = await testDataService.generateTestPlayers(playerCount);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Generated ${result.data?.length || 0} test players.`
      });
      
      showNotification(`Successfully generated ${result.data?.length || 0} test players`, 'success');
    } catch (error: any) {
      console.error('Error generating test players:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to generate test players',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to generate test players'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleGenerateTestCourses = async () => {
    setLoading('generateCourses');
    setOperationResult(null);
    
    try {
      // Check if the method exists before calling it
      if (typeof testDataService.generateTestCourses === 'function') {
        const result = await testDataService.generateTestCourses(courseCount);
        
        setOperationResult({
          success: result.success,
          message: result.message,
          details: `Generated ${result.data?.length || 0} test courses with default tees.`
        });
        
        showNotification(`Successfully generated ${result.data?.length || 0} test courses`, 'success');
      } else {
        throw new Error('The generateTestCourses method is not available in TestDataManagementService');
      }
    } catch (error: any) {
      console.error('Error generating test courses:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to generate test courses',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to generate test courses'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleGenerateTeamsWithRandomNames = async () => {
    setLoading('generateTeams');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.generateTeamsWithRandomNames(
        selectedSeason,
        teamCount as 2 | 4 | 8 | 12 | 16
      );
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Generated ${result.data?.length || 0} teams with random names.`
      });
      
      showNotification(`Successfully generated ${result.data?.length || 0} teams with random names`, 'success');
      
      // Refresh teams list
      if (selectedSeason) {
        fetchTeams(selectedSeason);
      }
    } catch (error: any) {
      console.error('Error generating teams with random names:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to generate teams',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to generate teams'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleAssignPlayersToTeam = async () => {
    setLoading('assignPlayers');
    setOperationResult(null);
    
    try {
      if (!selectedTeam) {
        throw new Error('Please select a team first');
      }
      
      const result = await testDataService.assignPlayersToTeam(
        selectedTeam,
        playerCount
      );
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Assigned ${result.data?.length || 0} players to the team.`
      });
      
      showNotification(`Successfully assigned ${result.data?.length || 0} players to the team`, 'success');
    } catch (error: any) {
      console.error('Error assigning players to team:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to assign players',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to assign players'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleSimulateMatchResults = async () => {
    setLoading('simulateMatches');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.simulateMatchResultsForSeason(selectedSeason);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Simulated matches for season. Created ${result.data?.matchesCreated || 0} matches and ${result.data?.playerMatchesCreated || 0} player matches.`
      });
      
      showNotification(`Successfully simulated match results for the season`, 'success');
    } catch (error: any) {
      console.error('Error simulating match results:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to simulate match results',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to simulate match results'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleRemoveOrphanPlayers = async () => {
    setLoading('removeOrphans');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.removeOrphanPlayersForSeason(selectedSeason);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Removed ${result.data?.deletedPlayersCount || 0} orphan players and ${result.data?.deletedPlayerStatsCount || 0} player statistics from the season.`
      });
      
      showNotification(`Successfully removed orphan players from the season`, 'success');
    } catch (error: any) {
      console.error('Error removing orphan players:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to remove orphan players',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to remove orphan players'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleReorderTeamPositions = async () => {
    setLoading('reorderPositions');
    setOperationResult(null);
    
    try {
      if (!selectedTeam) {
        throw new Error('Please select a team first');
      }
      
      const result = await testDataService.reorderTeamPositionsByIndex(selectedTeam);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Updated positions for ${result.data?.updatedCount || 0} players on the team.`
      });
      
      showNotification(`Successfully reordered team positions based on handicap index`, 'success');
    } catch (error: any) {
      console.error('Error reordering team positions:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to reorder team positions',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to reorder team positions'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  const handleReorderAllTeamPositions = async () => {
    setLoading('reorderAllPositions');
    setOperationResult(null);
    
    try {
      if (!selectedSeason) {
        throw new Error('Please select a season first');
      }
      
      const result = await testDataService.reorderAllTeamPositionsInSeason(selectedSeason);
      
      setOperationResult({
        success: result.success,
        message: result.message,
        details: `Updated positions for ${result.data?.playersUpdated || 0} players across ${result.data?.teamsUpdated || 0} teams.`
      });
      
      showNotification(`Successfully reordered all team positions in the season`, 'success');
    } catch (error: any) {
      console.error('Error reordering all team positions:', error);
      
      setOperationResult({
        success: false,
        message: 'Failed to reorder all team positions',
        details: error.message || 'An unknown error occurred'
      });
      
      showNotification(`Error: ${error.message || 'Failed to reorder all team positions'}`, 'error');
    } finally {
      setLoading('');
    }
  };

  return (
    <Box sx={{ mt: 2 }}>
      <Grid container spacing={3}>
        {/* Season and Team Selection */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" gutterBottom>Select Season & Team</Typography>
            <Stack spacing={2}>
              <FormControl fullWidth>
                <InputLabel id="season-select-label">Season</InputLabel>
                <Select
                  labelId="season-select-label"
                  id="season-select"
                  value={selectedSeason}
                  label="Season"
                  onChange={handleSeasonChange}
                >
                  {seasons.map((season) => (
                    <MenuItem key={season.id} value={season.id}>
                      {season.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              
              <FormControl fullWidth>
                <InputLabel id="team-select-label">Team</InputLabel>
                <Select
                  labelId="team-select-label"
                  id="team-select"
                  value={selectedTeam}
                  label="Team"
                  onChange={handleTeamChange}
                  disabled={teams.length === 0}
                >
                  {teams.map((team) => (
                    <MenuItem key={team.id} value={team.id}>
                      {team.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Generate Players */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Generate Test Players</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Create test players with random names and handicap indices.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <TextField
                label="Number of Players"
                type="number"
                value={playerCount}
                onChange={(e) => setPlayerCount(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 50 }}
                sx={{ width: '150px' }}
              />
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'generatePlayers' ? <CircularProgress size={16} color="inherit" /> : <PeopleIcon fontSize="small" />}
                onClick={handleGenerateTestPlayers}
                disabled={!!loading}
                sx={{ typography: 'caption', py: 1 }}
              >
                Generate Players
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Generate Courses */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Generate Test Courses</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Create test golf courses with default tees and realistic parameters.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <TextField
                label="Number of Courses"
                type="number"
                value={courseCount}
                onChange={(e) => setCourseCount(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 10 }}
                sx={{ width: '150px' }}
              />
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'generateCourses' ? <CircularProgress size={16} color="inherit" /> : <FlagIcon fontSize="small" />}
                onClick={handleGenerateTestCourses}
                disabled={!!loading}
                sx={{ typography: 'caption', py: 1 }}
              >
                Generate Courses
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Generate Teams */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Generate Teams with Random Names</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Create teams with golf-themed random names for the selected season.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <FormControl sx={{ width: '150px' }}>
                <InputLabel id="team-count-label">Team Count</InputLabel>
                <Select
                  labelId="team-count-label"
                  value={teamCount}
                  label="Team Count"
                  onChange={(e) => setTeamCount(e.target.value as number)}
                >
                  <MenuItem value={2}>2 Teams</MenuItem>
                  <MenuItem value={4}>4 Teams</MenuItem>
                  <MenuItem value={8}>8 Teams</MenuItem>
                  <MenuItem value={12}>12 Teams</MenuItem>
                  <MenuItem value={16}>16 Teams</MenuItem>
                </Select>
              </FormControl>
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'generateTeams' ? <CircularProgress size={16} color="inherit" /> : <TeamIcon fontSize="small" />}
                onClick={handleGenerateTeamsWithRandomNames}
                disabled={!!loading || !selectedSeason}
                sx={{ typography: 'caption', py: 1 }}
              >
                Generate Teams
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Assign Players to Team */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Assign Players to Team</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Assign players to the selected team, sorted by index into positions 1-6.
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <TextField
                label="Number of Players"
                type="number"
                value={playerCount}
                onChange={(e) => setPlayerCount(Math.max(1, parseInt(e.target.value) || 1))}
                inputProps={{ min: 1, max: 12 }}
                sx={{ width: '150px' }}
              />
              
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'assignPlayers' ? <CircularProgress size={16} color="inherit" /> : <AddIcon fontSize="small" />}
                onClick={handleAssignPlayersToTeam}
                disabled={!!loading || !selectedTeam}
                sx={{ typography: 'caption', py: 1 }}
              >
                Assign Players
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Simulate Match Results */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Simulate Match Results</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Simulate match results for the selected season, including player scores and points.
            </Typography>
            
            <Button
              variant="contained"
              color="primary"
              size="small"
              startIcon={loading === 'simulateMatches' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
              onClick={handleSimulateMatchResults}
              disabled={!!loading || !selectedSeason}
              fullWidth
              sx={{ typography: 'caption', py: 1 }}
            >
              Simulate Match Results
            </Button>
          </Paper>
        </Grid>
        
        {/* Team Position Management */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Team Position Management</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Reorder team positions based on player handicap index (lower index = better position).
            </Typography>
            
            <Stack spacing={2} direction="row" alignItems="center" sx={{ mb: 2 }}>
              <Button
                variant="contained"
                color="primary"
                size="small"
                startIcon={loading === 'reorderPositions' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleReorderTeamPositions}
                disabled={!!loading || !selectedTeam}
                sx={{ typography: 'caption', py: 1 }}
              >
                Reorder Selected Team
              </Button>
              
              <Button
                variant="contained"
                color="secondary"
                size="small"
                startIcon={loading === 'reorderAllPositions' ? <CircularProgress size={16} color="inherit" /> : <RefreshIcon fontSize="small" />}
                onClick={handleReorderAllTeamPositions}
                disabled={!!loading || !selectedSeason}
                sx={{ typography: 'caption', py: 1 }}
              >
                Reorder All Teams
              </Button>
            </Stack>
          </Paper>
        </Grid>
        
        {/* Remove Orphan Players */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 3, mb: 3 }}>
            <Typography variant="subtitle2" gutterBottom>Remove Orphan Players</Typography>
            <Typography variant="caption" color="text.secondary" paragraph>
              Remove players that are not assigned to any team in the selected season.
            </Typography>
            
            <Button
              variant="contained"
              color="warning"
              size="small"
              startIcon={loading === 'removeOrphans' ? <CircularProgress size={16} color="inherit" /> : <DeleteIcon fontSize="small" />}
              onClick={handleRemoveOrphanPlayers}
              disabled={!!loading || !selectedSeason}
              fullWidth
              sx={{ typography: 'caption', py: 1 }}
            >
              Remove Orphan Players
            </Button>
          </Paper>
        </Grid>
      </Grid>
      
      {/* Operation Result */}
      {operationResult && (
        <Alert 
          severity={operationResult.success ? "success" : "error"}
          sx={{ mt: 2 }}
        >
          <Typography variant="subtitle2">{operationResult.message}</Typography>
          {operationResult.details && (
            <Typography variant="body2">{operationResult.details}</Typography>
          )}
        </Alert>
      )}
    </Box>
  );
};

export default TestDataTools;
