import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Alert,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Autocomplete,
  Tabs,
  Tab,
  alpha,
  type Theme,
} from '@mui/material';
import {
  Send as SendIcon,
  Refresh as RefreshIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import {
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import { getAdminButtonStyles } from '../../common/adminThemeColors';

interface Notification {
  id: string;
  player_id: string | null;
  type: string;
  title: string;
  body: string;
  priority: string;
  scheduled_for: string | null;
  sent_at: string | null;
  read_at: string | null;
  created_at: string;
  player_name?: string;
}

interface PlayerOption {
  id: string;
  name: string;
  email: string;
}

const notificationTypes = [
  'admin_message',
  'match_reminder',
  'signup_reminder',
  'payment_reminder',
  'tee_time_change',
  'score_posted',
  'schedule_change',
  'tournament_update',
  'system',
];

const priorityOptions = ['low', 'normal', 'high'];

const NotificationManagement: React.FC = () => {
  const supabase = useSupabase();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [tabIndex, setTabIndex] = useState(0);

  // Compose dialog state
  const [composeOpen, setComposeOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Notification | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [form, setForm] = useState({
    title: '',
    body: '',
    type: 'admin_message',
    priority: 'normal',
    targetType: 'broadcast' as 'broadcast' | 'individual',
    selectedPlayer: null as PlayerOption | null,
  });

  const fetchNotifications = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('notifications')
        .select(`
          id,
          player_id,
          type,
          title,
          body,
          priority,
          scheduled_for,
          sent_at,
          read_at,
          created_at
        `)
        .order('created_at', { ascending: false })
        .limit(100);

      if (fetchError) throw fetchError;

      // Fetch player names for the notifications
      const playerIds = [...new Set((data || []).map((n: any) => n.player_id).filter(Boolean))];
      let playerNames: Record<string, string> = {};

      if (playerIds.length > 0) {
        const { data: playerData } = await supabase
          .from('players')
          .select('id, name')
          .in('id', playerIds);

        (playerData || []).forEach((p: any) => {
          playerNames[p.id] = p.name;
        });
      }

      const rows: Notification[] = (data || []).map((n: any) => ({
        ...n,
        player_name: n.player_id ? playerNames[n.player_id] || 'Unknown' : null,
      }));

      setNotifications(rows);
    } catch (err: any) {
      console.error('Error fetching notifications:', err);
      setError(err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  const fetchPlayers = async () => {
    if (!supabase) return;
    try {
      const { data } = await supabase
        .from('players')
        .select('id, name, email')
        .eq('is_active', true)
        .order('name');
      setPlayers(data || []);
    } catch (err) {
      console.error('Error fetching players:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    fetchPlayers();
  }, [supabase]);

  const handleSend = async () => {
    if (!supabase) return;
    if (!form.title.trim() || !form.body.trim()) {
      setError('Title and body are required');
      return;
    }
    if (form.targetType === 'individual' && !form.selectedPlayer) {
      setError('Please select a player');
      return;
    }

    setSending(true);
    setError(null);

    try {
      let recipientPlayerIds: string[] = [];

      if (form.targetType === 'broadcast') {
        const { data: activePlayers, error: playerFetchError } = await supabase
          .from('players')
          .select('id')
          .eq('is_active', true);

        if (playerFetchError) throw playerFetchError;

        recipientPlayerIds = (activePlayers || []).map((p: any) => p.id);
        if (recipientPlayerIds.length === 0) {
          throw new Error('No active players found for broadcast');
        }
      } else if (form.selectedPlayer?.id) {
        recipientPlayerIds = [form.selectedPlayer.id];
      }

      const notification = {
        player_id: form.targetType === 'broadcast' ? null : form.selectedPlayer?.id ?? null,
        type: form.type as 'admin_message' | 'match_reminder' | 'signup_reminder' | 'payment_reminder' | 'tee_time_change' | 'player_message' | 'score_posted' | 'schedule_change' | 'tournament_update' | 'system',
        title: form.title.trim(),
        body: form.body.trim(),
        priority: form.priority,
        sent_at: new Date().toISOString(),
        data: {
          source: 'admin_panel',
          target_type: form.targetType,
        },
      };

      const { error: insertError } = await supabase
        .from('notifications')
        .insert(notification);

      if (insertError) throw insertError;

      // Dispatch push notifications (history row above remains source-of-truth for admin audit)
      const { data: pushData, error: pushError } = await supabase.functions.invoke('send-push-notification', {
        body: {
          player_ids: recipientPlayerIds,
          title: notification.title,
          body: notification.body,
          notification_type: notification.type,
          priority: notification.priority,
          data: {
            source: 'admin_panel',
            target_type: form.targetType,
          },
          persist_notification: false,
        },
      });

      const sentCount = (pushData as any)?.sent ?? 0;
      const failedCount = (pushData as any)?.failed ?? 0;
      const totalCount = (pushData as any)?.total ?? recipientPlayerIds.length;
      const pushWarning = typeof (pushData as any)?.warning === 'string'
        ? (pushData as any).warning
        : '';
      const failureCodeMap = (pushData as any)?.failures_by_code as Record<string, number> | undefined;
      const failureCodeSummary = failureCodeMap && Object.keys(failureCodeMap).length > 0
        ? ` Error codes: ${Object.entries(failureCodeMap)
          .map(([code, count]) => `${code} (${count})`)
          .join(', ')}.`
        : '';
      const failurePlatformMap = (pushData as any)?.failures_by_platform as Record<string, number> | undefined;
      const failurePlatformSummary = failurePlatformMap && Object.keys(failurePlatformMap).length > 0
        ? ` Failures by platform: ${Object.entries(failurePlatformMap)
          .map(([platform, count]) => `${platform} (${count})`)
          .join(', ')}.`
        : '';

      if (pushError) {
        setSuccessMsg(
          form.targetType === 'broadcast'
            ? `Broadcast saved, but push dispatch failed: ${pushError.message || 'Unknown error'}`
            : `Notification saved for ${form.selectedPlayer?.name}, but push dispatch failed: ${pushError.message || 'Unknown error'}`
        );
      } else {
        setSuccessMsg(
          form.targetType === 'broadcast'
            ? `Broadcast sent to ${recipientPlayerIds.length} player(s). Push delivered to ${sentCount}/${totalCount}${failedCount ? ` (${failedCount} failed)` : ''}.${pushWarning ? ` Warning: ${pushWarning}` : ''}${failureCodeSummary}${failurePlatformSummary}`
            : `Notification sent to ${form.selectedPlayer?.name}. Push delivered to ${sentCount}/${totalCount}${failedCount ? ` (${failedCount} failed)` : ''}.${pushWarning ? ` Warning: ${pushWarning}` : ''}${failureCodeSummary}${failurePlatformSummary}`
        );
      }
      setComposeOpen(false);
      resetForm();
      await fetchNotifications();
    } catch (err: any) {
      console.error('Error sending notification:', err);
      setError(err.message || 'Failed to send notification');
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (notif: Notification) => {
    if (!supabase) return;
    setDeleting(true);
    setError(null);
    try {
      const { error: delError } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notif.id);
      if (delError) throw delError;
      setSuccessMsg(`Deleted notification: ${notif.title}`);
      setDeleteTarget(null);
      await fetchNotifications();
    } catch (err: any) {
      console.error('Error deleting notification:', err);
      setError(err.message || 'Failed to delete notification');
    } finally {
      setDeleting(false);
    }
  };

  const resetForm = () => {
    setForm({
      title: '',
      body: '',
      type: 'admin_message',
      priority: 'normal',
      targetType: 'broadcast',
      selectedPlayer: null,
    });
  };

  const recentNotifications = useMemo(() => {
    if (tabIndex === 0) return notifications; // All
    if (tabIndex === 1) return notifications.filter((n) => !n.player_id); // Broadcasts
    return notifications.filter((n) => n.player_id); // Individual
  }, [notifications, tabIndex]);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'error';
      case 'normal': return 'default';
      case 'low': return 'info';
      default: return 'default';
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <>
      <AdminHero
        title="Notification Management"
        subtitle="Send and manage notifications to players, including broadcasts and individual messages"
        actions={
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
            <Button
              variant="contained"
              color="inherit"
              startIcon={<AddIcon />}
              onClick={() => setComposeOpen(true)}
              sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
            >
              Compose
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<RefreshIcon />}
              onClick={fetchNotifications}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              Refresh
            </Button>
          </Box>
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {successMsg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMsg(null)}>{successMsg}</Alert>}

      <Tabs value={tabIndex} onChange={(_, v) => setTabIndex(v)} sx={{ mb: 2 }}>
        <Tab label={`All (${notifications.length})`} />
        <Tab label={`Broadcasts (${notifications.filter((n) => !n.player_id).length})`} />
        <Tab label={`Individual (${notifications.filter((n) => n.player_id).length})`} />
      </Tabs>

      <SearchableTable
        data={recentNotifications}
        keyField="id"
        searchFields={['title', 'body', 'player_name', 'type']}
        searchPlaceholder="Search by title, message, recipient, or type..."
        columns={[
          {
            id: 'title',
            label: 'Title',
            minWidth: 250,
            format: (_value: any, row: any) => (
              <Box>
                <Typography variant="body2" fontWeight={500}>{row.title}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {row.body}
                </Typography>
              </Box>
            ),
          },
          {
            id: 'recipient',
            label: 'Recipient',
            minWidth: 150,
            format: (_value: any, row: any) => (
              row.player_name ? (
                <Typography variant="body2">{row.player_name}</Typography>
              ) : (
                <Chip label="Broadcast" size="small" color="primary" variant="outlined" />
              )
            ),
          },
          {
            id: 'type',
            label: 'Type',
            minWidth: 120,
            format: (value: any) => (
              <Chip label={value.replace(/_/g, ' ')} size="small" sx={{ textTransform: 'capitalize' }} />
            ),
          },
          {
            id: 'priority',
            label: 'Priority',
            minWidth: 100,
            format: (value: any) => (
              <Chip label={value} size="small" color={getPriorityColor(value) as any} variant="outlined" />
            ),
          },
          {
            id: 'sent_at',
            label: 'Sent',
            minWidth: 140,
            format: (value: any) => formatDate(value),
          },
          {
            id: 'read_at',
            label: 'Read',
            minWidth: 100,
            format: (value: any) => (
              value ? (
                <Chip label="Read" size="small" color="success" variant="outlined" />
              ) : (
                <Typography variant="caption" color="text.secondary">Unread</Typography>
              )
            ),
          },
          {
            id: 'actions',
            label: 'Actions',
            minWidth: 80,
            align: 'right',
            format: (_value: any, row: any) => (
              <Tooltip title="Delete">
                <IconButton 
                  size="small" 
                  color="error" 
                  onClick={() => setDeleteTarget(row)}
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { color: '#ef4444', backgroundColor: alpha('#ef4444', 0.04) }
                  }}
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            ),
          },
        ]}
        emptyMessage="No notifications found."
        sx={(theme: Theme) => adminTableSurfaceSx(theme)}
      />

      {/* Compose Dialog */}
      <Dialog open={composeOpen} onClose={() => setComposeOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Compose Notification</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Target</InputLabel>
              <Select
                value={form.targetType}
                label="Target"
                onChange={(e) => setForm((prev) => ({ ...prev, targetType: e.target.value as any, selectedPlayer: null }))}
              >
                <MenuItem value="broadcast">All Players (Broadcast)</MenuItem>
                <MenuItem value="individual">Individual Player</MenuItem>
              </Select>
            </FormControl>

            {form.targetType === 'individual' && (
              <Autocomplete
                options={players}
                getOptionLabel={(option) => `${option.name} (${option.email})`}
                value={form.selectedPlayer}
                onChange={(_, value) => setForm((prev) => ({ ...prev, selectedPlayer: value }))}
                renderInput={(params) => <TextField {...params} label="Player" size="small" />}
              />
            )}

            <Box sx={{ display: 'flex', gap: 2 }}>
              <FormControl size="small" sx={{ flex: 1 }}>
                <InputLabel>Type</InputLabel>
                <Select
                  value={form.type}
                  label="Type"
                  onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value }))}
                >
                  {notificationTypes.map((t) => (
                    <MenuItem key={t} value={t} sx={{ textTransform: 'capitalize' }}>
                      {t.replace(/_/g, ' ')}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              <FormControl size="small" sx={{ flex: 1 }}>
                <InputLabel>Priority</InputLabel>
                <Select
                  value={form.priority}
                  label="Priority"
                  onChange={(e) => setForm((prev) => ({ ...prev, priority: e.target.value }))}
                >
                  {priorityOptions.map((p) => (
                    <MenuItem key={p} value={p} sx={{ textTransform: 'capitalize' }}>{p}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <TextField
              label="Title"
              size="small"
              fullWidth
              value={form.title}
              onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
              placeholder="Notification title..."
            />
            <TextField
              label="Body"
              size="small"
              fullWidth
              multiline
              rows={3}
              value={form.body}
              onChange={(e) => setForm((prev) => ({ ...prev, body: e.target.value }))}
              placeholder="Notification message..."
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => { setComposeOpen(false); resetForm(); }}>Cancel</Button>
          <Button
            variant="contained"
            startIcon={sending ? <CircularProgress size={16} /> : <SendIcon />}
            onClick={handleSend}
            disabled={sending || !form.title.trim() || !form.body.trim()}
          >
            {form.targetType === 'broadcast' ? 'Send to All' : 'Send'}
          </Button>
        </DialogActions>
      </Dialog>
      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Delete Notification</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Are you sure you want to delete <strong>{deleteTarget?.title}</strong>?
          </Typography>
          {deleteTarget && !deleteTarget.player_id && (
            <Alert severity="warning" sx={{ mt: 1 }}>This is a broadcast notification.</Alert>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteTarget(null)} disabled={deleting}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => deleteTarget && handleDelete(deleteTarget)}
            disabled={deleting}
            startIcon={deleting ? <CircularProgress size={16} /> : <DeleteIcon />}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default NotificationManagement;
