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
  ListItemSecondaryAction,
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
  Delete as DeleteIcon 
} from '@mui/icons-material';
import { Season } from '@saps-golf/shared';
import { useAdmin } from '../../../../contexts/AdminContext';

interface SeasonFormData {
  id?: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
}
const SeasonManagement: React.FC = () => {
  const { adminService, seasons, fetchData, showNotification, showConfirmDialog } = useAdmin();
  
  const [openDialog, setOpenDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [currentSeason, setCurrentSeason] = useState<SeasonFormData>({
    name: '', 
    start_date: '', 
    end_date: '', 
    is_active: false 
  });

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
  const handleDeleteSeason = (id: string, name: string) => {
    showConfirmDialog(
      'Delete Season',
      `Are you sure you want to delete ${name}? This action cannot be undone.`,
      () => {
        // This would call handleDeleteItem from context if we had deleteSeason implemented
        showNotification('Delete season functionality is not yet implemented', 'warning');
      }
    );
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
              <ListItem key={season.id} divider>
                <ListItemText
                  primary={season.name}
                  secondary={`Start Date: ${new Date(season.start_date).toLocaleDateString()}`}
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
                />
                <ListItemSecondaryAction>
                  <IconButton 
                    edge="end" 
                    aria-label="edit"
                    onClick={() => handleOpenDialog(season)}
                  >
                    <EditIcon />
                  </IconButton>
                  <IconButton 
                    edge="end" 
                    aria-label="delete" 
                    onClick={() => handleDeleteSeason(season.id, season.name)}
                    sx={{ ml: 1 }}
                  >
                    <DeleteIcon />
                  </IconButton>
                </ListItemSecondaryAction>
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
    </Box>
  );
};

export default SeasonManagement;
