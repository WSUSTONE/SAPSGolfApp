import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemAvatar,
  Avatar,
  Chip,
  TextField,
  InputAdornment,
  Alert,
  Divider,
} from '@mui/material';
import {
  Search as SearchIcon,
  Person as PersonIcon,
  Add as AddIcon,
  Remove as RemoveIcon,
} from '@mui/icons-material';
import { Player, Season } from '@saps-golf/core';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface IndividualSeasonSetupProps {
  season: Season;
  onClose: () => void;
  onComplete: () => void;
}

const IndividualSeasonSetup: React.FC<IndividualSeasonSetupProps> = ({
  season,
  onClose,
  onComplete,
}) => {
  const { players, showNotification } = useAdmin();
  const supabase = useSupabase();
  
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [selectedPlayers, setSelectedPlayers] = useState<Player[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isCreatingTeams, setIsCreatingTeams] = useState(false);

  // Initialize available players (all players not already in this season)
  useEffect(() => {
    const initializePlayers = async () => {
      if (!supabase || !season.id) return;

      try {
        // Get players already in this season
        const { data: existingTeamPlayers } = await supabase
          .from('team_players')
          .select('player_id, teams!inner(season_id)')
          .eq('teams.season_id', season.id);

        const existingPlayerIds = new Set(
          existingTeamPlayers?.map(tp => tp.player_id) || []
        );

        // Filter out players already in this season (show all players, not just active)
        const available = players.filter(
          player => !existingPlayerIds.has(player.id)
        );

        setAvailablePlayers(available);

        // If there are existing players, load them into selected
        if (existingPlayerIds.size > 0) {
          const existing = players.filter(player => existingPlayerIds.has(player.id));
          setSelectedPlayers(existing);
        }
      } catch (error) {
        console.error('Error loading season players:', error);
        showNotification('Error loading season players', 'error');
      }
    };

    initializePlayers();
  }, [supabase, season.id, players, showNotification]);

  // Filter available players by search term
  const filteredAvailablePlayers = availablePlayers.filter(player =>
    player.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Quick add/remove functions
  const addPlayer = (player: Player) => {
    setAvailablePlayers(prev => prev.filter(p => p.id !== player.id));
    setSelectedPlayers(prev => [...prev, player]);
  };

  const removePlayer = (player: Player) => {
    setSelectedPlayers(prev => prev.filter(p => p.id !== player.id));
    setAvailablePlayers(prev => [...prev, player]);
  };

  // Create single-player teams for selected players
  const handleCreateTeams = async () => {
    if (selectedPlayers.length < 2) {
      showNotification('Need at least 2 players for individual season', 'error');
      return;
    }

    setIsCreatingTeams(true);

    try {
      // Use RPC function to create single-player teams (bypasses RLS)
      const playerIds = selectedPlayers.map(p => p.id);
      
      const { data: teamCount, error } = await (supabase as any).rpc(
        'create_individual_season_teams',
        {
          p_season_id: season.id,
          p_player_ids: playerIds
        }
      );

      if (error) throw error;

      showNotification(
        `Successfully created ${teamCount} single-player teams for individual season!`,
        'success'
      );
      onComplete();
    } catch (error) {
      console.error('Error creating individual teams:', error);
      showNotification(
        `Error creating teams: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'error'
      );
    } finally {
      setIsCreatingTeams(false);
    }
  };

  return (
    <Box sx={{ p: 3, maxHeight: '80vh', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
      <Typography variant="h5" gutterBottom>
        Setup Individual Season: {season.name}
      </Typography>
      
      <Alert severity="info" sx={{ mb: 2 }}>
        Click "Add" to move players from "Available" to "Selected" to choose participants for this individual season.
        Each player will compete head-to-head against others.
      </Alert>

      <Box sx={{ mb: 2 }}>
        <TextField
          placeholder="Search available players..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          size="small"
          sx={{ width: 300 }}
        />
      </Box>

      <Box sx={{ display: 'flex', gap: 2, flex: 1, overflow: 'hidden' }}>
        {/* Available Players */}
        <Paper sx={{ flex: 1, p: 2, display: 'flex', flexDirection: 'column' }}>
          <Typography variant="h6" gutterBottom>
            Available Players ({filteredAvailablePlayers.length})
          </Typography>
          <Box sx={{ flex: 1, overflow: 'auto', minHeight: 200 }}>
            <List dense>
              {filteredAvailablePlayers.map((player) => (
                <ListItem
                  key={player.id}
                  sx={{
                    mb: 1,
                    backgroundColor: 'background.paper',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 1,
                    '&:hover': { backgroundColor: 'action.hover' },
                  }}
                >
                  <ListItemAvatar>
                    <Avatar>
                      <PersonIcon />
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={player.name}
                    secondary={`Index: ${player.index || 'N/A'}`}
                  />
                  <Button
                    variant="contained"
                    size="small"
                    startIcon={<AddIcon />}
                    onClick={() => addPlayer(player)}
                  >
                    Add
                  </Button>
                </ListItem>
              ))}
            </List>
          </Box>
        </Paper>

        {/* Selected Players */}
        <Paper sx={{ flex: 1, p: 2, display: 'flex', flexDirection: 'column' }}>
          <Typography variant="h6" gutterBottom>
            Selected Players ({selectedPlayers.length})
          </Typography>
          <Box sx={{ flex: 1, overflow: 'auto', minHeight: 200 }}>
            <List dense>
              {selectedPlayers.map((player) => (
                <ListItem
                  key={player.id}
                  sx={{
                    mb: 1,
                    backgroundColor: 'success.lighter',
                    border: 1,
                    borderColor: 'success.main',
                    borderRadius: 1,
                    '&:hover': { backgroundColor: 'success.light' },
                  }}
                >
                  <ListItemAvatar>
                    <Avatar sx={{ bgcolor: 'success.main' }}>
                      <PersonIcon />
                    </Avatar>
                  </ListItemAvatar>
                  <ListItemText
                    primary={player.name}
                    secondary={`Index: ${player.index || 'N/A'}`}
                  />
                  <Button
                    size="small"
                    color="error"
                    startIcon={<RemoveIcon />}
                    onClick={() => removePlayer(player)}
                  >
                    Remove
                  </Button>
                </ListItem>
              ))}
            </List>
          </Box>
        </Paper>
      </Box>

      <Divider sx={{ my: 2 }} />

      {/* Summary and Actions */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Box>
          <Chip 
            label={`${selectedPlayers.length} players selected`} 
            color={selectedPlayers.length >= 2 ? 'success' : 'default'}
            sx={{ mr: 1 }}
          />
          {selectedPlayers.length >= 2 && (
            <Chip 
              label={`${(selectedPlayers.length * (selectedPlayers.length - 1)) / 2} total matches`}
              color="info"
            />
          )}
        </Box>
        
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleCreateTeams}
            disabled={selectedPlayers.length < 2 || isCreatingTeams}
          >
            {isCreatingTeams ? 'Creating Teams...' : 'Create Individual Season'}
          </Button>
        </Box>
      </Box>
    </Box>
  );
};

export default IndividualSeasonSetup;
