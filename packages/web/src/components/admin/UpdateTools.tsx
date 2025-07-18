import React, { useState, useMemo } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Grid,
  CircularProgress,
  Alert
} from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { ServiceFactory } from '@saps-golf/shared';

interface UpdateToolsProps {
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const UpdateTools: React.FC<UpdateToolsProps> = ({ setNotification }) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(false);
  const [updateResults, setUpdateResults] = useState<{
    success: boolean;
    message: string;
    details?: string;
  } | null>(null);

  // Initialize the TeamService using the service factory
  const teamService = useMemo(() => {
    const factory = new ServiceFactory(supabase);
    return factory.getTeamService();
  }, [supabase]);

  const handleUpdateRanks = async () => {
    setLoading(true);
    setUpdateResults(null);
    
    try {
      // Use the TeamService to update player ranks
      const result = await teamService.updateTeamPlayerRanks();
      
      setUpdateResults({
        success: result.success,
        message: result.message,
        details: result.updatedPlayers ? `Updated ${result.updatedPlayers} players across ${result.updatedTeams} teams.` : 'No updates were needed.'
      });
      
      setNotification({
        show: true,
        message: result.message,
        severity: result.success ? 'success' : 'error'
      });
    } catch (error: any) {
      console.error('Error updating ranks:', error);
      
      setUpdateResults({
        success: false,
        message: 'Failed to update ranks',
        details: error.message || 'An unknown error occurred'
      });
      
      setNotification({
        show: true,
        message: 'Failed to update ranks: ' + (error.message || 'Unknown error'),
        severity: 'error'
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <Typography variant="h6" gutterBottom>Update Tools</Typography>
      <Typography variant="body2" color="text.secondary" paragraph>
        These tools help you update and maintain your golf league data.
      </Typography>
      
      <Grid container spacing={3}>
        <Grid sx={{ gridColumn: { xs: 'span 12', md: 'span 6' } }}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="subtitle1" gutterBottom>Update Player Ranks</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              This will update all team player ranks based on their current handicap index.
              Players with the lowest index will be assigned rank 1, and so on.
            </Typography>
            
            <Button
              variant="contained"
              color="primary"
              startIcon={loading ? <CircularProgress size={20} color="inherit" /> : <RefreshIcon />}
              onClick={handleUpdateRanks}
              disabled={loading}
              fullWidth
              sx={{ mb: 2 }}
            >
              Update Ranks
            </Button>
            
            {updateResults && (
              <Alert 
                severity={updateResults.success ? "success" : "error"}
                sx={{ mt: 2 }}
              >
                <Typography variant="subtitle2">{updateResults.message}</Typography>
                {updateResults.details && (
                  <Typography variant="body2">{updateResults.details}</Typography>
                )}
              </Alert>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default UpdateTools;
