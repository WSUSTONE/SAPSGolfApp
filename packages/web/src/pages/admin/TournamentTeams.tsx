import React, { useState, useEffect, useCallback, forwardRef } from 'react';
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
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  FormHelperText,
  Checkbox,
} from '@mui/material';
import { Slide, SlideProps, Snackbar, Alert } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import AddIcon from '@mui/icons-material/Add';
import PersonAddIcon from '@mui/icons-material/PersonAdd';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { useSupabaseClient } from '@supabase/auth-helpers-react';

// Define types locally since shared types import is failing
type Player = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  handicap_index?: number;
  created_at: string;
  updated_at: string;
  name?: string; // For backward compatibility
  index?: number; // For backward compatibility
  date_of_birth?: string; // Added missing field
  years_active?: number; // Added missing field
  team_id?: string; // Added missing field
  player?: Player; // For nested player reference
  handicap?: number; // For backward compatibility
  team_name?: string; // For backward compatibility
  position?: number; // For backward compatibility
  is_active?: boolean; // For backward compatibility
};

type Tournament = {
  id: string;
  name: string;
  description?: string;
  start_date: string;
  end_date: string;
  status: 'upcoming' | 'active' | 'completed' | 'cancelled';
  scoring_type: 'individual' | 'team' | 'individual_team';
  created_at: string;
  updated_at: string;
};

type TournamentPlayer = {
  id: string;
  tournament_id: string;
  player_id: string;
  team_id?: string | null;
  position?: number | null;
  is_active: boolean;
  total_score?: number | null;
  handicap?: number; // Added handicap property
  created_at: string;
  updated_at: string;
  player: Player;
};

type TournamentTeam = {
  id: string;
  tournament_id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  players: TournamentPlayer[];
};

// Helper functions for scoring type checks
const SCORING_TYPE_PROPERTIES = {
  individual: { teamSize: false, requiresTeams: false },
  team: { teamSize: true, requiresTeams: true },
  individual_team: { teamSize: true, requiresTeams: false }
} as const;

function ScoringTypeTeamSize(scoringType: keyof typeof SCORING_TYPE_PROPERTIES): boolean {
  return SCORING_TYPE_PROPERTIES[scoringType]?.teamSize || false;
}

function ScoringTypeRequiresTeams(scoringType: keyof typeof SCORING_TYPE_PROPERTIES): boolean {
  return SCORING_TYPE_PROPERTIES[scoringType]?.requiresTeams || false;
}

// Alert component for toast notifications
interface AlertProps {
  severity?: 'success' | 'error' | 'info' | 'warning';
  children: React.ReactNode;
  onClose?: () => void;
}

const Toast = forwardRef<HTMLDivElement, AlertProps>(({ severity = 'info', children, onClose }, ref) => {
  return (
    <Alert severity={severity} onClose={onClose} ref={ref}>
      {children}
    </Alert>
  );
});

