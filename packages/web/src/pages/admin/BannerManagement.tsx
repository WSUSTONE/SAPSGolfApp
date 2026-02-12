import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Switch,
  FormControlLabel,
  IconButton,
  Chip,
  Alert,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import { useSupabase } from '../../contexts/SupabaseContext';
import { DiscordService } from '@saps-golf/shared';

interface BannerMessage {
  id: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  is_active: boolean;
  start_date: string | null;
  end_date: string | null;
  storage_key: string | null;
  auto_hide_duration: number | null;
  created_at: string;
  updated_at: string;
}

const BannerManagement: React.FC = () => {
  const supabase = useSupabase();
  const [banners, setBanners] = useState<BannerMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingBanner, setEditingBanner] = useState<BannerMessage | null>(null);
  
  const [formData, setFormData] = useState({
    message: '',
    severity: 'info' as 'info' | 'success' | 'warning' | 'error',
    is_active: true,
    start_date: '',
    end_date: '',
    storage_key: '',
    auto_hide_duration: '',
  });

  useEffect(() => {
    fetchBanners();
  }, []);

  const fetchBanners = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('banner_messages')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setBanners(data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (banner?: BannerMessage) => {
    if (banner) {
      setEditingBanner(banner);
      setFormData({
        message: banner.message,
        severity: banner.severity,
        is_active: banner.is_active,
        start_date: banner.start_date ? banner.start_date.split('T')[0] : '',
        end_date: banner.end_date ? banner.end_date.split('T')[0] : '',
        storage_key: banner.storage_key || '',
        auto_hide_duration: banner.auto_hide_duration?.toString() || '',
      });
    } else {
      setEditingBanner(null);
      setFormData({
        message: '',
        severity: 'info',
        is_active: true,
        start_date: '',
        end_date: '',
        storage_key: '',
        auto_hide_duration: '',
      });
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingBanner(null);
  };

  const handleSave = async () => {
    try {
      const payload = {
        message: formData.message,
        severity: formData.severity,
        is_active: formData.is_active,
        start_date: formData.start_date || null,
        end_date: formData.end_date || null,
        storage_key: formData.storage_key || null,
        auto_hide_duration: formData.auto_hide_duration ? parseInt(formData.auto_hide_duration) : null,
      };

            if (editingBanner) {
        // Update existing banner via RPC to satisfy RLS + trigger requirements
        const { data, error } = await supabase.rpc('update_banner_message', {
          p_id: editingBanner.id,
          p_message: payload.message,
          p_severity: payload.severity,
          p_is_active: payload.is_active,
          p_start_date: payload.start_date,
          p_end_date: payload.end_date,
          p_storage_key: payload.storage_key,
          p_auto_hide_duration: payload.auto_hide_duration,
        });

        if (error) throw error;
      } else {
        // Create new banner via RPC to satisfy RLS + trigger requirements
        const { data, error } = await supabase.rpc('create_banner_message', {
          p_message: payload.message,
          p_severity: payload.severity,
          p_is_active: payload.is_active,
          p_start_date: payload.start_date,
          p_end_date: payload.end_date,
          p_storage_key: payload.storage_key,
          p_auto_hide_duration: payload.auto_hide_duration,
        });

        if (error) throw error;
      }

      // Post to Discord if banner is active
      if (payload.is_active && payload.message) {
        try {
          const discord = new DiscordService(supabase as any);
          await discord.notifyAnnouncement({
            message: payload.message,
            severity: payload.severity === 'success' ? 'info' : (payload.severity as 'info' | 'warning' | 'error'),
          });
        } catch (discordErr) {
          console.warn('[BannerManagement] Discord notification failed (non-blocking):', discordErr);
        }
      }

      handleCloseDialog();
      fetchBanners();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this banner?')) return;

    try {
      const { error } = await supabase
        .from('banner_messages')
        .delete()
        .eq('id', id);

      if (error) throw error;
      fetchBanners();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleToggleActive = async (banner: BannerMessage) => {
    try {
      const { error } = await supabase
        .from('banner_messages')
        .update({ is_active: !banner.is_active })
        .eq('id', banner.id);

      if (error) throw error;
      fetchBanners();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'error': return 'error';
      case 'warning': return 'warning';
      case 'success': return 'success';
      case 'info':
      default: return 'info';
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Banner Management</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Create Banner
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Message</TableCell>
              <TableCell>Severity</TableCell>
              <TableCell>Active</TableCell>
              <TableCell>Schedule</TableCell>
              <TableCell>Storage Key</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={6} align="center">Loading...</TableCell>
              </TableRow>
            ) : banners.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center">No banners found</TableCell>
              </TableRow>
            ) : (
              banners.map((banner) => (
                <TableRow key={banner.id}>
                  <TableCell>{banner.message}</TableCell>
                  <TableCell>
                    <Chip
                      label={banner.severity}
                      color={getSeverityColor(banner.severity)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={banner.is_active}
                      onChange={() => handleToggleActive(banner)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    {banner.start_date || banner.end_date ? (
                      <Box>
                        {banner.start_date && <div>From: {new Date(banner.start_date).toLocaleDateString()}</div>}
                        {banner.end_date && <div>To: {new Date(banner.end_date).toLocaleDateString()}</div>}
                      </Box>
                    ) : (
                      'Always'
                    )}
                  </TableCell>
                  <TableCell>{banner.storage_key || '-'}</TableCell>
                  <TableCell align="right">
                    <IconButton
                      size="small"
                      onClick={() => handleOpenDialog(banner)}
                    >
                      <EditIcon />
                    </IconButton>
                    <IconButton
                      size="small"
                      onClick={() => handleDelete(banner.id)}
                      color="error"
                    >
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingBanner ? 'Edit Banner' : 'Create Banner'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
            <TextField
              label="Message"
              value={formData.message}
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
              multiline
              rows={3}
              required
              fullWidth
            />

            <FormControl fullWidth>
              <InputLabel>Severity</InputLabel>
              <Select
                value={formData.severity}
                onChange={(e) => setFormData({ ...formData, severity: e.target.value as any })}
                label="Severity"
              >
                <MenuItem value="info">Info</MenuItem>
                <MenuItem value="success">Success</MenuItem>
                <MenuItem value="warning">Warning</MenuItem>
                <MenuItem value="error">Error</MenuItem>
              </Select>
            </FormControl>

            <FormControlLabel
              control={
                <Switch
                  checked={formData.is_active}
                  onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                />
              }
              label="Active"
            />

            <TextField
              label="Start Date (Optional)"
              type="date"
              value={formData.start_date}
              onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />

            <TextField
              label="End Date (Optional)"
              type="date"
              value={formData.end_date}
              onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />

            <TextField
              label="Storage Key (Optional)"
              value={formData.storage_key}
              onChange={(e) => setFormData({ ...formData, storage_key: e.target.value })}
              helperText="Unique key for persistent dismissal. Leave empty for non-dismissible banners."
              fullWidth
            />

            <TextField
              label="Auto-Hide Duration (ms)"
              type="number"
              value={formData.auto_hide_duration}
              onChange={(e) => setFormData({ ...formData, auto_hide_duration: e.target.value })}
              helperText="Milliseconds to auto-hide. Leave empty for no auto-hide."
              fullWidth
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={!formData.message}
          >
            {editingBanner ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BannerManagement;
