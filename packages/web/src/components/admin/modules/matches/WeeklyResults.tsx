import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Sync as SyncIcon, DoneAll as DoneAllIcon } from '@mui/icons-material';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import AdminHero from '../../common/AdminHero';

// 2027 "9 and 9" weekly results: build each week's player entries from the
// match rows (division = locked position), check them, then finalize to award
// division points and weekly scores. Re-syncing clears a finalized week.

interface Entry {
  id: string;
  player_id: string;
  opponent_id: string | null;
  status: 'played' | 'solo' | 'forfeit';
  gross_score: number | null;
  net_score: number | null;
  match_points: number | null;
  division_place: number | null;
  division_points: number | null;
  weekly_score: number | null;
  finalized_at: string | null;
  season_divisions: { division_number: number } | null;
}

interface TeamTotal {
  team_id: string;
  team_total: number | null;
  entries: number;
}

const STATUS_LABEL: Record<Entry['status'], string> = {
  played: 'Played',
  solo: 'Solo',
  forfeit: 'Forfeit',
};

const fmt = (n: number | null | undefined) => (n == null ? '–' : Number(n).toString());

const WeeklyResults: React.FC = () => {
  const { seasons, players, showNotification, showConfirmDialog } = useAdmin();
  const supabase = useSupabase();

  const nineSeasons = useMemo(
    () => seasons.filter((s) => s.scoring_version === 'nine_and_nine'),
    [seasons]
  );
  const [seasonId, setSeasonId] = useState<string>('');
  const [weeks, setWeeks] = useState<number[]>([]);
  const [week, setWeek] = useState<number | ''>('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [teamTotals, setTeamTotals] = useState<TeamTotal[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const playerName = useMemo(() => {
    const map: Record<string, string> = {};
    players.forEach((p) => { map[p.id] = p.name; });
    return (id: string | null) => (id ? map[id] ?? 'Unknown player' : '');
  }, [players]);

  useEffect(() => {
    if (!seasonId && nineSeasons.length > 0) {
      setSeasonId((nineSeasons.find((s) => s.is_active) ?? nineSeasons[0]).id);
    }
  }, [nineSeasons, seasonId]);

  // Weeks that have league matches, plus team names for the season.
  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    (async () => {
      const [{ data: matchRows }, { data: teams }] = await Promise.all([
        supabase.from('matches').select('week_number').eq('season_id', seasonId).eq('is_playoff', false),
        supabase.from('teams').select('id, name').eq('season_id', seasonId),
      ]);
      if (cancelled) return;
      const weekNumbers = ((matchRows ?? []) as { week_number: number | null }[])
        .map((m) => m.week_number)
        .filter((w): w is number => w != null);
      const list: number[] = Array.from(new Set(weekNumbers)).sort((a, b) => a - b);
      setWeeks(list);
      setWeek((current): number | '' => (current !== '' && list.includes(current) ? current : list[0] ?? ''));
      const names: Record<string, string> = {};
      ((teams ?? []) as { id: string; name: string }[]).forEach((t) => { names[t.id] = t.name; });
      setTeamNames(names);
    })();
    return () => { cancelled = true; };
  }, [seasonId, supabase]);

  const load = useCallback(async () => {
    if (!seasonId || week === '') return;
    setLoading(true);
    setError(null);
    const [entryRes, totalRes] = await Promise.all([
      supabase
        .from('player_round_entries')
        .select('id, player_id, opponent_id, status, gross_score, net_score, match_points, division_place, division_points, weekly_score, finalized_at, season_divisions(division_number)')
        .eq('season_id', seasonId)
        .eq('week_number', week),
      supabase
        .from('nine_and_nine_team_week_totals')
        .select('team_id, team_total, entries')
        .eq('season_id', seasonId)
        .eq('week_number', week),
    ]);
    setLoading(false);
    if (entryRes.error) {
      setError(entryRes.error.message);
      return;
    }
    setEntries((entryRes.data ?? []) as unknown as Entry[]);
    setTeamTotals((totalRes.data ?? []) as TeamTotal[]);
  }, [seasonId, week, supabase]);

  useEffect(() => { load(); }, [load]);

  const finalized = entries.length > 0 && entries.every((e) => e.finalized_at);

  // Same checks finalize runs, shown before the admin presses the button.
  // Solo and forfeit match points are set by finalize, so only played rows need them.
  const blockers = useMemo(
    () => entries
      .map((e) => {
        const issues = [
          !e.season_divisions && 'no division',
          e.status !== 'forfeit' && e.net_score == null && 'no net score',
          e.status === 'played' && e.match_points == null && 'no match points',
        ].filter(Boolean);
        return issues.length ? `${playerName(e.player_id)} (${issues.join(', ')})` : null;
      })
      .filter((x): x is string => !!x),
    [entries, playerName]
  );

  const byDivision = useMemo(() => {
    const groups = new Map<number, Entry[]>();
    entries.forEach((e) => {
      const d = e.season_divisions?.division_number ?? 0;
      groups.set(d, [...(groups.get(d) ?? []), e]);
    });
    return Array.from(groups.entries())
      .sort(([a], [b]) => (a || 99) - (b || 99))
      .map(([division, rows]) => ({
        division,
        rows: rows.sort((a, b) =>
          (a.division_place ?? 99) - (b.division_place ?? 99) ||
          (a.net_score ?? 999) - (b.net_score ?? 999)),
      }));
  }, [entries]);

  const runSync = async () => {
    if (!seasonId || week === '') return;
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc('sync_nine_and_nine_week', {
      p_season_id: seasonId,
      p_week_number: week,
    });
    setBusy(false);
    if (rpcError) {
      showNotification(`Sync failed: ${rpcError.message}`, 'error');
      return;
    }
    showNotification(`Synced ${data ?? 0} player entries for week ${week}`, 'success');
    load();
  };

  const handleSync = async () => {
    if (finalized) {
      const confirmed = await showConfirmDialog(
        'Re-sync finalized week?',
        `Week ${week} is finalized. Syncing again clears its division points and weekly scores; finalize it again afterward.`,
        'Re-sync'
      );
      if (!confirmed) return;
    }
    runSync();
  };

  const handleFinalize = async () => {
    if (!seasonId || week === '') return;
    setBusy(true);
    const { error: rpcError } = await supabase.rpc('finalize_nine_and_nine_week', {
      p_season_id: seasonId,
      p_week_number: week,
    });
    setBusy(false);
    if (rpcError) {
      showNotification(`Finalize failed: ${rpcError.message}`, 'error');
      return;
    }
    showNotification(`Week ${week} finalized`, 'success');
    load();
  };

  if (nineSeasons.length === 0) {
    return (
      <Box>
        <AdminHero title="Weekly Results" subtitle="2027 9 and 9 scoring" />
        <Alert severity="info">
          No season uses 9 and 9 scoring yet. Turn on "9 and 9 scoring" when editing a season under Seasons.
        </Alert>
      </Box>
    );
  }

  return (
    <Box>
      <AdminHero
        title="Weekly Results"
        subtitle="Sync a week from its matches, check it, then finalize to award division points"
      />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2 }} alignItems={{ sm: 'center' }}>
        <TextField select size="small" label="Season" value={seasonId} onChange={(e) => setSeasonId(e.target.value)} sx={{ minWidth: 220 }}>
          {nineSeasons.map((s) => (
            <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Week"
          value={week}
          onChange={(e) => setWeek(Number(e.target.value))}
          sx={{ minWidth: 120 }}
          disabled={weeks.length === 0}
        >
          {weeks.map((w) => (
            <MenuItem key={w} value={w}>Week {w}</MenuItem>
          ))}
        </TextField>
        <Button variant="outlined" startIcon={<SyncIcon />} onClick={handleSync} disabled={busy || week === ''}>
          Sync from matches
        </Button>
        <Button
          variant="contained"
          startIcon={<DoneAllIcon />}
          onClick={handleFinalize}
          disabled={busy || entries.length === 0 || blockers.length > 0}
        >
          {finalized ? 'Finalize again' : 'Finalize week'}
        </Button>
        {busy && <CircularProgress size={22} />}
        {finalized && <Chip color="success" label="Finalized" size="small" />}
      </Stack>

      {weeks.length === 0 && <Alert severity="info">This season has no league matches scheduled yet.</Alert>}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      {!loading && week !== '' && entries.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          No entries for week {week} yet. Press "Sync from matches" once the week's scores are in.
        </Alert>
      )}

      {blockers.length > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Not ready to finalize: {blockers.join('; ')}. Fix the match scores, then sync again.
        </Alert>
      )}

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>
      ) : (
        <Stack spacing={2}>
          {byDivision.map(({ division, rows }) => (
            <Paper key={division} variant="outlined">
              <Typography variant="subtitle1" sx={{ px: 2, pt: 1.5, fontWeight: 600 }}>
                {division ? `Division ${division}` : 'No division'}
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Place</TableCell>
                      <TableCell>Player</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Opponent</TableCell>
                      <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>Gross</TableCell>
                      <TableCell align="right">Net</TableCell>
                      <TableCell align="right">Match</TableCell>
                      <TableCell align="right">Division</TableCell>
                      <TableCell align="right">Weekly</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>{fmt(e.division_place)}</TableCell>
                        <TableCell>{playerName(e.player_id)}</TableCell>
                        <TableCell>{STATUS_LABEL[e.status]}</TableCell>
                        <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{playerName(e.opponent_id) || '–'}</TableCell>
                        <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{fmt(e.gross_score)}</TableCell>
                        <TableCell align="right">{fmt(e.net_score)}</TableCell>
                        <TableCell align="right">{fmt(e.match_points)}</TableCell>
                        <TableCell align="right">{fmt(e.division_points)}</TableCell>
                        <TableCell align="right"><strong>{fmt(e.weekly_score)}</strong></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Paper>
          ))}

          {finalized && teamTotals.length > 0 && (
            <Paper variant="outlined">
              <Typography variant="subtitle1" sx={{ px: 2, pt: 1.5, fontWeight: 600 }}>
                Team totals (best 4)
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Team</TableCell>
                    <TableCell align="right">Players</TableCell>
                    <TableCell align="right">Team total</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...teamTotals]
                    .sort((a, b) => (b.team_total ?? 0) - (a.team_total ?? 0))
                    .map((t) => (
                      <TableRow key={t.team_id}>
                        <TableCell>{teamNames[t.team_id] ?? 'Unknown team'}</TableCell>
                        <TableCell align="right">{t.entries}</TableCell>
                        <TableCell align="right"><strong>{fmt(t.team_total)}</strong></TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </Paper>
          )}
        </Stack>
      )}
    </Box>
  );
};

export default WeeklyResults;
