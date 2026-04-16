import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  TextField,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  Paper,
  Avatar,
  CircularProgress,
  Alert,
  Chip,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';
import { RookieChip } from '../components/RookieChip';

interface Player {
  id: string;
  name: string;
  index: number | null;
  year_joined: number | null;
  skipped_years?: number[] | null;
}

const PlayerDirectory: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<'name' | 'index' | 'years_in_league'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const navigate = useNavigate();
  const supabase = useSupabase();

  const handleSort = (field: 'name' | 'index' | 'years_in_league') => {
    setSortDir(prev => sortField === field ? (prev === 'asc' ? 'desc' : 'asc') : 'asc');
    setSortField(field);
  };

  const getYearsInLeague = (yearJoined: number | null, skippedYears?: number[] | null) => {
    if (!yearJoined) return null;
    const currentYear = new Date().getFullYear();
    const rawYears = Math.max(0, currentYear - yearJoined + 1);
    const validSkippedYears = Array.isArray(skippedYears)
      ? skippedYears.filter((year) => Number.isFinite(Number(year)) && Number(year) >= yearJoined && Number(year) <= currentYear)
      : [];

    return Math.max(0, rawYears - validSkippedYears.length);
  };

  useEffect(() => {
    const loadPlayers = async () => {
      try {
        setError(null);
        const { data, error: fetchError } = await supabase
          .from('players')
          .select('id, name, index, year_joined, skipped_years')
          .eq('is_active', true)
          .order('name', { ascending: true });

        if (fetchError) throw fetchError;
        const normalizedPlayers = ((data as any[]) || []).map((row) => ({
          id: row.id,
          name: row.name,
          index: row.index ?? null,
          year_joined: row.year_joined ?? null,
          skipped_years: row.skipped_years ?? null,
        }));
        setPlayers(normalizedPlayers);
      } catch (err: any) {
        console.error('Error loading players:', err);
        setError('Failed to load players. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };

    loadPlayers();
  }, [supabase]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = q ? players.filter((p) => p.name?.toLowerCase().includes(q)) : players;
    return [...filtered].sort((a, b) => {
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'name') return (a.name || '').localeCompare(b.name || '') * dir;
      if (sortField === 'index') return ((a.index ?? Infinity) - (b.index ?? Infinity)) * dir;
      if (sortField === 'years_in_league') {
        return ((getYearsInLeague(a.year_joined, a.skipped_years) ?? -1) - (getYearsInLeague(b.year_joined, b.skipped_years) ?? -1)) * dir;
      }
      return 0;
    });
  }, [players, searchQuery, sortField, sortDir]);

  const handlePlayerClick = (playerId: string) => {
    navigate(`/players/${playerId}`);
  };

  const getInitials = (name: string | null) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Player Directory"
        subtitle={`${filteredPlayers.length} active players`}
      />

      <TextField
        fullWidth
        placeholder="Search players by name..."
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchIcon />
            </InputAdornment>
          ),
        }}
        sx={{ mb: 3 }}
      />

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Showing {filteredPlayers.length} of {players.length} players
      </Typography>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>
                <TableSortLabel
                  active={sortField === 'name'}
                  direction={sortField === 'name' ? sortDir : 'asc'}
                  onClick={() => handleSort('name')}
                >
                  Player
                </TableSortLabel>
              </TableCell>
              <TableCell align="center">
                <TableSortLabel
                  active={sortField === 'index'}
                  direction={sortField === 'index' ? sortDir : 'asc'}
                  onClick={() => handleSort('index')}
                  sx={{ justifyContent: 'center', width: '100%' }}
                >
                  Handicap Index
                </TableSortLabel>
              </TableCell>
              <TableCell align="center">
                <TableSortLabel
                  active={sortField === 'years_in_league'}
                  direction={sortField === 'years_in_league' ? sortDir : 'asc'}
                  onClick={() => handleSort('years_in_league')}
                  sx={{ justifyContent: 'center', width: '100%' }}
                >
                  Years in League
                </TableSortLabel>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredPlayers.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} align="center" sx={{ py: 4 }}>
                  <Typography variant="body2" color="text.secondary">
                    {searchQuery.trim() ? `No players found matching "${searchQuery}"` : 'No active players found'}
                  </Typography>
                </TableCell>
              </TableRow>
            ) : (
              filteredPlayers.map((player) => (
                <TableRow
                  key={player.id}
                  hover
                  onClick={() => handlePlayerClick(player.id)}
                  sx={{ cursor: 'pointer' }}
                >
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <Avatar sx={{ bgcolor: 'primary.main', width: 32, height: 32, fontSize: '0.75rem' }}>
                        {getInitials(player.name)}
                      </Avatar>
                      <Typography variant="body2" fontWeight={500}>
                        {player.name}
                      </Typography>
                      {player.year_joined === new Date().getFullYear() && <RookieChip />}
                    </Box>
                  </TableCell>
                  <TableCell align="center">
                    <Chip
                      label={player.index != null ? Number(player.index).toFixed(1) : '—'}
                      size="small"
                      color={player.index != null ? 'primary' : 'default'}
                      variant={player.index != null ? 'filled' : 'outlined'}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Typography variant="body2" color="text.secondary">
                      {getYearsInLeague(player.year_joined, player.skipped_years) ?? '—'}
                    </Typography>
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

export default PlayerDirectory;
