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
  Paper,
  Avatar,
  CircularProgress,
  Alert,
  Chip,
} from '@mui/material';
import { Search as SearchIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';

interface Player {
  id: string;
  name: string;
  index: number | null;
  years_active: number | null;
}

const PlayerDirectory: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();
  const supabase = useSupabase();

  useEffect(() => {
    const loadPlayers = async () => {
      try {
        setError(null);
        const { data, error: fetchError } = await supabase
          .from('players')
          .select('id, name, index, years_active')
          .eq('is_active', true)
          .order('name', { ascending: true });

        if (fetchError) throw fetchError;
        setPlayers(data || []);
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
    if (!searchQuery.trim()) return players;
    const q = searchQuery.toLowerCase();
    return players.filter((p) => p.name?.toLowerCase().includes(q));
  }, [players, searchQuery]);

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
    <Box>
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
        <Typography variant="h4" component="h1">
          Players
        </Typography>
        <Chip label={`${filteredPlayers.length} ${filteredPlayers.length === 1 ? 'player' : 'players'}`} color="primary" />
      </Box>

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

      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Player</TableCell>
              <TableCell align="center">Handicap Index</TableCell>
              <TableCell align="center">Years Active</TableCell>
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
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                      <Avatar sx={{ bgcolor: 'primary.main', width: 36, height: 36 }}>
                        {getInitials(player.name)}
                      </Avatar>
                      <Typography variant="body1" fontWeight={500}>
                        {player.name}
                      </Typography>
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
                      {player.years_active || '—'}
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
