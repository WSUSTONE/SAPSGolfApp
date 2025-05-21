import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Stack,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  FormHelperText,
  TextField,
  Checkbox,
  FormControlLabel,
  Divider,
  useTheme
} from '@mui/material';
import { generateTestData, simulateMatchResults, generateTeams, generateTestPlayers } from '../../utils/generateTestData';
import { resetSeason } from '../../utils/resetSeason';
import { supabase } from '../../utils/supabaseClient';

interface TestDataToolsProps {
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const TestDataTools: React.FC<TestDataToolsProps> = ({ setNotification }) => {
  const theme = useTheme();
  // State for operations
  const [generating, setGenerating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [generatingTeams, setGeneratingTeams] = useState(false);
  const [generatingPlayers, setGeneratingPlayers] = useState(false);
  
  // Result state
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string; error?: any } | null>(null);
  
  // Season state
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  
  // Dialog states
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [teamDialogOpen, setTeamDialogOpen] = useState(false);
  const [playerDialogOpen, setPlayerDialogOpen] = useState(false);
  
  // Form states
  const [teamCount, setTeamCount] = useState<number>(4);
  const [autoGeneratePlayers, setAutoGeneratePlayers] = useState<boolean>(true);
  const [playerCount, setPlayerCount] = useState<number>(10);

  const handleGenerateTestData = async () => {
    setGenerating(true);
    setTestResult(null);
    
    try {
      const result = await generateTestData();
      setTestResult({ success: true, message: 'Test data generated successfully!' });
      setNotification({
        show: true,
        message: 'Test data generated successfully!',
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate test data', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate test data',
        severity: 'error'
      });
    } finally {
      setGenerating(false);
    }
  };
  
  const handleGenerateTeams = async () => {
    setGeneratingTeams(true);
    setTestResult(null);
    setTeamDialogOpen(false);
    
    try {
      const result = await generateTeams(teamCount, autoGeneratePlayers);
      setTestResult({ success: result.success, message: result.message });
      setNotification({
        show: true,
        message: result.message,
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate teams', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate teams',
        severity: 'error'
      });
    } finally {
      setGeneratingTeams(false);
    }
  };
  
  const handleGeneratePlayers = async () => {
    setGeneratingPlayers(true);
    setTestResult(null);
    setPlayerDialogOpen(false);
    
    try {
      const result = await generateTestPlayers(playerCount);
      setTestResult({ success: result.success, message: result.message });
      setNotification({
        show: true,
        message: result.message,
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to generate players', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to generate players',
        severity: 'error'
      });
    } finally {
      setGeneratingPlayers(false);
    }
  };

  const handleSimulateMatches = async () => {
    setSimulating(true);
    setTestResult(null);
    
    try {
      const result = await simulateMatchResults();
      setTestResult({ success: true, message: 'Match results simulated successfully!' });
      setNotification({
        show: true,
        message: 'Match results simulated successfully!',
        severity: 'success'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to simulate match results', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to simulate match results',
        severity: 'error'
      });
    } finally {
      setSimulating(false);
    }
  };

  const handleResetSeason = async () => {
    setResetting(true);
    setTestResult(null);
    
    try {
      const result = await resetSeason(selectedSeason || undefined);
      setTestResult({ success: result.success, message: result.message });
      setNotification({
        show: true,
        message: result.message,
        severity: result.success ? 'success' : 'error'
      });
    } catch (error: any) {
      setTestResult({ success: false, message: 'Failed to reset season', error });
      setNotification({
        show: true,
        message: error.message || 'Failed to reset season',
        severity: 'error'
      });
    } finally {
      setResetting(false);
      setResetDialogOpen(false);
    }
  };

  useEffect(() => {
    const fetchSeasons = async () => {
      try {
        const { data, error } = await supabase
          .from('seasons')
          .select('id, name, is_active')
          .order('start_date', { ascending: false });
        
        if (error) throw error;
        setSeasons(data || []);
        
        // Set the active season as default selected
        const activeSeason = data?.find(season => season.is_active);
        if (activeSeason) {
          setSelectedSeason(activeSeason.id);
        } else if (data && data.length > 0) {
          setSelectedSeason(data[0].id);
        }
      } catch (error) {
        console.error('Error fetching seasons:', error);
      }
    };
    
    fetchSeasons();
  }, []);

  return (
    <Paper sx={{ p: 2, mb: 2, bgcolor: theme.palette.mode === 'dark' ? 'background.paper' : 'grey.100' }}>
      <Typography variant="h6" gutterBottom>
        Test Data Generator
      </Typography>
      <Box sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary" paragraph>
          These tools help you quickly populate the database with test data for development and testing purposes.
        </Typography>
      </Box>
      
      {/* Team and Player Generation */}
      <Typography variant="subtitle1" gutterBottom sx={{ mt: 3 }}>
        Team & Player Management
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={() => setTeamDialogOpen(true)}
          disabled={generatingTeams}
        >
          {generatingTeams ? <CircularProgress size={24} /> : 'Generate Teams'}
        </Button>
        <Button
          variant="contained"
          color="primary"
          onClick={() => setPlayerDialogOpen(true)}
          disabled={generatingPlayers}
        >
          {generatingPlayers ? <CircularProgress size={24} /> : 'Add Test Players'}
        </Button>
      </Stack>
      
      <Divider sx={{ my: 2 }} />
      
      {/* Match Management */}
      <Typography variant="subtitle1" gutterBottom>
        Match Management
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="secondary"
          onClick={handleSimulateMatches}
          disabled={simulating}
        >
          {simulating ? <CircularProgress size={24} /> : 'Simulate Match Results'}
        </Button>
        <Button
          variant="contained"
          color="warning"
          onClick={() => setResetDialogOpen(true)}
          disabled={resetting || seasons.length === 0}
        >
          {resetting ? <CircularProgress size={24} /> : 'Reset Season'}
        </Button>
      </Stack>
      
      <Divider sx={{ my: 2 }} />
      
      {/* Legacy Button */}
      <Typography variant="subtitle1" gutterBottom>
        Legacy Tools
      </Typography>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="outlined"
          color="primary"
          onClick={handleGenerateTestData}
          disabled={generating}
          size="small"
        >
          {generating ? <CircularProgress size={20} /> : 'Generate All Test Data (Legacy)'}
        </Button>
      </Stack>
      
      {testResult && (
        <Box sx={{ mt: 2 }}>
          <Alert severity={testResult.success ? 'success' : 'error'}>
            {testResult.message}
          </Alert>
          {testResult.error && (
            <Box sx={{ 
              mt: 2, 
              p: 2, 
              bgcolor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)', 
              borderRadius: 1, 
              overflow: 'auto',
              border: 1,
              borderColor: theme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.12)'
            }}>
              <Typography variant="body2" component="pre" sx={{ color: theme.palette.text.primary }}>
                {JSON.stringify(testResult.error, null, 2)}
              </Typography>
            </Box>
          )}
        </Box>
      )}
      
