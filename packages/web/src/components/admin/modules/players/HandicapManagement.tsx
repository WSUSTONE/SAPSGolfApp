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
  IconButton,
  InputAdornment,
  Tooltip,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import {
  Save as SaveIcon,
  Refresh as RefreshIcon,
  Search as SearchIcon,
  Edit as EditIcon,
  Close as CloseIcon,
  Calculate as CalculateIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';

interface PlayerHandicap {
  id: string;
  name: string;
  email: string;
  index: number;
  is_active: boolean;
  date_of_birth: string | null;
  tee_preference?: string | null;
}

interface EditState {
  [playerId: string]: number;
}

const HandicapManagement: React.FC = () => {
  const supabase = useSupabase();
  const [players, setPlayers] = useState<PlayerHandicap[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterActive, setFilterActive] = useState<'all' | 'active' | 'inactive'>('active');
  const [edits, setEdits] = useState<EditState>({});
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [teePrefs, setTeePrefs] = useState<Record<string, string>>({});
  const [recalculating, setRecalculating] = useState<Record<string, boolean>>({});
  const [recalcAllLoading, setRecalcAllLoading] = useState(false);

  const fetchPlayers = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('players')
        .select('id, name, email, index, is_active, date_of_birth')
        .order('name', { ascending: true });

      if (fetchError) throw fetchError;
      setPlayers(data || []);
    } catch (err: any) {
      console.error('Error fetching players:', err);
      setError(err.message || 'Failed to load players');
    } finally {
      setLoading(false);
    }
  };

  const fetchSeasons = async () => {
    if (!supabase) return;
    try {
      const { data } = await supabase
        .from('seasons')
        .select('id, name, is_active')
        .order('created_at', { ascending: false });
      setSeasons(data || []);
      const active = data?.find((s: any) => s.is_active);
      if (active) setSelectedSeason(active.id);
    } catch (err) {
      console.error('Error fetching seasons:', err);
    }
  };

  const fetchTeePreferences = async (seasonId: string) => {
    if (!supabase || !seasonId) return;
    try {
      const { data } = await supabase
        .from('player_season_tee_preferences')
        .select('player_id, preferred_tee_name')
        .eq('season_id', seasonId);

      const prefs: Record<string, string> = {};
      (data || []).forEach((row: any) => {
        prefs[row.player_id] = row.preferred_tee_name;
      });
      setTeePrefs(prefs);
    } catch (err) {
      console.error('Error fetching tee preferences:', err);
    }
  };

  useEffect(() => {
    fetchPlayers();
    fetchSeasons();
  }, [supabase]);

  useEffect(() => {
    if (selectedSeason) {
      fetchTeePreferences(selectedSeason);
    }
  }, [selectedSeason]);

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const matchesSearch =
        !searchQuery ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.email.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesFilter =
        filterActive === 'all' ||
        (filterActive === 'active' && p.is_active) ||
        (filterActive === 'inactive' && !p.is_active);

      return matchesSearch && matchesFilter;
    });
  }, [players, searchQuery, filterActive]);

  const handleEditStart = (playerId: string, currentIndex: number) => {
    setEdits((prev) => ({ ...prev, [playerId]: currentIndex }));
  };

  const handleEditCancel = (playerId: string) => {
    setEdits((prev) => {
      const next = { ...prev };
      delete next[playerId];
      return next;
    });
  };

  const handleEditChange = (playerId: string, value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue)) {
      setEdits((prev) => ({ ...prev, [playerId]: numValue }));
    }
  };

  const handleSaveAll = async () => {
    if (!supabase || Object.keys(edits).length === 0) return;
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      let updatedCount = 0;

      for (const [playerId, newIndex] of Object.entries(edits)) {
        const { error: updateError } = await supabase
          .from('players')
          .update({ index: newIndex, updated_at: new Date().toISOString() })
          .eq('id', playerId);

        if (updateError) throw updateError;
        updatedCount++;
      }

      setEdits({});
      setSuccessMsg(`Updated handicap index for ${updatedCount} player(s)`);
      await fetchPlayers();
    } catch (err: any) {
      console.error('Error saving handicaps:', err);
      setError(err.message || 'Failed to save handicap changes');
    } finally {
      setSaving(false);
    }
  };

  const getAge = (dob: string | null): number | null => {
    if (!dob) return null;
    const today = new Date();
    const birth = new Date(dob);
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  };

  const getTeeColor = (teeName: string) => {
    switch (teeName) {
      case 'Blue': return 'primary';
      case 'White': return 'default';
      case 'Yellow': return 'warning';
      default: return 'default';
    }
  };

  const handleRecalcPlayer = async (playerId: string, playerName: string) => {
    if (!supabase) return;
    setRecalculating((prev) => ({ ...prev, [playerId]: true }));
    setError(null);
    setSuccessMsg(null);

    try {
      const { data, error: rpcError } = await supabase.rpc('update_player_index_from_gross' as any, {
        p_player_id: playerId,
      });

      if (rpcError) throw rpcError;

      if (data === null) {
        setSuccessMsg(`${playerName}: Not enough rounds to recalculate (need at least 3)`);
      } else {
        setSuccessMsg(`${playerName}: Handicap index updated to ${data}`);
      }
      await fetchPlayers();
    } catch (err: any) {
      console.error('Error recalculating handicap:', err);
      setError(err.message || `Failed to recalculate handicap for ${playerName}`);
    } finally {
      setRecalculating((prev) => ({ ...prev, [playerId]: false }));
    }
  };

  const handleRecalcAll = async () => {
    if (!supabase) return;
    setRecalcAllLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const { data, error: rpcError } = await supabase.rpc('update_all_player_indexes' as any);

      if (rpcError) throw rpcError;

      const results = data as Array<{ player_id: string; player_name: string; new_index: number | null; updated: boolean }> || [];
      const updatedCount = results.filter((r) => r.updated).length;
      const skippedCount = results.filter((r) => !r.updated).length;

      setSuccessMsg(
        `Recalculation complete: ${updatedCount} player(s) updated, ${skippedCount} skipped (insufficient rounds)`
      );
      await fetchPlayers();
    } catch (err: any) {
      console.error('Error recalculating all handicaps:', err);
      setError(err.message || 'Failed to recalculate all handicaps');
    } finally {
      setRecalcAllLoading(false);
    }
  };

  const pendingEditCount = Object.keys(edits).length;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h6">Handicap Management</Typography>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          {pendingEditCount > 0 && (
            <Button
              variant="contained"
              color="success"
              startIcon={<SaveIcon />}
              onClick={handleSaveAll}
              disabled={saving}
              size="small"
            >
              Save {pendingEditCount} Change{pendingEditCount > 1 ? 's' : ''}
            </Button>
          )}
          <Tooltip title="Recalculate handicap indexes for all active players from their stored scores">
            <Button
              variant="outlined"
              color="warning"
              startIcon={recalcAllLoading ? <CircularProgress size={16} /> : <CalculateIcon />}
              onClick={handleRecalcAll}
              disabled={recalcAllLoading}
              size="small"
            >
              {recalcAllLoading ? 'Recalculating...' : 'Recalc All Active'}
            </Button>
          </Tooltip>
          <Button startIcon={<RefreshIcon />} onClick={fetchPlayers} size="small">
            Refresh
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {successMsg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMsg(null)}>{successMsg}</Alert>}

      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <TextField
          size="small"
          placeholder="Search players..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
          sx={{ minWidth: 220 }}
        />
        <FormControl size="small" sx={{ minWidth: 120 }}>
          <InputLabel>Status</InputLabel>
          <Select
            value={filterActive}
            label="Status"
            onChange={(e) => setFilterActive(e.target.value as any)}
          >
            <MenuItem value="all">All</MenuItem>
            <MenuItem value="active">Active</MenuItem>
            <MenuItem value="inactive">Inactive</MenuItem>
          </Select>
        </FormControl>
        <FormControl size="small" sx={{ minWidth: 180 }}>
          <InputLabel>Tee Prefs Season</InputLabel>
          <Select
            value={selectedSeason}
            label="Tee Prefs Season"
            onChange={(e) => setSelectedSeason(e.target.value)}
          >
            {seasons.map((s: any) => (
              <MenuItem key={s.id} value={s.id}>
                {s.name} {s.is_active ? '(Active)' : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Showing {filteredPlayers.length} of {players.length} players
      </Typography>

      <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 600 }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell><strong>Player</strong></TableCell>
              <TableCell><strong>Status</strong></TableCell>
              <TableCell><strong>Age</strong></TableCell>
              <TableCell align="right"><strong>Handicap Index</strong></TableCell>
              <TableCell><strong>Tee Preference</strong></TableCell>
              <TableCell align="center"><strong>Actions</strong></TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {filteredPlayers.map((player) => {
              const isEditing = player.id in edits;
              const age = getAge(player.date_of_birth);
              const teePref = teePrefs[player.id];

              return (
                <TableRow key={player.id} hover>
                  <TableCell>
                    <Typography variant="body2" fontWeight={500}>{player.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{player.email}</Typography>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={player.is_active ? 'Active' : 'Inactive'}
                      color={player.is_active ? 'success' : 'default'}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    {age !== null ? (
                      <Box>
                        {age}
                        {age >= 70 && <Chip label="70+" size="small" color="warning" sx={{ ml: 0.5 }} />}
                        {age >= 60 && age < 70 && <Chip label="60+" size="small" color="info" sx={{ ml: 0.5 }} />}
                      </Box>
                    ) : '—'}
                  </TableCell>
                  <TableCell align="right">
                    {isEditing ? (
                      <TextField
                        size="small"
                        type="number"
                        value={edits[player.id]}
                        onChange={(e) => handleEditChange(player.id, e.target.value)}
                        inputProps={{ step: 0.1, min: -10, max: 54, style: { textAlign: 'right', width: 70 } }}
                        autoFocus
                      />
                    ) : (
                      <Typography variant="body2" fontWeight={600}>
                        {player.index}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {teePref ? (
                      <Chip label={teePref} color={getTeeColor(teePref) as any} size="small" />
                    ) : (
                      <Typography variant="caption" color="text.secondary">Default</Typography>
                    )}
                  </TableCell>
                  <TableCell align="center">
                    <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
                      {isEditing ? (
                        <Tooltip title="Cancel edit">
                          <IconButton size="small" onClick={() => handleEditCancel(player.id)}>
                            <CloseIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      ) : (
                        <Tooltip title="Edit handicap manually">
                          <IconButton size="small" onClick={() => handleEditStart(player.id, player.index)}>
                            <EditIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Recalculate from scores">
                        <span>
                          <IconButton
                            size="small"
                            color="warning"
                            onClick={() => handleRecalcPlayer(player.id, player.name)}
                            disabled={!!recalculating[player.id]}
                          >
                            {recalculating[player.id] ? (
                              <CircularProgress size={16} />
                            ) : (
                              <CalculateIcon fontSize="small" />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

export default HandicapManagement;
