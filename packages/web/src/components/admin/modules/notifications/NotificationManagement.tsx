import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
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
} from '@mui/material';
import {
  Send as SendIcon,
  Refresh as RefreshIcon,
  Add as AddIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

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
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [tabIndex, setTabIndex] = useState(0);

  // Compose dialog state
  const [composeOpen, setComposeOpen] = useState(false);
  const [sending, setSending] = useState(false);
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
      const notification = {
        player_id: form.targetType === 'broadcast' ? null : form.selectedPlayer?.id ?? null,
        type: form.type as 'admin_message' | 'match_reminder' | 'signup_reminder' | 'payment_reminder' | 'tee_time_change' | 'player_message' | 'score_posted' | 'schedule_change' | 'tournament_update' | 'system',
        title: form.title.trim(),
        body: form.body.trim(),
        priority: form.priority,
        sent_at: new Date().toISOString(),
        data: {},
      };

      const { error: insertError } = await supabase
        .from('notifications')
        .insert(notification);

      if (insertError) throw insertError;

      setSuccessMsg(
        form.targetType === 'broadcast'
          ? 'Broadcast notification sent to all players'
          : `Notification sent to ${form.selectedPlayer?.name}`
      );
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
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">Notification Management</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setComposeOpen(true)}
            size="small"
          >
            Compose
          </Button>
          <Button startIcon={<RefreshIcon />} onClick={fetchNotifications} size="small">
            Refresh
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {successMsg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMsg(null)}>{successMsg}</Alert>}

      <Tabs value={tabIndex} onChange={(_, v) => setTabIndex(v)} sx={{ mb: 2 }}>
        <Tab label={`All (${notifications.length})`} />
        <Tab label={`Broadcasts (${notifications.filter((n) => !n.player_id).length})`} />
        <Tab label={`Individual (${notifications.filter((n) => n.player_id).length})`} />
      </Tabs>

      {recentNotifications.length === 0 ? (
        <Alert severity="info">No notifications found.</Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 500 }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <TableCell><strong>Title</strong></TableCell>
                <TableCell><strong>Recipient</strong></TableCell>
                <TableCell><strong>Type</strong></TableCell>
                <TableCell><strong>Priority</strong></TableCell>
                <TableCell><strong>Sent</strong></TableCell>
                <TableCell><strong>Read</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {recentNotifications.map((notif) => (
                <TableRow key={notif.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={500}>{notif.title}</Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {notif.body}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {notif.player_name ? (
                      <Typography variant="body2">{notif.player_name}</Typography>
                    ) : (
                      <Chip label="Broadcast" size="small" color="primary" variant="outlined" />
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip label={notif.type.replace(/_/g, ' ')} size="small" sx={{ textTransform: 'capitalize' }} />
                  </TableCell>
                  <TableCell>
                    <Chip label={notif.priority} size="small" color={getPriorityColor(notif.priority) as any} variant="outlined" />
                  </TableCell>
                  <TableCell>{formatDate(notif.sent_at)}</TableCell>
                  <TableCell>
                    {notif.read_at ? (
                      <Chip label="Read" size="small" color="success" variant="outlined" />
                    ) : (
                      <Typography variant="caption" color="text.secondary">Unread</Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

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
    </Box>
  );
};

export default NotificationManagement;
