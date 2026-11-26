import React, { useState, useEffect, useMemo, useCallback } from 'react';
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
  Divider,
  ToggleButton,
  ToggleButtonGroup,
  Grid,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  Save as SaveIcon,
  Refresh as RefreshIcon,
  Search as SearchIcon,
  Edit as EditIcon,
  Close as CloseIcon,
  Calculate as CalculateIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
  CompareArrows as CompareIcon,
  Tune as TuneIcon,
  People as PeopleIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import AdminHero from '../../common/AdminHero';
import { RookieChip } from '../../../../components/RookieChip';
import { PlayerAvatar } from '../../../../components/PlayerAvatar';

interface PlayerHandicap {
  id: string;
  name: string;
  email: string;
  index: number;
  is_active: boolean;
  date_of_birth: string | null;
  tee_preference?: string | null;
  year_joined?: number | null;
  profile_photo_url?: string | null;
}

interface EditState {
  [playerId: string]: number;
}

interface SeasonHcpConfig {
  id: string;
  name: string;
  is_active: boolean;
  handicap_match_weight: number;
  handicap_tournament_weight: number;
  handicap_tournament_best_n: number | null;
  handicap_tournament_last_m: number | null;
  index_performance_constant: number;
  handicap_count_solo_rounds: boolean;
}

interface CourseOption {
  id: string;
  name: string;
}

interface TeeOption {
  id: string;
  name: string;
  gender: 'men' | 'women' | null;
  slope: number;
  rating: number;
  front_nine_slope: number | null;
  front_nine_rating: number | null;
  back_nine_slope: number | null;
  back_nine_rating: number | null;
  par_front: number | null;
  par_back: number | null;
  par_total: number | null;
}

type NineSelection = 'front' | 'back' | 'both' | 'full18';

const nineLabel = (nine: NineSelection): string =>
  nine === 'both' ? 'Front+Back'
    : nine === 'front' ? 'Front'
    : nine === 'back' ? 'Back'
    : '18 Holes';

interface HcpScenario {
  id: string;
  courseId: string;
  courseName: string;
  teeId: string;
  teeName: string;
  nine: NineSelection;
  teeData: TeeOption;
}


function calcCourseHcp(index: number, slope: number, rating: number, par: number): number {
  return Math.max(0, Math.round((index * slope / 113) + (rating - par)));
}

