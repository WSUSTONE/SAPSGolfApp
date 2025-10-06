import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Grid,
  Paper,
  InputAdornment,
  Switch,
  Tooltip,
  Chip,
} from '@mui/material';
import {
  Add as AddIcon,
  Search as SearchIcon,
  People as PeopleIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Timeline as TimelineIcon,
} from '@mui/icons-material';
import ResponsiveTable, { TableColumn } from '../../common/ResponsiveTable';
import TableActions, { createEditAction, createDeleteAction } from '../../common/TableActions';
import ResponsiveDialog from '../../common/ResponsiveDialog';
import { ResponsiveTextField, ResponsiveFormGrid, FormActions } from '../../common/ResponsiveForm';
import { Player } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import PlayerRoundsManagement from './PlayerRoundsManagement';

const PlayerManagement: React.FC = () => {
  const { adminService, players, fetchData, showNotification, showConfirmDialog, handleDeleteItem } = useAdmin();
  const supabase = useSupabase();
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentPlayer, setCurrentPlayer] = useState<Partial<Player>>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'active' | 'inactive'>('all');
  
  // Rounds management state
  const [roundsDialogOpen, setRoundsDialogOpen] = useState(false);
  const [selectedPlayerForRounds, setSelectedPlayerForRounds] = useState<Player | null>(null);

  // Define table columns
  const playerColumns: TableColumn<Player>[] = [
    {
      id: 'name',
      label: 'Name',
      priority: 'high',
      minWidth: 150,
    },
    {
      id: 'email',
      label: 'Email',
      priority: 'high',
      minWidth: 200,
    },
    {
      id: 'index',
      label: 'Handicap',
      priority: 'medium',
      minWidth: 100,
      format: (value) => value || '-',
    },
    {
      id: 'is_active',
      label: 'Status',
      priority: 'high',
      align: 'center',
      minWidth: 120,
      format: (_, player) => (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1 }}>
          <Tooltip title={player.is_active ? 'Click to deactivate (exclude from draft)' : 'Click to activate (include in draft)'}>
            <Switch
              checked={player.is_active}
              onChange={() => handleToggleActive(player)}
              color="success"
              size="small"
            />
          </Tooltip>
          <Chip 
            label={player.is_active ? 'Active' : 'Inactive'} 
            color={player.is_active ? 'success' : 'default'}
            size="small"
          />
        </Box>
      ),
      mobileLabel: 'Status',
    },
  ];

  // Calculate counts
  const totalPlayers = players.length;
  const activePlayers = players.filter(p => p.is_active).length;
  const inactivePlayers = totalPlayers - activePlayers;

  // Filter players based on search term and active status
  const filteredPlayers = players.filter(player => {
    const matchesSearch = player.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      player.email?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesActiveFilter = 
      activeFilter === 'all' ? true :
      activeFilter === 'active' ? player.is_active :
      !player.is_active;
    
    return matchesSearch && matchesActiveFilter;
  });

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
          years_active: currentPlayer.years_active || null,
          is_active: true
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
      `Are you sure you want to delete "${name}"? This action cannot be undone.`,
      () => handleDeleteItem(id, 'player')
    );
  };

  // Handle rounds management
  const handleOpenRoundsDialog = (player: Player) => {
    setSelectedPlayerForRounds(player);
    setRoundsDialogOpen(true);
  };

  const handleCloseRoundsDialog = () => {
    setRoundsDialogOpen(false);
    setSelectedPlayerForRounds(null);
  };

  // Toggle player active status using RPC
  const handleToggleActive = async (player: Player) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }

    try {
      const { data, error } = await supabase.rpc('update_player_active_status' as any, {
        p_player_id: player.id,
        p_is_active: !player.is_active
      });

      if (error) throw error;

      const result = data as { success: boolean; error?: string };
      if (!result.success) {
        throw new Error(result.error || 'Failed to update player status');
      }

      await fetchData();
      showNotification(
        `${player.name} ${!player.is_active ? 'activated' : 'deactivated'} successfully`,
        'success'
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to toggle player status';
      showNotification(errorMessage, 'error');
    }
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

      {/* Stats Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={4}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
            <PeopleIcon sx={{ fontSize: 40, color: 'primary.main' }} />
            <Box>
              <Typography variant="h4">{totalPlayers}</Typography>
              <Typography variant="body2" color="text.secondary">Total Players</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
            <CheckCircleIcon sx={{ fontSize: 40, color: 'success.main' }} />
            <Box>
              <Typography variant="h4" color="success.main">{activePlayers}</Typography>
              <Typography variant="body2" color="text.secondary">Active Players</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={12} sm={4}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 2 }}>
            <CancelIcon sx={{ fontSize: 40, color: 'text.disabled' }} />
            <Box>
              <Typography variant="h4" color="text.secondary">{inactivePlayers}</Typography>
              <Typography variant="body2" color="text.secondary">Inactive Players</Typography>
            </Box>
          </Paper>
        </Grid>
      </Grid>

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

      {/* Filter Buttons */}
      <Box sx={{ mb: 2, display: 'flex', gap: 1 }}>
        <Chip
          label="All Players"
          icon={<PeopleIcon />}
          onClick={() => setActiveFilter('all')}
          color={activeFilter === 'all' ? 'primary' : 'default'}
          variant={activeFilter === 'all' ? 'filled' : 'outlined'}
        />
        <Chip
          label={`Active (${activePlayers})`}
          icon={<CheckCircleIcon />}
          onClick={() => setActiveFilter('active')}
          color={activeFilter === 'active' ? 'success' : 'default'}
          variant={activeFilter === 'active' ? 'filled' : 'outlined'}
        />
        <Chip
          label={`Inactive (${inactivePlayers})`}
          icon={<CancelIcon />}
          onClick={() => setActiveFilter('inactive')}
          color={activeFilter === 'inactive' ? 'default' : 'default'}
          variant={activeFilter === 'inactive' ? 'filled' : 'outlined'}
        />
      </Box>

      {/* Players Table */}
      <ResponsiveTable
        columns={playerColumns}
        data={filteredPlayers}
        keyField="id"
        emptyMessage="No players found"
        mobileCardTitle={(player) => player.name}
        mobileCardSubtitle={(player) => player.email}
        renderActions={(player) => (
          <TableActions
            actions={[
              createEditAction(() => handleOpenDialog(player)),
              {
                icon: <TimelineIcon />,
                label: 'Manage Rounds',
                onClick: () => handleOpenRoundsDialog(player),
                color: 'primary',
              },
              createDeleteAction(() => handleDeletePlayer(player.id, player.name)),
            ]}
          />
        )}
      />

      {/* Player Dialog */}
      <ResponsiveDialog
        open={openDialog}
        onClose={handleCloseDialog}
        title={editMode ? 'Edit Player' : 'Add Player'}
        actions={
          <FormActions
            onCancel={handleCloseDialog}
            onSubmit={handleSavePlayer}
            submitLabel="Save Player"
          />
        }
      >
        <ResponsiveFormGrid spacing={2}>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Name"
              value={currentPlayer.name || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, name: value })}
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Email"
              type="email"
              value={currentPlayer.email || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, email: value })}
              required
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Phone"
              type="tel"
              value={currentPlayer.phone || ''}
              onChange={(value) => setCurrentPlayer({ ...currentPlayer, phone: value })}
            />
          </Grid>
          <Grid item xs={12} sm={6}>
            <ResponsiveTextField
              label="Handicap Index"
              type="number"
              value={currentPlayer.index?.toString() || ''}
              onChange={(value) => setCurrentPlayer({ 
                ...currentPlayer, 
                index: parseFloat(value) || 0 
              })}
              placeholder="e.g., 12.5"
            />
          </Grid>
        </ResponsiveFormGrid>
      </ResponsiveDialog>

      {/* Player Rounds Management Dialog */}
      {selectedPlayerForRounds && (
        <PlayerRoundsManagement
          player={selectedPlayerForRounds}
          open={roundsDialogOpen}
          onClose={handleCloseRoundsDialog}
        />
      )}
    </Box>
  );
};

export default PlayerManagement;
