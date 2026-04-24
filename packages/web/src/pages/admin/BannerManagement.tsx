import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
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
  alpha,
} from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import { useSupabase } from '../../contexts/SupabaseContext';
import { DiscordService } from '@saps-golf/core';
import SearchableTable from '../../components/admin/common/SearchableTable';
import AdminHero from '../../components/admin/common/AdminHero';
import {
  adminTableSurfaceSx,
} from '../../components/admin/common/adminModernStyles';
import { getAdminButtonStyles } from '../../components/admin/common/adminThemeColors';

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
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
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
      setBanners((data || []) as BannerMessage[]);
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
        const { error } = await supabase.rpc('update_banner_message', {
          p_id: editingBanner.id,
          p_message: payload.message,
          p_severity: payload.severity,
          p_is_active: payload.is_active,
          p_start_date: (payload.start_date || null) as any,
          p_end_date: (payload.end_date || null) as any,
          p_storage_key: (payload.storage_key || null) as any,
          p_auto_hide_duration: (payload.auto_hide_duration ?? null) as any,
        });

        if (error) throw error;
      } else {
        // Create new banner via RPC to satisfy RLS + trigger requirements
        const { error } = await supabase.rpc('create_banner_message', {
          p_message: payload.message,
          p_severity: payload.severity,
          p_is_active: payload.is_active,
          p_start_date: (payload.start_date || null) as any,
          p_end_date: (payload.end_date || null) as any,
          p_storage_key: (payload.storage_key || null) as any,
          p_auto_hide_duration: (payload.auto_hide_duration ?? null) as any,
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
    <>
      <AdminHero
        theme="green"
        title="Banner Management"
        subtitle="Create and manage banner messages for site-wide announcements and notifications"
        actions={
          <Button
            variant="contained"
            color="inherit"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
            sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
          >
            Create Banner
          </Button>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <SearchableTable
        data={banners}
        keyField="id"
        searchFields={['message', 'severity']}
        searchPlaceholder="Search by message or severity..."
        loading={loading}
        columns={[
          {
            id: 'message',
            label: 'Message',
            minWidth: 300,
            format: (value: any) => (
              <Box sx={{ maxWidth: 400, wordBreak: 'break-word' }}>
                {value}
              </Box>
            ),
          },
          {
            id: 'severity',
            label: 'Severity',
            minWidth: 100,
            format: (value: any) => (
              <Chip
                label={value}
                color={getSeverityColor(value)}
                size="small"
              />
            ),
          },
          {
            id: 'is_active',
            label: 'Active',
            minWidth: 80,
            align: 'center',
            format: (value: any, row: any) => (
              <Switch
                checked={value}
                onChange={() => handleToggleActive(row)}
                size="small"
              />
            ),
          },
          {
            id: 'schedule',
            label: 'Schedule',
            minWidth: 150,
            format: (_value: any, row: any) => (
              row.start_date || row.end_date ? (
                <Box>
                  {row.start_date && <div>From: {new Date(row.start_date).toLocaleDateString()}</div>}
                  {row.end_date && <div>To: {new Date(row.end_date).toLocaleDateString()}</div>}
                </Box>
              ) : (
                'Always'
              )
            ),
          },
          {
            id: 'storage_key',
            label: 'Storage Key',
            minWidth: 120,
            format: (value: any) => value || '-',
          },
          {
            id: 'actions',
            label: 'Actions',
            minWidth: 100,
            align: 'right',
            format: (_value: any, row: any) => (
              <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'flex-end' }}>
                <IconButton
                  size="small"
                  onClick={() => handleOpenDialog(row)}
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { color: '#3b82f6', backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  <EditIcon />
                </IconButton>
                <IconButton
                  size="small"
                  onClick={() => handleDelete(row.id)}
                  color="error"
                  sx={{ 
                    '&:hover': { backgroundColor: alpha('#ef4444', 0.04) }
                  }}
                >
                  <DeleteIcon />
                </IconButton>
              </Box>
            ),
          },
        ]}
        emptyMessage="No banners found. Click 'Create Banner' to add a new banner message."
        sx={adminTableSurfaceSx}
      />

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
    </>
  );
};

export default BannerManagement;
