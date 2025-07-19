import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  InputAdornment,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
} from '@mui/icons-material';
import { Player } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';

const PlayerManagement: React.FC = () => {
  const { adminService, players, fetchData, showNotification, showConfirmDialog, handleDeleteItem } = useAdmin();
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentPlayer, setCurrentPlayer] = useState<Partial<Player>>({});
  const [searchTerm, setSearchTerm] = useState('');

  // Filter players based on search term
  const filteredPlayers = players.filter(player => 
    player.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    player.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Open dialog for adding or editing a player
  const handleOpenDialog = (player?: Player) => {
    if (player) {
      setCurrentPlayer({ ...player });
      setEditMode(true);
    } else {
      setCurrentPlayer({ name: '', email: '', index: 0 });
      setEditMode(false);
    }
    setOpenDialog(true);
  };

  // Close the dialog
  const handleCloseDialog = () => {
    setOpenDialog(false);
    setCurrentPlayer({});
  };

  // Save the player (create or update)
  const handleSavePlayer = async () => {
    if (!adminService) {
      showNotification('Admin service is not available', 'error');
      return;
    }

    // Validate required fields
    if (!currentPlayer.name || !currentPlayer.email) {
      showNotification('Name and email are required', 'error');
      return;
    }

    try {
      let result;
      
      if (editMode && currentPlayer.id) {
        // Update existing player
        result = await adminService.updatePlayer(
          currentPlayer.id,
          {
            name: currentPlayer.name,
            email: currentPlayer.email,
            index: currentPlayer.index || 0
          }
        );
      } else {
        // Create new player
        result = await adminService.createPlayer({
          name: currentPlayer.name,
          email: currentPlayer.email,
          index: currentPlayer.index || 0,
          phone: currentPlayer.phone || null,
          date_of_birth: currentPlayer.date_of_birth || null,
          years_active: currentPlayer.years_active || null
        });
      }

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to save player');
      }

      await fetchData();
      showNotification(
        `Player ${editMode ? 'updated' : 'created'} successfully`, 
        'success'
      );
      handleCloseDialog();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save player';
      showNotification(errorMessage, 'error');
    }
  };

  // Handle delete confirmation
  const handleDeletePlayer = (id: string, name: string) => {
    showConfirmDialog(
      'Delete Player',
      `Are you sure you want to delete ${name}? This action cannot be undone.`,
      () => handleDeleteItem(id, 'player')
    );
  };

  return (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5">Player Management</Typography>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add Player
        </Button>
      </Box>

      {/* Search bar */}
      <TextField
        fullWidth
        placeholder="Search players..."
        variant="outlined"
        margin="normal"
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
        value={searchTerm}
        onChange={(e) => setSearchTerm(e.target.value)}
        sx={{ mb: 2 }}
      />

      {/* Players Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Name</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Handicap</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredPlayers.length > 0 ? (
              filteredPlayers.map((player) => (
                <TableRow key={player.id}>
                  <TableCell>{player.name}</TableCell>
                  <TableCell>{player.email}</TableCell>
                  <TableCell>{player.index}</TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      onClick={() => handleOpenDialog(player)}
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => handleDeletePlayer(player.id, `${player.name}`)}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={4} align="center">
                  No players found
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Player Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog}>
        <DialogTitle>
          {editMode ? 'Edit Player' : 'Add Player'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Name"
                fullWidth
                value={currentPlayer.name || ''}
                onChange={(e) => setCurrentPlayer({ ...currentPlayer, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                label="Email"
                fullWidth
                value={currentPlayer.email || ''}
                onChange={(e) => setCurrentPlayer({ ...currentPlayer, email: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Phone"
                type="phone"
                fullWidth
                value={currentPlayer.phone || ''}
                onChange={(e) => setCurrentPlayer({ ...currentPlayer, phone: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Index"
                type="number"
                fullWidth
                InputProps={{ inputProps: { step: 0.1 } }}
                value={currentPlayer.index || 0}
                onChange={(e) => setCurrentPlayer({ 
                  ...currentPlayer, 
                  index: parseFloat(e.target.value) || 0 
                })}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button onClick={handleSavePlayer} variant="contained" color="primary">
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default PlayerManagement;
