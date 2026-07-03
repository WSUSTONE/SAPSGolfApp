import React, { useState, useEffect, useMemo } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';
import { IndexChangeLeaderboardEntry } from '@saps-golf/core';
import {
  Box,
  CircularProgress,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  ToggleButton,
  ToggleButtonGroup,
} from '@mui/material';
import MainHero from '../components/common/MainHero';
import { RookieChip } from '../components/RookieChip';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';

const IndexHistory: React.FC = () => {
  const supabase = useSupabase();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<IndexChangeLeaderboardEntry[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [seasons, setSeasons] = useState<{ id: string; name: string }[]>([]);
  const [sortOrder, setSortOrder] = useState<'improved' | 'increased'>('improved');
  const [rookiePlayerIds, setRookiePlayerIds] = useState<Set<string>>(new Set());

  // First-year players get a RookieChip next to their name — same convention
  // (year_joined === current calendar year) used across the app.
  useEffect(() => {
    supabase
      .from('players')
      .select('id, year_joined')
      .eq('year_joined', new Date().getFullYear())
      .then(({ data }) => {
        setRookiePlayerIds(new Set((data ?? []).map((p: any) => p.id)));
      });
  }, [supabase]);

  // Load all seasons for the filter dropdown
  useEffect(() => {
    const loadSeasons = async () => {
      try {
        const { data, error } = await supabase
          .from('seasons')
          .select('id, name')
          .order('start_date', { ascending: false });

        if (error) throw error;
        setSeasons(data || []);
        if (data && data.length > 0) {
          setSelectedSeasonId(data[0].id);
        }
      } catch (err: any) {
        console.error('Failed to load seasons:', err);
      }
    };

    loadSeasons();
  }, [supabase]);

  // Load index change leaderboard for selected season
  useEffect(() => {
    const loadLeaderboard = async () => {
      if (!selectedSeasonId) {
        setLeaderboard([]);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const { data, error } = await supabase
          .from('index_change_leaderboard')
          .select('*')
          .eq('season_id', selectedSeasonId);

        if (error) throw error;
        // The view's INNER JOINs guarantee these columns are never actually
        // null, but Supabase's generated types mark all view columns
        // nullable by convention -- cast to the domain type accordingly.
        setLeaderboard((data || []) as IndexChangeLeaderboardEntry[]);
      } catch (err: any) {
        setError(err.message || 'Failed to load index change leaderboard');
      } finally {
        setLoading(false);
      }
    };

    loadLeaderboard();
  }, [supabase, selectedSeasonId]);

  const sortedLeaderboard = useMemo(() => {
    // Sort by performance ratio: higher ratio = index dropped more = better
    // performance. A null ratio (no data / guarded) sorts to the bottom either
    // way. "improved" = best performers first (highest ratio).
    return [...leaderboard].sort((a, b) => {
      const aRatio = a.index_performance_ratio;
      const bRatio = b.index_performance_ratio;
      if (aRatio == null && bRatio == null) return 0;
      if (aRatio == null) return 1;
      if (bRatio == null) return -1;
      return sortOrder === 'improved' ? bRatio - aRatio : aRatio - bRatio;
    });
  }, [leaderboard, sortOrder]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="40vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="error" gutterBottom>{error}</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ width: '100%', p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Index Change Leaderboard"
        subtitle="Track player handicap index changes over the season"
      />

      <Box sx={{ display: 'flex', gap: 2, mb: 3, flexWrap: 'wrap', alignItems: 'center' }}>
        <FormControl variant="outlined" size="small" sx={{ minWidth: 200 }}>
          <InputLabel>Season</InputLabel>
          <Select
            value={selectedSeasonId}
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            label="Season"
          >
            {seasons.map(season => (
              <MenuItem key={season.id} value={season.id}>
                {season.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <ToggleButtonGroup
          value={sortOrder}
          exclusive
          onChange={(_, value) => value && setSortOrder(value)}
          size="small"
        >
          <ToggleButton value="improved">
            <TrendingDownIcon sx={{ mr: 0.5 }} />
            Most Improved
          </ToggleButton>
          <ToggleButton value="increased">
            <TrendingUpIcon sx={{ mr: 0.5 }} />
            Most Increased
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        Performance = (starting index + C) / (current index + C). Above 1.000 means the index
        dropped (improved); below 1.000 means it grew. C is the season's index performance constant.
      </Typography>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Player</TableCell>
              <TableCell align="right">Starting Index</TableCell>
              <TableCell align="right">Current Index</TableCell>
              <TableCell align="right">Performance</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sortedLeaderboard.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} align="center">
                  <Typography color="text-secondary">No index history found for this season</Typography>
                </TableCell>
              </TableRow>
            ) : (
              sortedLeaderboard.map((entry) => (
                <TableRow key={entry.player_id} hover>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                      {entry.player_name}
                      {rookiePlayerIds.has(entry.player_id) && <RookieChip />}
                    </Box>
                  </TableCell>
                  <TableCell align="right">{entry.starting_index.toFixed(1)}</TableCell>
                  <TableCell align="right">{entry.current_index.toFixed(1)}</TableCell>
                  <TableCell align="right">
                    {entry.index_performance_ratio !== null ? (
                      <Typography
                        color={entry.index_performance_ratio > 1 ? 'success.main' : entry.index_performance_ratio < 1 ? 'error.main' : 'text.primary'}
                        fontWeight="bold"
                      >
                        {entry.index_performance_ratio.toFixed(3)}
                      </Typography>
                    ) : (
                      '—'
                    )}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default IndexHistory;
