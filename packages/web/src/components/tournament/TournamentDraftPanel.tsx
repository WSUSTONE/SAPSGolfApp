import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Alert,
  Chip,
  Stack,
  Divider,
  CircularProgress,
  Grid,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Tabs,
  Tab,
} from '@mui/material';
import { useSupabase } from '../../contexts/SupabaseContext';

const BUCKET_OPTIONS = ['A', 'B', 'C'];

type Props = { tournamentId: string };

type OnTheClock = {
  pick_number: number;
  round_number: number;
  team_id: string;
  captain_player_id: string | null;
  available_buckets?: string[];
};
type AvailablePlayer = { draft_player_id: string; player_id: string | null; is_ghost: boolean; name: string; bucket: string; index: number | null };
type GhostSlot = {
  draft_player_id: string;
  bucket: string;
  is_picked: boolean;
  ghost_player_id: string | null;
  ghost_player_name: string | null;
  team_id: string | null;
  team_name: string | null;
};
type Pick = {
  pick_number: number;
  round_number: number;
  bucket: string;
  team_id: string;
  player_id: string | null;
  is_ghost?: boolean;
  player_name: string | null;
};
type DraftTeam = {
  team_id: string;
  team_name: string;
  position: number;
  captain_player_id: string | null;
  captain_name: string | null;
};
type DraftOrderEntry = { position: number; team_id: string; team_name: string; captain_name: string | null };
type DraftState = {
  exists: boolean;
  draft_id?: string;
  status?: 'setup' | 'active' | 'complete';
  team_count?: number;
  current_pick_number?: number;
  draft_order?: DraftOrderEntry[];
  on_the_clock?: OnTheClock | null;
  teams?: DraftTeam[];
  available?: AvailablePlayer[];
  ghosts?: GhostSlot[];
  picks?: Pick[];
};

