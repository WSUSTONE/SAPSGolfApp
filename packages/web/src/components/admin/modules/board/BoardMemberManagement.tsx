import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Button,
  Paper,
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
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Switch,
  FormControlLabel,
  IconButton,
  Chip,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface BoardMember {
  id: string;
  position_title: string;
  player_id: string | null;
  display_order: number;
  is_voting: boolean;
  is_active: boolean;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
  updated_at: string;
  player?: { id: string; name: string } | null;
}

interface PlayerOption {
  id: string;
  name: string;
}

const BoardMemberManagement: React.FC = () => {
  const supabase = useSupabase();

  const [boardMembers, setBoardMembers] = useState<BoardMember[]>([]);
  const [players, setPlayers] = useState<PlayerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Dialog state
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState<{
    id?: string;
    position_title: string;
    player_id: string;
    is_voting: boolean;
    is_active: boolean;
    start_date: string;
    end_date: string;
  }>({
    position_title: '',
    player_id: '',
    is_voting: true,
    is_active: true,
    start_date: '',
    end_date: '',
  });

  // Delete dialog state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<BoardMember | null>(null);

  const fetchBoardMembers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await (supabase
        .from('board_members' as any)
        .select('*, player:players(id, name)')
        .order('display_order', { ascending: true }) as any);

      if (fetchError) throw fetchError;
      setBoardMembers((data as unknown as BoardMember[]) || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load board members');
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  const fetchPlayers = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('players')
        .select('id, name')
        .eq('is_active', true)
        .order('name');
      setPlayers((data as PlayerOption[]) || []);
    } catch (err) {
      console.error('Failed to load players', err);
    }
  }, [supabase]);

  useEffect(() => {
    fetchBoardMembers();
    fetchPlayers();
  }, [fetchBoardMembers, fetchPlayers]);

  const handleOpenAdd = () => {
    setEditMode(false);
    setForm({
      position_title: '',
      player_id: '',
      is_voting: true,
      is_active: true,
      start_date: '',
      end_date: '',
    });
    setDialogOpen(true);
  };

  const handleOpenEdit = (member: BoardMember) => {
    setEditMode(true);
    setForm({
      id: member.id,
      position_title: member.position_title,
      player_id: member.player_id || '',
      is_voting: member.is_voting,
      is_active: member.is_active,
      start_date: member.start_date || '',
      end_date: member.end_date || '',
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.position_title.trim()) return;

    setSaving(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_upsert_board_member' as any, {
        p_position_title: form.position_title.trim(),
        p_id: editMode ? (form.id ?? null) : null,
        p_player_id: form.player_id || null,
        p_is_voting: form.is_voting,
        p_is_active: form.is_active,
        p_start_date: form.start_date || null,
        p_end_date: form.end_date || null,
        p_display_order: null,
      });

      const result = data as any;
      if (rpcError || !result?.success) {
        throw new Error(result?.message || rpcError?.message || 'Failed to save board member');
      }

      setDialogOpen(false);
      await fetchBoardMembers();
      setSuccessMessage(editMode ? 'Board position updated' : 'Board position added');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!memberToDelete) return;
    setSaving(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('admin_delete_board_member' as any, {
        p_id: memberToDelete.id,
      });

      const result = data as any;
      if (rpcError || !result?.success) {
        throw new Error(result?.message || rpcError?.message || 'Failed to delete board member');
      }

      setDeleteDialogOpen(false);
      setMemberToDelete(null);
      await fetchBoardMembers();
      setSuccessMessage('Board position deleted');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    } finally {
      setSaving(false);
    }
  };

  const handleReorder = async (memberId: string, direction: 'up' | 'down') => {
    const idx = boardMembers.findIndex((m) => m.id === memberId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= boardMembers.length) return;

    const current = boardMembers[idx];
    const swap = boardMembers[swapIdx];

    try {
      const { data, error: rpcError } = await supabase.rpc('admin_swap_board_member_order' as any, {
        p_member_a_id: current.id,
        p_member_b_id: swap.id,
      });

      const result = data as any;
      if (rpcError || !result?.success) {
        throw new Error(result?.message || rpcError?.message || 'Failed to reorder board members');
      }

      await fetchBoardMembers();
      setSuccessMessage('Board order updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reorder');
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
        <Typography variant="h6">Board Members</Typography>
        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenAdd} size="small">
          Add Position
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {successMessage && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell width={60}>Order</TableCell>
              <TableCell>Position</TableCell>
              <TableCell>Assigned To</TableCell>
              <TableCell align="center">Voting</TableCell>
              <TableCell align="center">Active</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {boardMembers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                  No board positions defined yet
                </TableCell>
              </TableRow>
            ) : (
              boardMembers.map((member, idx) => (
                <TableRow
                  key={member.id}
                  sx={{ opacity: member.is_active ? 1 : 0.5 }}
                >
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <IconButton
                        size="small"
                        disabled={idx === 0}
                        onClick={() => handleReorder(member.id, 'up')}
                      >
                        <ArrowUpIcon fontSize="small" />
                      </IconButton>
                      <IconButton
                        size="small"
                        disabled={idx === boardMembers.length - 1}
                        onClick={() => handleReorder(member.id, 'down')}
                      >
                        <ArrowDownIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight={500}>
                      {member.position_title}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {member.player?.name ? (
                      <Typography variant="body2">{member.player.name}</Typography>
                    ) : (
                      <Typography variant="body2" color="text.secondary" fontStyle="italic">
                        Unassigned
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell align="center">
                    <Chip
                      label={member.is_voting ? 'Yes' : 'No'}
                      size="small"
                      color={member.is_voting ? 'primary' : 'default'}
                      variant={member.is_voting ? 'filled' : 'outlined'}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Chip
                      label={member.is_active ? 'Active' : 'Inactive'}
                      size="small"
                      color={member.is_active ? 'success' : 'default'}
                      variant={member.is_active ? 'filled' : 'outlined'}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <IconButton size="small" onClick={() => handleOpenEdit(member)}>
                      <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => {
                        setMemberToDelete(member);
                        setDeleteDialogOpen(true);
                      }}
                    >
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editMode ? 'Edit Board Position' : 'Add Board Position'}</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField
              label="Position Title"
              value={form.position_title}
              onChange={(e) => setForm({ ...form, position_title: e.target.value })}
              fullWidth
              required
              placeholder="e.g. President, Treasurer"
            />
            <FormControl fullWidth>
              <InputLabel>Assigned Player</InputLabel>
              <Select
                value={form.player_id}
                onChange={(e) => setForm({ ...form, player_id: e.target.value as string })}
                label="Assigned Player"
              >
                <MenuItem value="">
                  <em>Unassigned</em>
                </MenuItem>
                {players.map((p) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <TextField
                label="Start Date"
                type="date"
                value={form.start_date}
                onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
                fullWidth
              />
              <TextField
                label="End Date"
                type="date"
                value={form.end_date}
                onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
                fullWidth
              />
            </Box>
            <Box sx={{ display: 'flex', gap: 2 }}>
              <FormControlLabel
                control={
                  <Switch
                    checked={form.is_voting}
                    onChange={(e) => setForm({ ...form, is_voting: e.target.checked })}
                  />
                }
                label="Voting Member"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={form.is_active}
                    onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  />
                }
                label="Active"
              />
            </Box>
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleSave}
            disabled={saving || !form.position_title.trim()}
          >
            {saving ? 'Saving...' : editMode ? 'Update' : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Board Position</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the <strong>{memberToDelete?.position_title}</strong> position?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={handleDelete} disabled={saving}>
            {saving ? 'Deleting...' : 'Delete'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default BoardMemberManagement;