      {/* Generate Teams Dialog */}
      <Dialog open={teamDialogOpen} onClose={() => setTeamDialogOpen(false)}>
        <DialogTitle>Generate Teams</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will create new teams for the current season and assign players to them. If there is no active season, a new one will be created.
          </Typography>
          <Box sx={{ mt: 3 }}>
            <TextField
              label="Number of Teams"
              type="number"
              fullWidth
              value={teamCount}
              onChange={(e) => setTeamCount(Math.max(2, Math.min(18, parseInt(e.target.value) || 4)))}
              inputProps={{ min: 2, max: 18 }}
              helperText="Enter a number between 2 and 18"
              margin="normal"
            />
            <FormControlLabel
              control={
                <Checkbox
                  checked={autoGeneratePlayers}
                  onChange={(e) => setAutoGeneratePlayers(e.target.checked)}
                />
              }
              label="Auto-generate players if needed"
              sx={{ mt: 2 }}
            />
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              If checked, test players will be automatically generated if there aren't enough players in the database.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTeamDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleGenerateTeams} 
            color="primary" 
            variant="contained"
            disabled={generatingTeams}
          >
            {generatingTeams ? <CircularProgress size={20} /> : 'Generate Teams'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Generate Players Dialog */}
      <Dialog open={playerDialogOpen} onClose={() => setPlayerDialogOpen(false)}>
        <DialogTitle>Add Test Players</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will create new test players with random data. These players will be marked with "[test]" in their names.
          </Typography>
          <Box sx={{ mt: 3 }}>
            <TextField
              label="Number of Players"
              type="number"
              fullWidth
              value={playerCount}
              onChange={(e) => setPlayerCount(Math.max(1, Math.min(50, parseInt(e.target.value) || 10)))}
              inputProps={{ min: 1, max: 50 }}
              helperText="Enter a number between 1 and 50"
              margin="normal"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPlayerDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleGeneratePlayers} 
            color="primary" 
            variant="contained"
            disabled={generatingPlayers}
          >
            {generatingPlayers ? <CircularProgress size={20} /> : 'Add Test Players'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Reset Season Dialog */}
      <Dialog open={resetDialogOpen} onClose={() => setResetDialogOpen(false)}>
        <DialogTitle>Reset Season</DialogTitle>
        <DialogContent>
          <Typography paragraph sx={{ mb: 2 }}>
            This will reset all match data for the selected season while keeping teams intact. All match results, scores, and points will be deleted, and matches will be reset to 'scheduled' status.
          </Typography>
          <Typography variant="body2" color="error" paragraph>
            Warning: This action cannot be undone. Make sure you have a backup if needed.
          </Typography>
          <FormControl fullWidth sx={{ mt: 2 }}>
            <InputLabel id="season-select-label">Season</InputLabel>
            <Select
              labelId="season-select-label"
              value={selectedSeason}
              label="Season"
              onChange={(e) => setSelectedSeason(e.target.value)}
            >
              {seasons.map((season) => (
                <MenuItem key={season.id} value={season.id}>
                  {season.name}{season.is_active ? ' (Active)' : ''}
                </MenuItem>
              ))}
            </Select>
            <FormHelperText>Select the season to reset</FormHelperText>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResetDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleResetSeason} 
            color="warning" 
            variant="contained"
            disabled={!selectedSeason || resetting}
          >
            {resetting ? <CircularProgress size={20} /> : 'Reset Season'}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

export default TestDataTools;