const TournamentTeams = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayer[]>([]);
  const [players, setPlayers] = useState<Player[]>([]); // For backward compatibility
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const supabase = useSupabaseClient();

  // Toast notification state
  const [toastState, setToastState] = useState<{ 
    open: boolean; 
    message: string; 
    severity: 'success' | 'error' | 'info' | 'warning' 
  }>({ 
    open: false, 
    message: '', 
    severity: 'info' 
  });

  // Helper function to show toast notifications
  const showToast = useCallback((message: string, severity: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    setToastState({ open: true, message, severity });
  }, []);

  // Close toast
  const handleCloseToast = useCallback(() => {
    setToastState(prev => ({ ...prev, open: false }));
  }, []);

  // Helper function to get player name
  const getPlayerName = (player: Player | undefined): string => {
    if (!player) return 'Unknown Player';
    return [player.first_name, player.last_name].filter(Boolean).join(' ').trim() || 'Unknown Player';
  };

  // Helper function to get player handicap (used in the component)
  const getPlayerHandicap = (player: Player | undefined): string => {
    if (!player) return 'N/A';
    return player.handicap_index?.toFixed(1) || 'N/A';
  };

  // Validate team form
  const validateTeamForm = (team: Partial<TournamentTeam>): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!team.name) errors.name = 'Team name is required';
    return errors;
  };
  
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [openPlayerDialog, setOpenPlayerDialog] = useState(false);
  const [currentTeam, setCurrentTeam] = useState<TournamentTeam | null>(null);
  const [teamName, setTeamName] = useState('');
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [deleteTeamDialogOpen, setDeleteTeamDialogOpen] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<TournamentTeam | null>(null);

  const fetchTournament = useCallback(async () => {
    if (!id) return;

    try {
      const { data, error } = await supabase
        .from('tournaments')
        .select('*')
        .eq('id', id)
        .single();

      if (error) throw error;
      setTournament(data);
    } catch (error) {
      console.error('Error fetching tournament:', error);
      showToast('Failed to load tournament', 'error');
    }
  }, [id, supabase, showToast]);

  const fetchTeams = useCallback(async () => {
    if (!id) return;

    try {
      const { data, error } = await supabase
        .from('tournament_teams')
        .select('*')
        .eq('tournament_id', id);

      if (error) throw error;
      setTeams(data || []);
    } catch (error) {
      console.error('Error fetching teams:', error);
      showToast('Failed to load teams', 'error');
    }
  }, [id, supabase]);

  const fetchPlayers = useCallback(async () => {
    if (!id) return;

    try {
      const { data, error } = await supabase
        .from('tournament_players')
        .select(`
          *,
          player:players(*)
        `)
        .eq('tournament_id', id);

      if (error) throw error;

      const tournamentPlayers = (data || []).map(item => ({
        id: item.id,
        tournament_id: item.tournament_id,
        player_id: item.player_id,
        team_id: item.team_id || undefined,
        is_active: item.is_active !== false,
        position: item.position || null,
        total_score: item.total_score || null,
        created_at: item.created_at,
        updated_at: item.updated_at,
        player: item.player ? {
          id: item.player.id,
          first_name: item.player.first_name || '',
          last_name: item.player.last_name || '',
          email: item.player.email || '',
          phone: item.player.phone || null,
          handicap_index: item.player.handicap_index || 0,
          date_of_birth: item.player.date_of_birth || null,
          years_active: item.player.years_active || 0,
          created_at: item.player.created_at,
          updated_at: item.player.updated_at
        } : undefined
      })) as TournamentPlayer[];

      setTournamentPlayers(tournamentPlayers);
    } catch (error) {
      console.error('Error fetching players:', error);
      showToast('Failed to load players', 'error');
    }
  }, [id, supabase, showToast]);

  const fetchAvailablePlayers = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('players')
        .select('*')
        .order('last_name')
        .order('first_name');

      if (error) throw error;

      const tournamentPlayerIds = new Set(tournamentPlayers.map(p => p.player_id));
      const available = (data || []).filter((p: Player) => !tournamentPlayerIds.has(p.id));
      
      setAvailablePlayers(available);
    } catch (error) {
      console.error('Error fetching available players:', error);
      showToast('Failed to load available players', 'error');
    }
  }, [tournamentPlayers, supabase]);

  useEffect(() => {
    if (!id) return;
    
    const fetchTournamentData = async () => {
      setLoading(true);
      try {
        await fetchTournament();
        await fetchTeams();
        await fetchPlayers();
        await fetchAvailablePlayers();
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

  const handleSaveTeam = async () => {
    if (!validateTeamForm({ name: teamName })) return;
    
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
      const teamPlayers = tournamentPlayers.filter(p => p.team_id === teamToDelete.id);
      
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
      setTournamentPlayers(tournamentPlayers.map(player => 
        player.team_id === teamToDelete.id ? { ...player, team_id: undefined } : player
      ));
      
      closeDeleteTeamDialog();
    } catch (error) {
      console.error('Error deleting team:', error);
    }
  };

  const handleAddPlayers = async (selectedPlayerIds: string[]) => {
    if (!id || selectedPlayerIds.length === 0) return;

    try {
      const playersToAdd = selectedPlayerIds.map(playerId => {
        const player = availablePlayers.find(p => p.id === playerId);
        if (!player) return null;

        return {
          id: player.id,
          first_name: player.first_name || '',
          last_name: player.last_name || '',
          email: player.email || '',
          handicap_index: player.handicap_index || 0,
          date_of_birth: player.date_of_birth || null,
          years_active: player.years_active || 0,
          phone: player.phone || null,
          created_at: player.created_at || new Date().toISOString(),
          updated_at: player.updated_at || new Date().toISOString()
        } as Player;
      }).filter((p): p is Player => p !== null);
      
      // Prepare player data for insertion with all required fields
      const playerData = playersToAdd.map(player => ({
        tournament_id: id,
        player_id: player.id,
        team_id: selectedTeamId || null,
        handicap: player.handicap_index || 0,
        is_active: true,
        position: null,
        total_score: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }));
      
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
      
      // Update local state
      if (data && data.length > 0) {
        // Map the database response to TournamentPlayer type
        const newPlayers = data.map((item: any): TournamentPlayer => {
          const playerData = item.player ? {
            id: item.player.id,
            first_name: item.player.first_name || '',
            last_name: item.player.last_name || '',
            email: item.player.email || '',
            phone: item.player.phone || '',
            handicap_index: item.player.handicap_index || 0,
            date_of_birth: item.player.date_of_birth || '',
            years_active: item.player.years_active || 0,
            created_at: item.player.created_at,
            updated_at: item.player.updated_at,
            // Backward compatibility fields
            name: `${item.player.first_name || ''} ${item.player.last_name || ''}`.trim(),
            index: item.player.handicap_index || 0,
            team_id: item.team_id || undefined,
            handicap: item.handicap || 0,
            team_name: item.team_name || '',
            position: item.position || undefined,
            is_active: item.is_active !== false
          } : undefined;

          return {
            id: item.id,
            tournament_id: item.tournament_id,
            player_id: item.player_id,
            team_id: item.team_id === null ? undefined : item.team_id,
            handicap: item.handicap || 0,
            is_active: item.is_active !== false,
            position: item.position || undefined,
            total_score: item.total_score || undefined,
            created_at: item.created_at,
            updated_at: item.updated_at,
            player: playerData
          };
        });
        
        // Update players state with proper type assertion
        setPlayers(prevPlayers => [...prevPlayers, ...newPlayers] as Player[]);
        
        // Update available players by filtering out the newly added ones
        setAvailablePlayers(prevAvailable => 
          prevAvailable.filter(p => !selectedPlayerIds.includes(p.id))
        );
        
        // Show success message
        showToast(`${selectedPlayerIds.length} player(s) added successfully`, 'success');
      }
      
      closePlayerDialog();
    } catch (error) {
      console.error('Error adding players:', error);
      showToast(`Failed to add players: ${error instanceof Error ? error.message : 'An unknown error occurred'}`, 'error');
    }
  };

  const handleRemovePlayer = async (playerId: string) => {
    try {
      const playerToRemove = tournamentPlayers.find(p => p.player_id === playerId);
      if (!playerToRemove?.player) {
        console.error('Player not found:', playerId);
        showToast('Player not found. Please refresh the page and try again.', 'error');
        return;
      }
      
      // Show loading indicator or disable buttons here if needed
      setLoading(true);
      
      const { error } = await supabase
        .from('tournament_players')
        .delete()
        .eq('id', playerId);
      
      if (error) throw error;
      
      // Update local state
      setPlayers(prevPlayers => prevPlayers.filter(p => p.id !== playerId));
      
      // Add player back to available players if they exist in the player object
      if (playerToRemove.player) {
        const playerToAdd: Player = {
          id: playerToRemove.player_id,
          first_name: playerToRemove.player.first_name || '',
          last_name: playerToRemove.player.last_name || '',
          email: playerToRemove.player.email || '',
          phone: playerToRemove.player.phone || '',
          handicap_index: playerToRemove.player.handicap_index || 0,
          created_at: playerToRemove.player.created_at,
          updated_at: playerToRemove.player.updated_at,
          // Backward compatibility fields
          name: playerToRemove.player.name || `${playerToRemove.player.first_name || ''} ${playerToRemove.player.last_name || ''}`.trim(),
          index: playerToRemove.player.index || playerToRemove.player.handicap_index || 0,
          team_id: playerToRemove.team_id || undefined,
          handicap: playerToRemove.handicap || 0,
          team_name: playerToRemove.player.team_name || '',
          position: playerToRemove.position || undefined,
          is_active: playerToRemove.is_active !== false,
          date_of_birth: playerToRemove.player.date_of_birth || '',
          years_active: playerToRemove.player.years_active || 0
        };
        setAvailablePlayers([...availablePlayers, playerToAdd]);
      }
      
      // Show success message
      const playerName = getPlayerName(playerToRemove.player);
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
      const playerName = getPlayerName(playerToAssign.player);
      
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
        console.error('Error assigning player to team:', error);
        showToast(`Failed to assign player to team: ${error instanceof Error ? error.message : 'An unknown error occurred'}`, 'error');
        return false;
      }
      
      // Update local state
      setPlayers(players.map(player => 
        player.id === playerId ? { ...player, team_id: teamId } : player
      ));
      
      if (teamId) {
        const teamAssigned = teams.find(t => t.id === teamId);
        showToast(`Successfully assigned ${playerName} to team "${teamAssigned?.name || 'Unknown'}"`, 'success');
      } else {
        showToast(`Successfully removed ${playerName} from their team`, 'success');
      }
        
      return true;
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
    
    // Get the team size based on the tournament's scoring type
    const teamSize = tournament.scoring_type === 'team' ? 2 : 1; // Default team sizes
    
    // Get the number of players currently on the team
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
          <Button 
            onClick={() => handleAddPlayers(selectedPlayerIds)} 
            color="primary"
            disabled={selectedPlayerIds.length === 0}
          >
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
        open={toastState.open}
        autoHideDuration={6000}
        onClose={handleCloseToast}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
        TransitionComponent={(props: SlideProps) => <Slide {...props} direction="up" />}
      >
        <Alert onClose={handleCloseToast} severity={toastState.severity} sx={{ width: '100%' }}>
          {toastState.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TournamentTeams;
