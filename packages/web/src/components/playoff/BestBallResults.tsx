import { useState, useEffect, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, Alert, CircularProgress, Divider,
  ToggleButtonGroup, ToggleButton,
} from '@mui/material';
import { EmojiEvents as TrophyIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

type Pair = { slot: number; holes_played: number; home_points: number; away_points: number };
type Result = {
  pairing_set: number; pairs: Pair[];
  home_total: number; away_total: number; winner_team_id: string | null;
};
type BBMatch = {
  match_id: string; status: string;
  home_team_id: string; home_team_name: string;
  away_team_id: string; away_team_name: string;
  result: Result;
};
type WeekData = {
  exists: boolean; reason?: string; season_id?: string;
  week?: number; week_one?: number; week_two?: number; matches?: BBMatch[];
};

type Props = { seasonId?: string };

const pairLabel = (slot: number, set: number) => {
  const map: Record<number, string> = set === 1
    ? { 1: '1 & 6', 2: '2 & 5', 3: '3 & 4' }
    : { 1: '1 & 4', 2: '2 & 5', 3: '3 & 6' };
  return map[slot] || `Pair ${slot}`;
};

const BestBallResults = ({ seasonId }: Props) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<WeekData | null>(null);
  const [week, setWeek] = useState<number | null>(null);

  const load = useCallback(async (wk: number | null) => {
    setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (seasonId) params.p_season_id = seasonId;
      if (wk != null) params.p_week = wk;
      const { data: d } = await (supabase as any).rpc('get_best_ball_week_results', params);
      setData((d as WeekData) ?? { exists: false });
    } finally {
      setLoading(false);
    }
  }, [supabase, seasonId]);

  useEffect(() => { load(week); }, [load, week]);

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>;
  if (!data?.exists) return <Alert severity="info">{data?.reason || 'No best-ball results yet.'}</Alert>;
  const matches = data.matches || [];

  return (
    <Box>
      <ToggleButtonGroup size="small" exclusive value={data.week} onChange={(_, v) => { if (v != null) setWeek(v); }} sx={{ mb: 2 }}>
        <ToggleButton value={data.week_one!}>Week {data.week_one}</ToggleButton>
        <ToggleButton value={data.week_two!}>Week {data.week_two}</ToggleButton>
      </ToggleButtonGroup>

      {matches.length === 0 ? (
        <Alert severity="info">No best-ball matches created for Week {data.week} yet.</Alert>
      ) : (
        <Stack spacing={2}>
          {matches.map((m) => {
            const r = m.result || ({} as Result);
            const homeWin = r.winner_team_id === m.home_team_id;
            const awayWin = r.winner_team_id === m.away_team_id;
            return (
              <Card key={m.match_id} variant="outlined">
                <CardContent sx={{ p: 1.5 }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                      {homeWin && <TrophyIcon fontSize="small" color="success" />}
                      <Typography variant="subtitle1" fontWeight={homeWin ? 800 : 600} noWrap>{m.home_team_name}</Typography>
                      <Chip size="small" label={`${Number(r.home_total ?? 0)} – ${Number(r.away_total ?? 0)}`} />
                      <Typography variant="subtitle1" fontWeight={awayWin ? 800 : 600} noWrap>{m.away_team_name}</Typography>
                      {awayWin && <TrophyIcon fontSize="small" color="success" />}
                    </Stack>
                    <Chip size="small" variant="outlined"
                      label={m.status === 'completed' ? 'Final' : 'In progress'}
                      color={m.status === 'completed' ? 'success' : 'default'} />
                  </Stack>
                  <Stack spacing={0.5}>
                    {(r.pairs || []).map((p) => (
                      <Box key={p.slot}>
                        <Divider sx={{ mb: 0.5 }} />
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Chip size="small" variant="outlined" color="primary" label={`Pair ${pairLabel(p.slot, r.pairing_set)}`} sx={{ minWidth: 88 }} />
                          <Typography variant="body2" sx={{ flex: 1 }}>
                            <strong>{Number(p.home_points)}</strong> – <strong>{Number(p.away_points)}</strong>
                          </Typography>
                          <Typography variant="caption" color="text.secondary">{p.holes_played}/9 holes</Typography>
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
    </Box>
  );
};

export default BestBallResults;
