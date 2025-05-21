import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  CircularProgress,
  TextField,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Chip,
  Divider,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  FormHelperText,
  Checkbox
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  PersonAdd as PersonAddIcon,
  Person as PersonIcon,
  ArrowBack as ArrowBackIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';
import { 
  Tournament, 
  TournamentTeam, 
  TournamentPlayer, 
  ScoringTypeRequiresTeams, 
  ScoringTypeTeamSize 
} from '../../types/tournament';

const TournamentTeams = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [players, setPlayers] = useState<TournamentPlayer[]>([]);
  const [availablePlayers, setAvailablePlayers] = useState<any[]>([]);
  
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [openPlayerDialog, setOpenPlayerDialog] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<TournamentTeam | null>(null);
  const [teamName, setTeamName] = useState('');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [deleteTeamDialogOpen, setDeleteTeamDialogOpen] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<TournamentTeam | null>(null);

  useEffect(() => {
    if (!id) return;
    
    const fetchTournamentData = async () => {
      setLoading(true);
      try {
        // Fetch tournament details
        const { data: tournamentData, error: tournamentError } = await supabase
          .from('tournaments')
          .select('*')
          .eq('id', id)
          .single();
        
        if (tournamentError) throw tournamentError;
        setTournament(tournamentData);
        
        // If not a team tournament, redirect back
        if (!ScoringTypeRequiresTeams(tournamentData.scoring_type)) {
          navigate(`/admin/tournaments/edit/${id}`);
          return;
        }

        // Fetch tournament teams
        const { data: teamsData, error: teamsError } = await supabase
          .from('tournament_teams')
          .select('*')
          .eq('tournament_id', id)
          .order('name');
        
        if (teamsError) throw teamsError;
        setTeams(teamsData || []);

        // Fetch tournament players
        const { data: playersData, error: playersError } = await supabase
          .from('tournament_players')
          .select(`
            *,
            player:player_id (id, name, index)
          `)
          .eq('tournament_id', id);
        
        if (playersError) throw playersError;
        setPlayers(playersData || []);

        // Fetch all available players (players who are not yet in this tournament)
        const { data: allPlayersData, error: allPlayersError } = await supabase
          .from('players')
          .select('*')
          .order('name');
        
        if (allPlayersError) throw allPlayersError;
        
        // Filter out players already in the tournament
        const tournamentPlayerIds = playersData?.map(p => p.player_id) || [];
        const filteredPlayers = allPlayersData?.filter(p => !tournamentPlayerIds.includes(p.id)) || [];
        
        setAvailablePlayers(filteredPlayers);
      } catch (error) {
        console.error('Error fetching tournament data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTournamentData();
  }, [id, navigate]);

  const openAddTeamDialog = () => {
    setCurrentTeam(null);
    setTeamName('');
    setErrors({});
    setOpenTeamDialog(true);
  };

  const openEditTeamDialog = (team: TournamentTeam) => {
    setCurrentTeam(team);
    setTeamName(team.name);
    setErrors({});
    setOpenTeamDialog(true);
  };

  const closeTeamDialog = () => {
    setOpenTeamDialog(false);
  };

  const openAddPlayerDialog = (teamId?: string) => {
    setSelectedPlayerIds([]);
    setSelectedTeamId(teamId || '');
    setErrors({});
    setOpenPlayerDialog(true);
  };

  const closePlayerDialog = () => {
    setOpenPlayerDialog(false);
  };

  const openDeleteTeamDialog = (team: TournamentTeam) => {
    setTeamToDelete(team);
    setDeleteTeamDialogOpen(true);
  };

  const closeDeleteTeamDialog = () => {
    setTeamToDelete(null);
    setDeleteTeamDialogOpen(false);
  };

  const validateTeamForm = () => {
    const newErrors: { [key: string]: string } = {};
    
    if (!teamName.trim()) {
      newErrors.teamName = 'Team name is required';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validatePlayerForm = () => {
    const newErrors: { [key: string]: string } = {};
    
    if (selectedPlayerIds.length === 0) {
      newErrors.selectedPlayerIds = 'At least one player must be selected';
    }
    
    // Empty string selectedTeamId means "No Team (Assign Later)" was selected, which is valid
    // Only show error if no value was selected at all (undefined)
    if (selectedTeamId === undefined && tournament?.scoring_type && 
        tournament.scoring_type !== 'net' && tournament.scoring_type !== 'gross' && 
        ScoringTypeRequiresTeams(tournament.scoring_type)) {
      newErrors.selectedTeamId = 'Please select a team or choose "No Team (Assign Later)"';
    }
    
    // Check if any of the selected players are already assigned to a team
    if (selectedTeamId && selectedTeamId !== '') {
      // Get player IDs that already have a team
      const existingPlayers = players.filter(p => 
        p.team_id !== null && 
        p.team_id !== undefined && 
        p.team_id !== selectedTeamId && 
        selectedPlayerIds.includes(p.player_id)
      );
      
      if (existingPlayers.length > 0) {
        // Format player names for the error message
        const playerNames = existingPlayers.map(p => p.player?.name || 'Unknown Player').join(', ');
        newErrors.selectedPlayerIds = `Some players are already assigned to different teams: ${playerNames}. A player cannot be in multiple teams.`;
      }
    }
    
    // Check if adding these players would exceed team size, but only if a specific team is selected
    if (selectedTeamId && selectedTeamId !== '' && tournament?.scoring_type && 
        ScoringTypeRequiresTeams(tournament.scoring_type)) {
      const teamSize = tournament.scoring_type ? ScoringTypeTeamSize(tournament.scoring_type) || 0 : 0;
      const currentTeamPlayerCount = players.filter(p => p.team_id === selectedTeamId).length;
      const totalAfterAdd = currentTeamPlayerCount + selectedPlayerIds.length;
      
      if (totalAfterAdd > teamSize) {
        newErrors.selectedPlayerIds = `Cannot add ${selectedPlayerIds.length} players. This would exceed the team size limit of ${teamSize}. You can add up to ${teamSize - currentTeamPlayerCount} more players.`;
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveTeam = async () => {
    if (!validateTeamForm()) return;
    
    try {
      if (currentTeam) {
        // Update existing team
        const { error } = await supabase
          .from('tournament_teams')
          .update({ name: teamName })
          .eq('id', currentTeam.id);
        
        if (error) throw error;
        
        // Update local state
        setTeams(teams.map(team => 
          team.id === currentTeam.id ? { ...team, name: teamName } : team
        ));
      } else {
        // Create new team
        const { data, error } = await supabase
          .from('tournament_teams')
          .insert([{ 
            tournament_id: id, 
            name: teamName 
          }])
          .select();
        
        if (error) throw error;
        
        // Update local state
        if (data && data.length > 0) {
          setTeams([...teams, data[0]]);
        }
      }
      
      closeTeamDialog();
    } catch (error) {
      console.error('Error saving team:', error);
    }
  };

  const handleDeleteTeam = async () => {
    if (!teamToDelete) return;
    
    try {
      // First update any players assigned to this team
      const teamPlayers = players.filter(p => p.team_id === teamToDelete.id);
      
      if (teamPlayers.length > 0) {
        const playerIds = teamPlayers.map(p => p.id);
        
        const { error: updateError } = await supabase
          .from('tournament_players')
          .update({ team_id: null })
          .in('id', playerIds);
        
        if (updateError) throw updateError;
      }
      
      // Then delete the team
      const { error } = await supabase
        .from('tournament_teams')
        .delete()
        .eq('id', teamToDelete.id);
      
      if (error) throw error;
      
      // Update local state
      setTeams(teams.filter(team => team.id !== teamToDelete.id));
      setPlayers(players.map(player => 
        player.team_id === teamToDelete.id ? { ...player, team_id: undefined } : player
      ));
      
      closeDeleteTeamDialog();
    } catch (error) {
      console.error('Error deleting team:', error);
    }
  };

  const handleAddPlayer = async () => {
    if (!validatePlayerForm()) return;
    
    try {
      // Find the selected players
      const selectedPlayers = availablePlayers.filter(p => selectedPlayerIds.includes(p.id));
      
      if (selectedPlayers.length === 0) {
        throw new Error('No selected players found');
      }
      
      // Prepare player data for insertion
      const playerData = selectedPlayers.map(player => ({
        tournament_id: id, 
        player_id: player.id,
        team_id: selectedTeamId || undefined,
        handicap: player.index
      }));
      
      // Add players to tournament
      const { data, error } = await supabase
        .from('tournament_players')
        .insert(playerData)
        .select();
      
      if (error) throw error;
      
      // Update local state
      if (data && data.length > 0) {
        // Use type assertion to ensure compatible types
        const newPlayers = data.map((item, index) => {
          // Convert null to undefined for team_id to match TournamentPlayer interface
          const player: TournamentPlayer = {
            ...item,
            // Handle the potential null value in team_id
            team_id: item.team_id === null ? undefined : item.team_id,
            player: selectedPlayers[index]
          };
          return player;
        });
        
        setPlayers([...players, ...newPlayers]);
        setAvailablePlayers(availablePlayers.filter(p => !selectedPlayerIds.includes(p.id)));
      }
      
      closePlayerDialog();
    } catch (error) {
      console.error('Error adding players:', error);
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    try {
      const playerToRemove = players.find(p => p.id === playerId);
      
      if (!playerToRemove) return;
      
      const { error } = await supabase
        .from('tournament_players')
        .delete()
        .eq('id', playerId);
      
      if (error) throw error;
      
      // Update local state
      setPlayers(players.filter(p => p.id !== playerId));
      
      // Add player back to available players
      if (playerToRemove.player) {
        const playerToAdd = {
          id: playerToRemove.player_id,
          name: playerToRemove.player.name,
          email: playerToRemove.player.email,
          index: playerToRemove.player.index
        };
        setAvailablePlayers([...availablePlayers, playerToAdd]);
      }
    } catch (error) {
      console.error('Error removing player:', error);
    }
  };

  const handleAssignPlayerToTeam = async (playerId: string, teamId: string | undefined) => {
    try {
      // If not removing from team (teamId = undefined), check if player isn't already on a team
      if (teamId !== undefined) {
        const playerToAssign = players.find(p => p.id === playerId);
        
        // Skip if player not found
        if (!playerToAssign) {
          console.error('Player not found in tournament');
          return;
        }
        
        // If player already has a team and it's not the same team, show error
        if (playerToAssign.team_id && playerToAssign.team_id !== teamId) {
          // Get team name for better error message
          const currentTeam = teams.find(t => t.id === playerToAssign.team_id);
          const newTeam = teams.find(t => t.id === teamId);
          
          alert(`Cannot move player from team ${currentTeam?.name || 'Unknown'} to ${newTeam?.name || 'Unknown'}. Please remove the player from their current team first.`);
          return;
        }
      }
      
      // Proceed with update
      const { error } = await supabase
        .from('tournament_players')
        .update({ team_id: teamId })
        .eq('id', playerId);
      
      if (error) throw error;
      
      // Update local state
      setPlayers(players.map(player => 
        player.id === playerId ? { ...player, team_id: teamId } : player
      ));
    } catch (error) {
      console.error('Error assigning player to team:', error);
    }
  };

  const getTeamPlayers = (teamId: string) => {
    return players.filter(player => player.team_id === teamId);
  };

  const getUnassignedPlayers = () => {
    return players.filter(player => !player.team_id);
  };

  const isTeamFull = (teamId: string) => {
    if (!tournament) return false;
    
    const teamSize = ScoringTypeTeamSize(tournament.scoring_type);
    if (!teamSize) return false;
    
    const teamPlayerCount = players.filter(player => player.team_id === teamId).length;
    return teamPlayerCount >= teamSize;
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Tournament not found
        </Typography>
        <Button component={Link} to="/admin/tournaments" sx={{ mt: 2 }}>
          Back to Tournaments
        </Button>
      </Box>
    );
  }

  // Redirect if not a team tournament
  if (!ScoringTypeRequiresTeams(tournament.scoring_type)) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Alert severity="info" sx={{ mb: 2 }}>
          This tournament does not require teams.
        </Alert>
        <Button component={Link} to={`/admin/tournaments/edit/${id}`}>
          Back to Tournament Details
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to={`/admin/tournaments/edit/${id}`}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h5" component="h1">
          Team Management: {tournament.name}
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">Teams</Typography>
          <Button
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={openAddTeamDialog}
          >
            Add Team
          </Button>
        </Box>

        {teams.length > 0 ? (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Team Name</TableCell>
                  <TableCell>Players</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {teams.map((team) => {
                  const teamPlayers = getTeamPlayers(team.id);
                  const isFull = isTeamFull(team.id);
                  
                  return (
                    <TableRow key={team.id} hover>
                      <TableCell>{team.name}</TableCell>
                      <TableCell>
                        {teamPlayers.length > 0 ? (
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                            {teamPlayers.map((player) => (
                              <Chip
                                key={player.id}
                                label={player.player?.name || 'Unknown Player'}
                                size="small"
                                onDelete={() => handleAssignPlayerToTeam(player.id, undefined)}
                                sx={{ mr: 0.5, mb: 0.5 }}
                              />
                            ))}
                          </Box>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            No players assigned
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <IconButton
                          color="primary"
                          onClick={() => !isFull && openAddPlayerDialog(team.id)}
                          disabled={isFull}
                          title={isFull ? 'Team is full' : 'Add player to team'}
                        >
                          <PersonAddIcon />
                        </IconButton>
                        <IconButton
                          color="primary"
                          onClick={() => openEditTeamDialog(team)}
                        >
                          <EditIcon />
                        </IconButton>
                        <IconButton
                          color="error"
                          onClick={() => openDeleteTeamDialog(team)}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <Box sx={{ textAlign: 'center', py: 3 }}>
            <Typography variant="body1">
              No teams have been created yet.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Click "Add Team" to create your first team.
            </Typography>
          </Box>
        )}
      </Paper>

      <Paper elevation={2} sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">
            Players {players.length > 0 ? `(${players.length})` : ''}
          </Typography>
          <Button
            variant="contained"
            color="primary"
            startIcon={<PersonAddIcon />}
            onClick={() => openAddPlayerDialog()}
          >
            Add Player
          </Button>
        </Box>

        <Divider sx={{ mb: 2 }} />

        <Typography variant="subtitle1" gutterBottom>
          Unassigned Players
        </Typography>
        
        {getUnassignedPlayers().length > 0 ? (
          <List>
            {getUnassignedPlayers().map((player) => (
              <ListItem key={player.id}>
                <ListItemText
                  primary={player.player?.name || 'Unknown Player'}
                  secondary={`Handicap: ${player.handicap || 'N/A'}`}
                />
                <ListItemSecondaryAction>
                  <FormControl variant="outlined" size="small" sx={{ minWidth: 120, mr: 1 }}>
                    <InputLabel id={`team-select-${player.id}`}>Assign to Team</InputLabel>
                    <Select
                      labelId={`team-select-${player.id}`}
                      value=""
                      onChange={(e) => {
                // Handle empty string as undefined, not null
                const value = e.target.value as string;
                handleAssignPlayerToTeam(player.id, value === '' ? undefined : value);
              }}
                      label="Assign to Team"
                    >
                      <MenuItem value="">
                        <em>Select Team</em>
                      </MenuItem>
                      {teams
                        .filter(team => !isTeamFull(team.id))
                        .map((team) => (
                          <MenuItem key={team.id} value={team.id}>
                            {team.name}
                          </MenuItem>
                        ))}
                    </Select>
                  </FormControl>
                  <IconButton
                    edge="end"
                    aria-label="remove"
                    onClick={() => handleRemovePlayer(player.id)}
                    color="error"
                  >
                    <DeleteIcon />
                  </IconButton>
                </ListItemSecondaryAction>
              </ListItem>
            ))}
          </List>
        ) : (
          <Typography variant="body2" color="text.secondary" sx={{ my: 2, textAlign: 'center' }}>
            No unassigned players
          </Typography>
        )}
      </Paper>

      {/* Team Dialog */}
      <Dialog open={openTeamDialog} onClose={closeTeamDialog}>
        <DialogTitle>{currentTeam ? 'Edit Team' : 'Add Team'}</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Team Name"
            type="text"
            fullWidth
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            error={!!errors.teamName}
            helperText={errors.teamName}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeTeamDialog}>Cancel</Button>
          <Button onClick={handleSaveTeam} color="primary">
            {currentTeam ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Add Player Dialog */}
      <Dialog open={openPlayerDialog} onClose={closePlayerDialog}>
        <DialogTitle>Add Player to Tournament</DialogTitle>
        <DialogContent>
          <FormControl fullWidth sx={{ mt: 1 }} error={!!errors.selectedPlayerIds}>
            <InputLabel id="player-select-label">Select Players</InputLabel>
            <Select
              labelId="player-select-label"
              multiple
              value={selectedPlayerIds}
              onChange={(e) => {
                const values = e.target.value as string[];
                // Only enforce team size limit if a team is selected (not empty string)
                if (selectedTeamId && selectedTeamId !== '' && tournament?.scoring_type && ScoringTypeRequiresTeams(tournament.scoring_type)) {
                  const teamSize = tournament.scoring_type ? ScoringTypeTeamSize(tournament.scoring_type) || 0 : 0;
                  const currentTeamPlayerCount = players.filter(p => p.team_id === selectedTeamId).length;
                  const availableSlots = teamSize - currentTeamPlayerCount;
                  
                  // Limit selection to available slots
                  if (values.length > availableSlots) {
                    // Keep only the first N selections that fit
                    setSelectedPlayerIds(values.slice(0, availableSlots));
                    return;
                  }
                }
                setSelectedPlayerIds(values);
              }}
              label="Select Players"
              renderValue={(selected) => {
                const selectedNames = (selected as string[]).map(id => {
                  const player = availablePlayers.find(p => p.id === id);
                  return player ? player.name : '';
                }).filter(Boolean);
                
                return selectedNames.join(', ');
              }}
            >
              {availablePlayers.map((player) => (
                <MenuItem key={player.id} value={player.id}>
                  <Box sx={{ display: 'flex', alignItems: 'center', width: '100%' }}>
                    <Checkbox checked={selectedPlayerIds.includes(player.id)} />
                    <Typography>
                      {player.name} {player.index ? `(${player.index})` : ''}
                    </Typography>
                  </Box>
                </MenuItem>
              ))}
            </Select>
            {errors.selectedPlayerIds && <FormHelperText>{errors.selectedPlayerIds}</FormHelperText>}
            {selectedTeamId && selectedTeamId !== '' && tournament?.scoring_type && ScoringTypeRequiresTeams(tournament.scoring_type) && (
              <FormHelperText>
                {(() => {
                  const teamSize = tournament.scoring_type ? ScoringTypeTeamSize(tournament.scoring_type) || 0 : 0;
                  const currentTeamPlayerCount = players.filter(p => p.team_id === selectedTeamId).length;
                  const availableSlots = teamSize - currentTeamPlayerCount;
                  return `You can select up to ${availableSlots} player${availableSlots !== 1 ? 's' : ''} (team size: ${teamSize})`;
                })()}
              </FormHelperText>
            )}
          </FormControl>

          {ScoringTypeRequiresTeams(tournament.scoring_type) && (
            <FormControl fullWidth sx={{ mt: 2 }} error={!!errors.selectedTeamId}>
              <InputLabel id="team-select-label">Team</InputLabel>
              <Select
                labelId="team-select-label"
                value={selectedTeamId}
                onChange={(e) => setSelectedTeamId(e.target.value as string)}
                label="Team"
              >
                <MenuItem value="">
                  <em>No Team (Assign Later)</em>
                </MenuItem>
                {teams
                  .filter(team => !isTeamFull(team.id))
                  .map((team) => (
                    <MenuItem key={team.id} value={team.id}>
                      {team.name}
                    </MenuItem>
                  ))}
              </Select>
              {errors.selectedTeamId && <FormHelperText>{errors.selectedTeamId}</FormHelperText>}
            </FormControl>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closePlayerDialog}>Cancel</Button>
          <Button onClick={handleAddPlayer} color="primary">
            Add {selectedPlayerIds.length > 0 ? `(${selectedPlayerIds.length})` : ''}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Team Confirmation Dialog */}
      <Dialog open={deleteTeamDialogOpen} onClose={closeDeleteTeamDialog}>
        <DialogTitle>Delete Team</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the team "{teamToDelete?.name}"?
          </Typography>
          {getTeamPlayers(teamToDelete?.id || '').length > 0 && (
            <Typography color="error" sx={{ mt: 1 }}>
              This team has {getTeamPlayers(teamToDelete?.id || '').length} assigned players who will become unassigned.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDeleteTeamDialog}>Cancel</Button>
          <Button onClick={handleDeleteTeam} color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TournamentTeams;
