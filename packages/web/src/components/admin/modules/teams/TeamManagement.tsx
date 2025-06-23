import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Grid,
  Paper,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Divider,
  Chip,
  Card,
  CardContent,
  CardHeader,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
} from '@mui/icons-material';
import { Team, Player, TeamPlayer } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';

// Define a combined player with position type
type PlayerWithPosition = Player & { position: number };

const TeamManagement: React.FC = () => {
  // Get all values from context
  const {
    adminService,
    teams = [],
    players = [],
    seasons = [],
    fetchData,
    showNotification,
    showConfirmDialog,
    handleDeleteItem
  } = useAdmin();
  
  // State variables
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<Partial<Team>>({});
  const [selectedPlayers, setSelectedPlayers] = useState<TeamPlayer[]>([]);
  const [teamPlayers, setTeamPlayers] = useState<Record<string, Player[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<string>('');

  // Effect to load team players when teams change
  useEffect(() => {
    const fetchTeamPlayers = async () => {
      if (!adminService) return;
      
      const teamPlayersMap: Record<string, Player[]> = {};
      
      for (const team of teams) {
        const result = await adminService.getTeamPlayers(team.id);
        if (result.success && result.data) {
                  // Access player data from the nested player property returned by the API
          console.log('Team player data:', JSON.stringify(result.data, null, 2));
          
          const teamPlayersList = result.data.map(tp => {
            // Player data is nested under a 'player' property in team_players
            if (!tp.player) return null;
            
            // Handle both name formats (unified name field or first_name/last_name fields)
            let playerName = '';
            if (tp.player.name) {
              playerName = tp.player.name;
            } else if (tp.player.first_name || tp.player.last_name) {
              playerName = `${tp.player.first_name || ''} ${tp.player.last_name || ''}`.trim();
            }
            
            return {
              id: tp.player_id,
              name: playerName,
              email: tp.player.email || '',
              phone: tp.player.phone || null,
              index: tp.player.index || 0,
              date_of_birth: tp.player.date_of_birth || null,
              created_at: tp.player.created_at || null,
              updated_at: tp.player.updated_at || null,
              position: tp.position,
            } as PlayerWithPosition;
          }).filter(Boolean) as PlayerWithPosition[];
          
          // Sort by position
          teamPlayersList.sort((a, b) => a.position - b.position);
          
          teamPlayersMap[team.id] = teamPlayersList;
        }
      }
      
      setTeamPlayers(teamPlayersMap);
    };
    
    if (teams.length > 0 && players.length > 0) {
      fetchTeamPlayers();
    }
  }, [teams, players, adminService]);

  // Filter teams by selected season
  const filteredTeams = selectedSeason 
    ? teams.filter(team => team.season_id === selectedSeason)
    : teams;

  // Open dialog for adding or editing a team
  const handleOpenTeamDialog = async (team?: Team) => {
    if (!adminService) return;
    
    if (team) {
      setCurrentTeam({ ...team });
      setEditMode(true);
      
      // Fetch existing team players
      const result = await adminService.getTeamPlayers(team.id);
      if (result.success && result.data) {
        setSelectedPlayers(result.data.map(tp => ({
          id: tp.id,
          player_id: tp.player_id,
          position: tp.position,
          team_id: tp.team_id
        })));
      } else {
        setSelectedPlayers([]);
      }
    } else {
      setCurrentTeam({ name: '', season_id: selectedSeason || '' });
      setEditMode(false);
      setSelectedPlayers([]);
    }
    
    setOpenTeamDialog(true);
  };

  // Close the team dialog
  const handleCloseTeamDialog = () => {
    setOpenTeamDialog(false);
    setCurrentTeam({});
    setSelectedPlayers([]);
  };

  // Add player to team
  const handleAddPlayerToTeam = (playerId: string) => {
    // Find the highest position
    const maxPosition = selectedPlayers.length > 0
      ? Math.max(...selectedPlayers.map(p => p.position))
      : 0;
    
    // Add player with the next position
    setSelectedPlayers([
      ...selectedPlayers,
      { id: '', player_id: playerId, position: maxPosition + 1, team_id: currentTeam.id || '' }
    ]);
  };

  // Remove player from team
  const handleRemovePlayerFromTeam = (playerId: string) => {
    setSelectedPlayers(selectedPlayers.filter(p => p.player_id !== playerId));
  };

  // Save the team (create or update)
  const handleSaveTeam = async () => {
    if (!adminService) {
      if (showNotification) {
        showNotification('Admin service is not available', 'error');
      }
      return;
    }

    // Validate required fields
    if (!currentTeam.name || !currentTeam.season_id) {
      if (showNotification) {
        showNotification('Team name and season are required', 'error');
      }
      return;
    }

    try {
      const result = await adminService.saveTeam(
        {
          id: currentTeam.id,
          name: currentTeam.name,
          season_id: currentTeam.season_id
        },
        selectedPlayers
      );

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to save team');
      }

      await fetchData();
      if (showNotification) {
        showNotification(`Team ${editMode ? 'updated' : 'created'} successfully`, 'success');
      }
      handleCloseTeamDialog();
    } catch (error) {
      if (showNotification) {
        showNotification(error instanceof Error ? error.message : 'Failed to save team', 'error');
      }
    }
  };

  // Handle delete confirmation
  const handleDeleteTeam = (id: string, name: string) => {
    // Using the context-based approach
    showConfirmDialog(
      'Delete Team',
      `Are you sure you want to delete team "${name}"? This action cannot be undone.`,
      () => handleDeleteItem(id, 'team')
    );
  };

  // Get available players (not already selected)
  const availablePlayers = players.filter(player => 
    !selectedPlayers.some(sp => sp.player_id === player.id)
  );

  return (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5">Team Management</Typography>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => handleOpenTeamDialog()}
          disabled={!selectedSeason}
        >
          Add Team
        </Button>
      </Box>

      {/* Season filter */}
      <FormControl fullWidth margin="normal" sx={{ mb: 3 }}>
        <InputLabel id="season-select-label">Filter by Season</InputLabel>
        <Select
          labelId="season-select-label"
          value={selectedSeason}
          label="Filter by Season"
          onChange={(e) => setSelectedSeason(e.target.value)}
        >
          <MenuItem value="">
            <em>All Seasons</em>
          </MenuItem>
          {seasons.map((season) => (
            <MenuItem key={season.id} value={season.id}>
              {season.name} {season.is_active ? '(Active)' : ''}
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {/* Teams list */}
      <Grid container spacing={3}>
        {filteredTeams && filteredTeams.length > 0 ? (
          filteredTeams.map((team) => {
            const teamPlayerList = teamPlayers[team.id] || [];
            const seasonName = seasons.find(s => s.id === team.season_id)?.name || 'Unknown Season';
            
            return (
              <Grid item xs={12} md={6} key={team.id}>
                <Card>
                  <CardHeader
                    title={team.name}
                    subheader={`Season: ${seasonName}`}
                    action={
                      <Box>
                        <IconButton onClick={() => handleOpenTeamDialog(team)}>
                          <EditIcon />
                        </IconButton>
                        <IconButton onClick={() => handleDeleteTeam(team.id, team.name)}>
                          <DeleteIcon />
                        </IconButton>
                      </Box>
                    }
                  />
                  <Divider />
                  <CardContent>
                    <Typography variant="subtitle2">
                      Players ({teamPlayerList.length})
                    </Typography>
                    {teamPlayerList.length > 0 ? (
                      <List dense>
                        {teamPlayerList.map((player: any) => (
                          <ListItem key={player.id}>
                            <ListItemText
                              primary={player.name}
                              secondary={`Position: ${player.position}`}
                            />
                          </ListItem>
                        ))}
                      </List>
                    ) : (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        No players assigned
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </Grid>
            );
          })
        ) : (
          <Grid item xs={12}>
            <Paper sx={{ p: 2, textAlign: 'center' }}>
              <Typography>No teams found</Typography>
            </Paper>
          </Grid>
        )}
      </Grid>

      {/* Team Dialog */}
      <Dialog 
        open={openTeamDialog} 
        onClose={handleCloseTeamDialog}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          {editMode ? 'Edit Team' : 'Add Team'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={3} sx={{ mt: 0 }}>
            {/* Team Details */}
            <Grid item xs={12}>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    label="Team Name"
                    fullWidth
                    value={currentTeam.name || ''}
                    onChange={(e) => setCurrentTeam({ ...currentTeam, name: e.target.value })}
                    margin="normal"
                  />
                </Grid>
                <Grid item xs={12}>
                  <FormControl fullWidth margin="normal">
                    <InputLabel>Season</InputLabel>
                    <Select
                      value={currentTeam.season_id || ''}
                      label="Season"
                      onChange={(e) => setCurrentTeam({ ...currentTeam, season_id: e.target.value })}
                      disabled={editMode} // Can't change season for existing team
                    >
                      {seasons.map((season) => (
                        <MenuItem key={season.id} value={season.id}>
                          {season.name} {season.is_active ? '(Active)' : ''}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
            </Grid>

            {/* Player Assignment */}
            <Grid item xs={12}>
              <Divider sx={{ my: 2 }}>
                <Chip label="Players" />
              </Divider>
            </Grid>
            
            {/* Selected Players */}
            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Selected Players
              </Typography>
              <Paper sx={{ p: 2, height: 300, overflow: 'auto' }}>
                {selectedPlayers.length > 0 ? (
                  <List dense>
                    {selectedPlayers
                      .map(sp => {
                        const player = players.find(p => p.id === sp.player_id);
                        return player ? { ...player, position: sp.position } : null;
                      })
                      .filter(Boolean)
                      .sort((a: any, b: any) => a.position - b.position)
                      .map((player: any) => (
                        <ListItem key={player.id}>
                          <ListItemText
                            primary={`${player.first_name} ${player.last_name}`}
                            secondary={`Position: ${player.position}`}
                          />
                          <ListItemSecondaryAction>
                            <IconButton
                              edge="end"
                              onClick={() => handleRemovePlayerFromTeam(player.id)}
                            >
                              <PersonRemoveIcon />
                            </IconButton>
                          </ListItemSecondaryAction>
                        </ListItem>
                      ))}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mt: 5 }}>
                    No players selected
                  </Typography>
                )}
              </Paper>
            </Grid>
            
            {/* Available Players */}
            <Grid item xs={12} md={6}>
              <Typography variant="subtitle1" gutterBottom>
                Available Players
              </Typography>
              <Paper sx={{ p: 2, height: 300, overflow: 'auto' }}>
                {availablePlayers.length > 0 ? (
                  <List dense>
                    {availablePlayers.map(player => (
                      <ListItem key={player.id}>
                        <ListItemText
                          primary={player.name}
                          secondary={player.email}
                        />
                        <ListItemSecondaryAction>
                          <IconButton
                            edge="end"
                            onClick={() => handleAddPlayerToTeam(player.id)}
                          >
                            <PersonAddIcon />
                          </IconButton>
                        </ListItemSecondaryAction>
                      </ListItem>
                    ))}
                  </List>
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', mt: 5 }}>
                    No more available players
                  </Typography>
                )}
              </Paper>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseTeamDialog}>Cancel</Button>
          <Button onClick={handleSaveTeam} variant="contained" color="primary">
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TeamManagement;