// Admin panel for a draft-format tournament: start the bucketed captain draft
// once the signup field is finalized, then watch/drive the board. Picks here
// go through make_tournament_draft_pick (admin can pick for the team on the
// clock); captains can also pick live from mobile.
const TournamentDraftPanel = ({ tournamentId }: Props) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<DraftState | null>(null);
  const [signupCount, setSignupCount] = useState<number>(0);
  const [signups, setSignups] = useState<{ player_id: string; player_name: string }[]>([]);
  const [ghostBuckets, setGhostBuckets] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<{ severity: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [selectedBucket, setSelectedBucket] = useState<string | null>(null);

  const teamCount = signupCount > 0 ? Math.ceil(signupCount / 4) : 0;
  const ghostsNeeded = signupCount > 0 ? teamCount * 4 - signupCount : 0;

  // silent = background poll: skip the spinner and swallow transient errors so
  // the board doesn't flash or alert on every 4s refresh.
  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [{ data: draftData }, { data: signupData }] = await Promise.all([
        (supabase as any).rpc('get_tournament_draft_state', { p_tournament_id: tournamentId }),
        (supabase as any).rpc('get_tournament_signups', { p_tournament_id: tournamentId }),
      ]);
      setState((draftData as DraftState) ?? { exists: false });
      setSignupCount(Array.isArray(signupData) ? signupData.length : 0);
      setSignups(Array.isArray(signupData) ? signupData : []);
    } catch (err: any) {
      if (!silent) setAlert({ severity: 'error', message: err.message || 'Failed to load draft' });
    } finally {
      if (!silent) setLoading(false);
    }
  }, [supabase, tournamentId]);

  useEffect(() => {
    load();
  }, [load]);

  // Poll while the draft is in setup or active so the board reflects picks made
  // elsewhere (mobile captains, another admin) without a manual refresh.
  useEffect(() => {
    const active = state?.exists && (state?.status === 'active' || state?.status === 'setup');
    if (!active) return;
    const id = setInterval(() => load(true), 4000);
    return () => clearInterval(id);
  }, [state?.exists, state?.status, load]);

  // Default the ghost bucket picks (weakest tiers first: C, then B, then A).
  useEffect(() => {
    setGhostBuckets(['C', 'B', 'A'].slice(0, ghostsNeeded));
  }, [ghostsNeeded]);

  const runRpc = async (fn: string, params: Record<string, unknown>, successMsg?: string) => {
    setBusy(true);
    setAlert(null);
    try {
      const { data, error } = await (supabase as any).rpc(fn, params);
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.message || 'Action failed');
      if (successMsg) setAlert({ severity: 'success', message: successMsg });
      await load();
    } catch (err: any) {
      setAlert({ severity: 'error', message: err.message || 'Action failed' });
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = () => runRpc(
    'schedule_tournament_draft',
    { p_tournament_id: tournamentId, p_ghost_buckets: ghostsNeeded > 0 ? ghostBuckets : [] },
    'Draft set up — randomize the order, then start.',
  );
  const handleSetGhost = (draftPlayerId: string, ghostPlayerId: string | null) =>
    runRpc('set_tournament_draft_ghost', { p_draft_player_id: draftPlayerId, p_ghost_player_id: ghostPlayerId });
  const handleRandomize = () => state?.draft_id && runRpc('randomize_tournament_draft_order', { p_draft_id: state.draft_id });
  const handleStartPicking = () => state?.draft_id && runRpc('start_tournament_draft', { p_draft_id: state.draft_id }, 'Draft started — captains are on the clock.');
  const handleReset = () => {
    if (window.confirm('Reset the draft? This deletes the teams/roster it built so you can start over.')) {
      runRpc('reset_tournament_draft', { p_tournament_id: tournamentId }, 'Draft reset.');
    }
  };

  const handlePick = async (draftPlayerId: string) => {
    if (!state?.draft_id) return;
    setBusy(true);
    setAlert(null);
    try {
      const { error } = await (supabase as any).rpc('make_tournament_draft_pick', {
        p_draft_id: state.draft_id,
        p_draft_player_id: draftPlayerId,
      });
      if (error) throw error;
      await load();
    } catch (err: any) {
      setAlert({ severity: 'error', message: err.message || 'Failed to make pick' });
    } finally {
      setBusy(false);
    }
  };

  // Real (non-ghost) players by draft bucket. A ghost stands in for a missing
  // player in its own index tier, so its stand-in is limited to that bucket.
  // Built from both drafted (picks) and undrafted (available) so it's complete
  // in every phase.
  const playersByBucket = useMemo(() => {
    const map = new Map<string, { player_id: string; name: string }[]>();
    const add = (bucket: string | null, playerId: string | null, name: string | null) => {
      if (!bucket || !playerId) return;
      const list = map.get(bucket) ?? [];
      if (!list.some((x) => x.player_id === playerId)) list.push({ player_id: playerId, name: name || 'Unknown' });
      map.set(bucket, list);
    };
    (state?.available || []).forEach((p) => { if (!p.is_ghost) add(p.bucket, p.player_id, p.name); });
    (state?.picks || []).forEach((p) => { if (!p.is_ghost) add(p.bucket, p.player_id, p.player_name); });
    return map;
  }, [state]);

  // Ghost-resolve card (assign the real player whose score each ghost uses).
  // Shown in setup and on the board so it can be set before, during, or after.
  const ghostCard = state?.exists && (state.ghosts?.length ?? 0) > 0 ? (
    <Card sx={{ mb: 2 }}>
      <CardContent>
        <Typography variant="subtitle1" gutterBottom>Ghosts</Typography>
        <Typography variant="body2" color="text.secondary" paragraph>
          A ghost's score is a designated real player's score, counted for the team that drafts it. Assign it now or later.
        </Typography>
        <Stack spacing={1.5}>
          {(state.ghosts || []).map((g) => {
            // Only real players from this ghost's own bucket are eligible.
            const options = (playersByBucket.get(g.bucket) || []).slice().sort((a, b) => a.name.localeCompare(b.name));
            // Keep a prior selection selectable even if it's outside the bucket.
            if (g.ghost_player_id && !options.some((o) => o.player_id === g.ghost_player_id)) {
              options.push({ player_id: g.ghost_player_id, name: signups.find((s) => s.player_id === g.ghost_player_id)?.player_name || 'Selected player' });
            }
            return (
              <Stack key={g.draft_player_id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
                <Chip label={`Bucket ${g.bucket}`} size="small" color="warning" />
                <Typography variant="body2" sx={{ minWidth: 170 }}>
                  {g.is_picked ? `Drafted by ${g.team_name || 'a team'}` : 'Not yet drafted'}
                </Typography>
                <FormControl size="small" sx={{ minWidth: 220 }}>
                  <InputLabel>{`Bucket ${g.bucket} player`}</InputLabel>
                  <Select
                    label={`Bucket ${g.bucket} player`}
                    value={g.ghost_player_id || ''}
                    onChange={(e) => handleSetGhost(g.draft_player_id, (e.target.value as string) || null)}
                  >
                    <MenuItem value=""><em>— not set —</em></MenuItem>
                    {options.map((s) => <MenuItem key={s.player_id} value={s.player_id}>{s.name}</MenuItem>)}
                  </Select>
                </FormControl>
              </Stack>
            );
          })}
        </Stack>
      </CardContent>
    </Card>
  ) : null;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  // ── No draft yet: finalize + start ──────────────────────────────────────────
  if (!state?.exists) {
    return (
      <Box>
        {alert && <Alert severity={alert.severity} sx={{ mb: 2 }} onClose={() => setAlert(null)}>{alert.message}</Alert>}
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>Start the Draft</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              The lowest-index quarter of the signed-up field become captains; the rest split by index
              into 3 buckets and are drafted one per bucket in a snake order.
            </Typography>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }} flexWrap="wrap">
              <Chip label={`${signupCount} signed up`} color={signupCount > 0 ? 'success' : 'default'} />
              {teamCount > 0 && <Chip label={`${teamCount} teams of 4`} variant="outlined" />}
              {ghostsNeeded > 0 && <Chip color="warning" label={`${ghostsNeeded} ghost${ghostsNeeded > 1 ? 's' : ''}`} />}
            </Stack>
            {signupCount === 0 && <Alert severity="warning" sx={{ mb: 2 }}>No one has signed up yet.</Alert>}
            {ghostsNeeded > 0 && (
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary" gutterBottom>
                  The field ({signupCount}) isn't a multiple of 4, so it rounds up to {teamCount * 4} ({teamCount} teams)
                  with {ghostsNeeded} ghost{ghostsNeeded > 1 ? 's' : ''}. Pick which bucket each ghost goes in (one per bucket) —
                  that tier is one real player short and a draftable "Ghost" fills the gap. You can assign who the ghost is now or later.
                </Typography>
                <Stack direction="row" spacing={1}>
                  {ghostBuckets.map((b, i) => (
                    <FormControl key={i} size="small" sx={{ minWidth: 130 }}>
                      <InputLabel>{`Ghost ${i + 1} bucket`}</InputLabel>
                      <Select
                        label={`Ghost ${i + 1} bucket`}
                        value={b}
                        onChange={(e) => setGhostBuckets((prev) => prev.map((x, j) => (j === i ? (e.target.value as string) : x)))}
                      >
                        {BUCKET_OPTIONS.map((opt) => <MenuItem key={opt} value={opt}>Bucket {opt}</MenuItem>)}
                      </Select>
                    </FormControl>
                  ))}
                </Stack>
                {new Set(ghostBuckets).size !== ghostBuckets.length && (
                  <Typography variant="caption" color="error">Each ghost must be in a different bucket.</Typography>
                )}
              </Box>
            )}
            <Button
              variant="contained"
              disabled={busy || signupCount === 0 || (ghostsNeeded > 0 && new Set(ghostBuckets).size !== ghostsNeeded)}
              onClick={handleSetup}
            >
              {busy ? 'Setting up…' : 'Set Up Draft'}
            </Button>
          </CardContent>
        </Card>
      </Box>
    );
  }

  // ── Setup: review + randomize the captain order, then start ─────────────────
  if (state.status === 'setup') {
    return (
      <Box>
        {alert && <Alert severity={alert.severity} sx={{ mb: 2 }} onClose={() => setAlert(null)}>{alert.message}</Alert>}
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>Captain Draft Order</Typography>
            <Typography variant="body2" color="text.secondary" paragraph>
              Round 1 order (snakes each round). Re-roll until you're happy, then start the draft —
              once started, captains pick live and the order is locked.
            </Typography>
            <Stack spacing={0.5} sx={{ mb: 2 }}>
              {(state.draft_order || []).map((o) => (
                <Typography key={o.team_id} variant="body2">
                  <strong>{o.position}.</strong> {o.captain_name || o.team_name}
                </Typography>
              ))}
            </Stack>
            <Stack direction="row" spacing={1}>
              <Button variant="outlined" disabled={busy} onClick={handleRandomize}>
                {busy ? '…' : 'Randomize Order'}
              </Button>
              <Button variant="contained" disabled={busy} onClick={handleStartPicking}>
                {busy ? 'Starting…' : 'Start Draft'}
              </Button>
              <Button color="error" disabled={busy} onClick={handleReset} sx={{ ml: 'auto' }}>
                Reset
              </Button>
            </Stack>
          </CardContent>
        </Card>
        {ghostCard}
      </Box>
    );
  }

  // ── Draft board ─────────────────────────────────────────────────────────────
  const otc = state.on_the_clock;
  const otcAvailableBuckets = otc?.available_buckets ?? [];
  const unpickedBuckets = [...new Set((state.available || []).map((p) => p.bucket))].sort();
  const availableBuckets = otcAvailableBuckets.length > 0 ? otcAvailableBuckets : unpickedBuckets;

  // Group picks by team for a roster view.
  const teamRosters = new Map<string, Pick[]>();
  (state.picks || []).forEach((p) => {
    if (!teamRosters.has(p.team_id)) teamRosters.set(p.team_id, []);
    teamRosters.get(p.team_id)!.push(p);
  });

  // Order teams by upcoming pick order (snake-aware): each team's next
  // unfilled pick slot determines its place in line. Teams with no
  // remaining picks sort last, keeping their original draft position.
  const currentPickNumber = otc?.pick_number ?? Number.MAX_SAFE_INTEGER;
  const nextPickByTeam = new Map<string, number>();
  (state.picks || []).forEach((p) => {
    if (p.pick_number >= currentPickNumber && !nextPickByTeam.has(p.team_id)) {
      nextPickByTeam.set(p.team_id, p.pick_number);
    }
  });
  const orderedTeams = [...(state.teams || [])].sort((a, b) => {
    const aNext = nextPickByTeam.get(a.team_id) ?? Number.MAX_SAFE_INTEGER;
    const bNext = nextPickByTeam.get(b.team_id) ?? Number.MAX_SAFE_INTEGER;
    if (aNext !== bNext) return aNext - bNext;
    return a.position - b.position;
  });

  return (
    <Box>
      {alert && <Alert severity={alert.severity} sx={{ mb: 2 }} onClose={() => setAlert(null)}>{alert.message}</Alert>}

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Typography variant="h6">Draft Board</Typography>
            <Chip
              size="small"
              label={state.status === 'complete' ? 'Complete' : 'Active'}
              color={state.status === 'complete' ? 'default' : 'success'}
            />
            <Button size="small" color="error" disabled={busy} onClick={handleReset} sx={{ ml: 'auto' }}>
              Reset
            </Button>
            {state.status === 'active' && otc && (
              <Typography variant="body2" color="text.secondary">
                Round {otc.round_number} · Pick #{otc.pick_number} · Buckets left: {availableBuckets.join(', ') || '—'}
              </Typography>
            )}
          </Stack>
        </CardContent>
      </Card>

      {state.status === 'active' && otc && (
        <Card sx={{ mb: 2 }}>
          <CardContent>
            <Typography variant="subtitle1" gutterBottom>
              On the clock — pick from any unused bucket (admin can pick for this team)
            </Typography>
            {availableBuckets.length === 0 ? (
              <Typography variant="body2" color="text.secondary">No remaining buckets for this team.</Typography>
            ) : (
              <>
                <Tabs
                  value={selectedBucket}
                  onChange={(_, v) => setSelectedBucket(v)}
                  variant="scrollable"
                  scrollButtons="auto"
                  sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
                >
                  {availableBuckets.map((bucket) => (
                    <Tab key={bucket} value={bucket} label={`Bucket ${bucket}`} />
                  ))}
                </Tabs>
                {(() => {
                  const activeBucket = availableBuckets.includes(selectedBucket || '') ? (selectedBucket as string) : availableBuckets[0];
                  const bucketPlayers = (state.available || []).filter((p: AvailablePlayer) => p.bucket === activeBucket);
                  return bucketPlayers.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">No available players in Bucket {activeBucket}.</Typography>
                  ) : (
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      {bucketPlayers.map((p: AvailablePlayer) => (
                        <Button
                          key={p.draft_player_id}
                          size="small"
                          variant={p.is_ghost ? 'contained' : 'outlined'}
                          color={p.is_ghost ? 'warning' : 'primary'}
                          disabled={busy}
                          onClick={() => handlePick(p.draft_player_id)}
                        >
                          {p.name}{!p.is_ghost && p.index != null ? ` (${p.index})` : ''}
                        </Button>
                      ))}
                    </Stack>
                  );
                })()}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {ghostCard}

      <Grid container spacing={2}>
        {orderedTeams.map((team) => {
          const picks = [...(teamRosters.get(team.team_id) || [])].sort((a, b) => a.round_number - b.round_number);
          const isOnClock = otc?.team_id === team.team_id && state.status === 'active';
          const hasUpcomingPick = nextPickByTeam.has(team.team_id);
          const nextPickNumber = nextPickByTeam.get(team.team_id);
          const pickOrderLabel = state.status === 'active' && hasUpcomingPick && !isOnClock && nextPickNumber != null
            ? `Pick #${nextPickNumber}`
            : null;
          return (
            <Grid item xs={12} sm={6} md={4} key={team.team_id}>
              <Card variant="outlined" sx={isOnClock ? { borderColor: 'primary.main', borderWidth: 2 } : undefined}>
                <CardContent>
                  <Stack direction="row" spacing={1} alignItems="center">
                    <Typography variant="subtitle2">{team.team_name}</Typography>
                    {isOnClock && <Chip size="small" color="primary" label="On the clock" />}
                    {pickOrderLabel && <Chip size="small" variant="outlined" label={pickOrderLabel} />}
                  </Stack>
                  <Divider sx={{ my: 1 }} />
                  <Stack spacing={0.5}>
                    <Typography variant="body2">
                      ★ {team.captain_name || 'Captain'} <Typography component="span" variant="caption" color="text.secondary">(captain)</Typography>
                    </Typography>
                    {picks.map((p) => (
                      <Typography key={p.pick_number} variant="body2" color={p.player_name ? 'text.primary' : 'text.secondary'}>
                        {p.player_name || `— bucket ${p.bucket}, pending —`}
                      </Typography>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>
    </Box>
  );
};

export default TournamentDraftPanel;
