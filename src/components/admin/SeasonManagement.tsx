import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Button,
  List,
  ListItem,
  ListItemText,
  ListItemSecondaryAction,
  Divider,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Grid,
  Chip,
  FormControl,
  InputLabel,
  Select,
  MenuItem
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Cancel as CancelIcon
} from '@mui/icons-material';
import { supabase } from '../../utils/supabaseClient';

interface SeasonManagementProps {
  seasons: any[];
  onSeasonUpdated: () => void;
  onDeleteConfirm: (type: string, id: string, name: string) => void;
  setNotification: (notification: { show: boolean; message: string; severity: 'success' | 'error' | 'info' | 'warning' }) => void;
}

const SeasonManagement: React.FC<SeasonManagementProps> = ({
  seasons,
  onSeasonUpdated,
  onDeleteConfirm,
  setNotification
}) => {
  // Dialog state
  const [seasonDialog, setSeasonDialog] = useState(false);
  
  // Form state
  const [seasonForm, setSeasonForm] = useState({
    id: '',
    name: '',
    startDate: '',
    endDate: '',
    isActive: true
  });

  const handleOpenSeasonDialog = (season?: any) => {
    if (season) {
      setSeasonForm({
        id: season.id,
        name: season.name,
        startDate: season.start_date,
        endDate: season.end_date,
        isActive: season.is_active
      });
    } else {
      setSeasonForm({
        id: '',
        name: '',
        startDate: '',
        endDate: '',
        isActive: false
      });
    }
    setSeasonDialog(true);
  };

  const handleSaveSeason = async () => {
    try {
      const { id, ...seasonData } = seasonForm;
      
      // Validate form
      if (!seasonData.name || !seasonData.startDate || !seasonData.endDate) {
        throw new Error('Name, start date, and end date are required');
      }
      
      // If setting this season as active, deactivate all other seasons
      if (seasonData.isActive) {
        await supabase
          .from('seasons')
          .update({ is_active: false })
          .neq('id', id || 'temp-id'); // Use a temp ID if creating new season
      }
      
      let error;
      
      if (id) {
        // Update existing season
        ({ error } = await supabase
          .from('seasons')
          .update({
            name: seasonData.name,
            start_date: seasonData.startDate,
            end_date: seasonData.endDate,
            is_active: seasonData.isActive
          })
          .eq('id', id));
      } else {
        // Get current user information
        const { data: { user } } = await supabase.auth.getUser();
        const username = user?.email?.split('@')[0] || 'Unknown user';
        
        // Create new season with creator information
        ({ error } = await supabase
          .from('seasons')
          .insert({
            name: seasonData.name,
            start_date: seasonData.startDate,
            end_date: seasonData.endDate,
            is_active: seasonData.isActive,
            creator: username,
            created_by: user?.id
          }));
      }
      
      if (error) throw error;
      
      setNotification({
        show: true,
        message: `Season ${id ? 'updated' : 'created'} successfully`,
        severity: 'success'
      });
      
      setSeasonDialog(false);
      // Refresh data
      onSeasonUpdated();
    } catch (error: any) {
      console.error('Error saving season:', error);
      setNotification({
        show: true,
        message: error.message || 'Failed to save season',
        severity: 'error'
      });
    }
  };

  const filterSeasons = (searchQuery: string) => {
    if (!searchQuery) return seasons;
    return seasons.filter(season => 
      season.name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  return (
    <>
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
        <Button
          variant="contained"
          color="primary"
          startIcon={<AddIcon />}
          onClick={() => handleOpenSeasonDialog()}
        >
          Add Season
        </Button>
      </Box>

      <List>
        {seasons.map((season) => (
          <React.Fragment key={season.id}>
            <ListItem>
              <ListItemText
                primary={season.name}
                secondary={
                  <>
                    <Typography component="span" variant="body2">
                      {new Date(season.start_date).toLocaleDateString()} to {new Date(season.end_date).toLocaleDateString()}
                    </Typography>
                    <br />
                    <Chip 
                      label={season.is_active ? 'Active' : 'Inactive'} 
                      color={season.is_active ? 'success' : 'default'} 
                      size="small" 
                      sx={{ mt: 1, mr: 1 }} 
                    />
                    {season.creator && (
                      <Chip 
                        label={`Created by: ${season.creator}`}
                        size="small"
                        variant="outlined"
                        sx={{ mt: 1 }}
                      />
                    )}
                  </>
                }
              />
              <ListItemSecondaryAction>
                <IconButton edge="end" onClick={() => handleOpenSeasonDialog(season)}>
                  <EditIcon />
                </IconButton>
                <IconButton edge="end" onClick={() => onDeleteConfirm('season', season.id, season.name)}>
                  <DeleteIcon />
                </IconButton>
              </ListItemSecondaryAction>
            </ListItem>
            <Divider />
          </React.Fragment>
        ))}
      </List>

      {/* Season Dialog */}
      <Dialog open={seasonDialog} onClose={() => setSeasonDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{seasonForm.id ? 'Edit Season' : 'Add Season'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Season Name"
                value={seasonForm.name}
                onChange={(e) => setSeasonForm({ ...seasonForm, name: e.target.value })}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Start Date"
                type="date"
                value={seasonForm.startDate}
                onChange={(e) => setSeasonForm({ ...seasonForm, startDate: e.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="End Date"
                type="date"
                value={seasonForm.endDate}
                onChange={(e) => setSeasonForm({ ...seasonForm, endDate: e.target.value })}
                InputLabelProps={{ shrink: true }}
                required
              />
            </Grid>
            <Grid item xs={12}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={seasonForm.isActive ? 'true' : 'false'}
                  label="Status"
                  onChange={(e) => setSeasonForm({ ...seasonForm, isActive: e.target.value === 'true' })}
                >
                  <MenuItem value="true">Active</MenuItem>
                  <MenuItem value="false">Inactive</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSeasonDialog(false)} startIcon={<CancelIcon />}>
            Cancel
          </Button>
          <Button onClick={handleSaveSeason} color="primary" startIcon={<SaveIcon />}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default SeasonManagement;
