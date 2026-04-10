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
import AdminHero from '../../common/AdminHero';
import { getAdminButtonStyles } from '../../common/adminThemeColors';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  PersonAdd as PersonAddIcon,
  PersonRemove as PersonRemoveIcon,
  SwapHoriz as SwapHorizIcon,
} from '@mui/icons-material';
import { Team, Player, TeamPlayerInput } from '@saps-golf/core';
import { useAdmin } from '../../../../contexts/AdminContext';

// Define a combined player with position type
type PlayerWithPosition = Player & { position: number };

const TeamManagement: React.FC = () => {
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  // Get all values from context
  const {
    adminService,
    teams = [],
    players = [],
    seasons = [],
    fetchData,
    showNotification,
    showConfirmDialog,
    handleDeleteItem,
    setLoading,
  } = useAdmin();
  
  // State variables
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<Partial<Team>>({});
  const [selectedPlayers, setSelectedPlayers] = useState<TeamPlayerInput[]>([]);
  const [teamPlayers, setTeamPlayers] = useState<Record<string, Player[]>>({});
  const [selectedSeason, setSelectedSeason] = useState<string>('');

  // Set default season to the most recent one
  useEffect(() => {
    if (seasons.length > 0 && !selectedSeason) {
      // Sort seasons by created_at or name and pick the most recent
      const sortedSeasons = [...seasons].sort((a, b) => 
        new Date(b.created_at || '').getTime() - new Date(a.created_at || '').getTime()
      );
      setSelectedSeason(sortedSeasons[0]?.id || '');
    }
  }, [seasons, selectedSeason]);

  // Replace dialog state
  const [replaceDialogOpen, setReplaceDialogOpen] = useState(false);
  const [replaceTeam, setReplaceTeam] = useState<Team | null>(null);
  const [replaceOldPlayer, setReplaceOldPlayer] = useState<PlayerWithPosition | null>(null);
  const [replacementPlayerId, setReplacementPlayerId] = useState<string>('');

  const openReplaceDialog = (team: Team, player: PlayerWithPosition) => {
    setReplaceTeam(team);
    setReplaceOldPlayer(player);
    setReplacementPlayerId('');
    setReplaceDialogOpen(true);
  };

  const closeReplaceDialog = () => {
    setReplaceDialogOpen(false);
    setReplaceTeam(null);
    setReplaceOldPlayer(null);
    setReplacementPlayerId('');
  };

  // Effect to load team players when teams change
  useEffect(() => {
    const fetchTeamPlayers = async () => {
      if (!adminService) return;
      if (teams.length === 0) {
        setTeamPlayers({});
        return;
      }
      
      const teamPlayersMap: Record<string, Player[]> = {};
      
      for (const team of teams) {
        const result = await adminService.getTeamPlayers(team.id);
        if (result.success && result.data) {
                  // Access player data from the nested player property returned by the API
          // Team player data loaded successfully
          
          const teamPlayersList = result.data.map(tp => {
            const playerData = tp.player || tp.players;
            // Player data is nested under a 'player' property in team_players
            if (!playerData) return null;
            
            // Handle both name formats (unified name field or first_name/last_name fields)
            let playerName = '';
            if (playerData.name) {
              playerName = playerData.name;
            } else if (playerData.first_name || playerData.last_name) {
              playerName = `${playerData.first_name || ''} ${playerData.last_name || ''}`.trim();
            }
            
            return {
              id: tp.player_id,
              name: playerName,
              email: playerData.email || '',
              phone: playerData.phone || null,
              index: playerData.index || 0,
              date_of_birth: playerData.date_of_birth || null,
              created_at: playerData.created_at || null,
              updated_at: playerData.updated_at || null,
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
    
    fetchTeamPlayers();
  }, [teams, adminService]);

  // Filter teams by selected season - only show teams when season is selected
  const filteredTeams = selectedSeason 
    ? teams.filter(team => team.season_id === selectedSeason)
    : [];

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
      { player_id: playerId, position: maxPosition + 1 }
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
  const handleDeleteTeam = async (id: string, name: string) => {
    const confirmed = await showConfirmDialog(
      'Delete Team',
      `Are you sure you want to delete team "${name}"? This action cannot be undone.`
    );

    if (!confirmed) return;
    await handleDeleteItem(id, 'team');
  };

  // Get available players (not already selected)
  const availablePlayers = players.filter(player => 
    !selectedPlayers.some(sp => sp.player_id === player.id)
  );

  return (
    <>
      <AdminHero
        title="Team Management"
        subtitle="Manage team assignments, rosters, and player replacements for team-based seasons"
        actions={
          <Button
            variant="contained"
            color="inherit"
            startIcon={<AddIcon />}
            onClick={() => handleOpenTeamDialog()}
            disabled={!selectedSeason}
            sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
          >
            Add Team
          </Button>
        }
      />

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
                    <Typography variant="subtitle2" gutterBottom>
                      Players
                    </Typography>
                    {teamPlayerList.length > 0 ? (
                      <List dense>
                        {teamPlayerList.map((player: any) => (
                          <ListItem key={player.id}>
                            <ListItemText
                              primary={player.name}
                              secondary={`Position: ${player.position}`}
                            />
                            <ListItemSecondaryAction>
                              <IconButton edge="end" title="Replace Player" onClick={() => openReplaceDialog(team, player)}>
                                <SwapHorizIcon />
                              </IconButton>
                            </ListItemSecondaryAction>
                          </ListItem>
                        ))}
                      </List>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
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
              <Typography>
                {!selectedSeason 
                  ? 'Please select a season to view teams' 
                  : 'No teams found for the selected season'}
              </Typography>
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

      {/* Replace Player Dialog */}
      <Dialog open={replaceDialogOpen} onClose={closeReplaceDialog} maxWidth="sm" fullWidth>
        <DialogTitle>Replace Player{replaceTeam ? ` — ${replaceTeam.name}` : ''}</DialogTitle>
        <DialogContent>
          <Box sx={{ mb: 2 }}>
            <Typography variant="body1">
              {replaceOldPlayer ? `Replacing: ${replaceOldPlayer.name || ''}` : ''}
            </Typography>
          </Box>
          <FormControl fullWidth margin="normal">
            <InputLabel id="replacement-player-label">Select Replacement</InputLabel>
            <Select
              labelId="replacement-player-label"
              value={replacementPlayerId}
              label="Select Replacement"
              onChange={(e) => setReplacementPlayerId(e.target.value)}
            >
              {(() => {
                // Compute candidate players: exclude current team's roster; best-effort exclude players on any team in same season
                const candidatesSource = players || [];
                const teamId = replaceTeam?.id || '';
                const seasonId = replaceTeam?.season_id || '';
                const currentRosterIds = new Set((teamPlayers[teamId] || []).map(p => p.id));
                const usedInSeasonIds = new Set<string>();
                if (seasonId) {
                  teams.filter(t => t.season_id === seasonId).forEach(t => {
                    (teamPlayers[t.id] || []).forEach(p => usedInSeasonIds.add(p.id));
                  });
                }
                return candidatesSource
                  .filter(p => !currentRosterIds.has(p.id))
                  .map(p => (
                    <MenuItem key={p.id} value={p.id} disabled={seasonId ? usedInSeasonIds.has(p.id) : false}>
                      {p.name}
                      {seasonId && usedInSeasonIds.has(p.id) ? ' — on another team this season' : ''}
                    </MenuItem>
                  ));
              })()}
            </Select>
          </FormControl>
          <Typography variant="caption" color="text.secondary">
            Replacement is permanent. Upcoming matches will be updated; completed/in-progress remain unchanged.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeReplaceDialog}>Cancel</Button>
          <Button
            variant="contained"
            color="primary"
            disabled={!replacementPlayerId || !replaceTeam || !replaceOldPlayer}
            onClick={() => {
              if (!adminService || !replaceTeam || !replaceOldPlayer || !replacementPlayerId) return;
              const oldName = replaceOldPlayer.name || 'player';
              const newName = (players.find(p => p.id === replacementPlayerId)?.name) || 'selected player';
              (async () => {
                const confirmed = await showConfirmDialog(
                  'Confirm Replacement',
                  `Replace ${oldName} with ${newName}? This action is permanent for season rosters.`
                );

                if (!confirmed) return;

                try {
                  setLoading(true);
                  // Replacing player in team
                  const res = await adminService.replaceTeamPlayer(
                    replaceTeam.id,
                    replaceTeam.season_id,
                    replaceOldPlayer.id,
                    replacementPlayerId
                  );
                  if (!res.success) throw new Error(res.error?.message || 'Failed to replace player');
                  await fetchData();
                  showNotification('Player replaced successfully', 'success');
                  closeReplaceDialog();
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Failed to replace player';
                  showNotification(msg, 'error');
                } finally {
                  setLoading(false);
                }
              })();
            }}
          >
            Replace
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default TeamManagement;
