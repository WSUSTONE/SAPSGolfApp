import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchIcon from '@mui/icons-material/Search';
import MarkEmailReadIcon from '@mui/icons-material/MarkEmailRead';
import SupportAgentIcon from '@mui/icons-material/SupportAgent';
import type { Database } from '@saps-golf/shared/types/supabase';
import { useAdmin } from '../../../../contexts/AdminContext';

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
  const { adminService, showNotification } = useAdmin();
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
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Box>
          <Typography variant="h5" gutterBottom>
            Website Feedback
          </Typography>
          <Typography variant="body2" color="text.secondary">
            View the most recent submissions from the public feedback widget. Only admins can access this data.
          </Typography>
        </Box>
        <Tooltip title="Refresh feedback">
          <span>
            <IconButton onClick={fetchFeedback} disabled={loading || !adminService}>
              {loading ? <CircularProgress size={20} /> : <RefreshIcon />}
            </IconButton>
          </span>
        </Tooltip>
      </Stack>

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

      <TableContainer component={Paper}>
        <Toolbar
          sx={{
            pl: 2,
            pr: 2,
            borderBottom: 1,
            borderColor: 'divider',
            gap: 1,
          }}
        >
          <SupportAgentIcon color="primary" />
          <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
            {filteredEntries.length} feedback entr{filteredEntries.length === 1 ? 'y' : 'ies'}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            Showing latest {Math.min(feedbackEntries.length, MAX_ROWS)} items
          </Typography>
        </Toolbar>

        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Received</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Email</TableCell>
              <TableCell>Message</TableCell>
              <TableCell>User</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {!loading && filteredEntries.length === 0 && (
              <TableRow>
                <TableCell colSpan={5}>
                  <Typography variant="body2" color="text.secondary" align="center">
                    No feedback matches your filters yet.
                  </Typography>
                </TableCell>
              </TableRow>
            )}

            {loading && (
              <TableRow>
                <TableCell colSpan={5}>
                  <Box display="flex" justifyContent="center" py={3}>
                    <CircularProgress size={24} />
                  </Box>
                </TableCell>
              </TableRow>
            )}

            {!loading &&
              filteredEntries.map((entry) => (
                <TableRow
                  key={entry.id}
                  hover
                  sx={{ cursor: 'pointer' }}
                  onClick={() => setSelectedEntry(entry)}
                >
                  <TableCell>
                    <Typography variant="body2">{formatDateTime(entry.created_at)}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={entry.category || 'Uncategorized'}
                      color={getCategoryChipColor(entry.category)}
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    {entry.email ? (
                      <Stack direction="row" spacing={1} alignItems="center">
                        <MarkEmailReadIcon fontSize="small" color="action" />
                        <Typography variant="body2">{entry.email}</Typography>
                      </Stack>
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        — anonymous —
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 360 }}>
                    <Typography variant="body2" sx={{ whiteSpace: 'nowrap' }} title={entry.message ?? ''}>
                      {entry.message
                        ? entry.message.length > 15
                          ? `${entry.message.slice(0, 15)}…`
                          : entry.message
                        : '—'}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" color="text.secondary">
                      {entry.player_name ?? (entry.user_id ? `User ${entry.user_id}` : 'Public')}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </TableContainer>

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
    </Box>
  );
};

export default FeedbackManagement;
