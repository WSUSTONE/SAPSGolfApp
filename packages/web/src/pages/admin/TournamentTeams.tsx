import React, { useState, useEffect, forwardRef } from 'react';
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
  Checkbox,
  Snackbar,
  Slide,
  SlideProps
} from '@mui/material';
import MuiAlert, { AlertProps } from '@mui/material/Alert';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  PersonAdd as PersonAddIcon,
  Person as PersonIcon,
  ArrowBack as ArrowBackIcon
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { 
  Tournament, 
  TournamentTeam, 
  TournamentPlayer,
  ScoringTypeRequiresTeams, 
  ScoringTypeTeamSize,
  Player
} from '@saps-golf/shared';

// Custom Alert component for toast notifications
const Toast = forwardRef<HTMLDivElement, AlertProps>((props, ref) => {
  return <MuiAlert elevation={6} ref={ref} variant="filled" {...props} />;
});

// Slide transition for toast notifications
const SlideTransition = (props: SlideProps) => {
  return <Slide {...props} direction="up" />;
};

const TournamentTeams = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [players, setPlayers] = useState<TournamentPlayer[]>([]);
  const [availablePlayers, setAvailablePlayers] = useState<any[]>([]);
  
  // Toast notification state
  const [toastOpen, setToastOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [toastSeverity, setToastSeverity] = useState<'success' | 'error' | 'info' | 'warning'>('info');
  
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [openPlayerDialog, setOpenPlayerDialog] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<TournamentTeam | null>(null);
  const [teamName, setTeamName] = useState('');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [deleteTeamDialogOpen, setDeleteTeamDialogOpen] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<TournamentTeam | null>(null);

  const supabase = useSupabase();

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
        const tournamentPlayerIds = playersData?.map((p: TournamentPlayer) => p.player_id) || [];
        const filteredPlayers = allPlayersData?.filter((p: Player) => !tournamentPlayerIds.includes(p.id)) || [];
        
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
  
  // Helper function to show toast notifications
  const showToast = (message: string, severity: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    setToastMessage(message);
    setToastSeverity(severity);
    setToastOpen(true);
  };
  
  // Handler for closing toast notifications
  const handleCloseToast = (event?: React.SyntheticEvent | Event, reason?: string) => {
    if (reason === 'clickaway') return;
    setToastOpen(false);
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
    
    // For team tournaments, check if a valid team option was selected
    if (tournament?.scoring_type && ScoringTypeRequiresTeams(tournament.scoring_type)) {
      // If no teams exist yet, warn the user
      if (teams.length === 0) {
        newErrors.selectedTeamId = 'Please create at least one team before adding players';
      }
      // If all teams are full, warn the user
      else if (teams.filter(team => !isTeamFull(team.id)).length === 0 && selectedTeamId) {
        newErrors.selectedTeamId = 'All teams are full. Please create a new team or remove players from existing teams.';
      }
      // If team is required but none selected
      else if (selectedTeamId === undefined && 
          tournament.scoring_type !== 'net' && tournament.scoring_type !== 'gross') {
        newErrors.selectedTeamId = 'Please select a team or choose "No Team (Assign Later)"';
      }
    }
    
    // Verify selected players exist
    if (selectedPlayerIds.length > 0) {
      const missingPlayers = selectedPlayerIds.filter(id => 
        !availablePlayers.some(p => p.id === id)
      );
      
      if (missingPlayers.length > 0) {
        newErrors.selectedPlayerIds = `${missingPlayers.length} selected player(s) not found in available players list`;
      }
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveTeam = async () => {
    if (!validateTeamForm()) return;
    
    try {
      if (currentTeam) {
        // Edit existing team
        const { error } = await supabase
          .from('tournament_teams')
          .update({ name: teamName })
          .eq('id', currentTeam.id);
          
        if (error) {
          console.error('Error updating team:', error);
          throw error;
        }
        
        // Update local state
        setTeams(teams.map(team => 
          team.id === currentTeam.id ? { ...team, name: teamName } : team
        ));
        
        // Show success message
        alert(`Team "${teamName}" updated successfully`);
      } else {
        // Create new team
        const { data, error } = await supabase
          .from('tournament_teams')
          .insert({
            tournament_id: id,
            name: teamName
          })
          .select();
          
        if (error) {
          console.error('Error creating team:', error);
          throw error;
        }
        
        // Update local state
        if (data && data.length > 0) {
          setTeams([...teams, data[0]]);
          // Show success message
          alert(`Team "${teamName}" created successfully`);
        } else {
          console.warn('No team data returned after creation');
        }
      }
      
      closeTeamDialog();
    } catch (error) {
      console.error('Error saving team:', error);
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred';
      showToast(`Failed to save team: ${errorMessage}`, 'error');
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
        showToast('No selected players found. Please select at least one player.', 'error');
        return;
      }
      
      // Prepare player data for insertion
      const playerData = selectedPlayers.map(player => ({
        tournament_id: id, 
        player_id: player.id,
        team_id: selectedTeamId || null, // Use null instead of undefined for database insert
        handicap: player.index || null // Handle undefined index
      }));
      
      console.log('Adding players:', playerData);
      
      // Add players to tournament
      const { data, error } = await supabase
        .from('tournament_players')
        .insert(playerData)
        .select(`
          *,
          player:player_id (id, name, index)
        `);
      
      if (error) {
        console.error('Database error:', error);
        throw error;
      }
      
      console.log('Players added successfully:', data);
      
      // Update local state
      if (data && data.length > 0) {
        // Map the database response to TournamentPlayer type
        const newPlayers = data.map((item: TournamentPlayer) => {
          // Convert null to undefined for team_id to match TournamentPlayer interface
          const player: TournamentPlayer = {
            ...item,
            // Handle the potential null value in team_id
            team_id: item.team_id === null ? undefined : item.team_id
          };
          return player;
        });
        
        setPlayers([...players, ...newPlayers]);
        setAvailablePlayers(availablePlayers.filter(p => !selectedPlayerIds.includes(p.id)));
        
        // Show success message
        showToast(`${selectedPlayers.length} player(s) added successfully`, 'success');
      }
      
      closePlayerDialog();
    } catch (error) {
      console.error('Error adding players:', error);
      showToast(`Failed to add players: ${error instanceof Error ? error.message : 'An unknown error occurred'}`, 'error');
    }
  };



  const handleRemovePlayer = async (playerId: string) => {
    try {
      const playerToRemove = players.find(p => p.id === playerId);
      
      if (!playerToRemove) {
        console.error('Player not found:', playerId);
        alert('Player not found. Please refresh the page and try again.');
        return;
      }
      
      // Show loading indicator or disable buttons here if needed
      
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
      
      // Show success message
      const playerName = playerToRemove.player?.name || 'Player';
      console.log(`Successfully removed ${playerName} from the tournament`);
    } catch (error) {
      console.error('Error removing player:', error);
      showToast(`Failed to remove player: ${error instanceof Error ? error.message : 'An unknown error occurred'}`, 'error');
    }
  };

  const handleAssignPlayerToTeam = async (playerId: string, teamId: string | undefined) => {
    try {
      const playerToAssign = players.find(p => p.id === playerId);
      
      // Skip if player not found
      if (!playerToAssign) {
        console.error('Player not found in tournament:', playerId);
        alert('Player not found. Please refresh the page and try again.');
        return false;
      }
      
      // Get player name for messages
      const playerName = playerToAssign.player?.name || 'Player';
      
      // If assigning to a team (not removing)
      if (teamId !== undefined && teamId !== '') {
        // Check if team exists
        const targetTeam = teams.find(t => t.id === teamId);
        if (!targetTeam) {
          const errorMsg = `Team not found. Please refresh the page and try again.`;
          console.error(errorMsg, teamId);
          alert(errorMsg);
          return false;
        }
        
        // If player already has a team and it's not the same team, show error
        if (playerToAssign.team_id && playerToAssign.team_id !== teamId) {
          // Get team names for better error message
          const currentTeam = teams.find(t => t.id === playerToAssign.team_id);
          const newTeam = targetTeam;
          
          showToast(`Cannot move ${playerName} from team "${currentTeam?.name || 'Unknown'}" to "${newTeam?.name || 'Unknown'}". Please remove the player from their current team first.`, 'error');
          return false;
        }
        
        // Check if team is full but only if the player isn't already in this team
        if (isTeamFull(teamId) && playerToAssign.team_id !== teamId) {
          showToast(`Team "${targetTeam?.name || 'Unknown'}" is already at maximum capacity for this tournament type.`, 'error');
          return false;
        }
      }
      
      console.log(`Assigning ${playerName} to team ID: ${teamId || 'None (removing from team)'}`);
      
      // Proceed with update, using a select to get the updated record
      const { data, error } = await supabase
        .from('tournament_players')
        .update({ 
          team_id: teamId || null, // Use null instead of undefined for the database
          updated_at: new Date().toISOString()
        })
        .eq('id', playerId)
        .select(`
          *,
          player:player_id (id, name, index)
        `);
      
      if (error) {
        console.error('Database error:', error);
        showToast(`Database error: ${error.message}`, 'error');
        return false;
      }
      
      if (data && data.length > 0) {
        // Update local state with the returned data to ensure we have the latest values
        const updatedPlayer = {
          ...data[0],
          // Convert null to undefined for team_id to match TournamentPlayer interface
          team_id: data[0].team_id === null ? undefined : data[0].team_id
        };
        
        setPlayers(players.map(p => p.id === playerId ? updatedPlayer : p));
        
        // Show success message
        if (teamId && teamId !== '') {
          const teamAssigned = teams.find(t => t.id === teamId);
          showToast(`Successfully assigned ${playerName} to team "${teamAssigned?.name || 'Unknown'}"`, 'success');
        } else {
          showToast(`Successfully removed ${playerName} from their team`, 'success');
        }
        
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error assigning player to team:', error);
      showToast(`Failed to assign player to team: ${error instanceof Error ? error.message : 'An unknown error occurred'}`, 'error');
      return false;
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
    
    const teamSize = ScoringTypeTeamSize[tournament.scoring_type];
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
                  <FormControl variant="outlined" size="small" sx={{ minWidth: 180, mr: 1 }}>
                    <InputLabel id={`team-select-${player.id}`}>Assign to Team</InputLabel>
                    <Select
                      labelId={`team-select-${player.id}`}
                      value=""
                      onChange={(e) => {
                        // Disable the select while processing to prevent multiple clicks
                        const select = e.target as HTMLSelectElement;
                        select.disabled = true;
                        
                        // Handle empty string as undefined, not null
                        const value = e.target.value as string;
                        
                        // Call the handler and re-enable the select after a short delay
                        handleAssignPlayerToTeam(player.id, value === '' ? undefined : value)
                          .finally(() => {
                            // Re-enable after a short delay
                            setTimeout(() => {
                              select.disabled = false;
                            }, 500);
                          });
                      }}
                      label="Assign to Team"
                    >
                      <MenuItem value="">
                        <em>Select Team</em>
                      </MenuItem>
                      {teams.length === 0 ? (
                        <MenuItem disabled>
                          <em>No teams available - create a team first</em>
                        </MenuItem>
                      ) : (
                        teams
                          .filter(team => !isTeamFull(team.id))
                          .map((team) => (
                            <MenuItem key={team.id} value={team.id}>
                              {team.name} {isTeamFull(team.id) ? '(Full)' : ''}
                            </MenuItem>
                          ))
                      )}
                      {teams.length > 0 && teams.filter(team => !isTeamFull(team.id)).length === 0 && (
                        <MenuItem disabled>
                          <em>All teams are full</em>
                        </MenuItem>
                      )}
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
          {availablePlayers.length > 0 ? (
            <>
              <Typography variant="subtitle1" gutterBottom>
                Select players to add ({selectedPlayerIds.length} selected)
              </Typography>
              <Box sx={{ maxHeight: '300px', overflow: 'auto', border: '1px solid #e0e0e0', borderRadius: 1 }}>
                <List sx={{ pt: 0 }}>
                  {availablePlayers.map((player) => (
                    <ListItem key={player.id} dense>
                      <Checkbox
                        edge="start"
                        checked={selectedPlayerIds.includes(player.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedPlayerIds([...selectedPlayerIds, player.id]);
                          } else {
                            setSelectedPlayerIds(selectedPlayerIds.filter(id => id !== player.id));
                          }
                        }}
                      />
                      <ListItemText 
                        primary={player.name} 
                        secondary={`Handicap: ${player.index || 'N/A'}`} 
                      />
                    </ListItem>
                  ))}
                </List>
              </Box>
              
              {selectedPlayerIds.length > 0 && (
                <Box sx={{ mt: 1 }}>
                  <Button 
                    size="small" 
                    onClick={() => setSelectedPlayerIds([])}
                    color="secondary"
                  >
                    Clear Selection
                  </Button>
                  <Button 
                    size="small" 
                    onClick={() => setSelectedPlayerIds(availablePlayers.map(p => p.id))}
                    color="primary"
                    sx={{ ml: 1 }}
                  >
                    Select All
                  </Button>
                </Box>
              )}
              
              {errors.selectedPlayerIds && (
                <FormHelperText error>{errors.selectedPlayerIds}</FormHelperText>
              )}
            </>
          ) : (
            <Alert severity="info" sx={{ mb: 2 }}>
              No players available to add. All players have already been added to the tournament.
            </Alert>
          )}
          
          {tournament && ScoringTypeRequiresTeams(tournament.scoring_type) && (
            <FormControl fullWidth margin="normal">
              <InputLabel id="team-select-label">Assign to Team</InputLabel>
              <Select
                labelId="team-select-label"
                value={selectedTeamId || ''}
                onChange={(e) => {
                  // Fix TypeScript error by handling undefined correctly
                  const value = e.target.value as string;
                  setSelectedTeamId(value === '' ? '' : value);
                }}
                label="Assign to Team"
              >
                <MenuItem value="">
                  <em>No Team (Assign Later)</em>
                </MenuItem>
                {teams.length === 0 ? (
                  <MenuItem disabled>
                    <em>No teams available - create a team first</em>
                  </MenuItem>
                ) : (
                  teams.map((team) => (
                    <MenuItem 
                      key={team.id} 
                      value={team.id}
                      disabled={isTeamFull(team.id)}
                    >
                      {team.name} {isTeamFull(team.id) ? '(Full)' : ''}
                    </MenuItem>
                  ))
                )}
              </Select>
              {errors.selectedTeamId && (
                <FormHelperText error>{errors.selectedTeamId}</FormHelperText>
              )}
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
      
      {/* Toast notification */}
      <Snackbar
        open={toastOpen}
        autoHideDuration={6000}
        onClose={handleCloseToast}
        TransitionComponent={SlideTransition}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Toast onClose={handleCloseToast} severity={toastSeverity}>
          {toastMessage}
        </Toast>
      </Snackbar>
    </Box>
  );
};

export default TournamentTeams;
