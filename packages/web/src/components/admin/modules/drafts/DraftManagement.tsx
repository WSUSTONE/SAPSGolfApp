import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Paper,
  Chip,
  Button,
  CircularProgress,
  Alert,
  alpha,
  IconButton,
} from '@mui/material';
import {
  OpenInNew as OpenIcon,
  Refresh as RefreshIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import { getAdminButtonStyles } from '../../common/adminThemeColors';
import {
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';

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
  const buttonStyles = getAdminButtonStyles('green');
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
    <>
      <AdminHero
        title="Draft Management"
        subtitle="View and manage draft sessions for team assignments and player selections"
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<RefreshIcon />}
            onClick={fetchDrafts}
            sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
          >
            Refresh
          </Button>
        }
      />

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
        <SearchableTable
          data={drafts}
          keyField="id"
          searchFields={['season_name', 'status']}
          searchPlaceholder="Search by season name or status..."
          columns={[
            {
              id: 'season_name',
              label: 'Season',
              minWidth: 150,
              format: (value: any) => value || 'Unknown Season',
            },
            {
              id: 'status',
              label: 'Status',
              minWidth: 120,
              format: (value: any) => {
                const statusColor = {
                  'scheduled': 'default',
                  'in_progress': 'primary',
                  'completed': 'success',
                  'cancelled': 'error'
                }[value] || 'default';
                return (
                  <Chip
                    label={value?.replace('_', ' ').toUpperCase() || 'UNKNOWN'}
                    size="small"
                    color={statusColor as any}
                    variant="outlined"
                  />
                );
              },
            },
            {
              id: 'team_count',
              label: 'Teams',
              minWidth: 80,
              align: 'center',
              format: (value: any) => value || 0,
            },
            {
              id: 'current_round',
              label: 'Round',
              minWidth: 80,
              align: 'center',
              format: (value: any, row: any) => {
                if (row.status === 'completed') return 'All';
                return value || 1;
              },
            },
            {
              id: 'current_pick_index',
              label: 'Pick',
              minWidth: 80,
              align: 'center',
              format: (value: any, row: any) => {
                if (row.status === 'completed') return 'Done';
                return value || 0;
              },
            },
            {
              id: 'created_at',
              label: 'Created',
              minWidth: 120,
              format: (value: any) => {
                return value ? new Date(value).toLocaleDateString() : 'Unknown';
              },
            },
            {
              id: 'actions',
              label: 'Actions',
              minWidth: 100,
              align: 'right',
              format: (_value: any, row: any) => (
                <IconButton
                  size="small"
                  onClick={() => window.open(`/drafts/${row.id}`, '_blank')}
                  sx={{ 
                    color: '#64748b',
                    '&:hover': { color: '#3b82f6', backgroundColor: alpha('#3b82f6', 0.04) }
                  }}
                >
                  <OpenIcon fontSize="small" />
                </IconButton>
              ),
            },
          ]}
          emptyMessage="No drafts found. Drafts are created from the Seasons tab when setting up a new team-based season."
          sx={(theme) => adminTableSurfaceSx(theme)}
        />
      )}
    </>
  );
};

export default DraftManagement;
