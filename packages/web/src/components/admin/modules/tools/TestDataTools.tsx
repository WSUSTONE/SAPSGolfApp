import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  Grid,
  Divider,
  Card,
  CardHeader,
  CardContent,
  CardActions,
  Alert,
  AlertTitle,
} from '@mui/material';
import { useAdmin } from '../../../../contexts/AdminContext';

const TestDataTools: React.FC = () => {
  const { adminService, showNotification, showConfirmDialog, setLoading, fetchData } = useAdmin();
  const [cleanupStatus, setCleanupStatus] = useState<string | null>(null);

  // Reset a season by removing matches but keeping teams
  const handleResetSeason = () => {
    showConfirmDialog(
      'Reset Season Data',
      'This will delete all match data for the selected season but keep teams intact. Are you sure?',
      async () => {
        if (!adminService) return;

        setLoading(true);
        try {
          // Execute the reset
          await adminService.resetSeason();
          await fetchData();
          showNotification('Season data has been reset successfully', 'success');
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : 'Failed to reset season data';
          showNotification(errorMessage, 'error');
        } finally {
          setLoading(false);
        }
      }
    );
  };

  // Clean up orphaned players
  const handleCleanupOrphanedPlayers = async () => {
    if (!adminService) return;

    setLoading(true);
    setCleanupStatus('Cleaning up orphaned players...');
    try {
      await adminService.cleanupOrphanedPlayers();
      await fetchData();
      showNotification('Orphaned players cleaned up successfully', 'success');
      setCleanupStatus('Orphaned players have been removed successfully.');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to clean up orphaned players';
      showNotification(errorMessage, 'error');
      setCleanupStatus('Error cleaning up orphaned players.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Admin Tools
      </Typography>
      
      <Alert severity="warning" sx={{ mb: 3 }}>
        <AlertTitle>Caution</AlertTitle>
        These tools modify application data. Use with care as some actions cannot be undone.
      </Alert>
      
      <Grid container spacing={3}>
        {/* Data Management Tools */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardHeader title="Data Management" />
            <Divider />
            <CardContent>
              <Typography variant="body1" gutterBottom>
                Reset the current season's match data while preserving team information.
              </Typography>
            </CardContent>
            <CardActions>
              <Button
                variant="contained"
                color="warning"
                onClick={handleResetSeason}
              >
                Reset Season Data
              </Button>
            </CardActions>
          </Card>
        </Grid>
        
        {/* Cleanup Tools */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardHeader title="Data Cleanup" />
            <Divider />
            <CardContent>
              <Typography variant="body1" gutterBottom>
                Remove orphaned players that are not associated with any team.
              </Typography>
              
              {cleanupStatus && (
                <Alert 
                  severity={cleanupStatus.includes('Error') ? 'error' : 'success'}
                  sx={{ mt: 2 }}
                >
                  {cleanupStatus}
                </Alert>
              )}
            </CardContent>
            <CardActions>
              <Button
                variant="contained"
                color="info"
                onClick={handleCleanupOrphanedPlayers}
              >
                Clean Orphaned Players
              </Button>
            </CardActions>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default TestDataTools;
