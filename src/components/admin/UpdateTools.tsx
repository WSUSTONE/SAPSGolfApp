import React, { useState } from 'react';
import {
  Typography,
  Box,
  Button,
  Paper,
  Grid,
  CircularProgress,
  Alert,
  Divider
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Update as UpdateIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';

interface UpdateToolsProps {
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const UpdateTools: React.FC<UpdateToolsProps> = ({ setNotification }) => {
  const [loading, setLoading] = useState(false);
  const [updateResults, setUpdateResults] = useState<{
    success: boolean;
    message: string;
    details?: string;
  } | null>(null);

  const handleUpdateRanks = async () => {
    setLoading(true);
    setUpdateResults(null);
    
    try {
      // Get the active season
      const { data: seasonData, error: seasonError } = await supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .single();
      
      if (seasonError) throw seasonError;
      if (!seasonData) throw new Error('No active season found');
      
      // Get all teams for the active season
      const { data: teams, error: teamsError } = await supabase
        .from('teams')
        .select(`
          id,
          name,
          team_players (
            id,
            player_id,
            rank,
            players (
              id,
              name,
              index
            )
          )
        `)
        .eq('season_id', seasonData.id);
      
      if (teamsError) throw teamsError;
      if (!teams || teams.length === 0) throw new Error('No teams found for the active season');
      
      console.log('Found teams:', teams);
      
      // Process each team
      let updatedTeams = 0;
      let updatedPlayers = 0;
      
      for (const team of teams) {
        if (!team.team_players || team.team_players.length === 0) continue;
        
        // Sort players by index (lowest to highest)
        const sortedPlayers = [...team.team_players].sort((a: any, b: any) => {
          const indexA = a.players?.index || 999;
          const indexB = b.players?.index || 999;
          return indexA - indexB;
        });
        
        // Check if ranks need updating
        let needsUpdate = false;
        const updates: Array<{
          id: string;
          player_id: string;
          rank: number;
          oldRank: number;
        }> = [];
        
        for (let i = 0; i < sortedPlayers.length; i++) {
          const player = sortedPlayers[i];
          const newRank = i + 1;
          
          if (player.rank !== newRank) {
            needsUpdate = true;
            updates.push({
              id: player.id,
              player_id: player.player_id,
              rank: newRank,
              oldRank: player.rank
            });
          }
        }
        
        if (needsUpdate) {
          console.log(`Updating ranks for team ${team.name}:`, updates);
          
          // To avoid unique constraint violations, we need to use a two-step approach:
          // 1. First, set all ranks to temporary negative values
          // 2. Then update to the final values
          
          // Step 1: Set all ranks to temporary negative values
          for (const update of updates) {
            const { error } = await supabase
              .from('team_players')
              .update({ rank: -update.rank }) // Temporary negative rank
              .eq('id', update.id);
            
            if (error) throw error;
          }
          
          // Step 2: Update to final values
          for (const update of updates) {
            const { error } = await supabase
              .from('team_players')
              .update({ rank: Math.abs(update.rank) }) // Convert back to positive
              .eq('id', update.id);
            
            if (error) throw error;
            updatedPlayers++;
          }
          
          updatedTeams++;
        }
      }
      
      setUpdateResults({
        success: true,
        message: `Successfully updated ranks for ${updatedTeams} teams and ${updatedPlayers} players.`,
        details: updatedPlayers > 0 ? 'Players have been re-ranked based on their current handicap index.' : 'All teams already had correct rankings.'
      });
      
      setNotification({
        show: true,
        message: `Successfully updated player ranks for ${updatedTeams} teams.`,
        severity: 'success'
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
