import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { PlayerLink } from '../PlayerLink';

// 2027 "9 and 9" season standings from finalized weeks.
// Players: total weekly score (match + division points). Teams: season total
// of each week's best-4 team score (spec §7).

interface PlayerRow {
  player_id: string;
  player_name: string;
  team_name: string | null;
  position: number | null;
  weeks: number;
  rounds_played: number;
  forfeits: number;
  match_points: number;
  division_points: number;
  total_score: number;
  avg_weekly_score: number | null;
  division_wins: number;
}

interface TeamRow {
  team_id: string;
  team_name: string;
  weeks: number;
  total_score: number;
  avg_weekly_total: number | null;
  best_weekly_total: number | null;
  week_wins: number;
}

const fmt = (n: number | string | null | undefined) => {
  if (n == null) return '–';
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0$/, '');
};

// Equal totals share a place; the next place skips (1, 2, 2, 4).
function withRanks<T extends { total_score: number }>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => Number(b.total_score) - Number(a.total_score));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || Number(r.total_score) !== Number(sorted[i - 1].total_score)) rank = i + 1;
    return { ...r, rank };
  });
}

interface Props {
  seasonId: string;
  view: 'players' | 'teams';
}

const NineAndNineStandings: React.FC<Props> = ({ seasonId, view }) => {
  const supabase = useSupabase();
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    (async () => {
      const [p, t] = await Promise.all([
        (supabase as any).from('nine_and_nine_player_season_standings').select('*').eq('season_id', seasonId),
        (supabase as any).from('nine_and_nine_team_season_standings').select('*').eq('season_id', seasonId),
      ]);
      if (cancelled) return;
      if (p.error || t.error) setError((p.error || t.error).message);
      setPlayers((p.data ?? []) as PlayerRow[]);
      setTeams((t.data ?? []) as TeamRow[]);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [seasonId, supabase]);

  const rankedPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return withRanks(players).filter((r) => !q || r.player_name.toLowerCase().includes(q));
  }, [players, search]);
  const rankedTeams = useMemo(() => withRanks(teams), [teams]);

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress /></Box>;
  }
  if (error) return <Alert severity="error">{error}</Alert>;
  if (players.length === 0) {
    return <Alert severity="info">No finalized weeks yet. Standings appear once the first week is finalized.</Alert>;
  }

  if (view === 'teams') {
    return (
      <>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
          Season total of each week&apos;s best 4 weekly scores per team.
        </Typography>
        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Place</TableCell>
                <TableCell>Team</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Weeks</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Avg / week</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>Best week</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>Week wins</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rankedTeams.map((t) => (
                <TableRow key={t.team_id}>
                  <TableCell>{t.rank}</TableCell>
                  <TableCell>{t.team_name}</TableCell>
                  <TableCell align="right"><strong>{fmt(t.total_score)}</strong></TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{t.weeks}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{fmt(t.avg_weekly_total)}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{fmt(t.best_weekly_total)}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{t.week_wins}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </>
    );
  }

  return (
    <>
      <Box sx={{ mb: 2 }}>
        <TextField
          label="Search Players"
          size="small"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: { xs: '100%', sm: 300 } }}
        />
      </Box>
      <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Place</TableCell>
              <TableCell>Player</TableCell>
              <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Team</TableCell>
              <TableCell align="right">Total</TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>Match</TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>Division</TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Avg / round</TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Rounds</TableCell>
              <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>Div. wins</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rankedPlayers.map((r) => (
              <TableRow key={r.player_id}>
                <TableCell>{r.rank}</TableCell>
                <TableCell><PlayerLink playerId={r.player_id} playerName={r.player_name} /></TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{r.team_name ?? '–'}</TableCell>
                <TableCell align="right"><strong>{fmt(r.total_score)}</strong></TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{fmt(r.match_points)}</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{fmt(r.division_points)}</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{fmt(r.avg_weekly_score)}</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                  {r.rounds_played}{r.forfeits ? ` (+${r.forfeits} forfeit)` : ''}
                </TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', md: 'table-cell' } }}>{r.division_wins}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </>
  );
};

export default NineAndNineStandings;
