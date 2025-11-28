import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Chip,
  CircularProgress,
  IconButton,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Alert,
  AlertTitle
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Event as EventIcon,
  Group as GroupIcon,
  Person as PersonIcon
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { Tournament, ScoringTypeLabels, ScoringTypeRequiresTeams } from '@saps-golf/shared';
import { useSupabase } from '../../contexts/SupabaseContext';

// Use any for the tournaments prop to allow for both interfaces
interface AdminTournamentsProps {
  tournaments?: any[];
  seasons?: any[];
  courses?: any[];
  onTournamentUpdated?: () => Promise<void>;
  onDeleteConfirm?: (type: string, id: string, name: string) => void;
  setNotification?: (params: { message: string, severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const AdminTournaments: React.FC<AdminTournamentsProps> = ({
  tournaments: propTournaments,
  onDeleteConfirm,
  setNotification
}) => {
  // User is not currently used but kept for future use
  const { user: _user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<Tournament[]>(propTournaments || []);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [tournamentToDelete, setTournamentToDelete] = useState<Tournament | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const supabase = useSupabase();
  const fetchTournaments = async () => {
    // If we received tournaments as props, use those instead of fetching
    if (propTournaments && propTournaments.length > 0) {
      setTournaments(propTournaments);
      setLoading(false);
      return;
    }
    
    setLoading(true);
    try {
      // Get tournaments with their season and course names
      const { data, error } = await supabase
        .from('tournaments')
        .select(`
          *,
          seasons:season_id (name),
          courses:course_id (name)
        `)
        .order('start_date', { ascending: false });

      if (error) throw error;
      setTournaments(data as Tournament[] || []);
    } catch (err) {
      const error = err instanceof Error ? err : new Error('Failed to fetch tournaments');
      console.error('Error fetching tournaments:', error);
      setError(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTournaments();
  }, [propTournaments]);

  const handleAddTournament = () => {
    navigate('/admin/tournaments/new');
  };

  const handleEditTournament = (id: string) => {
    navigate(`/admin/tournaments/edit/${id}`);
  };

  const handleViewTournament = (id: string) => {
    navigate(`/tournaments/${id}`);
  };

  const handleManageTeams = (id: string) => {
    navigate(`/admin/tournaments/${id}/teams`);
  };

  const openDeleteDialog = (tournament: Tournament) => {
    setTournamentToDelete(tournament);
    setDeleteDialogOpen(true);
  };

  const closeDeleteDialog = () => {
    setDeleteDialogOpen(false);
    setTournamentToDelete(null);
  };

  const handleDelete = async () => {
    if (!tournamentToDelete) return;
    
    // If onDeleteConfirm prop exists, use that instead
    if (onDeleteConfirm) {
      onDeleteConfirm('tournaments', tournamentToDelete.id, tournamentToDelete.name);
      setDeleteDialogOpen(false);
      setTournamentToDelete(null);
      return;
    }
    
    setLoading(true);
    try {
      // Delete tournament
      const { error } = await supabase
        .from('tournaments')
        .delete()
        .eq('id', tournamentToDelete.id);
      
      if (error) throw error;
      
      // Remove from local state
      setTournaments(tournaments.filter(t => t.id !== tournamentToDelete.id));
      
      // Close dialog
      setDeleteDialogOpen(false);
      setTournamentToDelete(null);
      
      // Show success message
      if (setNotification) {
        setNotification({
          message: `Tournament ${tournamentToDelete.name} deleted successfully`,
          severity: 'success'
        });
      } else {
        alert(`Tournament ${tournamentToDelete.name} deleted successfully`);
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error('An unknown error occurred');
      setError(error);
      if (setNotification) {
        setNotification({
          message: `Error deleting tournament: ${error.message}`,
          severity: 'error'
        });
      } else {
        alert(`Error deleting tournament: ${error.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getStatusChipColor = (status: Tournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'warning';
      case 'in_progress':
        return 'primary';
      case 'completed':
        return 'success';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: Tournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'Scheduled';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 3 }}>
        <AlertTitle>Error Loading Tournaments</AlertTitle>
        {error.message}
      </Alert>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h5" component="h1">
          Tournament Management
        </Typography>
        <Button 
          variant="contained" 
          color="primary" 
          startIcon={<AddIcon />}
          onClick={handleAddTournament}
        >
          Add Tournament
        </Button>
      </Box>

      <Paper elevation={2}>
        <TableContainer>
          <Table aria-label="tournaments table">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Season</TableCell>
                <TableCell>Dates</TableCell>
                <TableCell>Course</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Scoring Type</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {tournaments.length > 0 ? (
                tournaments.map((tournament) => (
                  <TableRow key={tournament.id} hover>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <EventIcon sx={{ color: 'primary.main' }} />
                        <Typography>{tournament.name}</Typography>
                        {tournament.is_test && (
                          <Chip label="TEST" size="small" color="secondary" variant="outlined" />
                        )}
                      </Box>
                    </TableCell>
                    <TableCell>{tournament.season?.name || 'Unknown Season'}</TableCell>
                    <TableCell>
                      {formatDate(tournament.start_date)} - {formatDate(tournament.end_date)}
                    </TableCell>
                    <TableCell>{tournament.course?.name || 'N/A'}</TableCell>
                    <TableCell>
                      <Chip 
                        label={getStatusLabel(tournament.status)} 
                        color={getStatusChipColor(tournament.status) as any}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>{ScoringTypeLabels[tournament.scoring_type]}</TableCell>
                    <TableCell align="right">
                      <IconButton 
                        aria-label="view" 
                        onClick={() => handleViewTournament(tournament.id)}
                        size="small"
                        title="View Tournament"
                      >
                        <EventIcon fontSize="small" />
                      </IconButton>
                      <IconButton 
                        aria-label="edit" 
                        onClick={() => handleEditTournament(tournament.id)}
                        size="small"
                        title="Edit Tournament"
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                      {/* Add teams/players management button */}
                      <IconButton 
                        aria-label="manage teams and players" 
                        onClick={() => handleManageTeams(tournament.id)}
                        size="small"
                        color="primary"
                        title={ScoringTypeRequiresTeams(tournament.scoring_type) ? "Manage Teams & Players" : "Manage Players"}
                      >
                        {ScoringTypeRequiresTeams(tournament.scoring_type) ? 
                          <GroupIcon fontSize="small" /> : 
                          <PersonIcon fontSize="small" />}
                      </IconButton>
                      <IconButton 
                        aria-label="delete" 
                        onClick={() => openDeleteDialog(tournament)}
                        size="small"
                        color="error"
                        title="Delete Tournament"
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={7} align="center">
                    <Typography variant="body1" sx={{ py: 2 }}>
                      No tournaments found. Click "Add Tournament" to create a new tournament.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={deleteDialogOpen}
        onClose={closeDeleteDialog}
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
      >
        <DialogTitle id="alert-dialog-title">
          {"Delete Tournament?"}
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="alert-dialog-description">
            Are you sure you want to delete the tournament "{tournamentToDelete?.name}"? 
            This action cannot be undone and will remove all associated data including teams, 
            players, rounds, and scores.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDeleteDialog}>Cancel</Button>
          <Button onClick={handleDelete} color="error" autoFocus>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AdminTournaments;
