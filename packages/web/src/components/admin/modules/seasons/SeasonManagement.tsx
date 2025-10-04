import React, { useState } from 'react';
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
  IconButton,
  FormControlLabel,
  Switch,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions
} from '@mui/material';
import { 
  Add as AddIcon, 
  Edit as EditIcon, 
  Delete as DeleteIcon,
  Gavel as DraftIcon,
  CheckCircle as CompleteIcon
} from '@mui/icons-material';
import { Season, DraftService } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface SeasonFormData {
  id?: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}
const SeasonManagement: React.FC = () => {
  const { adminService, seasons, players, fetchData, showNotification, showConfirmDialog } = useAdmin();
  const supabase = useSupabase();
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentSeason, setCurrentSeason] = useState<SeasonFormData>({
    name: '', 
    start_date: '', 
    end_date: '', 
    is_active: false 
  });
  
  // Draft initialization state
  const [openDraftDialog, setOpenDraftDialog] = useState(false);
  const [selectedSeasonForDraft, setSelectedSeasonForDraft] = useState<Season | null>(null);
  const [teamCount, setTeamCount] = useState<8 | 12 | 16>(12);
  const [activePlayers, setActivePlayers] = useState<number>(0);
  const [draftDate, setDraftDate] = useState<string>('');
  const [draftStatuses, setDraftStatuses] = useState<Record<string, string>>({});

  // Open the dialog for creating or editing a season
  const handleOpenDialog = (season?: Season) => {
    if (season) {
      setCurrentSeason({ ...season });
      setEditMode(true);
    } else {
      setCurrentSeason({ name: '', start_date: '', end_date: '', is_active: false });
      setEditMode(false);
    }
    setOpenDialog(true);
  };

  // Close the dialog
  const handleCloseDialog = () => {
    setOpenDialog(false);
    setCurrentSeason({
      name: '', 
      start_date: '', 
      end_date: '', 
      is_active: false 
    });
  };

  // Save the season (create or update)
  const handleSaveSeason = async () => {
    if (!adminService) {
      showNotification('Admin service is not available', 'error');
      return;
    }

    if (!currentSeason.name || !currentSeason.start_date) {
      showNotification('Name and start date are required', 'error');
      return;
    }

    try {
      // Prepare the season data with required fields
      const seasonData = {
        name: currentSeason.name,
        start_date: currentSeason.start_date,
        // If end_date is empty, default to 1 year after start_date
        end_date: currentSeason.end_date || (() => {
          const endDate = new Date(currentSeason.start_date);
          endDate.setFullYear(endDate.getFullYear() + 1);
          return endDate.toISOString().split('T')[0]; // Format as YYYY-MM-DD
        })(),
        is_active: currentSeason.is_active || false
      };
      
      let result;
      
      if (editMode && currentSeason.id) {
        // Update existing season
        result = await adminService.updateSeason(
          currentSeason.id,
          seasonData
        );
      } else {
        // Create new season
        console.log('🔥 SEASON Management createSeason METHOD CALLED - USING RPC!', seasonData);
        result = await adminService.createSeason(seasonData);
      }

      if (!result.success) {
        throw new Error(result.error?.message || 'Failed to save season');
      }

      await fetchData();
      showNotification(
        `Season ${editMode ? 'updated' : 'created'} successfully`, 
        'success'
      );
      handleCloseDialog();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to save season';
      showNotification(errorMessage, 'error');
    }
  };

  // Handle delete confirmation
  const handleDeleteSeason = (_id: string, name: string) => {
    showConfirmDialog(
      'Delete Season',
      `Are you sure you want to delete ${name}? This action cannot be undone.`,
      () => {
        // This would call handleDeleteItem from context if we had deleteSeason implemented
        showNotification('Delete season functionality is not yet implemented', 'warning');
      }
    );
  };

  // Fetch draft statuses for all seasons
  React.useEffect(() => {
    const fetchDraftStatuses = async () => {
      if (!supabase || seasons.length === 0) return;
      
      const draftService = new DraftService(supabase);
      const statuses: Record<string, string> = {};
      
      for (const season of seasons) {
        try {
          const result = await draftService.getDraftBySeasonId(season.id);
          if (result.success && result.data) {
            statuses[season.id] = result.data.status;
          }
        } catch (error) {
          // Silently fail for individual seasons - RLS may not be configured yet
          console.warn(`Failed to fetch draft status for season ${season.id}:`, error);
        }
      }
      
      setDraftStatuses(statuses);
    };
    
    fetchDraftStatuses();
  }, [seasons, supabase]);

  // Open draft setup dialog
  const handleOpenDraftDialog = async (season: Season) => {
    if (!supabase) {
      showNotification('Supabase client not available', 'error');
      return;
    }

    // Check if draft already exists
    const draftService = new DraftService(supabase);
    const existingDraft = await draftService.getDraftBySeasonId(season.id);
    
    if (existingDraft.success && existingDraft.data) {
      showNotification(
        `A draft already exists for this season (Status: ${existingDraft.data.status})`,
        'warning'
      );
      return;
    }

    // Count active players from AdminContext (already loaded with proper permissions)
    const activePlayerCount = players.filter(p => p.is_active).length;
    setActivePlayers(activePlayerCount);

    setSelectedSeasonForDraft(season);
    setOpenDraftDialog(true);
  };

  // Close draft dialog
  const handleCloseDraftDialog = () => {
    setOpenDraftDialog(false);
    setSelectedSeasonForDraft(null);
    setTeamCount(12);
    setDraftDate('');
  };

  // Initialize draft
  const handleInitializeDraft = async () => {
    if (!supabase || !selectedSeasonForDraft) {
      showNotification('Missing required data', 'error');
      return;
    }

    // Validate player count
    if (activePlayers < teamCount * 6) {
      showNotification(
        `Not enough active players. Need at least ${teamCount * 6} players (${teamCount} teams × 6 players), but only ${activePlayers} are active.`,
        'error'
      );
      return;
    }

    try {
      const draftService = new DraftService(supabase);
      
      // Convert draft date to ISO timestamp if provided
      const draftTimestamp = draftDate ? new Date(draftDate).toISOString() : undefined;
      
      const result = await draftService.initializeDraft(
        selectedSeasonForDraft.id, 
        teamCount,
        draftTimestamp
      );

      if (!result.success) {
        throw new Error(result.error || 'Failed to initialize draft');
      }

      const dateMsg = draftDate ? ` Draft scheduled for ${new Date(draftDate).toLocaleString()}.` : '';
      showNotification(
        `Draft initialized successfully with ${teamCount} teams!${dateMsg}`,
        'success'
      );
      handleCloseDraftDialog();
      
      // Refresh draft statuses
      const statuses = { ...draftStatuses };
      statuses[selectedSeasonForDraft.id] = 'setup';
      setDraftStatuses(statuses);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to initialize draft';
      showNotification(errorMessage, 'error');
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h5">Season Management</Typography>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add Season
        </Button>
      </Box>

      {/* Season List */}
      <Paper sx={{ mb: 3 }}>
        <List>
          {seasons && seasons.length > 0 ? (
            seasons.map((season) => (
              <ListItem 
                key={season.id} 
                divider
                sx={{ 
                  flexDirection: 'column', 
                  alignItems: 'flex-start',
                  py: 2 
                }}
              >
                <Box sx={{ display: 'flex', width: '100%', alignItems: 'center', mb: 1 }}>
                  <ListItemText
                    primary={season.name}
                    secondary={
                      <>
                        Start Date: {new Date(season.start_date).toLocaleDateString()}
                        {draftStatuses[season.id] && (
                          <span style={{ marginLeft: 8, fontWeight: 'bold', color: draftStatuses[season.id] === 'completed' ? 'green' : 'orange' }}>
                            • Draft: {draftStatuses[season.id].toUpperCase()}
                          </span>
                        )}
                      </>
                    }
                    sx={{ flex: 1 }}
                  />
                  <FormControlLabel
                    control={
                      <Switch
                        checked={season.is_active}
                        onChange={async (e) => {
                          if (!adminService) return;
                          
                          try {
                            const result = await adminService.updateSeason(
                              season.id,
                              { is_active: e.target.checked }
                            );
                            
                            if (!result.success) {
                              throw new Error(result.error?.message || 'Failed to update season status');
                            }
                            
                            await fetchData();
                            showNotification('Season status updated', 'success');
                          } catch (error) {
                            const errorMessage = error instanceof Error 
                              ? error.message 
                              : 'Failed to update season status';
                            showNotification(errorMessage, 'error');
                          }
                        }}
                      />
                    }
                    label="Active"
                    sx={{ mr: 2 }}
                  />
                </Box>
                
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  {season.is_active && !draftStatuses[season.id] && (
                    <Button
                      variant="outlined"
                      color="primary"
                      size="small"
                      startIcon={<DraftIcon />}
                      onClick={() => handleOpenDraftDialog(season)}
                    >
                      Setup Draft
                    </Button>
                  )}
                  {draftStatuses[season.id] === 'completed' && (
                    <Box sx={{ display: 'flex', alignItems: 'center', color: 'success.main', gap: 0.5 }}>
                      <CompleteIcon />
                      <Typography variant="body2">Draft Complete</Typography>
                    </Box>
                  )}
                  <IconButton 
                    size="small"
                    aria-label="edit"
                    onClick={() => handleOpenDialog(season)}
                  >
                    <EditIcon />
                  </IconButton>
                  <IconButton 
                    size="small"
                    aria-label="delete" 
                    onClick={() => handleDeleteSeason(season.id, season.name)}
                  >
                    <DeleteIcon />
                  </IconButton>
                </Box>
              </ListItem>
            ))
          ) : (
            <ListItem>
              <ListItemText primary="No seasons found" />
            </ListItem>
          )}
        </List>
      </Paper>

      {/* Season Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog}>
        <DialogTitle>
          {editMode ? 'Edit Season' : 'Add Season'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                label="Season Name"
                fullWidth
                value={currentSeason.name || ''}
                onChange={(e) => setCurrentSeason({ ...currentSeason, name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="Start Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={currentSeason.start_date || ''}
                onChange={(e) => setCurrentSeason({ ...currentSeason, start_date: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                label="End Date"
                type="date"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={currentSeason.end_date || ''}
                onChange={(e) => setCurrentSeason({ ...currentSeason, end_date: e.target.value })}
                helperText="If not specified, will default to one year after start date"
              />
            </Grid>
            <Grid item xs={12}>
              <FormControlLabel
                control={
                  <Switch
                    checked={!!currentSeason.is_active}
                    onChange={(e) => setCurrentSeason({ ...currentSeason, is_active: e.target.checked })}
                  />
                }
                label="Active Season"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button onClick={handleSaveSeason} variant="contained" color="primary">
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Draft Setup Dialog */}
      <Dialog open={openDraftDialog} onClose={handleCloseDraftDialog}>
        <DialogTitle>
          Setup Draft for {selectedSeasonForDraft?.name}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ mt: 2 }}>
            <Typography variant="body2" color="textSecondary" gutterBottom>
              Active Players: <strong>{activePlayers}</strong>
            </Typography>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 3 }}>
              Each team will have 6 players (1 per skill bucket)
            </Typography>
            
            <TextField
              select
              fullWidth
              label="Number of Teams"
              value={teamCount}
              onChange={(e) => setTeamCount(Number(e.target.value) as 8 | 12 | 16)}
              SelectProps={{
                native: true,
              }}
            >
              <option value={8}>8 Teams (48 players required)</option>
              <option value={12}>12 Teams (72 players required)</option>
              <option value={16}>16 Teams (96 players required)</option>
            </TextField>

            <TextField
              fullWidth
              label="Draft Date & Time (Optional)"
              type="datetime-local"
              value={draftDate}
              onChange={(e) => setDraftDate(e.target.value)}
              sx={{ mt: 2 }}
              InputLabelProps={{
                shrink: true,
              }}
              helperText="Schedule when the draft will take place. Leave empty if not yet scheduled."
            />

            <Box sx={{ mt: 2, p: 2, bgcolor: 'info.light', borderRadius: 1 }}>
              <Typography variant="body2">
                <strong>Required:</strong> {teamCount * 6} active players<br />
                <strong>Available:</strong> {activePlayers} players<br />
                {activePlayers >= teamCount * 6 ? (
                  <span style={{ color: 'green' }}>✓ Ready to draft</span>
                ) : (
                  <span style={{ color: 'red' }}>✗ Need {(teamCount * 6) - activePlayers} more players</span>
                )}
              </Typography>
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDraftDialog}>Cancel</Button>
          <Button 
            onClick={handleInitializeDraft} 
            variant="contained" 
            color="primary"
            disabled={activePlayers < teamCount * 6}
          >
            Initialize Draft
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SeasonManagement;
