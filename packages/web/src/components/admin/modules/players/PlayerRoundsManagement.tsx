import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Chip,
  Tooltip,
  Alert,
  Grid,
  Typography,
} from '@mui/material';
import {
  Add as AddIcon,
  EmojiEvents as TrophyIcon,
  Sports as SportsIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
} from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import ResponsiveTable, { TableColumn } from '../../common/ResponsiveTable';
import ResponsiveDialog from '../../common/ResponsiveDialog';
import { ResponsiveTextField, ResponsiveSelect, ResponsiveFormGrid, FormActions } from '../../common/ResponsiveForm';
import TableActions, { createEditAction, createDeleteAction } from '../../common/TableActions';
import { Player } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';

// Types for manual rounds
export interface ManualRound {
  id: string;
  player_id: string;
  course_id: string;
  course_name?: string;
  tee_id: string;
  tee_name?: string;
  tee_color?: string;
  tee_rating?: number;
  slope_rating?: number;
  round_date: string;
  score: number;
  holes_played: number;
  nine_played?: 'front' | 'back';
  round_type: 'regular' | 'tournament' | 'playoff' | 'practice';
  notes?: string;
  differential?: number;
  used_in_handicap?: boolean;
  created_at?: string;
}

interface PlayerRoundsManagementProps {
  player: Player;
  open: boolean;
  onClose: () => void;
}

