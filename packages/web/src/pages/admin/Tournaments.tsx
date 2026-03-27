import React, { useState, useEffect, useMemo } from 'react';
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
  AlertTitle,
  TextField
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
import { Tournament, ScoringTypeLabels, ScoringTypeRequiresTeams, ServiceFactory, parseDateLocal } from '@saps-golf/core';
import { useSupabase } from '../../contexts/SupabaseContext';
import TournamentScoreImport from '../../components/admin/modules/tournaments/TournamentScoreImport';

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
  const [deleteConfirmName, setDeleteConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const supabase = useSupabase();
  const serviceFactory = useMemo(() => ServiceFactory.create(supabase), [supabase]);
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
          season:season_id (id, name),
          course:course_id (id, name)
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
    setDeleteConfirmName('');
  };

  const handleDelete = async () => {
    if (!tournamentToDelete) return;
    
    // Require exact name match
    if (deleteConfirmName !== tournamentToDelete.name) {
      return;
    }
    
    // If onDeleteConfirm prop exists, use that instead
    if (onDeleteConfirm) {
      onDeleteConfirm('tournaments', tournamentToDelete.id, tournamentToDelete.name);
      closeDeleteDialog();
      return;
    }
    
    setDeleting(true);
    try {
      // Use cascade delete RPC
      const adminService = await serviceFactory.getAdminService();
      const result = await adminService.deleteTournament(tournamentToDelete.id);
      
      if (!result.success) {
        throw result.error || new Error('Failed to delete tournament');
      }
      
      // Remove from local state
      setTournaments(tournaments.filter(t => t.id !== tournamentToDelete.id));
      
      const deletedName = tournamentToDelete.name;
      
      // Close dialog
      closeDeleteDialog();
      
      // Show success message
      if (setNotification) {
        setNotification({
          message: `Tournament "${deletedName}" and all related data deleted successfully`,
          severity: 'success'
        });
      } else {
        alert(`Tournament "${deletedName}" and all related data deleted successfully`);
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
      setDeleting(false);
    }
  };

  const formatDate = (dateString: string) => {
    return parseDateLocal(dateString)?.toLocaleDateString(undefined, {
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
                    <TableCell>
                      {(tournament as any).format_subtype === 'team_cup_play' ? '—' : (tournament.course?.name || 'N/A')}
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={getStatusLabel(tournament.status)} 
                        color={getStatusChipColor(tournament.status) as any}
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      {(tournament as any).format_subtype === 'team_cup_play' ? '—' : ScoringTypeLabels[tournament.scoring_type]}
                    </TableCell>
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
        onClose={deleting ? undefined : closeDeleteDialog}
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
        disableEscapeKeyDown={deleting}
      >
        <DialogTitle id="alert-dialog-title" sx={{ color: 'error.main' }}>
          Delete Tournament Permanently
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="alert-dialog-description" sx={{ mb: 2 }}>
            <strong>Warning:</strong> This action cannot be undone. Deleting the tournament 
            <strong> "{tournamentToDelete?.name}"</strong> will permanently remove:
          </DialogContentText>
          <Box component="ul" sx={{ pl: 2, mb: 2, color: 'text.secondary' }}>
            <li>All session matches and scores</li>
            <li>All hole-by-hole score data</li>
            <li>All player match scores and handicap snapshots</li>
            <li>All player points earned</li>
            <li>All tournament teams and player assignments</li>
            <li>All tournament days and sessions</li>
            <li>The tournament record itself</li>
          </Box>
          <DialogContentText sx={{ mb: 2 }}>
            To confirm deletion, type the exact tournament name below:
          </DialogContentText>
          <TextField
            autoFocus
            fullWidth
            label="Tournament Name"
            placeholder={tournamentToDelete?.name}
            value={deleteConfirmName}
            onChange={(e) => setDeleteConfirmName(e.target.value)}
            disabled={deleting}
            error={deleteConfirmName.length > 0 && deleteConfirmName !== tournamentToDelete?.name}
            helperText={
              deleteConfirmName.length > 0 && deleteConfirmName !== tournamentToDelete?.name
                ? 'Name does not match'
                : `Type "${tournamentToDelete?.name}" to confirm`
            }
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDeleteDialog} disabled={deleting}>Cancel</Button>
          <Button 
            onClick={handleDelete} 
            color="error" 
            variant="contained"
            disabled={deleting || deleteConfirmName !== tournamentToDelete?.name}
          >
            {deleting ? 'Deleting...' : 'Delete Tournament'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Historical Score Import */}
      <Paper elevation={2} sx={{ mt: 3, p: 3 }}>
        <TournamentScoreImport />
      </Paper>
    </Box>
  );
};

export default AdminTournaments;