function scenarioHcps(
  scenario: HcpScenario,
  playerIndex: number
): { front?: number; back?: number; full18?: number } {
  const t = scenario.teeData;
  // A nine-hole slope is roughly the same magnitude as the 18-hole slope, not
  // half of it, so fall back to the 18-hole slope when the per-nine value is
  // missing. The rating genuinely does halve (front + back = 18-hole rating).
  const frontSlope = t.front_nine_slope ?? t.slope;
  const frontRating = t.front_nine_rating ?? (t.rating / 2);
  const frontPar = t.par_front ?? 36;
  const backSlope = t.back_nine_slope ?? t.slope;
  const backRating = t.back_nine_rating ?? (t.rating / 2);
  const backPar = t.par_back ?? 36;

  if (scenario.nine === 'full18') {
    // SAPS carries nine-hole indexes, so double before the 18-hole WHS
    // formula — same convention as the tournament course-handicap RPCs.
    const par18 = t.par_total ?? ((t.par_front ?? 36) + (t.par_back ?? 36));
    return { full18: calcCourseHcp(playerIndex * 2, t.slope, t.rating, par18) };
  }
  if (scenario.nine === 'front') return { front: calcCourseHcp(playerIndex, frontSlope, frontRating, frontPar) };
  if (scenario.nine === 'back')  return { back: calcCourseHcp(playerIndex, backSlope, backRating, backPar) };
  return {
    front: calcCourseHcp(playerIndex, frontSlope, frontRating, frontPar),
    back:  calcCourseHcp(playerIndex, backSlope, backRating, backPar),
  };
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
  const [teePrefs, setTeePrefs] = useState<Record<string, { preferred_tee_name: string | null; use_age_adjusted_tee: boolean }>>({});
  const [recalculating, setRecalculating] = useState<Record<string, boolean>>({});
  const [recalcAllLoading, setRecalcAllLoading] = useState(false);

  // Season Handicap Config state
  const [hcpConfig, setHcpConfig] = useState<SeasonHcpConfig | null>(null);
  const [hcpConfigEdits, setHcpConfigEdits] = useState<Partial<SeasonHcpConfig>>({});
  const [savingConfig, setSavingConfig] = useState(false);

  // Course HCP Preview state
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [previewCourseId, setPreviewCourseId] = useState<string>('');
  const [courseTees, setCourseTees] = useState<TeeOption[]>([]);
  const [previewTeeId, setPreviewTeeId] = useState<string>('');
  const [previewNine, setPreviewNine] = useState<NineSelection>('front');
  const [scenarios, setScenarios] = useState<HcpScenario[]>([]);
  const [loadingTees, setLoadingTees] = useState(false);

  const fetchPlayers = async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);

    try {
      const { data, error: fetchError } = await supabase
        .from('players')
        .select('id, name, email, index, is_active, date_of_birth, year_joined, profile_photo_url')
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
      const { data } = await (supabase as any)
        .from('seasons')
        .select('id, name, is_active, handicap_match_weight, handicap_tournament_weight, handicap_tournament_best_n, handicap_tournament_last_m, index_performance_constant, handicap_count_solo_rounds')
        .order('created_at', { ascending: false });
      setSeasons(data || []);
      const active = (data as any[])?.find((s: any) => s.is_active);
      const initial = active || (data as any[])?.[0];
      if (initial) {
        setSelectedSeason(initial.id);
        setHcpConfig(initial as SeasonHcpConfig);
        setHcpConfigEdits({});
      }
    } catch (err) {
      console.error('Error fetching seasons:', err);
    }
  };

  const fetchTeePreferences = async (seasonId: string) => {
    if (!supabase || !seasonId) return;
    try {
      const { data, error: rpcError } = await (supabase as any).rpc('get_season_tee_prefs_admin', { p_season_id: seasonId });

      if (rpcError) {
        // RPC not deployed yet — fall back to direct table read (only returns rows that exist)
        console.warn('get_season_tee_prefs_admin RPC failed, falling back to direct query:', rpcError.message);
        const { data: fallbackData, error: fallbackErr } = await supabase
          .from('player_season_tee_preferences')
          .select('player_id, preferred_tee_name, use_age_adjusted_tee')
          .eq('season_id', seasonId);
        if (fallbackErr) throw fallbackErr;
        const prefs: Record<string, { preferred_tee_name: string | null; use_age_adjusted_tee: boolean }> = {};
        (fallbackData || []).forEach((row: any) => {
          prefs[row.player_id] = {
            preferred_tee_name: row.preferred_tee_name,
            use_age_adjusted_tee: row.use_age_adjusted_tee ?? false,
          };
        });
        setTeePrefs(prefs);
        return;
      }

      const prefs: Record<string, { preferred_tee_name: string | null; use_age_adjusted_tee: boolean }> = {};
      (data || []).forEach((row: any) => {
        prefs[row.player_id] = {
          preferred_tee_name: row.preferred_tee_name,
          use_age_adjusted_tee: row.use_age_adjusted_tee ?? false,
        };
      });
      setTeePrefs(prefs);
    } catch (err: any) {
      console.error('Error fetching tee preferences:', err);
      setError(`Failed to load tee preferences: ${err.message}`);
    }
  };

  const fetchCourses = async () => {
    if (!supabase) return;
    try {
      const { data } = await supabase
        .from('courses')
        .select('id, name')
        .order('name', { ascending: true });
      setCourses(data || []);
    } catch (err) {
      console.error('Error fetching courses:', err);
    }
  };

  const fetchTeesForCourse = async (courseId: string) => {
    if (!supabase || !courseId) return;
    setLoadingTees(true);
    try {
      const { data, error } = await (supabase as any).rpc('get_tees_for_hcp_preview', {
        p_course_id: courseId,
      });
      if (error) {
        console.error('Error fetching tees via RPC:', error);
        setCourseTees([]);
      } else {
        const sorted = (data || []).sort((a: TeeOption, b: TeeOption) => a.name.localeCompare(b.name));
        setCourseTees(sorted);
      }
      setPreviewTeeId('');
    } catch (err) {
      console.error('Error fetching tees:', err);
      setCourseTees([]);
    } finally {
      setLoadingTees(false);
    }
  };

  const handleAddScenario = () => {
    const tee = courseTees.find(t => t.id === previewTeeId);
    const course = courses.find(c => c.id === previewCourseId);
    if (!tee || !course) return;
    const id = `${previewCourseId}-${previewTeeId}-${previewNine}-${Date.now()}`;
    setScenarios(prev => [...prev, {
      id,
      courseId: previewCourseId,
      courseName: course.name,
      teeId: previewTeeId,
      teeName: tee.name,
      nine: previewNine,
      teeData: tee,
    }]);
  };

  const handleRemoveScenario = (id: string) => {
    setScenarios(prev => prev.filter(s => s.id !== id));
  };

  useEffect(() => {
    fetchPlayers();
    fetchSeasons();
    fetchCourses();
  }, [supabase]);

  useEffect(() => {
    if (selectedSeason) {
      fetchTeePreferences(selectedSeason);
      const found = seasons.find((s: any) => s.id === selectedSeason);
      if (found) {
        setHcpConfig(found as SeasonHcpConfig);
        setHcpConfigEdits({});
      }
    }
  }, [selectedSeason, seasons]);

  useEffect(() => {
    if (previewCourseId && supabase) fetchTeesForCourse(previewCourseId);
    else { setCourseTees([]); setPreviewTeeId(''); }
  }, [previewCourseId, supabase]);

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
      case 'Blue':
      case 'Light Blue': return 'primary';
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
      const { data, error: rpcError } = await supabase.rpc('update_player_index_combined' as any, {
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
      // Step 1: recalculate player indexes from round history
      const { data, error: rpcError } = await supabase.rpc('update_all_player_indexes' as any);
      if (rpcError) throw rpcError;

      const results = data as Array<{ player_id: string; player_name: string; new_index: number | null; updated: boolean }> || [];
      const updatedCount = results.filter((r) => r.updated).length;
      const skippedCount = results.filter((r) => !r.updated).length;

      // Step 2: propagate updated indexes to match handicaps for the selected season
      let matchMsg = '';
      if (selectedSeason) {
        const { data: matchData, error: matchError } = await (supabase as any).rpc(
          'recalculate_season_match_handicaps',
          { p_season_id: selectedSeason }
        );
        if (matchError) throw matchError;
        const matchesProcessed = matchData?.matches_processed ?? 0;
        matchMsg = ` · ${matchesProcessed} match(es) updated`;
      }

      setSuccessMsg(
        `Recalculation complete: ${updatedCount} player(s) updated, ${skippedCount} skipped (insufficient rounds)${matchMsg}`
      );
      await fetchPlayers();
    } catch (err: any) {
      console.error('Error recalculating all handicaps:', err);
      setError(err.message || 'Failed to recalculate all handicaps');
    } finally {
      setRecalcAllLoading(false);
    }
  };

  const handleHcpConfigChange = useCallback((field: keyof SeasonHcpConfig, value: any) => {
    setHcpConfigEdits(prev => ({ ...prev, [field]: value }));
  }, []);

  const handleSaveHcpConfig = async () => {
    if (!supabase || !hcpConfig) return;
    const updates = { ...hcpConfigEdits };
    if (Object.keys(updates).length === 0) return;
    setSavingConfig(true);
    setError(null);
    setSuccessMsg(null);
    try {
      // Clean up the updates to remove undefined values
      const cleanUpdates: any = {};
      Object.entries(updates).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          cleanUpdates[key] = value;
        }
      });
      
      const { error: updateError } = await supabase
        .from('seasons')
        .update(cleanUpdates)
        .eq('id', hcpConfig.id);
      
      if (updateError) throw updateError;
      const merged = { ...hcpConfig, ...cleanUpdates };
      setHcpConfig(merged);
      setSeasons(prev => prev.map((s: any) => s.id === hcpConfig.id ? { ...s, ...cleanUpdates } : s));
      setHcpConfigEdits({});
      setSuccessMsg('Season handicap config saved.');
    } catch (err: any) {
      console.error('Error saving handicap config:', err);
      setError(err.message || 'Failed to save handicap config');
    } finally {
      setSavingConfig(false);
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
      <AdminHero
        title="Handicap Management"
        subtitle="View and manage player handicap indexes"
        theme="green"
      />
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
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={fetchPlayers} size="small">
            Refresh
          </Button>
        </Box>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {successMsg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccessMsg(null)}>{successMsg}</Alert>}

      <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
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

      <Box sx={{ mb: 2, display: 'flex', gap: 1 }}>
        <Chip
          label={`All (${players.length})`}
          icon={<PeopleIcon />}
          onClick={() => setFilterActive('all')}
          color={filterActive === 'all' ? 'primary' : 'default'}
          variant={filterActive === 'all' ? 'filled' : 'outlined'}
          size="small"
        />
        <Chip
          label={`Active (${players.filter(p => p.is_active).length})`}
          icon={<CheckCircleIcon />}
          onClick={() => setFilterActive('active')}
          color={filterActive === 'active' ? 'success' : 'default'}
          variant={filterActive === 'active' ? 'filled' : 'outlined'}
          size="small"
        />
        <Chip
          label={`Inactive (${players.filter(p => !p.is_active).length})`}
          icon={<CancelIcon />}
          onClick={() => setFilterActive('inactive')}
          color={filterActive === 'inactive' ? 'default' : 'default'}
          variant={filterActive === 'inactive' ? 'filled' : 'outlined'}
          size="small"
        />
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
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                      <PlayerAvatar name={player.name} photoUrl={player.profile_photo_url} />
                      <Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                          <Typography variant="body2" fontWeight={500}>{player.name}</Typography>
                          {player.year_joined === new Date().getFullYear() && <RookieChip />}
                        </Box>
                        <Typography variant="caption" color="text.secondary">{player.email}</Typography>
                      </Box>
                    </Box>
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
                    {teePref?.use_age_adjusted_tee ? (
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Chip label="Age Adjusted" color="info" size="small" />
                        {teePref.preferred_tee_name && (
                          <Chip label={teePref.preferred_tee_name} color={getTeeColor(teePref.preferred_tee_name) as any} size="small" />
                        )}
                      </Box>
                    ) : teePref?.preferred_tee_name ? (
                      <Chip label={teePref.preferred_tee_name} color={getTeeColor(teePref.preferred_tee_name) as any} size="small" />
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

      {/* ── Season Handicap Config ── */}
      <Box sx={{ mt: 4 }}>
        <Divider sx={{ mb: 3 }} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <TuneIcon color="primary" />
          <Typography variant="h6">Season Handicap Config</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
            Combined index blending weights per season
          </Typography>
        </Box>
        {hcpConfig ? (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <Typography variant="subtitle2">Season:</Typography>
              <FormControl size="small" sx={{ minWidth: 200 }}>
                <Select
                  value={hcpConfig.id}
                  onChange={(e) => setSelectedSeason(e.target.value)}
                >
                  {seasons.map((s: any) => (
                    <MenuItem key={s.id} value={s.id}>
                      {s.name}{s.is_active ? ' (Active)' : ''}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {hcpConfig.is_active && (
                <Chip label="Active Season" color="success" size="small" variant="outlined" />
              )}
            </Box>
            <Grid container spacing={2} alignItems="flex-start">
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  label="Match Play Weight"
                  type="number"
                  helperText="0–1 decimal (e.g. 0.66 = 66%)"
                  value={hcpConfigEdits.handicap_match_weight ?? hcpConfig.handicap_match_weight}
                  onChange={(e) => handleHcpConfigChange('handicap_match_weight', parseFloat(e.target.value))}
                  inputProps={{ step: 0.01, min: 0, max: 1 }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  label="Tournament Weight"
                  type="number"
                  helperText="0–1 decimal (e.g. 0.34 = 34%). Weights should sum to 1."
                  value={hcpConfigEdits.handicap_tournament_weight ?? hcpConfig.handicap_tournament_weight}
                  onChange={(e) => handleHcpConfigChange('handicap_tournament_weight', parseFloat(e.target.value))}
                  inputProps={{ step: 0.01, min: 0, max: 1 }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  label="Best N Tournament Rounds"
                  type="number"
                  helperText="Use best N differentials from tournament pool. Leave empty for all."
                  value={
                    hcpConfigEdits.handicap_tournament_best_n !== undefined
                      ? (hcpConfigEdits.handicap_tournament_best_n ?? '')
                      : (hcpConfig.handicap_tournament_best_n ?? '')
                  }
                  onChange={(e) =>
                    handleHcpConfigChange(
                      'handicap_tournament_best_n',
                      e.target.value === '' ? null : parseInt(e.target.value, 10)
                    )
                  }
                  inputProps={{ step: 1, min: 1 }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  label="Look-back M Rounds"
                  type="number"
                  helperText="Only consider last M tournament rounds. Leave empty for all."
                  value={
                    hcpConfigEdits.handicap_tournament_last_m !== undefined
                      ? (hcpConfigEdits.handicap_tournament_last_m ?? '')
                      : (hcpConfig.handicap_tournament_last_m ?? '')
                  }
                  onChange={(e) =>
                    handleHcpConfigChange(
                      'handicap_tournament_last_m',
                      e.target.value === '' ? null : parseInt(e.target.value, 10)
                    )
                  }
                  inputProps={{ step: 1, min: 1 }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={3}>
                <TextField
                  fullWidth
                  size="small"
                  label="Index Performance Constant (C)"
                  type="number"
                  helperText="C in the performance ratio (start+C)/(current+C). Higher C dampens the swing. Historically ~11.228571."
                  value={
                    hcpConfigEdits.index_performance_constant !== undefined
                      ? hcpConfigEdits.index_performance_constant
                      : (hcpConfig.index_performance_constant ?? 11.228571)
                  }
                  onChange={(e) =>
                    handleHcpConfigChange(
                      'index_performance_constant',
                      e.target.value === '' ? 0 : parseFloat(e.target.value)
                    )
                  }
                  inputProps={{ step: 0.000001, min: 0 }}
                />
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={hcpConfigEdits.handicap_count_solo_rounds ?? hcpConfig.handicap_count_solo_rounds ?? false}
                      onChange={(e) => handleHcpConfigChange('handicap_count_solo_rounds', e.target.checked)}
                    />
                  }
                  label="Solo rounds count toward index"
                />
                <Typography variant="caption" color="text.secondary" display="block">
                  When on, a player's round counts toward their match index even if their opponent was absent.
                  When off, both players must have played.
                </Typography>
              </Grid>
            </Grid>
            <Box sx={{ mt: 2, display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
              <Button
                variant="contained"
                size="small"
                startIcon={savingConfig ? <CircularProgress size={14} /> : <SaveIcon />}
                onClick={handleSaveHcpConfig}
                disabled={savingConfig || Object.keys(hcpConfigEdits).length === 0}
              >
                {savingConfig ? 'Saving…' : 'Save Config'}
              </Button>
              {Object.keys(hcpConfigEdits).length > 0 && (
                <Button size="small" onClick={() => setHcpConfigEdits({})} disabled={savingConfig}>
                  Discard
                </Button>
              )}
              <Typography variant="caption" color="text.secondary">
                Blend: match ×{' '}
                {Math.round((hcpConfigEdits.handicap_match_weight ?? hcpConfig.handicap_match_weight) * 100)}%
                {' '}+ tournament ×{' '}
                {Math.round((hcpConfigEdits.handicap_tournament_weight ?? hcpConfig.handicap_tournament_weight) * 100)}%
              </Typography>
            </Box>
          </Paper>
        ) : (
          <Alert severity="info">No season selected.</Alert>
        )}
      </Box>

      {/* ── Course HCP Preview ── */}
      <Box sx={{ mt: 4 }}>
        <Divider sx={{ mb: 3 }} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <CompareIcon color="primary" />
          <Typography variant="h6">Course HCP Preview</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
            Select course + tee + nine, add multiple scenarios to compare side-by-side
          </Typography>
        </Box>

        {/* Scenario builder */}
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <FormControl size="small" sx={{ minWidth: 200 }}>
              <InputLabel>Course</InputLabel>
              <Select
                value={previewCourseId}
                label="Course"
                onChange={(e) => setPreviewCourseId(e.target.value)}
              >
                {courses.map(c => (
                  <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 160 }} disabled={!previewCourseId || loadingTees}>
              <InputLabel>{loadingTees ? 'Loading…' : 'Tee'}</InputLabel>
              <Select
                value={previewTeeId}
                label={loadingTees ? 'Loading…' : 'Tee'}
                onChange={(e) => setPreviewTeeId(e.target.value)}
              >
                {courseTees.map(t => (
                  <MenuItem key={t.id} value={t.id}>
                    {t.name}
                    {t.gender && (
                      <Typography variant="caption" color={t.gender === 'men' ? 'primary' : 'secondary'} sx={{ ml: 0.75 }}>
                        {t.gender === 'men' ? 'M' : 'W'}
                      </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                      ({t.slope}/{t.rating})
                    </Typography>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <ToggleButtonGroup
              size="small"
              exclusive
              value={previewNine}
              onChange={(_, v) => { if (v) setPreviewNine(v); }}
            >
              <ToggleButton value="front">Front</ToggleButton>
              <ToggleButton value="back">Back</ToggleButton>
              <ToggleButton value="both">Both</ToggleButton>
              <ToggleButton value="full18">18 Holes</ToggleButton>
            </ToggleButtonGroup>

            <Button
              variant="contained"
              size="small"
              startIcon={<AddIcon />}
              onClick={handleAddScenario}
              disabled={!previewTeeId}
            >
              Add Scenario
            </Button>
          </Box>
        </Paper>

        {scenarios.length === 0 ? (
          <Alert severity="info" sx={{ mb: 2 }}>
            Add at least one scenario above to preview course handicaps for all players.
          </Alert>
        ) : (
          <>
            {/* Active scenario chips */}
            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
              {scenarios.map(s => (
                <Chip
                  key={s.id}
                  label={`${s.courseName} · ${s.teeName} · ${nineLabel(s.nine)}`}
                  onDelete={() => handleRemoveScenario(s.id)}
                  deleteIcon={<DeleteIcon />}
                  color="primary"
                  variant="outlined"
                  size="small"
                />
              ))}
            </Box>

            {/* Comparison table */}
            <TableContainer component={Paper} variant="outlined">
              <Table size="small">
                <TableHead>
                  <TableRow sx={{ backgroundColor: 'rgba(0,0,0,0.04)' }}>
                    <TableCell><strong>Player</strong></TableCell>
                    <TableCell align="center"><strong>Index</strong></TableCell>
                    {scenarios.map(s => (
                      s.nine === 'both' ? [
                        <TableCell key={`${s.id}-f`} align="center">
                          <Box>
                            <Typography variant="caption" display="block" fontWeight={600}>{s.courseName}</Typography>
                            <Typography variant="caption" display="block">{s.teeName} · Front</Typography>
                            <Typography variant="caption" color="text.secondary">
                              slope {s.teeData.front_nine_slope ?? '—'} / {s.teeData.front_nine_rating ?? '—'}
                            </Typography>
                          </Box>
                        </TableCell>,
                        <TableCell key={`${s.id}-b`} align="center">
                          <Box>
                            <Typography variant="caption" display="block" fontWeight={600}>{s.courseName}</Typography>
                            <Typography variant="caption" display="block">{s.teeName} · Back</Typography>
                            <Typography variant="caption" color="text.secondary">
                              slope {s.teeData.back_nine_slope ?? '—'} / {s.teeData.back_nine_rating ?? '—'}
                            </Typography>
                          </Box>
                        </TableCell>,
                      ] : (
                        <TableCell key={s.id} align="center">
                          <Box>
                            <Typography variant="caption" display="block" fontWeight={600}>{s.courseName}</Typography>
                            <Typography variant="caption" display="block">{s.teeName} · {nineLabel(s.nine)}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {s.nine === 'full18'
                                ? `slope ${s.teeData.slope} / ${s.teeData.rating} · par ${s.teeData.par_total ?? '—'}`
                                : s.nine === 'front'
                                  ? `slope ${s.teeData.front_nine_slope ?? '—'} / ${s.teeData.front_nine_rating ?? '—'}`
                                  : `slope ${s.teeData.back_nine_slope ?? '—'} / ${s.teeData.back_nine_rating ?? '—'}`}
                            </Typography>
                          </Box>
                        </TableCell>
                      )
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredPlayers.map(player => {
                    const idx = player.id in edits ? edits[player.id] : player.index;
                    return (
                      <TableRow key={player.id} hover>
                        <TableCell>
                          <Typography variant="body2" fontWeight={500}>{player.name}</Typography>
                        </TableCell>
                        <TableCell align="center">
                          <Chip label={idx} size="small" variant="outlined" />
                        </TableCell>
                        {scenarios.map(s => {
                          const hcps = scenarioHcps(s, idx);
                          return s.nine === 'both' ? [
                            <TableCell key={`${s.id}-f`} align="center">
                              <Typography variant="body2" fontWeight={600} color="primary">
                                {hcps.front ?? '—'}
                              </Typography>
                            </TableCell>,
                            <TableCell key={`${s.id}-b`} align="center">
                              <Typography variant="body2" fontWeight={600} color="secondary">
                                {hcps.back ?? '—'}
                              </Typography>
                            </TableCell>,
                          ] : (
                            <TableCell key={s.id} align="center">
                              <Typography variant="body2" fontWeight={600} color="primary">
                                {s.nine === 'full18'
                                  ? (hcps.full18 ?? '—')
                                  : s.nine === 'front'
                                    ? (hcps.front ?? '—')
                                    : (hcps.back ?? '—')}
                              </Typography>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </Box>
    </Box>
  );
};

export default HandicapManagement;
