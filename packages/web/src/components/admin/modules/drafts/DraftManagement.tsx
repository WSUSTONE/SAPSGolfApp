import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Chip,
  Button,
  CircularProgress,
  Alert,
} from '@mui/material';
import {
  OpenInNew as OpenIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface DraftRow {
  id: string;
  season_id: string;
  team_count: number;
  status: string;
  current_round: number;
  current_pick_index: number;
  draft_date: string | null;
  created_at: string;
  season_name?: string;
}

const statusColors: Record<string, 'default' | 'info' | 'warning' | 'success' | 'error'> = {
  setup: 'default',
  scheduled: 'info',
  in_progress: 'warning',
  completed: 'success',
  cancelled: 'error',
};

const DraftManagement: React.FC = () => {
  const supabase = useSupabase();
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDrafts = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('drafts')
        .select(`
          id,
          season_id,
          team_count,
          status,
          current_round,
          current_pick_index,
          draft_date,
          created_at,
          seasons!inner ( name )
        `)
        .order('created_at', { ascending: false });

      if (fetchError) throw fetchError;

      const rows: DraftRow[] = (data || []).map((d: any) => ({
        ...d,
        season_name: d.seasons?.name || 'Unknown Season',
      }));

      setDrafts(rows);
    } catch (err: any) {
      console.error('Error fetching drafts:', err);
      setError(err.message || 'Failed to load drafts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrafts();
  }, [supabase]);

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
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
        <Typography variant="h6">Draft Management</Typography>
        <Button startIcon={<RefreshIcon />} onClick={fetchDrafts} size="small">
          Refresh
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {drafts.length === 0 ? (
        <Alert severity="info">
          No drafts found. Drafts are created from the Seasons tab when setting up a new team-based season.
        </Alert>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell><strong>Season</strong></TableCell>
                <TableCell><strong>Status</strong></TableCell>
                <TableCell><strong>Teams</strong></TableCell>
                <TableCell><strong>Round</strong></TableCell>
                <TableCell><strong>Draft Date</strong></TableCell>
                <TableCell><strong>Created</strong></TableCell>
                <TableCell align="right"><strong>Actions</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {drafts.map((draft) => (
                <TableRow key={draft.id} hover>
                  <TableCell>{draft.season_name}</TableCell>
                  <TableCell>
                    <Chip
                      label={draft.status.replace('_', ' ')}
                      color={statusColors[draft.status] || 'default'}
                      size="small"
                      sx={{ textTransform: 'capitalize' }}
                    />
                  </TableCell>
                  <TableCell>{draft.team_count}</TableCell>
                  <TableCell>
                    {draft.status === 'completed'
                      ? 'Done'
                      : `${draft.current_round} / 6`}
                  </TableCell>
                  <TableCell>{formatDate(draft.draft_date)}</TableCell>
                  <TableCell>{formatDate(draft.created_at)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="small"
                      variant="outlined"
                      startIcon={<OpenIcon />}
                      onClick={() => navigate(`/admin/draft/${draft.id}`)}
                    >
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Box>
  );
};

export default DraftManagement;
