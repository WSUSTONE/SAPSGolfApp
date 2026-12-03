import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { PlayerLink } from '../PlayerLink';

// 2027 "9 and 9": the week's division board. Each division (team position)
// ranked by net to par through the holes played, so players can see where
// they stand as rounds finish. Refreshes every minute.

interface BoardRow {
  division: number;
  player_id: string;
  player_name: string;
  team_name: string | null;
  status: 'not_started' | 'playing' | 'finished' | 'solo' | 'forfeit';
  thru: number;
  gross: number | null;
  handicap: number;
  net: number | null;
  par_thru: number | null;
  net_to_par: number | null;
  division_place: number | null;
  division_points: number | null;
  weekly_score: number | null;
  finalized: boolean;
}

const REFRESH_MS = 60_000;

const toPar = (v: number | null) => {
  if (v == null) return '–';
  const n = Number(v);
  return n === 0 ? 'E' : n > 0 ? `+${n}` : String(n);
};

const fmt = (v: number | null) => {
  if (v == null) return '–';
  const n = Number(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
};

// Players with scores by net to par (more holes first on a tie), then those
// not started, then forfeits. Live position: equal net to par shares a place.
function rankDivision(rows: BoardRow[]) {
  const group = (r: BoardRow) => (r.status === 'forfeit' ? 2 : r.thru > 0 ? 0 : 1);
  const sorted = [...rows].sort((a, b) =>
    group(a) - group(b)
    || Number(a.net_to_par ?? 0) - Number(b.net_to_par ?? 0)
    || b.thru - a.thru
    || a.player_name.localeCompare(b.player_name));
  let pos = 0;
  return sorted.map((r, i) => {
    if (group(r) !== 0) return { ...r, pos: null as number | null };
    if (i === 0 || Number(r.net_to_par) !== Number(sorted[i - 1].net_to_par)) pos = i + 1;
    return { ...r, pos };
  });
}

interface Props {
  seasonId: string;
}

const DivisionBoard: React.FC<Props> = ({ seasonId }) => {
  const supabase = useSupabase();
  const [weeks, setWeeks] = useState<{ week_number: number; date: string }[]>([]);
  const [week, setWeek] = useState<number | ''>('');
  const [rows, setRows] = useState<BoardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);

  // Weeks with matches; default to the latest week on or before today.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await (supabase as any)
        .from('matches')
        .select('week_number, date')
        .eq('season_id', seasonId)
        .eq('is_playoff', false);
      if (cancelled) return;
      const byWeek = new Map<number, string>();
      ((data ?? []) as { week_number: number | null; date: string }[]).forEach((m) => {
        if (m.week_number != null && (!byWeek.has(m.week_number) || m.date < byWeek.get(m.week_number)!)) {
          byWeek.set(m.week_number, m.date);
        }
      });
      const list = Array.from(byWeek, ([week_number, date]) => ({ week_number, date })).sort((a, b) => a.week_number - b.week_number);
      setWeeks(list);
      const today = new Date().toISOString().slice(0, 10);
      const current = [...list].reverse().find((w) => w.date <= today) ?? list[0];
      setWeek(current ? current.week_number : '');
      if (!current) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [seasonId, supabase]);

  const load = useCallback(async (showSpinner: boolean) => {
    if (week === '') return;
    if (showSpinner) setLoading(true);
    const { data, error: rpcError } = await (supabase as any).rpc('get_nine_and_nine_division_board', {
      p_season_id: seasonId,
      p_week_number: week,
    });
    if (rpcError) setError(rpcError.message);
    else {
      setError(null);
      setRows((data ?? []) as BoardRow[]);
      setUpdatedAt(new Date());
    }
    setLoading(false);
  }, [seasonId, week, supabase]);

  useEffect(() => {
    load(true);
    const t = setInterval(() => load(false), REFRESH_MS);
    return () => clearInterval(t);
  }, [load]);

  const divisions = useMemo(() => {
    const map = new Map<number, BoardRow[]>();
    rows.forEach((r) => map.set(r.division, [...(map.get(r.division) ?? []), r]));
    return Array.from(map, ([division, list]) => ({ division, list: rankDivision(list) })).sort((a, b) => a.division - b.division);
  }, [rows]);

  const finalized = rows.length > 0 && rows.every((r) => r.finalized);

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <FormControl size="small" sx={{ minWidth: 160 }} disabled={weeks.length === 0}>
          <InputLabel>Week</InputLabel>
          <Select label="Week" value={week} onChange={(e) => setWeek(Number(e.target.value))}>
            {weeks.map((w) => (
              <MenuItem key={w.week_number} value={w.week_number}>Week {w.week_number}</MenuItem>
            ))}
          </Select>
        </FormControl>
        {finalized
          ? <Chip size="small" color="success" label="Final" />
          : rows.length > 0 && <Chip size="small" color="info" label="Live" />}
        {updatedAt && (
          <Typography variant="caption" color="text.secondary">
            Updated {updatedAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            {finalized ? '' : ' · refreshes every minute'}
          </Typography>
        )}
      </Stack>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Net uses each player&apos;s own handicap. While rounds are in progress, players are ranked by net to par
        through the holes they&apos;ve played.{finalized ? ' Points are final for this week.' : ''}
      </Typography>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
      ) : error ? (
        <Alert severity="error">{error}</Alert>
      ) : divisions.length === 0 ? (
        <Alert severity="info">No matches for this week yet.</Alert>
      ) : (
        <Stack spacing={2}>
          {divisions.map(({ division, list }) => (
            <Paper key={division} variant="outlined">
              <Typography variant="subtitle1" sx={{ px: 2, pt: 1.5, fontWeight: 600 }}>Division {division}</Typography>
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Pos</TableCell>
                      <TableCell>Player</TableCell>
                      <TableCell align="right">Thru</TableCell>
                      <TableCell align="right">Gross</TableCell>
                      <TableCell align="right">Net</TableCell>
                      <TableCell align="right">To par</TableCell>
                      {finalized && <TableCell align="right">Pts</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {list.map((r) => (
                      <TableRow key={r.player_id}>
                        <TableCell>{finalized ? (r.division_place ?? '–') : (r.pos ?? '–')}</TableCell>
                        <TableCell>
                          <PlayerLink playerId={r.player_id} playerName={r.player_name} />
                          {(r.status === 'solo' || r.status === 'forfeit') && (
                            <Typography component="span" variant="caption" color="text.secondary"> ({r.status})</Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {r.status === 'forfeit' ? '–' : r.thru === 9 ? 'F' : r.thru || '–'}
                        </TableCell>
                        <TableCell align="right">{fmt(r.gross)}</TableCell>
                        <TableCell align="right">{fmt(r.net)}</TableCell>
                        <TableCell align="right"><strong>{toPar(r.net_to_par)}</strong></TableCell>
                        {finalized && <TableCell align="right">{fmt(r.division_points)}</TableCell>}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          ))}
        </Stack>
      )}
    </Box>
  );
};

export default DivisionBoard;
