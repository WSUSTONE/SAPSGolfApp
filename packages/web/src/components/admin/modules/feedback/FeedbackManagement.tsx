import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
  type Theme,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import DeleteIcon from '@mui/icons-material/Delete';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import IconButton from '@mui/material/IconButton';
import type { Database } from '@saps-golf/core';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import ConfirmDialog from '../../common/ConfirmDialog';
import {
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import { getAdminButtonStyles } from '../../common/adminThemeColors';

type WebsiteFeedbackRow = Database['public']['Tables']['website_feedback']['Row'] & {
  player_name?: string | null;
};

const CATEGORY_OPTIONS = [
  { label: 'All categories', value: 'all' },
  { label: 'Bug', value: 'bug' },
  { label: 'Idea', value: 'idea' },
  { label: 'Praise', value: 'praise' },
  { label: 'Other', value: 'other' },
];

const MAX_ROWS = 300;

const formatDateTime = (value: string | null) => {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
};

const getCategoryChipColor = (category?: string | null) => {
  switch (category) {
    case 'bug':
      return 'error';
    case 'idea':
      return 'info';
    case 'praise':
      return 'success';
    default:
      return 'default';
  }
};

const FeedbackManagement: React.FC = () => {
  const { adminService, showNotification, showConfirmDialog } = useAdmin();
  const supabase = useSupabase();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  const [feedbackEntries, setFeedbackEntries] = useState<WebsiteFeedbackRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedEntry, setSelectedEntry] = useState<WebsiteFeedbackRow | null>(null);

  const resolveMissingNames = useCallback(
    async (entries: WebsiteFeedbackRow[]) => {
      if (!adminService) {
        return entries;
      }
      const missingIds = Array.from(
        new Set(
          entries
            .filter((entry) => !entry.player_name && entry.user_id)
            .map((entry) => entry.user_id!) // non-null ensured by filter
        )
      );

      if (missingIds.length === 0) {
        return entries;
      }

      try {
        const lookupResult = await adminService.getPlayerNamesForAuth(missingIds);
        if (!lookupResult.success || !lookupResult.data) {
          return entries;
        }

        const nameMap = new Map(
          lookupResult.data
            .filter((row) => row.auth_user_id && row.player_name)
            .map((row) => [row.auth_user_id!, row.player_name!])
        );

        if (nameMap.size === 0) {
          return entries;
        }

        return entries.map((entry) => {
          if (!entry.player_name && entry.user_id) {
            const resolvedName = nameMap.get(entry.user_id);
            if (resolvedName) {
              return { ...entry, player_name: resolvedName };
            }
          }
          return entry;
        });
      } catch (lookupError) {
        console.warn('[FeedbackManagement] Failed to resolve player names', lookupError);
        return entries;
      }
    },
    [adminService]
  );

  const fetchFeedback = useCallback(async () => {
    if (!adminService) {
      return;
    }
    console.debug('[FeedbackManagement] Fetching website feedback…');
    setLoading(true);
    setError(null);
    try {
      const result = await adminService.getWebsiteFeedback(MAX_ROWS);
      console.debug('[FeedbackManagement] Fetch result:', {
        success: result.success,
        rowCount: result.data?.length ?? 0,
        error: result.error ?? null,
        sample: result.data?.slice(0, 2) ?? [],
        timestamp: new Date().toISOString(),
      });
      if (Array.isArray(result.data)) {
        const summary = result.data.map((entry) => ({
          id: entry.id,
          user_id: entry.user_id,
          player_name: entry.player_name,
          email: entry.email,
        }));
        if (console.table) {
          console.table(summary);
        } else {
          console.debug('[FeedbackManagement] Player summary', summary);
        }
      }
      if (!result.success || !result.data) {
        throw result.error ?? new Error('Failed to load feedback');
      }
      const enhancedEntries = await resolveMissingNames(result.data);
      console.info(
        `[FeedbackManagement] Rendering ${enhancedEntries.length} website feedback entries`
      );
      setFeedbackEntries(enhancedEntries);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to fetch feedback';
      console.error('[FeedbackManagement] Failed to load feedback', err);
      setError(message);
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [adminService, resolveMissingNames, showNotification]);

  useEffect(() => {
    fetchFeedback();
  }, [fetchFeedback]);

  const handleDelete = useCallback(async (entry: WebsiteFeedbackRow) => {
    const confirmed = await showConfirmDialog(
      'Delete Feedback',
      `Are you sure you want to delete feedback from ${entry.email || 'anonymous'}? This action cannot be undone.`,
      'Delete'
    );
    
    if (!confirmed) return;
    
    try {
      const { error } = await supabase
        .from('website_feedback')
        .delete()
        .eq('id', entry.id);
      
      if (error) throw error;
      
      setFeedbackEntries((prev) => prev.filter((e) => e.id !== entry.id));
      showNotification('Feedback deleted', 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      console.error('[FeedbackManagement] Delete error:', err);
      showNotification(`Failed to delete feedback: ${message}`, 'error');
    }
  }, [showNotification, showConfirmDialog]);

  const handleResolve = useCallback(async (entry: WebsiteFeedbackRow) => {
    try {
      const { error } = await supabase
        .from('website_feedback')
        .update({ is_resolved: true, resolved_at: new Date().toISOString() } as any)
        .eq('id', entry.id);
      
      if (error) throw error;
      
      setFeedbackEntries((prev) =>
        prev.map((e) => (e.id === entry.id ? { ...e, is_resolved: true } : e))
      );
      showNotification('Marked as resolved', 'success');
    } catch (err) {
      showNotification('Failed to resolve feedback', 'error');
    }
  }, [showNotification]);

  const filteredEntries = useMemo(() => {
    return feedbackEntries.filter((entry) => {
      const matchesCategory =
        categoryFilter === 'all' ||
        entry.category?.toLowerCase() === categoryFilter.toLowerCase();

      const resolvedName = entry.player_name ?? (entry.user_id ? `User ${entry.user_id}` : 'Public');
      const text = `${entry.email ?? ''} ${entry.message ?? ''} ${resolvedName}`.toLowerCase();
      const matchesSearch = !searchQuery || text.includes(searchQuery.toLowerCase());

      return matchesCategory && matchesSearch;
    });
  }, [feedbackEntries, categoryFilter, searchQuery]);

  return (
    <>
      <ConfirmDialog />
      <AdminHero
        title="Website Feedback"
        subtitle="View the most recent submissions from the public feedback widget. Only admins can access this data."
        actions={
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<RefreshIcon />}
            onClick={fetchFeedback}
            sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
          >
            Refresh
          </Button>
        }
      />

      <Card variant="outlined" sx={{ mb: 3 }}>
        <CardContent>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={2}
            alignItems={{ xs: 'stretch', md: 'center' }}
          >
            <TextField
              select
              label="Category"
              size="small"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              {CATEGORY_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Search"
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ flexGrow: 1 }}
              placeholder="Email, message text, player name…"
            />
          </Stack>
        </CardContent>
      </Card>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <SearchableTable
        data={filteredEntries}
        keyField="id"
        searchFields={['email', 'message', 'player_name']}
        searchPlaceholder="Search by email, message, or player name..."
        loading={loading}
        columns={[
          {
            id: 'created_at',
            label: 'Received',
            minWidth: 150,
            format: (value: any) => (
              <Typography variant="body2">{formatDateTime(value)}</Typography>
            ),
          },
          {
            id: 'category',
            label: 'Category',
            minWidth: 120,
            format: (value: any) => (
              <Chip
                size="small"
                label={value || 'Uncategorized'}
                color={getCategoryChipColor(value)}
                variant="outlined"
              />
            ),
          },
          {
            id: 'email',
            label: 'Email',
            minWidth: 200,
            format: (value: any) => (
              value ? (
                <Stack direction="row" spacing={1} alignItems="center">
                  <MarkEmailReadIcon fontSize="small" color="action" />
                  <Typography variant="body2">{value}</Typography>
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  — anonymous —
                </Typography>
              )
            ),
          },
          {
            id: 'message',
            label: 'Message',
            minWidth: 200,
            format: (value: any) => (
              <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }} title={value ?? ''}>
                {value
                  ? value.length > 15
                    ? `${value.slice(0, 15)}…`
                    : value
                  : '—'}
              </Typography>
            ),
          },
          {
            id: 'player_name',
            label: 'User',
            minWidth: 150,
            format: (_value: any, row: any) => (
              <Typography variant="body2" color="text.secondary">
                {row.player_name ?? (row.user_id ? `User ${row.user_id}` : 'Public')}
              </Typography>
            ),
          },
          {
            id: 'actions',
            label: 'Actions',
            minWidth: 100,
            format: (_value: any, row: any) => (
              <Stack direction="row" spacing={1}>
                <IconButton
                  size="small"
                  color="success"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleResolve(row);
                  }}
                  title="Mark as resolved"
                >
                  <CheckCircleIcon fontSize="small" />
                </IconButton>
                <IconButton
                  size="small"
                  color="error"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(row);
                  }}
                  title="Delete"
                >
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Stack>
            ),
          },
        ]}
        emptyMessage="No feedback matches your filters yet."
        sx={(theme: Theme) => adminTableSurfaceSx(theme)}
        onRowClick={(row: any) => setSelectedEntry(row)}
      />

      {/* Results Summary */}
      <Paper variant="outlined" sx={{ mt: 2, px: 2, py: 1 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <SupportAgentIcon color="primary" />
            <Typography variant="subtitle1">
              {filteredEntries.length} feedback entr{filteredEntries.length === 1 ? 'y' : 'ies'}
            </Typography>
          </Box>
          <Typography variant="caption" color="text.secondary">
            Showing latest {Math.min(feedbackEntries.length, MAX_ROWS)} items
          </Typography>
        </Box>
      </Paper>

      <Dialog
        open={!!selectedEntry}
        onClose={() => setSelectedEntry(null)}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle>Website Feedback</DialogTitle>
        {selectedEntry && (
          <DialogContent dividers>
            <Stack spacing={2}>
              <Stack direction="row" spacing={1}>
                <Typography variant="subtitle2">Received:</Typography>
                <Typography variant="body2">
                  {formatDateTime(selectedEntry.created_at)}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1}>
                <Typography variant="subtitle2">Category:</Typography>
                <Chip
                  size="small"
                  label={selectedEntry.category || 'Uncategorized'}
                  color={getCategoryChipColor(selectedEntry.category)}
                  variant="outlined"
                />
              </Stack>
              <Stack direction="row" spacing={1}>
                <Typography variant="subtitle2">Email:</Typography>
                <Typography variant="body2">
                  {selectedEntry.email ?? '— anonymous —'}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1}>
                <Typography variant="subtitle2">User:</Typography>
                <Typography variant="body2">
                  {selectedEntry.player_name ??
                    (selectedEntry.user_id ? `User ${selectedEntry.user_id}` : 'Public')}
                </Typography>
              </Stack>
              <Divider />
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  Message
                </Typography>
                <Typography variant="body1" sx={{ whiteSpace: 'pre-line' }}>
                  {selectedEntry.message}
                </Typography>
              </Box>
            </Stack>
          </DialogContent>
        )}
        <DialogActions>
          <Button onClick={() => setSelectedEntry(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default FeedbackManagement;
