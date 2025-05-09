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
  FormHelperText
} from '@mui/material';
import { generateTestData, simulateMatchResults } from '../../utils/generateTestData';
import { resetSeason } from '../../utils/resetSeason';
import { supabase } from '../../utils/supabaseClient';

interface TestDataToolsProps {
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const TestDataTools: React.FC<TestDataToolsProps> = ({ setNotification }) => {
  const [generating, setGenerating] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [testResult, setTestResult] = useState<{ success?: boolean; message?: string; error?: any } | null>(null);
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [resetDialogOpen, setResetDialogOpen] = useState(false);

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
    <Paper sx={{ p: 2, mb: 2, backgroundColor: '#f5f5f5' }}>
      <Typography variant="h6" gutterBottom>
        Test Data Generator
      </Typography>
      <Box sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.secondary" paragraph>
          These tools help you quickly populate the database with test data for development and testing purposes.
        </Typography>
      </Box>
      <Stack direction="row" spacing={2} sx={{ mb: 2 }}>
        <Button
          variant="contained"
          color="primary"
          onClick={handleGenerateTestData}
          disabled={generating}
        >
          {generating ? <CircularProgress size={24} /> : 'Generate Test Data'}
        </Button>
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
      
      {testResult && (
        <Box sx={{ mt: 2 }}>
          <Alert severity={testResult.success ? 'success' : 'error'}>
            {testResult.message}
          </Alert>
          {testResult.error && (
            <Box sx={{ mt: 2, p: 2, bgcolor: '#f5f5f5', borderRadius: 1, overflow: 'auto' }}>
              <Typography variant="body2" component="pre">
                {JSON.stringify(testResult.error, null, 2)}
              </Typography>
            </Box>
          )}
        </Box>
      )}
      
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
