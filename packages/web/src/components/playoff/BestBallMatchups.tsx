import { useState, useEffect, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, Alert, CircularProgress,
  Select, MenuItem, FormControl, InputLabel, Button, ToggleButtonGroup, ToggleButton, IconButton, Divider, TextField,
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
  const [courses, setCourses] = useState<{ id: string; name: string }[]>([]);
  const [genCourse, setGenCourse] = useState('');
  const [genDate, setGenDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Group-tee-times controls
  const [groupGap, setGroupGap] = useState('10');
  const [groupFirstTee, setGroupFirstTee] = useState('');
  // A team match spans both nines; each pairing plays one nine. One toggle per pair.
  const [pairNines, setPairNines] = useState<Record<'1' | '2' | '3', 'front' | 'back' | null>>({
    '1': null, '2': null, '3': null,
  });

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

  // Mapped courses (season tee mappings) for generating real matches.
  useEffect(() => {
    if (!data?.season_id) return;
    (async () => {
      const [{ data: c }, { data: maps }] = await Promise.all([
        (supabase as any).from('courses').select('id, name').order('name'),
        (supabase as any).from('season_tee_mappings').select('course_id').eq('season_id', data.season_id),
      ]);
      const mappedIds = new Set((Array.isArray(maps) ? maps : []).map((m: any) => m.course_id));
      const all = Array.isArray(c) ? c : [];
      setCourses(mappedIds.size ? all.filter((x: any) => mappedIds.has(x.id)) : all);
    })();
  }, [supabase, data?.season_id]);

  const generateMatches = async () => {
    if (!data?.season_id || data.week == null || !genCourse || !genDate) {
      setError('Pick a course and date first.');
      return;
    }
    setBusy(true); setError(null); setInfo(null);
    try {
      const { data: res, error: e } = await (supabase as any).rpc('admin_generate_best_ball_matches', {
        p_season_id: data.season_id, p_week: data.week, p_course_id: genCourse, p_match_date: genDate,
      });
      if (e) throw e;
      setInfo(`Week ${res?.week}: created ${res?.created} match(es)${res?.skipped ? `, skipped ${res.skipped} existing` : ''}. They're now in the Schedule — players score via their normal scorecard.`);
    } catch (err: any) {
      setError(err.message || 'Failed to generate matches');
    } finally { setBusy(false); }
  };

  // Regroup this week's best-ball tee times by the pairing set (so each pair
  // plays together), and optionally stamp each pair's nine.
  const groupTeeTimes = async () => {
    if (!data?.season_id || data.week == null) return;
    setBusy(true); setError(null); setInfo(null);
    try {
      // Per-pair nine (the match can span both nines); omit unset pairs.
      const nines: Record<string, string> = {};
      (['1', '2', '3'] as const).forEach((k) => { if (pairNines[k]) nines[k] = pairNines[k] as string; });
      const { data: res, error: e } = await (supabase as any).rpc('admin_group_best_ball_tee_times', {
        p_season_id: data.season_id,
        p_week: data.week,
        p_first_tee_time: groupFirstTee ? `${groupFirstTee}:00` : null,
        p_gap_minutes: Math.max(1, parseInt(groupGap, 10) || 10),
        p_pair_nines: Object.keys(nines).length ? nines : null,
      });
      if (e) throw e;
      setInfo(
        `Grouped ${res?.matches ?? 0} best-ball match(es): ${res?.front_groups ?? 0} front + ${res?.back_groups ?? 0} back ` +
        `foursomes, ${res?.gap_minutes ?? groupGap} min apart from ${res?.first_tee ?? (groupFirstTee || '08:00')} (two-tee start)` +
        `${res?.nines_updated ? `, set ${res.nines_updated} nines (handicaps recomputed)` : ''}. ` +
        `Check the tee sheet / Player Match Management.`
      );
      await load(week, true);
    } catch (err: any) {
      setError(err.message || 'Failed to group tee times');
    } finally { setBusy(false); }
  };

  // Human label for a pair, keyed by its representative position (1/2/3), per set.
  const pairLabel = (pos: '1' | '2' | '3') => {
    const setNo = data?.pairing_set
      ?? ((data?.week != null && data?.week_one != null && data.week > data.week_one) ? 2 : 1);
    const labels = setNo === 2
      ? { '1': '1 & 4', '2': '2 & 5', '3': '3 & 6' }
      : { '1': '1 & 6', '2': '2 & 5', '3': '3 & 4' };
    return labels[pos];
  };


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
      {info && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setInfo(null)}>{info}</Alert>}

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

      {/* Admin: turn the schedule into real matches (schedule + scorecards) */}
      {canAdmin && matchups.length > 0 && (
        <Card sx={{ mb: 2 }}>
          <CardContent>
            <Typography variant="subtitle1" gutterBottom>Create matches — Week {data.week}</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Turns the matchups below into real team matches (flagged best-ball, single nine) so they appear in the
              Schedule and on dashboards, and players score through the normal scorecard. Scored as 3 best-ball pairs.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} flexWrap="wrap" useFlexGap>
              <FormControl size="small" sx={{ minWidth: 180 }}>
                <InputLabel>Course</InputLabel>
                <Select label="Course" value={genCourse} onChange={(e) => setGenCourse(e.target.value)}>
                  {courses.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                </Select>
              </FormControl>
              <TextField
                size="small" type="date" label="Date" InputLabelProps={{ shrink: true }}
                value={genDate} onChange={(e) => setGenDate(e.target.value)}
              />
              <Button variant="contained" disabled={busy || !genCourse || !genDate} onClick={generateMatches}>
                Create Week {data.week} matches
              </Button>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Only courses with season tee mappings are listed. Re-running skips matchups that already have a match.
            </Typography>
          </CardContent>
        </Card>
      )}

      {/* Admin: regroup tee times by the pairing set + optionally set each pair's nine */}
      {canAdmin && matchups.length > 0 && (
        <Card sx={{ mb: 2 }}>
          <CardContent>
            <Typography variant="subtitle1" gutterBottom>Group tee times — Week {data.week}</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Re-stamps each best-ball match's tee times so the {data.pairing_label || 'week'} pairs play together,
              staggered by the gap below. A match can span both nines — set the nine per pair (both positions in the
              pair follow it and 9-hole handicaps recompute). Only best-ball matches are affected.
            </Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
              <TextField
                size="small" type="time" label="First tee (optional)" InputLabelProps={{ shrink: true }}
                value={groupFirstTee} onChange={(e) => setGroupFirstTee(e.target.value)} sx={{ minWidth: 150 }}
              />
              <TextField
                size="small" type="number" label="Gap (min)" value={groupGap}
                onChange={(e) => setGroupGap(e.target.value)} sx={{ width: 110 }} inputProps={{ min: 1 }}
              />
            </Stack>
            <Stack spacing={1} sx={{ mb: 1.5 }}>
              {(['1', '2', '3'] as const).map((pos) => (
                <Box key={pos} display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
                  <Typography variant="body2" sx={{ minWidth: 96 }}>Pair {pairLabel(pos)}</Typography>
                  <ToggleButtonGroup
                    size="small" exclusive value={pairNines[pos]}
                    onChange={(_, v) => setPairNines((prev) => ({ ...prev, [pos]: v }))}
                  >
                    <ToggleButton value="front">Front</ToggleButton>
                    <ToggleButton value="back">Back</ToggleButton>
                  </ToggleButtonGroup>
                </Box>
              ))}
            </Stack>
            <Button variant="contained" disabled={busy} onClick={groupTeeTimes}>
              Group Week {data.week} tee times
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Leave a pair's nine unset to keep its current nine (tee times still regroup). This overwrites existing
              tee times for the week's best-ball matches.
            </Typography>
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