const PlayerRoundsManagement: React.FC<PlayerRoundsManagementProps> = ({
  player,
  open,
  onClose,
}) => {
  const { adminService, showNotification, showConfirmDialog, courses } = useAdmin();
  
  // State for rounds
  const [rounds, setRounds] = useState<ManualRound[]>([]);
  const [loading, setLoading] = useState(false);
  
  // State for round dialog
  const [roundDialogOpen, setRoundDialogOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentRound, setCurrentRound] = useState<Partial<ManualRound>>({});
  
  // Courses are now loaded from admin context
  // Tees for selected course
  const [availableTees, setAvailableTees] = useState<Array<{id: string, name: string, color: string, tee_rating: number, slope_rating: number}>>([]);

  // Round type options
  const roundTypeOptions = [
    { value: 'regular', label: 'Regular Round' },
    { value: 'tournament', label: 'Tournament Round' },
    { value: 'playoff', label: 'Playoff Round' },
    { value: 'practice', label: 'Practice Round' },
  ];

  // Holes played options
  const holesPlayedOptions = [
    { value: '18', label: '18 Holes' },
    { value: '9', label: '9 Holes' },
  ];

  // Nine played options
  const ninePlayedOptions = [
    { value: 'front', label: 'Front 9 (Holes 1-9)' },
    { value: 'back', label: 'Back 9 (Holes 10-18)' },
  ];

  // Load player rounds when dialog opens
  useEffect(() => {
    if (open && player.id) {
      loadPlayerRounds();
    }
  }, [open, player.id]);

  const loadPlayerRounds = async () => {
    if (!adminService) return;
    
    setLoading(true);
    try {
      // TODO: Implement getPlayerManualRounds in adminService
      // const result = await adminService.getPlayerManualRounds(player.id);
      // if (result.success) {
      //   setRounds(result.data || []);
      // } else {
      //   showNotification('Error loading rounds', 'error');
      // }
      
      // For now, start with empty array until backend is implemented
      setRounds([]);
    } catch (error) {
      console.error('Error loading player rounds:', error);
      showNotification('Error loading rounds', 'error');
    } finally {
      setLoading(false);
    }
  };


  // Define table columns for rounds
  const roundColumns: TableColumn<ManualRound>[] = [
    {
      id: 'round_date',
      label: 'Date',
      priority: 'high',
      minWidth: 100,
      format: (value) => new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
    },
    {
      id: 'course_name',
      label: 'Course & Tee',
      priority: 'high',
      minWidth: 200,
      format: (_, round) => (
        <Box>
          <Typography variant="body2" fontWeight="medium">
            {round.course_name}
          </Typography>
          {round.tee_name && (
            <Typography variant="caption" color="text.secondary">
              {round.tee_name} ({round.tee_color}) - {round.tee_rating}/{round.slope_rating}
            </Typography>
          )}
        </Box>
      ),
    },
    {
      id: 'score',
      label: 'Score',
      priority: 'high',
      align: 'center',
      minWidth: 120,
      format: (_, round) => (
        <Box sx={{ textAlign: 'center' }}>
          <Typography variant="body2" fontWeight="medium">
            {round.score}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {round.holes_played === 9 
              ? `9H (${round.nine_played === 'front' ? 'Front' : 'Back'})`
              : '18H'
            }
          </Typography>
        </Box>
      ),
    },
    {
      id: 'differential',
      label: 'Differential',
      priority: 'medium',
      align: 'center',
      minWidth: 100,
      format: (value) => value ? value.toFixed(1) : '-',
    },
    {
      id: 'round_type',
      label: 'Type',
      priority: 'medium',
      minWidth: 120,
      format: (value) => {
        const typeConfig = {
          regular: { label: 'Regular', color: 'default' as const, icon: null },
          tournament: { label: 'Tournament', color: 'warning' as const, icon: <TrophyIcon sx={{ fontSize: 16 }} /> },
          playoff: { label: 'Playoff', color: 'secondary' as const, icon: <SportsIcon sx={{ fontSize: 16 }} /> },
          practice: { label: 'Practice', color: 'info' as const, icon: null },
        };
        
        const config = typeConfig[value as keyof typeof typeConfig] || typeConfig.regular;
        
        return (
          <Chip
            label={config.label}
            color={config.color}
            size="small"
            {...(config.icon && { icon: config.icon })}
          />
        );
      },
    },
    {
      id: 'used_in_handicap',
      label: 'Used',
      priority: 'low',
      align: 'center',
      minWidth: 80,
      hideOnMobile: true,
      format: (value) => (
        value ? (
          <Tooltip title="Used in handicap calculation">
            <CheckCircleIcon color="success" fontSize="small" />
          </Tooltip>
        ) : (
          <Tooltip title="Not used in handicap calculation">
            <CancelIcon color="disabled" fontSize="small" />
          </Tooltip>
        )
      ),
    },
  ];

  // Handle round dialog
  // Load tees for selected course
  const loadTeesForCourse = async (courseId: string) => {
    if (!adminService || !courseId) return;
    
    try {
      // TODO: Implement getCourseTees in adminService
      // const result = await adminService.getCourseTees(courseId);
      // if (result.success) {
      //   setAvailableTees(result.data || []);
      // }
      
      // Mock tees for now - replace with real data
      setAvailableTees([
        { id: '1', name: 'Championship', color: 'Blue', tee_rating: 72.1, slope_rating: 131 },
        { id: '2', name: 'Regular', color: 'White', tee_rating: 69.8, slope_rating: 125 },
        { id: '3', name: 'Forward', color: 'Red', tee_rating: 67.2, slope_rating: 118 },
      ]);
    } catch (error) {
      console.error('Error loading tees:', error);
      setAvailableTees([]);
    }
  };

  const handleOpenRoundDialog = (round?: ManualRound, isTournament = false) => {
    if (round) {
      setCurrentRound({ ...round });
      setEditMode(true);
      // Load tees for the course
      if (round.course_id) {
        loadTeesForCourse(round.course_id);
      }
    } else {
      setCurrentRound({
        player_id: player.id,
        round_date: new Date().toISOString().split('T')[0],
        round_type: isTournament ? 'tournament' : 'regular',
        score: 0,
        holes_played: 18,
        nine_played: undefined,
      });
      setEditMode(false);
      setAvailableTees([]);
    }
    setRoundDialogOpen(true);
  };

  const handleCloseRoundDialog = () => {
    setRoundDialogOpen(false);
    setCurrentRound({});
  };

  const handleSaveRound = async () => {
    if (!adminService || !currentRound.course_id || !currentRound.tee_id || !currentRound.score) {
      showNotification('Please fill in all required fields (course, tee, and score)', 'error');
      return;
    }

    try {
      // TODO: Implement savePlayerManualRound in adminService
      // const result = editMode 
      //   ? await adminService.updatePlayerManualRound(currentRound.id!, currentRound)
      //   : await adminService.createPlayerManualRound(currentRound);
      
      // if (result.success) {
        showNotification(
          `Round ${editMode ? 'updated' : 'added'} successfully`,
          'success'
        );
        handleCloseRoundDialog();
        loadPlayerRounds();
      // }
    } catch (error) {
      console.error('Error saving round:', error);
      showNotification('Error saving round', 'error');
    }
  };

  const handleDeleteRound = (roundId: string, courseName: string) => {
    (async () => {
      const confirmed = await showConfirmDialog(
        'Delete Round',
        `Are you sure you want to delete the round at ${courseName}? This action cannot be undone.`
      );

      if (!confirmed) return;

      try {
        // TODO: Implement deletePlayerManualRound in adminService
        // await adminService.deletePlayerManualRound(roundId);
        void roundId; // placeholder until delete is implemented
        showNotification('Round deleted successfully', 'success');
        loadPlayerRounds();
      } catch (error) {
        console.error('Error deleting round:', error);
        showNotification('Error deleting round', 'error');
      }
    })();
  };

  return (
    <>
      {/* Main Rounds Management Dialog */}
      <ResponsiveDialog
        open={open}
        onClose={onClose}
        title={`Manage Rounds - ${player.name}`}
        maxWidth="lg"
      >
        <Box sx={{ mb: 3 }}>
          <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => handleOpenRoundDialog()}
            >
              Add Round
            </Button>
            <Button
              variant="outlined"
              color="warning"
              startIcon={<TrophyIcon />}
              onClick={() => handleOpenRoundDialog(undefined, true)}
            >
              Add Tournament Round
            </Button>
          </Box>
          
          <Alert severity="info" sx={{ mb: 2 }}>
            Manual rounds are used in handicap calculations alongside match rounds. 
            Tournament and playoff rounds are specially marked for tracking purposes.
          </Alert>
        </Box>

        <ResponsiveTable
          columns={roundColumns}
          data={rounds}
          keyField="id"
          loading={loading}
          emptyMessage="No rounds found. Add some rounds to get started."
          mobileCardTitle={(round) => `${round.course_name} - ${round.score}`}
          mobileCardSubtitle={(round) => new Date(round.round_date).toLocaleDateString()}
          renderActions={(round) => (
            <TableActions
              actions={[
                createEditAction(() => handleOpenRoundDialog(round)),
                createDeleteAction(() => handleDeleteRound(round.id, round.course_name || 'Unknown Course')),
              ]}
            />
          )}
        />
      </ResponsiveDialog>

      {/* Round Entry Dialog */}
      <ResponsiveDialog
        open={roundDialogOpen}
        onClose={handleCloseRoundDialog}
        title={editMode ? 'Edit Round' : 'Add Round'}
        actions={
          <FormActions
            onCancel={handleCloseRoundDialog}
            onSubmit={handleSaveRound}
            submitLabel={editMode ? 'Update Round' : 'Add Round'}
          />
        }
      >
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <ResponsiveFormGrid spacing={2}>
            <Grid item xs={12} sm={6}>
              <DatePicker
                label="Round Date"
                value={currentRound.round_date ? new Date(currentRound.round_date) : null}
                onChange={(date) => setCurrentRound({
                  ...currentRound,
                  round_date: date?.toISOString().split('T')[0] || ''
                })}
                slotProps={{
                  textField: {
                    fullWidth: true,
                    required: true,
                  }
                }}
              />
            </Grid>
            
            <Grid item xs={12} sm={6}>
              <ResponsiveSelect
                label="Course"
                value={currentRound.course_id || ''}
                onChange={(value) => {
                  setCurrentRound({ ...currentRound, course_id: value, tee_id: '' });
                  if (value) {
                    loadTeesForCourse(value);
                  } else {
                    setAvailableTees([]);
                  }
                }}
                options={courses?.map(course => ({ value: course.id, label: course.name })) || []}
                required
              />
            </Grid>
            
            <Grid item xs={12} sm={6}>
              <ResponsiveSelect
                label="Tee"
                value={currentRound.tee_id || ''}
                onChange={(value) => setCurrentRound({ ...currentRound, tee_id: value })}
                options={availableTees.map(tee => ({ 
                  value: tee.id, 
                  label: `${tee.name} (${tee.color}) - ${tee.tee_rating}/${tee.slope_rating}` 
                }))}
                required
                disabled={!currentRound.course_id}
              />
            </Grid>
            
            <Grid item xs={12} sm={4}>
              <ResponsiveSelect
                label="Holes Played"
                value={currentRound.holes_played?.toString() || '18'}
                onChange={(value) => {
                  const holes = parseInt(value);
                  setCurrentRound({ 
                    ...currentRound, 
                    holes_played: holes,
                    nine_played: holes === 18 ? undefined : currentRound.nine_played
                  });
                }}
                options={holesPlayedOptions}
                required
              />
            </Grid>
            
            {currentRound.holes_played === 9 && (
              <Grid item xs={12} sm={4}>
                <ResponsiveSelect
                  label="Which Nine"
                  value={currentRound.nine_played || ''}
                  onChange={(value) => setCurrentRound({ ...currentRound, nine_played: value as 'front' | 'back' })}
                  options={ninePlayedOptions}
                  required
                />
              </Grid>
            )}
            
            <Grid item xs={12} sm={4}>
              <ResponsiveTextField
                label="Score"
                type="number"
                value={currentRound.score?.toString() || ''}
                onChange={(value) => setCurrentRound({ ...currentRound, score: parseInt(value) || 0 })}
                required
                placeholder={currentRound.holes_played === 9 ? "e.g., 42" : "e.g., 85"}
              />
            </Grid>
            
            
            <Grid item xs={12} sm={6}>
              <ResponsiveSelect
                label="Round Type"
                value={currentRound.round_type || 'regular'}
                onChange={(value) => setCurrentRound({ ...currentRound, round_type: value as any })}
                options={roundTypeOptions}
                required
              />
            </Grid>
            
            <Grid item xs={12}>
              <ResponsiveTextField
                label="Notes (Optional)"
                value={currentRound.notes || ''}
                onChange={(value) => setCurrentRound({ ...currentRound, notes: value })}
                multiline
                rows={3}
                placeholder="Any additional notes about this round..."
              />
            </Grid>
          </ResponsiveFormGrid>
        </LocalizationProvider>
      </ResponsiveDialog>
    </>
  );
};

export default PlayerRoundsManagement;
