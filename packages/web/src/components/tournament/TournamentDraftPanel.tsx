import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Box,
  Paper,
  Card,
  CardContent,
  Typography,
  Button,
  Alert,
  Chip,
  Stack,
  CircularProgress,
  Grid,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Tabs,
  Tab,
} from '@mui/material';
import {
  CheckCircle as CheckIcon,
  RadioButtonUnchecked as EmptyIcon,
  Person as PlayerIcon,
  EmojiEvents as TrophyIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAuth } from '../../contexts/AuthContext';

const BUCKET_OPTIONS = ['A', 'B', 'C'];

// Bucket color mirrors the league draft's PositionBadge concept, applied to
// the A/B/C tiers instead of numeric round positions.
const BUCKET_COLOR: Record<string, 'primary' | 'secondary' | 'warning'> = {
  A: 'primary',
  B: 'secondary',
  C: 'warning',
};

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
  const { player, isAdmin: hasAdminRole, adminModeEnabled } = useAuth();
  const canAdmin = !!hasAdminRole && !!adminModeEnabled;
  const myPlayerId = player?.id ?? null;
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
  const ghostCard = canAdmin && state?.exists && (state.ghosts?.length ?? 0) > 0 ? (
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
    if (!canAdmin) {
      return (
        <Card>
          <CardContent>
            <Typography variant="h6" gutterBottom>Draft not started</Typography>
            <Typography variant="body2" color="text.secondary">
              The admin hasn't started the draft yet. Once it begins, captains pick here in turn.
            </Typography>
          </CardContent>
        </Card>
      );
    }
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
            {canAdmin ? (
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
            ) : (
              <Typography variant="body2" color="text.secondary">Waiting for the admin to start the draft…</Typography>
            )}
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

  // Who can pick: an admin (drives any team) or the captain currently on the clock.
  const myTurn = state.status === 'active' && !!otc && otc.captain_player_id === myPlayerId;
  const canPick = canAdmin || myTurn;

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

  const isCompleted = state.status === 'complete';

  // The player's own team (captain or drafted onto it), for "your roster"
  // highlighting — mirrors the league board's myTeam/isTeamCaptain concept.
  const myTeam = (state.teams || []).find((t) =>
    t.captain_player_id === myPlayerId
    || (teamRosters.get(t.team_id) || []).some((p) => p.player_id === myPlayerId)
  );
  const isTeamCaptain = myTeam?.captain_player_id === myPlayerId;

  // Picks (across all teams) until my team's next turn — same idea as the
  // league board's "picks until my turn", but computed directly from pick
  // numbers since free-bucket choice doesn't follow a fixed snake slot.
  const picksUntilMyTurn = (myTeam && isTeamCaptain && state.status === 'active' && !isCompleted && nextPickByTeam.has(myTeam.team_id))
    ? nextPickByTeam.get(myTeam.team_id)! - currentPickNumber
    : null;

  return (
    <Box>
      {alert && <Alert severity={alert.severity} sx={{ mb: 2 }} onClose={() => setAlert(null)}>{alert.message}</Alert>}

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            <Typography variant="h6">Draft Board</Typography>
            <Chip
              size="small"
              label={isCompleted ? 'Complete' : 'Active'}
              color={isCompleted ? 'default' : 'success'}
            />
            {canAdmin && (
              <Button size="small" color="error" disabled={busy} onClick={handleReset} sx={{ ml: 'auto' }}>
                Reset
              </Button>
            )}
            {state.status === 'active' && otc && (
              <Typography variant="body2" color="text.secondary">
                Round {otc.round_number} · Pick #{otc.pick_number} · Buckets left: {availableBuckets.join(', ') || '—'}
              </Typography>
            )}
          </Stack>
        </CardContent>
      </Card>

      {/* Turn status + pick panel + your roster — mirrors the league board's
          three-up status row. Only shown for the captain-on-the-clock or an
          admin (observers get a plain status line further down). */}
      {((myTeam && isTeamCaptain) || canAdmin) && !isCompleted && (
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={12} md={3}>
            <Paper sx={{ p: 2, bgcolor: canAdmin && !myTeam ? 'secondary.main' : (myTurn ? 'success.main' : 'info.light'), color: 'white' }}>
              <Typography variant="overline" sx={{ opacity: 0.9 }}>
                {canAdmin && !myTeam ? 'ADMIN MODE' : (myTurn ? 'YOUR TURN!' : picksUntilMyTurn == null && isTeamCaptain ? 'Your Team' : 'Your Next Pick')}
              </Typography>
              <Typography variant="h4" fontWeight="bold">
                {canAdmin && !myTeam
                  ? 'ANY'
                  : myTurn
                    ? 'NOW'
                    : picksUntilMyTurn == null
                      ? 'Done'
                      : `${picksUntilMyTurn} pick${picksUntilMyTurn !== 1 ? 's' : ''}`}
              </Typography>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                {canAdmin && !myTeam ? 'Can make picks for any team' : `Pick ${otc?.pick_number ?? '—'} of ${(state.picks || []).length}`}
              </Typography>
            </Paper>
          </Grid>

          <Grid item xs={12} md={5}>
            {state.status === 'active' && otc && canPick ? (
              <Paper sx={{ p: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  {myTurn ? 'Pick from any unused bucket' : 'Pick for the team on the clock (any unused bucket)'}
                </Typography>
                {availableBuckets.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">No remaining buckets for this team.</Typography>
                ) : (
                  <>
                    <Tabs
                      value={availableBuckets.includes(selectedBucket || '') ? selectedBucket : availableBuckets[0]}
                      onChange={(_, v) => setSelectedBucket(v)}
                      variant="scrollable"
                      scrollButtons="auto"
                      sx={{ mb: 1, borderBottom: 1, borderColor: 'divider', minHeight: 36 }}
                    >
                      {availableBuckets.map((bucket) => {
                        const count = (state.available || []).filter((p: AvailablePlayer) => p.bucket === bucket).length;
                        return (
                          <Tab key={bucket} value={bucket} label={`Bucket ${bucket} (${count})`} sx={{ minHeight: 36 }} />
                        );
                      })}
                    </Tabs>
                    {(() => {
                      const activeBucket = availableBuckets.includes(selectedBucket || '') ? (selectedBucket as string) : availableBuckets[0];
                      const bucketPlayers = (state.available || []).filter((p: AvailablePlayer) => p.bucket === activeBucket);
                      return bucketPlayers.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">No available players in Bucket {activeBucket}.</Typography>
                      ) : (
                        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ maxHeight: 180, overflowY: 'auto' }}>
                          {bucketPlayers.map((p: AvailablePlayer) => (
                            <Button
                              key={p.draft_player_id}
                              size="small"
                              variant={p.is_ghost ? 'contained' : 'outlined'}
                              color={p.is_ghost ? 'warning' : 'primary'}
                              disabled={busy}
                              onClick={() => handlePick(p.draft_player_id)}
                              startIcon={<PlayerIcon fontSize="small" />}
                            >
                              {p.name}{!p.is_ghost && p.index != null ? ` (${p.index})` : ''}
                            </Button>
                          ))}
                        </Stack>
                      );
                    })()}
                  </>
                )}
              </Paper>
            ) : (
              <Paper sx={{ p: 2, bgcolor: 'grey.100' }}>
                <Typography variant="overline" color="text.secondary">Pick</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2, fontStyle: 'italic' }}>
                  Waiting for your turn...
                </Typography>
              </Paper>
            )}
          </Grid>

          <Grid item xs={12} md={4}>
            {myTeam ? (
              <Paper sx={{ p: 2 }}>
                <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                  {myTeam.team_name} - Your Roster
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                  {BUCKET_OPTIONS.map((bucket) => {
                    const pick = (teamRosters.get(myTeam.team_id) || []).find((p) => p.bucket === bucket);
                    return (
                      <Chip
                        key={bucket}
                        icon={<PlayerIcon />}
                        label={`${bucket}: ${pick?.player_name || 'TBD'}`}
                        size="small"
                        color={pick ? BUCKET_COLOR[bucket] : 'default'}
                        variant={pick ? 'filled' : 'outlined'}
                      />
                    );
                  })}
                </Box>
              </Paper>
            ) : otc && (
              <Paper sx={{ p: 2, bgcolor: 'secondary.light' }}>
                <Typography variant="subtitle2" color="text.secondary" gutterBottom>
                  Current Pick: {(state.teams || []).find((t) => t.team_id === otc.team_id)?.team_name || 'Team'}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                  Admin: select a player to make the pick for this team
                </Typography>
              </Paper>
            )}
          </Grid>
        </Grid>
      )}

      {/* Status line for observers (not a captain, not admin) */}
      {!myTeam && !canAdmin && !isCompleted && otc && (
        <Alert severity="info" icon={<TrophyIcon />} sx={{ mb: 3 }}>
          <Typography variant="subtitle1" fontWeight="bold">
            Current Pick: {(state.teams || []).find((t) => t.team_id === otc.team_id)?.team_name || 'Team'}
          </Typography>
          <Typography variant="body2">
            Pick {otc.pick_number} of {(state.picks || []).length}
          </Typography>
        </Alert>
      )}

      {isCompleted && (
        <Alert severity="success" sx={{ mb: 3 }}>
          <Typography variant="subtitle1" fontWeight="bold">Draft Complete! 🎉</Typography>
          <Typography variant="body2">All teams have been filled. Good luck in the tournament!</Typography>
        </Alert>
      )}

      {ghostCard}

      {/* Draft board — team columns, one per team, with a fixed A/B/C roster
          slot layout (bucket choice is free, so slots are keyed by bucket
          rather than round number). */}
      <Paper sx={{ p: 2, overflowX: 'auto' }}>
        <Typography variant="h6" gutterBottom>Draft Board</Typography>
        <Box sx={{ display: 'flex', gap: 2, minWidth: 'max-content' }}>
          {orderedTeams.map((team) => {
            const picks = teamRosters.get(team.team_id) || [];
            const isCurrentTeam = otc?.team_id === team.team_id && state.status === 'active';
            const isMyTeamColumn = myTeam?.team_id === team.team_id;
            const hasUpcomingPick = nextPickByTeam.has(team.team_id);
            const nextPickNumber = nextPickByTeam.get(team.team_id);
            const pickOrderLabel = state.status === 'active' && hasUpcomingPick && !isCurrentTeam && nextPickNumber != null
              ? `Pick #${nextPickNumber}`
              : null;

            return (
              <Box
                key={team.team_id}
                sx={{
                  minWidth: 220,
                  border: '2px solid',
                  borderColor: isMyTeamColumn ? 'success.main' : (isCurrentTeam ? 'primary.main' : 'divider'),
                  borderRadius: 1,
                  bgcolor: isMyTeamColumn ? 'success.light' : (isCurrentTeam ? 'primary.light' : 'background.paper'),
                  p: 1,
                }}
              >
                <Box sx={{
                  display: 'flex', alignItems: 'center', gap: 1, mb: 1, p: 1,
                  bgcolor: isMyTeamColumn ? 'success.main' : (isCurrentTeam ? 'primary.main' : 'grey.100'),
                  borderRadius: 1,
                }}>
                  <Typography
                    variant="subtitle2"
                    fontWeight="bold"
                    color={(isMyTeamColumn || isCurrentTeam) ? 'white' : 'text.primary'}
                    sx={{ flex: 1 }}
                  >
                    {team.team_name}{isMyTeamColumn && ' (You)'}
                  </Typography>
                  {(isCurrentTeam || isMyTeamColumn) && <TrophyIcon fontSize="small" sx={{ color: 'white' }} />}
                </Box>

                {pickOrderLabel && <Chip size="small" variant="outlined" label={pickOrderLabel} sx={{ mb: 1 }} />}

                {/* Captain slot */}
                <Box sx={{ p: 1.5, mb: 1, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderRadius: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                    <CheckIcon fontSize="small" color="success" />
                    <Typography variant="caption" color="text.secondary">Captain</Typography>
                  </Box>
                  <Typography variant="body2" fontWeight="bold">★ {team.captain_name || 'Captain'}</Typography>
                </Box>

                {/* Bucket A/B/C slots */}
                {BUCKET_OPTIONS.map((bucket) => {
                  const pick = picks.find((p) => p.bucket === bucket);
                  return (
                    <Box
                      key={bucket}
                      sx={{
                        p: 1.5, mb: 1,
                        bgcolor: pick ? 'background.paper' : 'action.hover',
                        border: '1px solid', borderColor: 'divider', borderRadius: 1,
                        minHeight: 60, display: 'flex', flexDirection: 'column', justifyContent: 'center',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                        {pick ? <CheckIcon fontSize="small" color="success" /> : <EmptyIcon fontSize="small" />}
                        <Chip label={`Bucket ${bucket}`} size="small" color={BUCKET_COLOR[bucket]} variant="outlined" sx={{ height: 18, fontSize: 11 }} />
                      </Box>
                      {pick ? (
                        <Typography variant="body2" fontWeight="bold">
                          {pick.player_name || 'Unknown'}
                        </Typography>
                      ) : (
                        <Typography variant="caption" color="text.disabled" fontStyle="italic">
                          Not picked yet
                        </Typography>
                      )}
                    </Box>
                  );
                })}
              </Box>
            );
          })}
        </Box>
      </Paper>
    </Box>
  );
};

export default TournamentDraftPanel;
