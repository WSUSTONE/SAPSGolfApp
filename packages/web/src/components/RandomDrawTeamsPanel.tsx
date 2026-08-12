import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Tabs, Tab, Button, Table, TableBody, TableCell,
  TableHead, TableRow, Chip, Dialog, DialogTitle, DialogContent, DialogActions,
  TextField, IconButton, Stack, Tooltip, CircularProgress, MenuItem,
  Select, InputLabel, FormControl, SelectChangeEvent,
  ToggleButton, ToggleButtonGroup, TableContainer,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import { useTheme } from '@mui/material';
import { alpha } from '@mui/material/styles';
import ShuffleIcon from '@mui/icons-material/Shuffle';
import GroupsIcon from '@mui/icons-material/Groups';
import {
  computeRandomDrawTeamScore,
  computeStrokesOnHole,
  RandomDrawHole,
  RandomDrawPlayerInput,
  RandomDrawScoringMode,
  RandomDrawTeamScoreResult,
} from '@saps-golf/core';
import { useSupabase } from '../contexts/SupabaseContext';
import { useAuth } from '../contexts/AuthContext';

interface RoundPlayer {
  player_id: string;
  player_name: string;
  handicap_index: number | null;
  course_handicap: number | null;
  hole_scores: Record<string, number> | null;
}
interface RoundHole { hole_number: number; par: number; stroke_index: number; }
interface RoundData { holes: RoundHole[]; players: RoundPlayer[]; }

interface GameSlot {
  bucket_index: number;
  player_id: string | null;
  player_name: string | null;
  handicap_index: number | null;
}
interface GameTeam {
  team_id: string;
  team_index: number;
  slots: GameSlot[];
}
interface Game {
  id: string;
  name: string;
  team_size: number;
  scoring_mode: RandomDrawScoringMode;
  best_of_count: number | null;
  visible_to_players?: boolean;
}

const MODE_LABELS: Record<RandomDrawScoringMode, string> = {
  best_net: 'Best Net (mini best-ball)',
  gross_sum: 'Gross Sum',
  best_x_of_y_net: 'Best X of Y Net (per hole)',
};

interface Props {
  tournamentId: string;
  roundId: string;
  allowManage?: boolean;
  /** Round name to display in the panel title. */
  roundName?: string;
}

