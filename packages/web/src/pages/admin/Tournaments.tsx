import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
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
  TextField,
  alpha,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Event as EventIcon,
  Group as GroupIcon,
  Person as PersonIcon,
  ListAlt as RoundsIcon,
  Visibility as VisibilityIcon,
  VisibilityOff as VisibilityOffIcon,
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { Tournament, ScoringTypeLabels, ScoringTypeRequiresTeams, ServiceFactory, parseDateLocal } from '@saps-golf/core';
import { useSupabase } from '../../contexts/SupabaseContext';
import SearchableTable from '../../components/admin/common/SearchableTable';
import AdminHero from '../../components/admin/common/AdminHero';
import {
  adminTableSurfaceSx,
} from '../../components/admin/common/adminModernStyles';
import { getAdminButtonStyles } from '../../components/admin/common/adminThemeColors';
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
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  // User is not currently used but kept for future use
  const { user: _user } = useAuth();
  const navigate = useNavigate();
  const [loading] = useState(false);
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
      return;
    }
    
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

  const handleManageTournament = (id: string) => {
    navigate(`/admin/tournaments/${id}`);
  };

  const handleManageRounds = (id: string) => {
    navigate(`/admin/tournaments/${id}/rounds`);
  };

  const handleManageHorseRace = (id: string) => {
    navigate(`/admin/tournaments/${id}/horse-race`);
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

  // Toggle tournament visibility (is_hidden) using RPC
  const handleToggleVisibility = async (tournament: Tournament) => {
    try {
      const newHiddenState = !tournament.is_hidden;
      const { error } = await supabase.rpc('toggle_tournament_visibility' as any, {
        p_tournament_id: tournament.id,
        p_is_hidden: newHiddenState
      });

      if (error) throw error;

      // Update local state
      setTournaments(prev => prev.map(t =>
        t.id === tournament.id ? { ...t, is_hidden: newHiddenState } : t
      ));

      if (setNotification) {
        setNotification({
          message: `Tournament ${newHiddenState ? 'hidden' : 'shown'} successfully`,
          severity: 'success'
        });
      }
    } catch (err) {
      console.error('Error toggling tournament visibility:', err);
      if (setNotification) {
        setNotification({
          message: 'Failed to toggle tournament visibility',
          severity: 'error'
        });
      }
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
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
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
    <>
      <AdminHero
        title="Tournament Management"
        subtitle="Create and manage golf tournaments, configure scoring types, and handle tournament operations"
        actions={
          <Button 
            variant="contained" 
            color="inherit"
            startIcon={<AddIcon />}
            onClick={handleAddTournament}
            sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
          >
            Add Tournament
          </Button>
        }
      />

      {/* Tournaments Table */}
      <SearchableTable
        data={tournaments || []}
        keyField="id"
        searchFields={['name', 'scoring_type']}
        searchPlaceholder="Search by tournament name, season, course, or scoring type..."
        columns={[
          {
            id: 'name',
            label: 'Name',
            minWidth: 200,
            format: (_value: any, row: any) => (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <EventIcon sx={{ color: 'primary.main', fontSize: 20 }} />
                <Typography
                  variant="body1"
                  fontWeight={500}
                  sx={{ cursor: 'pointer', '&:hover': { textDecoration: 'underline', color: 'primary.main' } }}
                  onClick={() => handleManageTournament(row.id)}
                >
                  {row.name}
                </Typography>
                {row.is_test && (
                  <Chip label="TEST" size="small" color="secondary" variant="outlined" />
                )}
                {row.is_hidden && (
                  <Chip label="HIDDEN" size="small" color="default" variant="outlined" />
                )}
              </Box>
            ),
          },
          {
            id: 'season',
            label: 'Season',
            minWidth: 120,
            format: (_value: any, row: any) => row.season?.name || 'Unknown Season',
          },
          {
            id: 'dates',
            label: 'Dates',
            minWidth: 160,
            format: (_value: any, row: any) => (
              `${formatDate(row.start_date)} - ${formatDate(row.end_date)}`
            ),
          },
          {
            id: 'course',
            label: 'Course',
            minWidth: 150,
            format: (_value: any, row: any) => {
              if ((row as any).format_subtype === 'team_cup_play') {
                return '—';
              }
              return row.course?.name || 'N/A';
            },
          },
          {
            id: 'status',
            label: 'Status',
            minWidth: 100,
            format: (_value: any, row: any) => (
              <Chip 
                label={getStatusLabel(row.status)} 
                color={getStatusChipColor(row.status) as any}
                size="small"
              />
            ),
          },
          {
            id: 'scoring_type',
            label: 'Scoring Type',
            minWidth: 120,
            format: (_value: any, row: any) => {
              if ((row as any).format_subtype === 'team_cup_play') {
                return '—';
              }
              return ScoringTypeLabels[row.scoring_type as keyof typeof ScoringTypeLabels];
            },
          },
          {
            id: 'actions',
            label: 'Actions',
            minWidth: 200,
            align: 'right',
            format: (_value: any, row: any) => (
              <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                <IconButton 
                  onClick={() => handleViewTournament(row.id)}
                  size="small"
                  title="View Tournament"
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { color: '#3b82f6', backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  <EventIcon fontSize="small" />
                </IconButton>
                <IconButton 
                  onClick={() => handleEditTournament(row.id)}
                  size="small"
                  title="Edit Tournament"
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { color: '#3b82f6', backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  <EditIcon fontSize="small" />
                </IconButton>
                <IconButton
                  onClick={() => (row as any).format_subtype === 'horse_race' ? handleManageHorseRace(row.id) : handleManageRounds(row.id)}
                  size="small"
                  title={(row as any).format_subtype === 'horse_race' ? 'Manage Horse Race' : 'Manage Rounds & Scores'}
                  sx={{
                    color: '#64748b',
                    '&:hover': { color: '#3b82f6', backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  <RoundsIcon fontSize="small" />
                </IconButton>
                <IconButton
                  onClick={() => handleManageTeams(row.id)}
                  size="small"
                  color="primary"
                  title={ScoringTypeRequiresTeams(row.scoring_type) ? "Manage Teams & Players" : "Manage Players"}
                  sx={{ 
                    '&:hover': { backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  {ScoringTypeRequiresTeams(row.scoring_type) ? 
                    <GroupIcon fontSize="small" /> : 
                    <PersonIcon fontSize="small" />}
                </IconButton>
                <IconButton
                  onClick={() => handleToggleVisibility(row)}
                  size="small"
                  title={row.is_hidden ? 'Show Tournament' : 'Hide Tournament'}
                  sx={{
                    '&:hover': { backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  {row.is_hidden ? (
                    <VisibilityOffIcon fontSize="small" />
                  ) : (
                    <VisibilityIcon fontSize="small" />
                  )}
                </IconButton>
                <IconButton
                  onClick={() => openDeleteDialog(row)}
                  size="small"
                  color="error"
                  title="Delete Tournament"
                  sx={{
                    '&:hover': { backgroundColor: alpha('#ef4444', 0.04) }
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            ),
          },
        ]}
        emptyMessage="No tournaments found. Click 'Add Tournament' to create a new tournament."
        sx={adminTableSurfaceSx}
      />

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
    </>
  );
};

export default AdminTournaments;
