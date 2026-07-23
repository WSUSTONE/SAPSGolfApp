import { useState, useEffect, useCallback } from 'react';
import {
  Box, Typography, Alert, CircularProgress, Table, TableBody, TableCell, TableHead, TableRow, Chip,
} from '@mui/material';
import { useSupabase } from '../../contexts/SupabaseContext';

type Standing = { team_id: string; team_name: string; total: number; week_one: number; week_two: number; rank: number };
type Board = { exists: boolean; reason?: string; week_one?: number; week_two?: number; standings?: Standing[] };

type Props = { seasonId?: string };

const BestBallLeaderboardPanel = ({ seasonId }: Props) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [board, setBoard] = useState<Board | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await (supabase as any).rpc('get_best_ball_leaderboard', seasonId ? { p_season_id: seasonId } : {});
      setBoard((data as Board) ?? { exists: false });
    } finally {
      setLoading(false);
    }
  }, [supabase, seasonId]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>;
  if (!board?.exists) return <Alert severity="info">{board?.reason || 'No best-ball leaderboard yet.'}</Alert>;
  const standings = board.standings || [];
  if (standings.length === 0) return <Alert severity="info">No best-ball results yet — scores will appear here as matchups are played.</Alert>;

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Table size="small" sx={{ minWidth: 420 }}>
        <TableHead>
          <TableRow>
            <TableCell>#</TableCell>
            <TableCell>Team</TableCell>
            <TableCell align="center">Wk {board.week_one}</TableCell>
            <TableCell align="center">Wk {board.week_two}</TableCell>
            <TableCell align="right">Total</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {standings.map((s) => (
            <TableRow key={s.team_id} sx={s.rank <= 3 ? { bgcolor: 'action.hover' } : undefined}>
              <TableCell>
                {s.rank <= 3 ? <Chip size="small" color={s.rank === 1 ? 'warning' : 'default'} label={s.rank} /> : s.rank}
              </TableCell>
              <TableCell><Typography variant="body2" fontWeight={s.rank <= 3 ? 700 : 400}>{s.team_name}</Typography></TableCell>
              <TableCell align="center">{Number(s.week_one)}</TableCell>
              <TableCell align="center">{Number(s.week_two)}</TableCell>
              <TableCell align="right"><Typography variant="body2" fontWeight={700}>{Number(s.total)}</Typography></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Box>
  );
};

export default BestBallLeaderboardPanel;
