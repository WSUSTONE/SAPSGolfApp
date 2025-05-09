import React, { useState } from 'react';
import {
  Typography,
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Grid,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Cancel as CancelIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';

interface PlayerManagementProps {
  players: any[];
  onPlayerUpdated: () => void;
  onDeleteConfirm: (type: string, id: string, name: string) => void;
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const PlayerManagement: React.FC<PlayerManagementProps> = ({
  players,
  onPlayerUpdated,
  onDeleteConfirm,
  setNotification
}) => {
  // Dialog state
  const [playerDialog, setPlayerDialog] = useState(false);
  
  // Form state
  const [playerForm, setPlayerForm] = useState({
    id: '',
    name: '',
    email: '',
    phone: '',
    index: 0,
    dateOfBirth: '',
    yearsActive: 0,
    isActive: true
  });

  const handleOpenPlayerDialog = (player?: any) => {
    if (player) {
      setPlayerForm({
        id: player.id,
        name: player.name,
        email: player.email,
        phone: player.phone || '',
        index: player.index || 0,
        dateOfBirth: player.date_of_birth || '',
        yearsActive: player.years_active || 0,
        isActive: player.is_active
      });
    } else {
      setPlayerForm({
        id: '',
        name: '',
        email: '',
        phone: '',
        index: 0,
        dateOfBirth: '',
        yearsActive: 0,
        isActive: true
      });
    }
    setPlayerDialog(true);
  };

  const handleSavePlayer = async () => {
    try {
      const { id, ...playerData } = playerForm;
      
      // Validate form
      if (!playerData.name || !playerData.email) {
        throw new Error('Name and email are required');
      }
      
      let error;
      
      if (id) {
        // Update existing player
        ({ error } = await supabase
          .from('players')
          .update({
            name: playerData.name,
            email: playerData.email,
            phone: playerData.phone,
            index: playerData.index,
            date_of_birth: playerData.dateOfBirth,
            years_active: playerData.yearsActive,
            is_active: playerData.isActive
          })
          .eq('id', id));
      } else {
        // Create new player
        ({ error } = await supabase
          .from('players')
          .insert({
            name: playerData.name,
            email: playerData.email,
            phone: playerData.phone,
            index: playerData.index,
            date_of_birth: playerData.dateOfBirth,
            years_active: playerData.yearsActive,
            is_active: playerData.isActive
          }));
      }
      
      if (error) throw error;
      
      setNotification({
        show: true,
        message: `Player ${id ? 'updated' : 'created'} successfully`,
        severity: 'success'
      });
      
      setPlayerDialog(false);
      // Refresh data
      onPlayerUpdated();
    } catch (error: any) {
      console.error('Error saving player:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to save player',
        severity: 'error'
      });
    }
  };

  const filterPlayers = (searchQuery: string) => {
    if (!searchQuery) return players;
    return players.filter(player => 
      player.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      player.email.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  return (
    <>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => handleOpenPlayerDialog()}
        >
          Add Player
        </Button>
      </Box>

      <List>
        {players.map((player) => (
          <React.Fragment key={player.id}>
            <ListItem>
              <Box sx={{ flexGrow: 1 }}>
                <Typography variant="body1">{player.name}</Typography>
                <Typography component="span" variant="body2" sx={{ display: 'block' }}>
                  Email: {player.email} | Index: {player.index} | Years Active: {player.years_active}
                </Typography>
                <Box sx={{ mt: 1 }}>
                  <Chip
                    label={player.is_active ? 'Active' : 'Inactive'}
                    color={player.is_active ? 'success' : 'default'}
                    size="small"
                  />
                </Box>
              </Box>
              <ListItemSecondaryAction>
                <IconButton edge="end" onClick={() => handleOpenPlayerDialog(player)}>
                  <EditIcon />
                </IconButton>
                <IconButton edge="end" onClick={() => onDeleteConfirm('player', player.id, player.name)}>
                  <DeleteIcon />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
            <Divider />
          </React.Fragment>
        ))}
      </List>

      {/* Player Dialog */}
      <Dialog open={playerDialog} onClose={() => setPlayerDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{playerForm.id ? 'Edit Player' : 'Add Player'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Name"
                value={playerForm.name}
                onChange={(e) => setPlayerForm({ ...playerForm, name: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Email"
                value={playerForm.email}
                onChange={(e) => setPlayerForm({ ...playerForm, email: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Phone"
                value={playerForm.phone}
                onChange={(e) => setPlayerForm({ ...playerForm, phone: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Index"
                type="number"
                value={playerForm.index}
                onChange={(e) => setPlayerForm({ ...playerForm, index: parseFloat(e.target.value) })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Date of Birth"
                type="date"
                value={playerForm.dateOfBirth}
                onChange={(e) => setPlayerForm({ ...playerForm, dateOfBirth: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Years Active"
                type="number"
                value={playerForm.yearsActive}
                onChange={(e) => setPlayerForm({ ...playerForm, yearsActive: parseInt(e.target.value) })}
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={playerForm.isActive}
                  label="Status"
                  onChange={(e) => setPlayerForm({ ...playerForm, isActive: e.target.value === 'true' })}
                >
                  <MenuItem value="true">Active</MenuItem>
                  <MenuItem value="false">Inactive</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPlayerDialog(false)} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button onClick={handleSavePlayer} color="primary" startIcon={<SaveIcon />}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default PlayerManagement;
