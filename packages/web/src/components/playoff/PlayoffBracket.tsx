import { useState, useEffect, useCallback } from 'react';
import {
  Box, Card, CardContent, Typography, Chip, Stack, Alert, CircularProgress,
  Select, MenuItem, FormControl, InputLabel, Button, Divider, TextField,
} from '@mui/material';
import { EmojiEvents as TrophyIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAuth } from '../../contexts/AuthContext';

type Matchup = {
  home_team_id: string | null; home_team_name: string | null; home_score: number | null;
  away_team_id: string | null; away_team_name: string | null; away_score: number | null;
  match_id: string | null; match_status: string;
  winner_team_id: string | null; loser_team_id: string | null;
  label: string; places_at_stake: string;
};
type Seed = {
  bracket: 'championship' | 'consolation'; half: 'first' | 'second'; rank: number;
  team_id: string | null; team_name: string | null; is_override: boolean;
};
type Conflict = { half: string; rank: number; team_id: string; team_name: string };
type BracketSide = {
  semis: Matchup[];
  final?: Matchup; third_place?: Matchup;         // championship
  fifth_place?: Matchup; seventh_place?: Matchup;  // consolation
};
type Bracket = {
  exists: boolean; reason?: string;
  season_id?: string; week_one?: number; week_two?: number;
  seeds?: Seed[]; seed_conflicts?: Conflict[];
  championship?: BracketSide; consolation?: BracketSide;
};
type TeamOption = { team_id: string; team_name: string; first_half_rank: number | null; second_half_rank: number | null };

const HALF_LABEL: Record<string, string> = { first: '1st half', second: '2nd half' };

const statusChip = (m: Matchup) => {
  switch (m.match_status) {
    case 'completed': return <Chip size="small" color="success" label="Final" />;
    case 'in_progress': return <Chip size="small" color="warning" label="Live" />;
    case 'scheduled': return <Chip size="small" color="info" label="Scheduled" />;
    case 'unscheduled': return <Chip size="small" variant="outlined" label="Not scheduled" />;
    default: return <Chip size="small" variant="outlined" label="Awaiting semis" />;
  }
};

const TeamRow = ({ name, score, isWinner, tbd }: { name: string | null; score: number | null; isWinner: boolean; tbd: boolean }) => (
  <Box sx={{
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    px: 1.5, py: 1, borderRadius: 1,
    bgcolor: isWinner ? 'success.light' : 'transparent',
    fontWeight: isWinner ? 700 : 400,
  }}>
    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minWidth: 0 }}>
      {isWinner && <TrophyIcon fontSize="small" color="success" />}
      <Typography variant="body2" fontWeight="inherit" noWrap>
        {tbd ? <em style={{ opacity: 0.6 }}>TBD</em> : (name || '—')}
      </Typography>
    </Stack>
    <Typography variant="body2" fontWeight="inherit" color="text.secondary">
      {score == null ? '' : Number(score)}
    </Typography>
  </Box>
);

const MatchupCard = ({ m }: { m: Matchup }) => {
  const tbd = !m.home_team_id || !m.away_team_id;
  return (
    <Card variant="outlined" sx={{ minWidth: 220 }}>
      <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.5 }}>
          <Typography variant="caption" color="text.secondary" fontWeight={700}>{m.label}</Typography>
          {statusChip(m)}
        </Stack>
        <Typography variant="caption" color="text.secondary">Places {m.places_at_stake}</Typography>
        <Box sx={{ mt: 0.5 }}>
          <TeamRow name={m.home_team_name} score={m.home_score} isWinner={!!m.winner_team_id && m.winner_team_id === m.home_team_id} tbd={tbd} />
          <Divider />
          <TeamRow name={m.away_team_name} score={m.away_score} isWinner={!!m.winner_team_id && m.winner_team_id === m.away_team_id} tbd={tbd} />
        </Box>
      </CardContent>
    </Card>
  );
};

type Props = { seasonId?: string };