export default function RandomDrawTeamsPanel({ tournamentId, roundId, allowManage = false, roundName }: Props) {
  const supabase = useSupabase();
  const { isAdmin: hasAdminRole, adminModeEnabled } = useAuth();
  const canManage = allowManage && hasAdminRole && adminModeEnabled;

  const [loading, setLoading] = useState(true);
  const [roundData, setRoundData] = useState<RoundData | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  const [teamsByGame, setTeamsByGame] = useState<Record<string, GameTeam[]>>({});
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createTeamSize, setCreateTeamSize] = useState('3');
  const [createMode, setCreateMode] = useState<RandomDrawScoringMode>('best_net');
  const [createBestOf, setCreateBestOf] = useState('2');

  const [ghostTarget, setGhostTarget] = useState<{ teamId: string; bucketIndex: number } | null>(null);
  const [ghostPlayerId, setGhostPlayerId] = useState('');
  const [viewMode, setViewMode] = useState<'standings' | 'scorecard'>('standings');
  const [scorecardTeamIdx, setScorecardTeamIdx] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, gRes] = await Promise.all([
        // Reuses the skins read: it already returns exactly what's needed
        // (course handicap + per-hole gross) for everyone in the round's field.
        (supabase as any).rpc('get_round_field_scores', { p_round_id: roundId }),
        (supabase as any).rpc('get_random_draw_games', { p_round_id: roundId }),
      ]);
      if (dRes.error) console.error('get_round_field_scores failed:', dRes.error);
      setRoundData(dRes.data ?? { holes: [], players: [] });
      const gameRows: Game[] = (gRes.data ?? []).map((g: any) => ({
        id: g.id,
        name: g.name,
        team_size: g.team_size,
        scoring_mode: g.scoring_mode,
        best_of_count: g.best_of_count,
        visible_to_players: g.visible_to_players ?? false,
      }));
      setGames(gameRows);

      const teamsResults = await Promise.all(
        gameRows.map((g) => (supabase as any).rpc('get_random_draw_teams', { p_game_id: g.id }))
      );
      const nextTeams: Record<string, GameTeam[]> = {};
      gameRows.forEach((g, i) => { nextTeams[g.id] = teamsResults[i]?.data ?? []; });
      setTeamsByGame(nextTeams);
    } catch (e) {
      console.error('Error loading random draw teams:', e);
    } finally {
      setLoading(false);
    }
  }, [supabase, roundId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab > games.length - 1) setTab(Math.max(0, games.length - 1)); }, [games.length, tab]);

  const playerById = useMemo(() => {
    const m = new Map<string, RoundPlayer>();
    (roundData?.players ?? []).forEach((p) => m.set(p.player_id, p));
    return m;
  }, [roundData]);

  const holes: RandomDrawHole[] = useMemo(
    () => (roundData?.holes ?? []).map((h) => ({ holeNumber: h.hole_number, strokeIndex: h.stroke_index })),
    [roundData],
  );

  const fieldByIndex = useMemo(
    () => [...(roundData?.players ?? [])].sort(
      (a, b) => (a.handicap_index ?? 99) - (b.handicap_index ?? 99) || a.player_name.localeCompare(b.player_name),
    ),
    [roundData],
  );

  const visibleGames = canManage ? games : games.filter(g => g.visible_to_players);
  const activeGame = visibleGames[tab] ?? null;
  const activeTeams = activeGame ? (teamsByGame[activeGame.id] ?? []) : [];

  // Mirrors the server's bucket split in admin_generate_random_draw_teams:
  // balanced buckets (sizes differ by at most 1), remainder assigned to the
  // lowest-index buckets first, over the handicap-sorted field.
  const bucketRanges = useMemo(() => {
    const n = fieldByIndex.length;
    const teamSize = activeGame?.team_size ?? 0;
    if (!teamSize || !n) return [] as { start: number; end: number }[];
    const base = Math.floor(n / teamSize);
    const remainder = n % teamSize;
    const ranges: { start: number; end: number }[] = [];
    let cursor = 0;
    for (let b = 0; b < teamSize; b++) {
      const size = base + (b < remainder ? 1 : 0);
      ranges.push({ start: cursor, end: cursor + size });
      cursor += size;
    }
    return ranges;
  }, [fieldByIndex, activeGame]);

  const ghostBucketPlayers = useMemo(() => {
    if (!ghostTarget) return fieldByIndex;
    const range = bucketRanges[ghostTarget.bucketIndex];
    if (!range) return fieldByIndex;
    return fieldByIndex.slice(range.start, range.end);
  }, [ghostTarget, bucketRanges, fieldByIndex]);

  const teamResults = useMemo(() => {
    if (!activeGame) return [];
    return activeTeams.map((team) => {
      const realPlayers: RandomDrawPlayerInput[] = team.slots
        .filter((s) => s.player_id)
        .map((s) => {
          const p = playerById.get(s.player_id!);
          return {
            playerId: s.player_id!,
            name: s.player_name ?? p?.player_name ?? 'Unknown',
            courseHandicap: p?.course_handicap ?? null,
            grossByHole: (p?.hole_scores ?? {}) as Record<number, number>,
          };
        });
      const result = computeRandomDrawTeamScore(realPlayers, holes, activeGame.scoring_mode, activeGame.best_of_count);
      return { team, result };
    });
  }, [activeGame, activeTeams, playerById, holes]);

  const rankedTeamResults = useMemo(() => {
    return [...teamResults].sort((a, b) => {
      if (a.result.score === null && b.result.score === null) return 0;
      if (a.result.score === null) return 1;
      if (b.result.score === null) return -1;
      return a.result.score - b.result.score;
    });
  }, [teamResults]);

  // ── admin actions ───────────────────────────────────────────────────────────
  const openCreate = () => {
    setCreateName('');
    setCreateTeamSize('3');
    setCreateMode('best_net');
    setCreateBestOf('2');
    setCreateOpen(true);
  };

  const createGame = async () => {
    if (!createName.trim()) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_create_random_draw_game', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
        p_name: createName.trim(),
        p_team_size: Number(createTeamSize) || 3,
        p_scoring_mode: createMode,
        p_best_of_count: createMode === 'best_x_of_y_net' ? (Number(createBestOf) || null) : null,
      });
      setCreateOpen(false);
      await load();
      setTab(games.length);
    } finally { setBusy(false); }
  };

  const renameGame = async (g: Game) => {
    const name = window.prompt('Rename game', g.name);
    if (!name || name === g.name) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_update_random_draw_game', { p_game_id: g.id, p_name: name });
      await load();
    } finally { setBusy(false); }
  };

  const deleteGame = async (g: Game) => {
    if (!window.confirm(`Delete "${g.name}"? This removes the game and its generated teams.`)) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_delete_random_draw_game', { p_game_id: g.id });
      await load();
    } finally { setBusy(false); }
  };

  const toggleVisibility = async (g: Game) => {
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_set_random_draw_game_visibility', {
        p_game_id: g.id, p_visible: !g.visible_to_players,
      });
      await load();
    } finally { setBusy(false); }
  };

  const generateTeams = async (g: Game) => {
    const isRegenerate = (teamsByGame[g.id]?.length ?? 0) > 0;
    if (isRegenerate && !window.confirm('Re-drawing teams will replace the current teams. Continue?')) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_generate_random_draw_teams', { p_game_id: g.id });
      await load();
    } catch (e: any) {
      window.alert(e?.message ?? 'Failed to generate teams');
    } finally { setBusy(false); }
  };

  const openGhostPicker = (teamId: string, bucketIndex: number, currentPlayerId: string | null) => {
    setGhostTarget({ teamId, bucketIndex });
    setGhostPlayerId(currentPlayerId ?? '');
  };

  const saveGhost = async () => {
    if (!ghostTarget) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_set_random_draw_slot_player', {
        p_team_id: ghostTarget.teamId,
        p_bucket_index: ghostTarget.bucketIndex,
        p_player_id: ghostPlayerId || null,
      });
      setGhostTarget(null);
      await load();
    } finally { setBusy(false); }
  };

  if (loading) {
    return allowManage ? <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={24} /></Box> : null;
  }

  if (!canManage && visibleGames.length === 0) return null;

  const noField = (roundData?.players.length ?? 0) === 0;

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <GroupsIcon fontSize="small" /> Random Draw Teams{roundName ? ` — ${roundName}` : ''}
        </Typography>
      </Stack>

      {canManage && games.length === 0 ? (
        <Box sx={{ py: 2 }}>
          <Typography color="text.secondary" variant="body2">
            {canManage
              ? 'No random draw games yet. Create one and draw the teams.'
              : 'No random draw games have been set up for this round.'}
          </Typography>
          {canManage && (
            <Button startIcon={<AddIcon />} size="small" sx={{ mt: 1 }} onClick={openCreate} disabled={busy}>
              New random draw game
            </Button>
          )}
        </Box>
      ) : (
        <>
          <Stack direction="row" alignItems="center" sx={{ mt: 1 }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minHeight: 40 }}>
              {visibleGames.map((g) => <Tab key={g.id} label={g.name} sx={{ minHeight: 40 }} />)}
            </Tabs>
            {canManage && (
              <Tooltip title="New random draw game">
                <IconButton size="small" onClick={openCreate} disabled={busy}><AddIcon /></IconButton>
              </Tooltip>
            )}
          </Stack>

          {activeGame && (
            <Box sx={{ mt: 1.5 }}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                {activeGame.team_size}-player teams
                {' · '}{MODE_LABELS[activeGame.scoring_mode]}
                {activeGame.scoring_mode === 'best_x_of_y_net' && activeGame.best_of_count
                  ? ` (best ${activeGame.best_of_count} of ${activeGame.team_size})` : ''}
              </Typography>

              {canManage && (
                <Stack direction="row" spacing={1} sx={{ mb: 1.5 }} alignItems="center" flexWrap="wrap">
                  <Button size="small" startIcon={<ShuffleIcon />} onClick={() => generateTeams(activeGame)} disabled={busy}>
                    {activeTeams.length > 0 ? 'Re-draw Teams' : 'Draw Teams'}
                  </Button>
                  <Button size="small" onClick={() => renameGame(activeGame)}>Rename</Button>
                  <Button size="small" color="error" startIcon={<DeleteIcon />} onClick={() => deleteGame(activeGame)}>Delete</Button>
                  <Button
                    size="small"
                    color={activeGame.visible_to_players ? 'success' : 'warning'}
                    variant={activeGame.visible_to_players ? 'contained' : 'outlined'}
                    onClick={() => toggleVisibility(activeGame)}
                    disabled={busy}
                  >
                    {activeGame.visible_to_players ? 'Published' : 'Publish'}
                  </Button>
                </Stack>
              )}
              {!canManage && !activeGame.visible_to_players && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  (Not yet published)
                </Typography>
              )}

              {activeTeams.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                  No teams drawn yet{canManage ? ' — use "Draw Teams" above.' : '.'}
                </Typography>
              ) : (
                <>
                  <ToggleButtonGroup
                    value={viewMode}
                    exclusive
                    size="small"
                    onChange={(_, v) => v && setViewMode(v)}
                    sx={{ mb: 1.5 }}
                  >
                    <ToggleButton value="standings">Standings</ToggleButton>
                    {(activeGame.scoring_mode === 'best_x_of_y_net' || activeGame.scoring_mode === 'best_net') && (
                      <ToggleButton value="scorecard">Scorecard</ToggleButton>
                    )}
                  </ToggleButtonGroup>

                  {viewMode === 'standings' ? (
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Team</TableCell>
                          <TableCell>Players</TableCell>
                          <TableCell align="right">Score</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {rankedTeamResults.map(({ team, result }, rank) => (
                          <TableRow key={team.team_id} hover>
                            <TableCell>
                              {rank === 0 && result.score !== null
                                ? <Chip size="small" color="success" label={`Team ${team.team_index + 1}`} />
                                : `Team ${team.team_index + 1}`}
                            </TableCell>
                            <TableCell>
                              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                {team.slots.map((slot) => (
                                  slot.player_id ? (
                                    <Chip
                                      key={slot.bucket_index}
                                      size="small"
                                      variant="outlined"
                                      label={`${slot.player_name}${slot.handicap_index != null ? ` (${slot.handicap_index})` : ''}`}
                                      onClick={canManage ? () => openGhostPicker(team.team_id, slot.bucket_index, slot.player_id) : undefined}
                                    />
                                  ) : (
                                    <Chip
                                      key={slot.bucket_index}
                                      size="small"
                                      variant="outlined"
                                      color="warning"
                                      label="Ghost — open"
                                      onClick={canManage ? () => openGhostPicker(team.team_id, slot.bucket_index, null) : undefined}
                                    />
                                  )
                                ))}
                              </Stack>
                            </TableCell>
                            <TableCell align="right">
                              {result.score !== null
                                ? <Typography variant="body2" fontWeight={600}>{result.score}</Typography>
                                : <Typography variant="body2" color="text.secondary">—</Typography>}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  ) : (
                    <RandomDrawScorecardBreakdown
                      teams={rankedTeamResults}
                      holes={holes}
                      playerById={playerById}
                      game={activeGame}
                      selectedIdx={scorecardTeamIdx}
                      onSelectIdx={setScorecardTeamIdx}
                    />
                  )}
                </>
              )}
            </Box>
          )}
        </>
      )}

      {noField && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          No players are assigned to this round yet (generate playing groups first).
        </Typography>
      )}

      {/* Create game dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>New Random Draw Teams game</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField label="Game name" value={createName} onChange={(e) => setCreateName(e.target.value)} autoFocus fullWidth />
            <TextField
              label="Players per team (buckets)"
              type="number"
              inputProps={{ min: 2, max: 8 }}
              value={createTeamSize}
              onChange={(e) => setCreateTeamSize(e.target.value)}
              fullWidth
            />
            <FormControl fullWidth>
              <InputLabel id="rd-mode-label">Scoring mode</InputLabel>
              <Select
                labelId="rd-mode-label"
                label="Scoring mode"
                value={createMode}
                onChange={(e: SelectChangeEvent) => setCreateMode(e.target.value as RandomDrawScoringMode)}
              >
                <MenuItem value="best_net">{MODE_LABELS.best_net}</MenuItem>
                <MenuItem value="gross_sum">{MODE_LABELS.gross_sum}</MenuItem>
                <MenuItem value="best_x_of_y_net">{MODE_LABELS.best_x_of_y_net}</MenuItem>
              </Select>
            </FormControl>
            {createMode === 'best_x_of_y_net' && (
              <TextField
                label={`Best how many of ${createTeamSize || 'Y'}?`}
                type="number"
                inputProps={{ min: 1, max: Number(createTeamSize) || 8 }}
                value={createBestOf}
                onChange={(e) => setCreateBestOf(e.target.value)}
                fullWidth
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={createGame} disabled={busy || !createName.trim()}>Create</Button>
        </DialogActions>
      </Dialog>

      {/* Ghost slot picker */}
      <Dialog open={!!ghostTarget} onClose={() => setGhostTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>
          Assign player to slot
          {ghostTarget && (
            <Typography variant="body2" color="text.secondary">
              Bucket {ghostTarget.bucketIndex + 1} of {activeGame?.team_size ?? '—'}
            </Typography>
          )}
        </DialogTitle>
        <DialogContent dividers>
          <Table size="small">
            <TableBody>
              <TableRow
                hover
                onClick={() => setGhostPlayerId('')}
                sx={{ cursor: 'pointer', bgcolor: ghostPlayerId === '' ? 'action.selected' : undefined }}
              >
                <TableCell colSpan={2}><em>Leave open (no player)</em></TableCell>
              </TableRow>
              {ghostBucketPlayers.map((p) => (
                <TableRow
                  key={p.player_id}
                  hover
                  onClick={() => setGhostPlayerId(p.player_id)}
                  sx={{ cursor: 'pointer', bgcolor: ghostPlayerId === p.player_id ? 'action.selected' : undefined }}
                >
                  <TableCell>{p.player_name}</TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" color="text.secondary">{p.handicap_index ?? '—'}</Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGhostTarget(null)}>Cancel</Button>
          <Button variant="contained" onClick={saveGhost} disabled={busy}>Save</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}

/* ── Scorecard breakdown sub-view ─────────────────────────────────────────── */

interface ScorecardBreakdownProps {
  teams: { team: GameTeam; result: RandomDrawTeamScoreResult }[];
  holes: RandomDrawHole[];
  playerById: Map<string, RoundPlayer>;
  game: Game;
  selectedIdx: number;
  onSelectIdx: (n: number) => void;
}

function RandomDrawScorecardBreakdown({ teams, holes, playerById, game, selectedIdx, onSelectIdx }: ScorecardBreakdownProps) {
  const theme = useTheme();
  const safeIdx = Math.min(selectedIdx, teams.length - 1);
  const { team, result } = teams[safeIdx] ?? teams[0] ?? { team: null, result: null };
  if (!team || !result) return <Typography variant="body2">No data.</Typography>;

  const realPlayers: RandomDrawPlayerInput[] = team.slots
    .filter((s) => s.player_id)
    .map((s) => {
      const p = playerById.get(s.player_id!);
      return {
        playerId: s.player_id!,
        name: s.player_name ?? p?.player_name ?? 'Unknown',
        courseHandicap: p?.course_handicap ?? null,
        grossByHole: (p?.hole_scores ?? {}) as Record<number, number>,
      };
    });

  const holeResults = result.holes ?? [];
  const bestOf = game.best_of_count ?? 1;

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ mb: 1.5, flexWrap: 'wrap', gap: 0.5 }}>
        {teams.map(({ team: t, result: r }, i) => (
          <Chip
            key={t.team_id}
            size="small"
            label={`Team ${t.team_index + 1}${r.score !== null ? ` (${r.score})` : ''}`}
            color={i === safeIdx ? 'primary' : 'default'}
            onClick={() => onSelectIdx(i)}
          />
        ))}
      </Stack>

      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
        {game.scoring_mode === 'best_net'
          ? 'Best net per hole (1 of {n} counted). Cells show gross/net. Highlighted = counted toward team total.'.replace('{n}', String(realPlayers.length))
          : `Best ${bestOf} of ${realPlayers.length} net per hole. Cells show gross/net. Highlighted = counted toward team total.`}
      </Typography>

      <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 2 }}>Player</TableCell>
              {holes.map((h) => (
                <TableCell key={h.holeNumber} align="center" sx={{ minWidth: 36 }}>
                  <Box>{h.holeNumber}</Box>
                  <Typography variant="caption" color="text.secondary">{h.strokeIndex}</Typography>
                </TableCell>
              ))}
              <TableCell align="center" sx={{ fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.08), position: 'sticky' }}>Total</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {realPlayers.map((p) => {
              const pTotal = result.playerTotals.find((pt) => pt.playerId === p.playerId);
              return (
                <TableRow key={p.playerId}>
                  <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1, fontWeight: 600 }}>
                    <Tooltip title={`CH: ${p.courseHandicap ?? 0}`}>
                      <span>{p.name}</span>
                    </Tooltip>
                  </TableCell>
                  {holes.map((hole, hi) => {
                    const gross = p.grossByHole[hole.holeNumber];
                    const hasGross = gross !== null && gross !== undefined && !Number.isNaN(Number(gross));
                    const strokes = computeStrokesOnHole(p.courseHandicap ?? 0, hole.strokeIndex);
                    const net = hasGross ? Number(gross) - strokes : null;
                    const hr = holeResults[hi];
                    const countedSet = new Set(hr?.countedPlayerIds ?? []);
                    const isCounted = countedSet.has(p.playerId);
                    return (
                      <TableCell
                        key={hole.holeNumber}
                        align="center"
                        sx={{
                          bgcolor: isCounted ? alpha(theme.palette.success.main, 0.18) : undefined,
                          fontWeight: isCounted ? 700 : 400,
                        }}
                      >
                        {hasGross ? (
                          <Box sx={{ lineHeight: 1.1 }}>
                            <Typography variant="caption" color="text.disabled" component="span">{Number(gross)}</Typography>
                            <Typography variant="caption" color="text.primary" component="span">/{net}</Typography>
                          </Box>
                        ) : '—'}
                      </TableCell>
                    );
                  })}
                  <TableCell align="center" sx={{ fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.08) }}>
                    {pTotal ? pTotal.net : '—'}
                  </TableCell>
                </TableRow>
              );
            })}
            <TableRow sx={{ borderTop: '2px solid', borderColor: 'divider' }}>
              <TableCell sx={{ position: 'sticky', left: 0, bgcolor: alpha(theme.palette.primary.main, 0.12), fontWeight: 700 }}>
                Team
              </TableCell>
              {holeResults.map((hr) => (
                <TableCell key={hr?.holeNumber} align="center" sx={{ fontWeight: 700, bgcolor: alpha(theme.palette.primary.main, 0.08) }}>
                  {hr?.teamTotal !== null && hr?.teamTotal !== undefined ? hr.teamTotal : '—'}
                </TableCell>
              ))}
              <TableCell align="center" sx={{ fontWeight: 700, fontSize: '1.1em', bgcolor: alpha(theme.palette.primary.main, 0.12) }}>
                {result.score ?? '—'}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}
