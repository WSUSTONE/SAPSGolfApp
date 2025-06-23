import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  CircularProgress,
  Paper,
  List,
  ListItem,
  ListItemText,
  Divider,
  Alert,
  Chip
} from '@mui/material';
import { useSupabase } from '../../contexts/SupabaseContext';

const CleanupTools = () => {
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [orphanedStats, setOrphanedStats] = useState<any[]>([]);
  const [cleanupComplete, setCleanupComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const supabase = useSupabase();

  // Find player statistics that reference seasons that no longer exist
  const findOrphanedStats = async () => {
    try {
      setScanning(true);
      setError(null);
      setOrphanedStats([]);
      setCleanupComplete(false);

      // Step 1: Get all seasons
      const { data: seasons, error: seasonError } = await supabase
        .from('seasons')
        .select('id');
      
      if (seasonError) throw seasonError;
      
      const seasonIds = seasons?.map(season => season.id) || [];
      
      // Step 2: Find player statistics with season_id not in the list of valid seasons
      const { data: orphanedPlayerStats, error: statsError } = await supabase
        .from('player_statistics')
        .select('*, player:players(name)')
        .not('season_id', 'in', `(${seasonIds.map(id => `'${id}'`).join(',')})`)
        .order('season_id');
      
      if (statsError) throw statsError;
      
      setOrphanedStats(orphanedPlayerStats || []);
    } catch (error: any) {
      console.error('Error finding orphaned stats:', error);
      setError(error.message || 'Failed to scan for orphaned player statistics');
    } finally {
      setScanning(false);
    }
  };

  // Clean up orphaned player statistics
  const cleanupOrphanedStats = async () => {
    if (orphanedStats.length === 0) return;
    
    try {
      setLoading(true);
      setError(null);
      
      // Delete all orphaned statistics
      const orphanedIds = orphanedStats.map(stat => stat.id);
      
      const { error: deleteError } = await supabase
        .from('player_statistics')
        .delete()
        .in('id', orphanedIds);
      
      if (deleteError) throw deleteError;
      
      setOrphanedStats([]);
      setCleanupComplete(true);
    } catch (error: any) {
      console.error('Error cleaning up orphaned stats:', error);
      setError(error.message || 'Failed to clean up orphaned player statistics');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper sx={{ p: 3, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        Player Statistics Cleanup
      </Typography>
      
      <Typography variant="body2" color="text.secondary" paragraph>
        Use this tool to find and remove player statistics that reference seasons that have been deleted.
        This helps maintain database integrity and prevents errors in the leaderboard display.
      </Typography>
      
      <Box sx={{ display: 'flex', gap: 2, mb: 3 }}>
        <Button 
          variant="outlined" 
          onClick={findOrphanedStats} 
          disabled={scanning || loading}
        >
          {scanning ? <CircularProgress size={24} sx={{ mr: 1 }} /> : null}
          Scan for Orphaned Stats
        </Button>
        
        <Button 
          variant="contained" 
          color="primary" 
          onClick={cleanupOrphanedStats}
          disabled={orphanedStats.length === 0 || loading || scanning}
        >
          {loading ? <CircularProgress size={24} sx={{ mr: 1 }} color="inherit" /> : null}
          Clean Up {orphanedStats.length > 0 ? `(${orphanedStats.length})` : ''}
        </Button>
      </Box>
      
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      
      {cleanupComplete && (
        <Alert severity="success" sx={{ mb: 2 }}>
          Cleanup completed successfully! All orphaned player statistics have been removed.
        </Alert>
      )}
      
      {orphanedStats.length > 0 ? (
        <Box>
          <Typography variant="subtitle1" sx={{ mb: 1 }}>
            Found {orphanedStats.length} orphaned player statistics:
          </Typography>
          
          <List sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 1 }}>
            {orphanedStats.map((stat, index) => (
              <React.Fragment key={stat.id}>
                {index > 0 && <Divider />}
                <ListItem>
                  <ListItemText
                    primary={
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <span>{stat.player?.name || 'Unknown Player'}</span>
                        <Chip 
                          size="small" 
                          label={`Season ID: ${stat.season_id}`} 
                          color="error" 
                          variant="outlined" 
                        />
                      </Box>
                    }
                    secondary={`Rank: ${stat.rank}, Total Points: ${stat.total_points}, Matches: ${stat.matches_played}`}
                  />
                </ListItem>
              </React.Fragment>
            ))}
          </List>
        </Box>
      ) : scanning ? (
        <Typography variant="body2" color="text.secondary">
          Scanning for orphaned player statistics...
        </Typography>
      ) : orphanedStats.length === 0 && !cleanupComplete && !scanning ? (
        <Typography variant="body2" color="text.secondary">
          Click "Scan for Orphaned Stats" to check for player statistics that reference deleted seasons.
        </Typography>
      ) : null}
    </Paper>
  );
};

export default CleanupTools;
