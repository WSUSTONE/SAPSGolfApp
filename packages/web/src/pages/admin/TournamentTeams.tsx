// 1. Fix imports and type definitions
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSupabaseClient } from '@supabase/auth-helpers-react';
import { ServiceFactory } from '@saps-golf/shared';
import { AdminService } from '@saps-golf/shared';
import {
  Typography,
  Box,
  Button,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  TextField,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  List,
  ListItem,
  ListItemText,
  FormHelperText,
  CircularProgress,
  Chip,
  IconButton,
  Tooltip,
  Slide,
  SlideProps,
  Snackbar,
  Alert
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Add as AddIcon,
  PersonAdd as PersonAddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon
} from '@mui/icons-material';

// Define types
interface Player {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  handicap_index?: number;
  created_at: string;
  updated_at: string;
  name?: string;
  index?: number;
  date_of_birth?: string;
  years_active?: number;
  team_id?: string;
  player?: Player;
  handicap?: number;
  team_name?: string;
  position?: number;
  is_active?: boolean;
}

interface Tournament {
  id: string;
  name: string;
  description?: string;
  start_date: string;
  end_date: string;
  status: 'upcoming' | 'active' | 'completed' | 'cancelled';
  scoring_type: 'individual' | 'team' | 'individual_team';
  created_at: string;
  updated_at: string;
}

interface TournamentPlayer {
  id: string;
  tournament_id: string;
  player_id: string;
  team_id?: string | null;
  position?: number | null;
  is_active: boolean;
  total_score?: number | null;
  handicap?: number;
  created_at: string;
  updated_at: string;
  player: Player;
}

interface TournamentTeam {
  id: string;
  tournament_id: string;
  name: string;
  description?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  players: TournamentPlayer[];
}

// Helper functions for scoring type checks
const SCORING_TYPE_PROPERTIES = {
  individual: { teamSize: 1, requiresTeams: false },
  team: { teamSize: 2, requiresTeams: true },
  individual_team: { teamSize: 4, requiresTeams: true }
};

const ScoringTypeRequiresTeams = (scoringType: keyof typeof SCORING_TYPE_PROPERTIES): boolean => {
  return SCORING_TYPE_PROPERTIES[scoringType]?.requiresTeams ?? false;
};

interface AdminTournamentTeamsProps {
  tournaments?: any[];
  seasons?: any[];
  courses?: any[];
  onTournamentUpdated?: () => Promise<void>;
  onDeleteConfirm?: (type: string, id: string, name: string) => void;
  setNotification?: (params: { message: string, severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const TournamentTeams: React.FC<AdminTournamentTeamsProps> = ({}) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supabase = useSupabaseClient();
  
  // Initialize services
  const serviceFactory = new ServiceFactory(supabase);
  const adminService = new AdminService(supabase);
  const teamService = serviceFactory.getTeamService();
  
  // State
  const [loading, setLoading] = useState<boolean>(true);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayer[]>([]);
  const [players, setPlayers] = useState<TournamentPlayer[]>([]);
  const [availablePlayers, setAvailablePlayers] = useState<Player[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toastState, setToastState] = useState<{ 
    open: boolean; 
    message: string; 
    severity: 'success' | 'error' | 'info' | 'warning' 
  }>({ 
    open: false, 
    message: '', 
    severity: 'info' 
  });

  // Toast notification handlers
  const showToast = (message: string, severity: 'success' | 'error' | 'info' | 'warning' = 'info') => {
    setToastState({ open: true, message, severity });
  };

  const handleCloseToast = () => {
    setToastState(prev => ({ ...prev, open: false }));
  };

  // Form state
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [currentTeam, setCurrentTeam] = useState<TournamentTeam | null>(null);
  const [openTeamDialog, setOpenTeamDialog] = useState(false);
  const [openPlayerDialog, setOpenPlayerDialog] = useState(false);
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>('');
  const [deleteTeamDialogOpen, setDeleteTeamDialogOpen] = useState(false);
  const [teamToDelete, setTeamToDelete] = useState<TournamentTeam | null>(null);

  // Load tournament data
  useEffect(() => {
    const loadTournament = async () => {
      if (!id) return;
      
      try {
        setLoading(true);
        // TODO: Implement tournament loading logic
        // const data = await adminService.getTournament(id);
        // setTournament(data);
      } catch (error) {
        console.error('Error loading tournament:', error);
        showToast('Failed to load tournament', 'error');
      } finally {
        setLoading(false);
      }
    };

    loadTournament();
  }, [id]);

  // Handle team creation/update
  const handleSaveTeam = async () => {
    // TODO: Implement team save logic
  };

  // Handle team deletion
  const handleDeleteTeam = async () => {
    // TODO: Implement team deletion logic
  };

  // Render loading state
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
        <CircularProgress />
      </Box>
    );
  }

