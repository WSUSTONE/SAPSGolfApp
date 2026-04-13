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
  CircularProgress,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  ToggleButton,
  ToggleButtonGroup,
  Chip,
  Stack,
} from '@mui/material';
import {
  EventBusy as AbsentIcon,
  Person as PersonIcon,
  CalendarMonth as WeekIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import AdminHero from '../../common/AdminHero';

interface AbsenceRow {
  week_number: number;
  match_date: string | null;
  absent_player: string;
  absent_player_id: string;
  opponent: string;
  course: string;
  nine_played: string | null;
  tee_time: string | null;
}

interface PlayerSummary {
  player: string;
  player_id: string;
  total_absences: number;
  weeks: number[];
}

const formatTeeTime = (t: string | null) => {
  if (!t) return '—';
  const [h, m] = t.split(':');
  const hour = parseInt(h, 10);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
};

const AbsenceReport: React.FC = () => {
  const supabase = useSupabase();
  const [seasons, setSeasons] = useState<any[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedWeek, setSelectedWeek] = useState<string>('all');
  const [absences, setAbsences] = useState<AbsenceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<'week' | 'player'>('week');

  // Load seasons
  useEffect(() => {
    if (!supabase) return;
    (supabase as any)
      .from('seasons')
      .select('id, name, is_active')
      .order('created_at', { ascending: false })
      .then(({ data }: any) => {
        setSeasons(data || []);
        const active = (data || []).find((s: any) => s.is_active);
        if (active) setSelectedSeason(active.id);
      });
  }, [supabase]);

  // Load absences whenever season changes
  useEffect(() => {
    if (!supabase || !selectedSeason) return;
    setLoading(true);
    setError(null);

    (supabase as any)
      .from('player_matches')
      .select(`
        player_absent,
        opponent_absent,
        nine_played,
        tee_time,
        player:players!player_id(id, name),
        opponent:players!opponent_id(id, name),
        match:matches!match_id(week_number, date, season_id, course:courses!course_id(name))
      `)
      .eq('match.season_id', selectedSeason)
      .or('player_absent.eq.true,opponent_absent.eq.true')
      .then(({ data, error: fetchError }: any) => {
        if (fetchError) {
          setError(fetchError.message);
          setAbsences([]);
        } else {
          // Flatten: each row may represent player absent, opponent absent, or both
          const rows: AbsenceRow[] = [];
          (data || []).forEach((pm: any) => {
            if (!pm.match) return;
            if (pm.player_absent) {
              rows.push({
                week_number: pm.match.week_number,
                match_date: pm.match.date,
                absent_player: pm.player?.name ?? 'Unknown',
                absent_player_id: pm.player?.id ?? '',
                opponent: pm.opponent?.name ?? 'TBD',
                course: pm.match.course?.name ?? '—',
                nine_played: pm.nine_played,
                tee_time: pm.tee_time,
              });
            }
            if (pm.opponent_absent) {
              rows.push({
                week_number: pm.match.week_number,
                match_date: pm.match.date,
                absent_player: pm.opponent?.name ?? 'Unknown',
                absent_player_id: pm.opponent?.id ?? '',
                opponent: pm.player?.name ?? 'Unknown',
                course: pm.match.course?.name ?? '—',
                nine_played: pm.nine_played,
                tee_time: pm.tee_time,
              });
            }
          });
          rows.sort((a, b) => a.week_number - b.week_number || (a.tee_time ?? '').localeCompare(b.tee_time ?? ''));
          setAbsences(rows);
        }
        setLoading(false);
      });
  }, [supabase, selectedSeason]);

  const weeks = useMemo(() => {
    const seen = new Set<number>();
    absences.forEach(r => seen.add(r.week_number));
    return Array.from(seen).sort((a, b) => a - b);
  }, [absences]);

  const filteredAbsences = useMemo(() =>
    selectedWeek === 'all' ? absences : absences.filter(r => String(r.week_number) === selectedWeek),
    [absences, selectedWeek]
  );

  const playerSummary: PlayerSummary[] = useMemo(() => {
    const map: Record<string, PlayerSummary> = {};
    absences.forEach(r => {
      if (!map[r.absent_player_id]) {
        map[r.absent_player_id] = { player: r.absent_player, player_id: r.absent_player_id, total_absences: 0, weeks: [] };
      }
      map[r.absent_player_id].total_absences++;
      if (!map[r.absent_player_id].weeks.includes(r.week_number)) {
        map[r.absent_player_id].weeks.push(r.week_number);
      }
    });
    return Object.values(map).sort((a, b) => b.total_absences - a.total_absences || a.player.localeCompare(b.player));
  }, [absences]);

  return (
    <Box>
      <AdminHero title="Absence Report" subtitle="Players who could not make it" />

      {/* Controls */}
      <Paper sx={{ p: 2, mb: 2 }}>
        <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap alignItems="center">
          <FormControl size="small" sx={{ minWidth: 160 }}>
            <InputLabel>Season</InputLabel>
            <Select value={selectedSeason} label="Season" onChange={e => { setSelectedSeason(e.target.value); setSelectedWeek('all'); }}>
              {seasons.map(s => (
                <MenuItem key={s.id} value={s.id}>
                  {s.name}{s.is_active ? ' (Active)' : ''}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <FormControl size="small" sx={{ minWidth: 120 }} disabled={weeks.length === 0}>
            <InputLabel>Week</InputLabel>
            <Select value={selectedWeek} label="Week" onChange={e => setSelectedWeek(e.target.value)}>
              <MenuItem value="all">All Weeks</MenuItem>
              {weeks.map(w => (
                <MenuItem key={w} value={String(w)}>Week {w}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <ToggleButtonGroup
            value={view}
            exclusive
            size="small"
            onChange={(_, v) => { if (v) setView(v); }}
          >
            <ToggleButton value="week"><WeekIcon fontSize="small" sx={{ mr: 0.5 }} />By Week</ToggleButton>
            <ToggleButton value="player"><PersonIcon fontSize="small" sx={{ mr: 0.5 }} />By Player</ToggleButton>
          </ToggleButtonGroup>

          {absences.length > 0 && (
            <Chip
              icon={<AbsentIcon />}
              label={`${filteredAbsences.length} absence${filteredAbsences.length !== 1 ? 's' : ''}`}
              color="warning"
              variant="outlined"
              size="small"
            />
          )}
        </Stack>
      </Paper>

      {loading && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 2 }}>
          <CircularProgress size={22} />
          <Typography variant="body2" color="text.secondary">Loading absences…</Typography>
        </Box>
      )}

      {!loading && error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {!loading && !error && absences.length === 0 && (
        <Typography color="text.secondary">No absences recorded for this season.</Typography>
      )}

      {/* By Week view */}
      {!loading && !error && absences.length > 0 && view === 'week' && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.100' }}>
                <TableCell><strong>Week</strong></TableCell>
                <TableCell><strong>Date</strong></TableCell>
                <TableCell><strong>Absent Player</strong></TableCell>
                <TableCell><strong>Opponent</strong></TableCell>
                <TableCell><strong>Course</strong></TableCell>
                <TableCell><strong>Nine</strong></TableCell>
                <TableCell><strong>Tee Time</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredAbsences.map((row, idx) => (
                <TableRow key={idx} hover>
                  <TableCell>{row.week_number}</TableCell>
                  <TableCell>{row.match_date ?? '—'}</TableCell>
                  <TableCell>
                    <Chip label={row.absent_player} size="small" color="warning" variant="outlined" icon={<AbsentIcon />} />
                  </TableCell>
                  <TableCell>{row.opponent}</TableCell>
                  <TableCell>{row.course}</TableCell>
                  <TableCell>{row.nine_played === 'front' ? 'Front 9' : row.nine_played === 'back' ? 'Back 9' : '—'}</TableCell>
                  <TableCell>{formatTeeTime(row.tee_time)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* By Player view */}
      {!loading && !error && absences.length > 0 && view === 'player' && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.100' }}>
                <TableCell><strong>Player</strong></TableCell>
                <TableCell align="center"><strong>Total Absences</strong></TableCell>
                <TableCell><strong>Weeks Missed</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {playerSummary.map((row) => (
                <TableRow key={row.player_id} hover>
                  <TableCell>{row.player}</TableCell>
                  <TableCell align="center">
                    <Chip
                      label={row.total_absences}
                      size="small"
                      color={row.total_absences >= 3 ? 'error' : row.total_absences >= 2 ? 'warning' : 'default'}
                    />
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      {row.weeks.sort((a, b) => a - b).map(w => (
                        <Chip key={w} label={`Wk ${w}`} size="small" variant="outlined" />
                      ))}
                    </Stack>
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

export default AbsenceReport;
