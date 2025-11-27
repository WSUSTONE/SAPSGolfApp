import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  List,
  ListItemButton,
  ListItemText,
  ListItemAvatar,
  Avatar,
  TextField,
  InputAdornment,
  Typography,
  CircularProgress,
  Box,
  Chip,
} from '@mui/material';
import { Search as SearchIcon, Person as PersonIcon } from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { useSupabase } from '../../contexts/SupabaseContext';
import { Player } from '@saps-golf/shared';

interface PlayerImpersonationDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Dialog that allows admins to select a player to impersonate.
 * Only shows players who have linked accounts (auth mappings).
 */
export const PlayerImpersonationDialog: React.FC<PlayerImpersonationDialogProps> = ({
  open,
  onClose,
}) => {
  const { impersonatePlayer, isAdmin, player: currentPlayer } = useAuth();
  const supabase = useSupabase();
  const [players, setPlayers] = useState<Player[]>([]);
  const [filteredPlayers, setFilteredPlayers] = useState<Player[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  useEffect(() => {
    if (open && isAdmin) {
      fetchPlayersWithAccounts();
    }
  }, [open, isAdmin]);

  useEffect(() => {
    if (searchTerm.trim() === '') {
      setFilteredPlayers(players);
    } else {
      const term = searchTerm.toLowerCase();
      setFilteredPlayers(
        players.filter(
          (p) =>
            p.name?.toLowerCase().includes(term) ||
            p.email?.toLowerCase().includes(term)
        )
      );
    }
  }, [searchTerm, players]);

  const fetchPlayersWithAccounts = async () => {
    setLoading(true);
    try {
      // Fetch all players for impersonation - admins can view as any player
      const { data: allPlayers, error } = await supabase
        .from('players')
        .select('*')
        .order('name');

      if (error) throw error;

      // Exclude current player from the list
      const otherPlayers = (allPlayers || []).filter(
        (p) => p.id !== currentPlayer?.id
      );

      console.log(`Found ${otherPlayers.length} players available for impersonation`);
      setPlayers(otherPlayers);
      setFilteredPlayers(otherPlayers);
    } catch (error) {
      console.error('Failed to fetch players:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPlayer = (playerId: string) => {
    setSelectedPlayerId(playerId);
  };

  const handleImpersonate = async () => {
    if (selectedPlayerId) {
      await impersonatePlayer(selectedPlayerId);
      onClose();
    }
  };

  const handleClose = () => {
    setSearchTerm('');
    setSelectedPlayerId(null);
    onClose();
  };

  if (!isAdmin) {
    return null;
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PersonIcon color="primary" />
          <Typography variant="h6">Impersonate Player</Typography>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          View the app as another player for debugging purposes
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        <TextField
          fullWidth
          placeholder="Search by name or email..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon />
              </InputAdornment>
            ),
          }}
          sx={{ mb: 2 }}
        />

        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress />
          </Box>
        ) : filteredPlayers.length === 0 ? (
          <Typography color="text.secondary" align="center" sx={{ py: 4 }}>
            {searchTerm
              ? 'No players match your search'
              : 'No players with linked accounts found'}
          </Typography>
        ) : (
          <List sx={{ maxHeight: 400, overflow: 'auto' }}>
            {filteredPlayers.map((player) => (
              <ListItemButton
                key={player.id}
                selected={selectedPlayerId === player.id}
                onClick={() => handleSelectPlayer(player.id)}
                sx={{
                  borderRadius: 1,
                  mb: 0.5,
                  border: selectedPlayerId === player.id ? 2 : 0,
                  borderColor: 'primary.main',
                }}
              >
                <ListItemAvatar>
                  <Avatar sx={{ bgcolor: 'primary.main' }}>
                    {player.name?.charAt(0).toUpperCase() || '?'}
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary={player.name}
                  secondary={
                    <Box component="span" sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                      {player.email && (
                        <Typography variant="caption" component="span">
                          {player.email}
                        </Typography>
                      )}
                      {player.index !== null && player.index !== undefined && (
                        <Chip
                          label={`HCP: ${player.index.toFixed(1)}`}
                          size="small"
                          variant="outlined"
                          sx={{ height: 18, fontSize: '0.65rem' }}
                        />
                      )}
                    </Box>
                  }
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose}>Cancel</Button>
        <Button
          variant="contained"
          onClick={handleImpersonate}
          disabled={!selectedPlayerId}
        >
          Impersonate
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PlayerImpersonationDialog;
