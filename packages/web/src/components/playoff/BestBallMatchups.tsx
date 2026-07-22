import { useState, useEffect, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, Alert, CircularProgress,
  Select, MenuItem, FormControl, InputLabel, Button, ToggleButtonGroup, ToggleButton, IconButton, Divider,
} from '@mui/material';
import { Delete as DeleteIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAuth } from '../../contexts/AuthContext';

type PairPlayer = { position: number; player_id: string | null; name: string | null };
type Pair = { slot: number; label: string; players: PairPlayer[] };
type BBMatchup = {
  id: string;
  home_team_id: string; home_team_name: string; home_pairs: Pair[];
  away_team_id: string; away_team_name: string; away_pairs: Pair[];
};
type EligibleTeam = { team_id: string; team_name: string };
type BBData = {
  exists: boolean; reason?: string; season_id?: string;
  week?: number; week_one?: number; week_two?: number;
  pairing_set?: number; pairing_label?: string;
  matchups?: BBMatchup[]; eligible_teams?: EligibleTeam[];
};

type Props = { seasonId?: string };

const PairList = ({ players }: { players: PairPlayer[] }) => (
  <Stack spacing={0}>
    {players.map((p, i) => (
      <Typography key={i} variant="body2" noWrap>{p.name || <em>pos {p.position} —</em>}</Typography>
    ))}
  </Stack>
);

const BestBallMatchups = ({ seasonId }: Props) => {
  const supabase = useSupabase();
  const { isAdmin: hasAdminRole, adminModeEnabled } = useAuth();
  const canAdmin = !!hasAdminRole && !!adminModeEnabled;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<BBData | null>(null);
  const [week, setWeek] = useState<number | null>(null);
  const [home, setHome] = useState('');
  const [away, setAway] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (wk: number | null, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params: Record<string, unknown> = {};
      if (seasonId) params.p_season_id = seasonId;
      if (wk != null) params.p_week = wk;
      const { data: d } = await (supabase as any).rpc('get_best_ball_matchups', params);
      setData((d as BBData) ?? { exists: false });
    } catch (err: any) {
      if (!silent) setError(err.message || 'Failed to load best-ball matchups');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [supabase, seasonId]);

  useEffect(() => { load(week); }, [load, week]);

  const addMatchup = async () => {
    if (!data?.season_id || !home || !away || data.week == null) return;
    setBusy(true); setError(null);
    try {
      const { error: e } = await (supabase as any).rpc('admin_create_best_ball_matchup', {
        p_season_id: data.season_id, p_week: data.week, p_home_team: home, p_away_team: away,
      });
      if (e) throw e;
      setHome(''); setAway('');
      await load(week, true);
    } catch (err: any) {
      setError(err.message || 'Failed to add matchup');
    } finally { setBusy(false); }
  };

  const removeMatchup = async (id: string) => {
    setBusy(true); setError(null);
    try {
      const { error: e } = await (supabase as any).rpc('admin_delete_best_ball_matchup', { p_id: id });
      if (e) throw e;
      await load(week, true);
    } catch (err: any) {
      setError(err.message || 'Failed to remove matchup');
    } finally { setBusy(false); }
  };

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}><CircularProgress /></Box>;
  if (!data?.exists) return <Alert severity="info">{data?.reason || 'No best-ball weeks configured.'}</Alert>;

  const eligible = data.eligible_teams || [];
  const matchups = data.matchups || [];

  return (
    <Box>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2 }} flexWrap="wrap">
        <ToggleButtonGroup
          size="small"
          exclusive
          value={data.week}
          onChange={(_, v) => { if (v != null) setWeek(v); }}
        >
          <ToggleButton value={data.week_one!}>Week {data.week_one}</ToggleButton>
          <ToggleButton value={data.week_two!}>Week {data.week_two}</ToggleButton>
        </ToggleButtonGroup>
        <Chip label={`Pairings: ${data.pairing_label}`} variant="outlined" />
      </Stack>

      {/* Admin scheduler */}
      {canAdmin && (
        <Card sx={{ mb: 2 }}>
          <CardContent>
            <Typography variant="subtitle1" gutterBottom>Schedule a matchup — Week {data.week}</Typography>
            {eligible.length < 2 ? (
              <Typography variant="body2" color="text.secondary">
                {eligible.length === 0 ? 'All non-playoff teams are scheduled this week.' : 'Only one team left unscheduled.'}
              </Typography>
            ) : (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel>Home team</InputLabel>
                  <Select label="Home team" value={home} onChange={(e) => setHome(e.target.value)}>
                    {eligible.filter((t) => t.team_id !== away).map((t) => (
                      <MenuItem key={t.team_id} value={t.team_id}>{t.team_name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Typography variant="body2" color="text.secondary">vs</Typography>
                <FormControl size="small" sx={{ minWidth: 160 }}>
                  <InputLabel>Away team</InputLabel>
                  <Select label="Away team" value={away} onChange={(e) => setAway(e.target.value)}>
                    {eligible.filter((t) => t.team_id !== home).map((t) => (
                      <MenuItem key={t.team_id} value={t.team_id}>{t.team_name}</MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <Button variant="contained" disabled={busy || !home || !away} onClick={addMatchup}>Add</Button>
              </Stack>
            )}
          </CardContent>
        </Card>
      )}

      {/* Matchups + pairings */}
      {matchups.length === 0 ? (
        <Alert severity="info">No best-ball matchups scheduled for Week {data.week} yet.</Alert>
      ) : (
        <Stack spacing={2}>
          {matchups.map((m) => (
            <Card key={m.id} variant="outlined">
              <CardContent>
                <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 1 }}>
                  <Typography variant="subtitle1" fontWeight={700}>
                    {m.home_team_name} <Typography component="span" color="text.secondary">vs</Typography> {m.away_team_name}
                  </Typography>
                  {canAdmin && (
                    <IconButton size="small" color="error" disabled={busy} onClick={() => removeMatchup(m.id)}>
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  )}
                </Stack>
                <Stack spacing={1}>
                  {m.home_pairs.map((hp, i) => {
                    const ap = m.away_pairs[i];
                    return (
                      <Box key={hp.slot}>
                        {i > 0 && <Divider sx={{ mb: 1 }} />}
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Chip size="small" color="primary" variant="outlined" label={hp.label} sx={{ minWidth: 64 }} />
                          <Box sx={{ flex: 1 }}><PairList players={hp.players} /></Box>
                          <Typography variant="caption" color="text.secondary">vs</Typography>
                          <Box sx={{ flex: 1, textAlign: 'right' }}><PairList players={ap?.players || []} /></Box>
                        </Stack>
                      </Box>
                    );
                  })}
                </Stack>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
    </Box>
  );
};

export default BestBallMatchups;