const PlayoffBracket = ({ seasonId }: Props) => {
  const supabase = useSupabase();
  const { isAdmin: hasAdminRole, adminModeEnabled } = useAuth();
  const canAdmin = !!hasAdminRole && !!adminModeEnabled;

  const [loading, setLoading] = useState(true);
  const [bracket, setBracket] = useState<Bracket | null>(null);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [courses, setCourses] = useState<{ id: string; name: string }[]>([]);
  const [genCourse, setGenCourse] = useState('');
  const [genDate, setGenDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await (supabase as any).rpc('get_playoff_bracket', seasonId ? { p_season_id: seasonId } : {});
      const b = (data as Bracket) ?? { exists: false };
      setBracket(b);
      if (b.exists && b.season_id) {
        const [{ data: t }, { data: c }, { data: maps }] = await Promise.all([
          (supabase as any).from('team_leaderboard_view')
            .select('team_id, team_name, first_half_rank, second_half_rank')
            .eq('season_id', b.season_id),
          (supabase as any).from('courses').select('id, name').order('name'),
          (supabase as any).from('season_tee_mappings').select('course_id').eq('season_id', b.season_id),
        ]);
        setTeams(Array.isArray(t) ? t : []);
        // Only courses with season tee mappings can resolve tees/handicaps, so
        // offer just those (falling back to all if none are mapped).
        const mappedIds = new Set((Array.isArray(maps) ? maps : []).map((m: any) => m.course_id));
        const allCourses = Array.isArray(c) ? c : [];
        setCourses(mappedIds.size ? allCourses.filter((x: any) => mappedIds.has(x.id)) : allCourses);
      }
    } catch (err: any) {
      if (!silent) setError(err.message || 'Failed to load bracket');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [supabase, seasonId]);

  const generateMatches = async (round: 1 | 2) => {
    if (!bracket?.season_id || !genCourse || !genDate) {
      setError('Pick a course and date first.');
      return;
    }
    setBusy(true); setError(null); setInfo(null);
    try {
      const { data, error: e } = await (supabase as any).rpc('admin_generate_playoff_matches', {
        p_season_id: bracket.season_id, p_round: round, p_course_id: genCourse, p_match_date: genDate,
      });
      if (e) throw e;
      setInfo(`Week ${data?.week}: created ${data?.created} match(es)${data?.skipped ? `, skipped ${data.skipped} already existing` : ''}. Now set tee times / True Up in Match Schedule.`);
      await load(true);
    } catch (err: any) {
      setError(err.message || 'Failed to generate matches');
    } finally { setBusy(false); }
  };

  useEffect(() => { load(); }, [load]);

  const setSeed = async (half: string, rank: number, teamId: string | null) => {
    if (!bracket?.season_id) return;
    setBusy(true);
    setError(null);
    try {
      const { error: e } = await (supabase as any).rpc('admin_set_playoff_seed', {
        p_season_id: bracket.season_id, p_half: half, p_rank: rank, p_team_id: teamId,
      });
      if (e) throw e;
      await load(true);
    } catch (err: any) {
      setError(err.message || 'Failed to set seed');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}><CircularProgress /></Box>;
  }
  if (!bracket?.exists) {
    return <Alert severity="info">{bracket?.reason || 'No playoffs configured for this season.'}</Alert>;
  }

  const teamOptions = [...teams].sort((a, b) => (a.team_name || '').localeCompare(b.team_name || ''));
  const conflictKey = (half: string, rank: number) =>
    (bracket.seed_conflicts || []).some((c) => c.half === half && c.rank === rank);

  const renderSide = (side: BracketSide | undefined, isChamp: boolean) => {
    if (!side) return null;
    return (
      <Stack spacing={1.5} sx={{ minWidth: 240 }}>
        <Typography variant="subtitle2" color="text.secondary">Week {bracket.week_one} — Semifinals</Typography>
        {side.semis.map((m, i) => <MatchupCard key={i} m={m} />)}
        <Typography variant="subtitle2" color="text.secondary" sx={{ pt: 1 }}>Week {bracket.week_two} — Finals</Typography>
        <MatchupCard m={(isChamp ? side.final : side.fifth_place)!} />
        <MatchupCard m={(isChamp ? side.third_place : side.seventh_place)!} />
      </Stack>
    );
  };

  return (
    <Box>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {info && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setInfo(null)}>{info}</Alert>}

      {/* Admin: generate the bracket's team matches */}
      {canAdmin && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>Generate Bracket Matches</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Creates a team match for each bracket pairing (marked playoff) and builds the player pairings + tee times.
              Do the semis now; generate the finals after the semis are scored (their teams resolve from the winners).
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
              <Button variant="contained" disabled={busy || !genCourse || !genDate} onClick={() => generateMatches(1)}>
                Generate Week {bracket.week_one} semis
              </Button>
              <Button variant="outlined" disabled={busy || !genCourse || !genDate} onClick={() => generateMatches(2)}>
                Generate Week {bracket.week_two} finals
              </Button>
            </Stack>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
              Only courses with season tee mappings are listed — required to resolve tees and handicaps.
            </Typography>
          </CardContent>
        </Card>
      )}

      {/* Admin seed editor */}
      {canAdmin && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="h6" gutterBottom>Playoff Seeds</Typography>
            {(bracket.seed_conflicts?.length ?? 0) > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {bracket.seed_conflicts!.map((c) => c.team_name).filter((v, i, a) => a.indexOf(v) === i).join(', ')} qualified
                in both halves and occupies two slots. Reassign one slot below to complete the field.
              </Alert>
            )}
            <Typography variant="body2" color="text.secondary" paragraph>
              Seeds derive from half-season standings. Override a slot only to resolve a conflict or a tie-breaker.
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              {(bracket.seeds || []).map((s) => {
                const conflicted = conflictKey(s.half, s.rank);
                return (
                  <Stack key={`${s.half}-${s.rank}`} direction="row" spacing={1} alignItems="center">
                    <Chip
                      size="small"
                      color={s.bracket === 'championship' ? 'primary' : 'default'}
                      variant="outlined"
                      label={`${HALF_LABEL[s.half]} #${s.rank}`}
                      sx={{ minWidth: 96 }}
                    />
                    <FormControl size="small" fullWidth error={conflicted}>
                      <InputLabel>{conflicted ? 'Resolve' : 'Team'}</InputLabel>
                      <Select
                        label={conflicted ? 'Resolve' : 'Team'}
                        value={s.team_id || ''}
                        disabled={busy}
                        onChange={(e) => setSeed(s.half, s.rank, (e.target.value as string) || null)}
                      >
                        {teamOptions.map((t) => (
                          <MenuItem key={t.team_id} value={t.team_id}>{t.team_name}</MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                    {s.is_override && (
                      <Button size="small" disabled={busy} onClick={() => setSeed(s.half, s.rank, null)}>Reset</Button>
                    )}
                  </Stack>
                );
              })}
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Brackets */}
      <Box sx={{ display: 'flex', gap: 4, overflowX: 'auto', pb: 1 }}>
        <Box>
          <Typography variant="h6" gutterBottom>Championship (1st–4th)</Typography>
          {renderSide(bracket.championship, true)}
        </Box>
        <Box>
          <Typography variant="h6" gutterBottom>Consolation (5th–8th)</Typography>
          {renderSide(bracket.consolation, false)}
        </Box>
      </Box>
    </Box>
  );
};

export default PlayoffBracket;