  // Render error state if no tournament
  if (!tournament) {
    return (
      <Box p={3}>
        <Typography variant="h6" color="error">
          Tournament not found
        </Typography>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate(-1)}
          sx={{ mt: 2 }}
        >
          Back to Tournaments
        </Button>
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Box display="flex" alignItems="center" mb={3}>
        <IconButton onClick={() => navigate(-1)} sx={{ mr: 2 }}>
          <ArrowBackIcon />
        </IconButton>
        <Typography variant="h4">{tournament.name} - Teams</Typography>
        <Box flexGrow={1} />
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => {
            setCurrentTeam(null);
            setTeamName('');
            setTeamDescription('');
            setOpenTeamDialog(true);
          }}
        >
          Add Team
        </Button>
      </Box>

      {/* Teams List */}
      <Paper sx={{ mb: 3 }}>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Team Name</TableCell>
                <TableCell>Players</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {teams.length > 0 ? (
                teams.map((team) => (
                  <TableRow key={team.id}>
                    <TableCell>{team.name}</TableCell>
                    <TableCell>{team.players?.length || 0} players</TableCell>
                    <TableCell>
                      <Chip
                        label={team.is_active ? 'Active' : 'Inactive'}
                        color={team.is_active ? 'success' : 'default'}
                        size="small"
                      />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => {
                          setCurrentTeam(team);
                          setTeamName(team.name);
                          setTeamDescription(team.description || '');
                          setOpenTeamDialog(true);
                        }}
                      >
                        <EditIcon />
                      </IconButton>
                      <IconButton
                        size="small"
                        onClick={() => {
                          setTeamToDelete(team);
                          setDeleteTeamDialogOpen(true);
                        }}
                        sx={{ color: 'error.main' }}
                      >
                        <DeleteIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} align="center">
                    No teams found. Create your first team to get started.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Add/Edit Team Dialog */}
      <Dialog open={openTeamDialog} onClose={() => setOpenTeamDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{currentTeam ? 'Edit Team' : 'Add New Team'}</DialogTitle>
        <DialogContent>
          <Box mt={2}>
            <TextField
              fullWidth
              label="Team Name"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              margin="normal"
              required
              error={!!errors.teamName}
              helperText={errors.teamName}
            />
            <TextField
              fullWidth
              label="Description"
              value={teamDescription}
              onChange={(e) => setTeamDescription(e.target.value)}
              margin="normal"
              multiline
              rows={3}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenTeamDialog(false)}>Cancel</Button>
          <Button onClick={handleSaveTeam} color="primary" variant="contained">
            {currentTeam ? 'Update' : 'Create'} Team
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteTeamDialogOpen}
        onClose={() => setDeleteTeamDialogOpen(false)}
      >
        <DialogTitle>Confirm Delete</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the team "{teamToDelete?.name}"? This action cannot be undone.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTeamDialogOpen(false)}>Cancel</Button>
          <Button 
            onClick={handleDeleteTeam} 
            color="error" 
            variant="contained"
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Toast Notification */}
      <Snackbar
        open={toastState.open}
        autoHideDuration={6000}
        onClose={handleCloseToast}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Alert onClose={handleCloseToast} severity={toastState.severity}>
          {toastState.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TournamentTeams;