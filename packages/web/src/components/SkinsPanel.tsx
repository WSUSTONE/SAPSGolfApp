import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, ToggleButton, ToggleButtonGroup, Tabs, Tab, Button,
  Table, TableBody, TableCell, TableHead, TableRow, Chip, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Checkbox, IconButton, Divider,
  Stack, Tooltip, CircularProgress,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/DeleteOutline';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import { computeSkins, SkinsMode, SkinsPlayerInput, SkinsHole } from '@saps-golf/core';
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
interface RoundSkinsData { holes: RoundHole[]; players: RoundPlayer[]; }
interface SkinsGame { id: string; name: string; player_ids: string[]; visible_to_players?: boolean; }

interface Props {
  tournamentId: string;
  roundId: string;
  /** Whether admin management controls may be shown (still requires admin mode). */
  allowManage?: boolean;
  /** Round name to display in the panel title. */
  roundName?: string;
}

export default function SkinsPanel({ tournamentId, roundId, allowManage = false, roundName }: Props) {
  const supabase = useSupabase();
  const { isAdmin: hasAdminRole, adminModeEnabled } = useAuth();
  const canManage = allowManage && hasAdminRole && adminModeEnabled;

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<RoundSkinsData | null>(null);
  const [games, setGames] = useState<SkinsGame[]>([]);
  const [mode, setMode] = useState<SkinsMode>('gross');
  const [carryover, setCarryover] = useState(true);
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState(false);

  // roster editor
  const [rosterOpen, setRosterOpen] = useState(false);
  const [rosterGame, setRosterGame] = useState<SkinsGame | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [threshold, setThreshold] = useState('10');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, gRes] = await Promise.all([
        (supabase as any).rpc('get_round_field_scores', { p_round_id: roundId }),
        (supabase as any).rpc('get_skins_games', { p_round_id: roundId }),
      ]);
      setData(dRes.data ?? { holes: [], players: [] });
      setGames((gRes.data ?? []).map((g: any) => ({ id: g.id, name: g.name, player_ids: g.player_ids ?? [], visible_to_players: g.visible_to_players ?? false })));
    } catch (e) {
      console.error('Error loading skins:', e);
    } finally {
      setLoading(false);
    }
  }, [supabase, roundId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (tab > games.length - 1) setTab(Math.max(0, games.length - 1)); }, [games.length, tab]);

  const playerById = useMemo(() => {
    const m = new Map<string, RoundPlayer>();
    (data?.players ?? []).forEach(p => m.set(p.player_id, p));
    return m;
  }, [data]);

  const holes: SkinsHole[] = useMemo(
    () => (data?.holes ?? []).map(h => ({ holeNumber: h.hole_number, strokeIndex: h.stroke_index })),
    [data],
  );

  const visibleGames = canManage ? games : games.filter(g => g.visible_to_players);
  const activeGame = visibleGames[tab] ?? null;

  const result = useMemo(() => {
    if (!activeGame || !data) return null;
    const roster: SkinsPlayerInput[] = activeGame.player_ids
      .map(id => playerById.get(id))
      .filter((p): p is RoundPlayer => !!p)
      .map(p => ({
        playerId: p.player_id,
        name: p.player_name,
        courseHandicap: p.course_handicap,
        grossByHole: (p.hole_scores ?? {}) as Record<number, number>,
      }));
    return computeSkins(roster, holes, mode, carryover);
  }, [activeGame, data, playerById, holes, mode, carryover]);

  // ── admin actions ───────────────────────────────────────────────────────────
  const createGame = async () => {
    const name = window.prompt('Name this skins game (e.g. "Low Index Skins")');
    if (!name) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_create_skins_game', {
        p_tournament_id: tournamentId, p_round_id: roundId, p_name: name,
      });
      await load();
      setTab(games.length); // jump to the new game
    } finally { setBusy(false); }
  };

  const renameGame = async (g: SkinsGame) => {
    const name = window.prompt('Rename skins game', g.name);
    if (!name || name === g.name) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_rename_skins_game', { p_game_id: g.id, p_name: name });
      await load();
    } finally { setBusy(false); }
  };

  const deleteGame = async (g: SkinsGame) => {
    if (!window.confirm(`Delete "${g.name}"? This removes the game and its roster (scores are untouched).`)) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_delete_skins_game', { p_game_id: g.id });
      await load();
    } finally { setBusy(false); }
  };

  const toggleVisibility = async (g: SkinsGame) => {
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_set_skins_game_visibility', {
        p_game_id: g.id, p_visible: !g.visible_to_players,
      });
      await load();
    } finally { setBusy(false); }
  };

  const openRoster = (g: SkinsGame) => {
    setRosterGame(g);
    setSelected(new Set(g.player_ids));
    setRosterOpen(true);
  };

  const saveRoster = async () => {
    if (!rosterGame) return;
    setBusy(true);
    try {
      await (supabase as any).rpc('admin_set_skins_game_players', {
        p_game_id: rosterGame.id, p_player_ids: [...selected],
      });
      setRosterOpen(false);
      await load();
    } finally { setBusy(false); }
  };

  // roster editor helpers
  const fieldByIndex = useMemo(
    () => [...(data?.players ?? [])].sort(
      (a, b) => (a.handicap_index ?? 99) - (b.handicap_index ?? 99) || a.player_name.localeCompare(b.player_name),
    ),
    [data],
  );
  const toggleSel = (id: string) =>
    setSelected(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const selectBucket = (low: boolean) => {
    const thr = Number(threshold);
    if (Number.isNaN(thr)) return;
    setSelected(new Set(
      fieldByIndex
        .filter(p => low ? (p.handicap_index ?? 99) <= thr : (p.handicap_index ?? -99) > thr)
        .map(p => p.player_id),
    ));
  };

  if (loading) {
    // In pure read-only contexts (e.g. per-round on tournament details) stay
    // invisible until we know there's something to show.
    return allowManage ? <Box sx={{ p: 3, textAlign: 'center' }}><CircularProgress size={24} /></Box> : null;
  }

  // Read-only with no games configured: render nothing rather than an empty card.
  if (!canManage && visibleGames.length === 0) return null;

  const noField = (data?.players.length ?? 0) === 0;

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <EmojiEventsIcon fontSize="small" /> Skins{roundName ? ` — ${roundName}` : ''}
        </Typography>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          <ToggleButtonGroup size="small" exclusive value={mode} onChange={(_, v) => v && setMode(v)}>
            <ToggleButton value="gross">Gross</ToggleButton>
            <ToggleButton value="net">Net</ToggleButton>
          </ToggleButtonGroup>
          <ToggleButtonGroup size="small" exclusive value={carryover ? 'carryover' : 'individual'} onChange={(_, v) => v && setCarryover(v === 'carryover')}>
            <ToggleButton value="carryover">Carryover</ToggleButton>
            <ToggleButton value="individual">Individual</ToggleButton>
          </ToggleButtonGroup>
        </Stack>
      </Stack>

      {canManage && games.length === 0 ? (
        <Box sx={{ py: 2 }}>
          <Typography color="text.secondary" variant="body2">
            {canManage
              ? 'No skins games yet. Create one and pick its players.'
              : 'No skins games have been set up for this round.'}
          </Typography>
          {canManage && (
            <Button startIcon={<AddIcon />} size="small" sx={{ mt: 1 }} onClick={createGame} disabled={busy}>
              New skins game
            </Button>
          )}
        </Box>
      ) : (
        <>
          <Stack direction="row" alignItems="center" sx={{ mt: 1 }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minHeight: 40 }}>
              {visibleGames.map(g => <Tab key={g.id} label={`${g.name} (${g.player_ids.length})`} sx={{ minHeight: 40 }} />)}
            </Tabs>
            {canManage && (
              <Tooltip title="New skins game">
                <IconButton size="small" onClick={createGame} disabled={busy}><AddIcon /></IconButton>
              </Tooltip>
            )}
          </Stack>

          {activeGame && result && (
            <Box sx={{ mt: 1.5 }}>
              {canManage && (
                <Stack direction="row" spacing={1} sx={{ mb: 1 }} alignItems="center" flexWrap="wrap">
                  <Button size="small" startIcon={<EditIcon />} onClick={() => openRoster(activeGame)}>Players</Button>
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

              {activeGame.player_ids.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
                  No players in this game yet{canManage ? ' — use "Players" to pick who\'s in.' : '.'}
                </Typography>
              ) : (
                <>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    {result.totalSkinsAwarded} skin{result.totalSkinsAwarded === 1 ? '' : 's'} awarded
                    {result.carriedAtEnd > 0 && ` · ${result.carriedAtEnd} still in the pot (carryover)`}
                    {` · ${mode === 'net' ? 'net' : 'gross'} · ${carryover ? 'carryover' : 'individual'}`}
                  </Typography>

                  {/* Totals */}
                  <Table size="small" sx={{ mb: 2 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Player</TableCell>
                        <TableCell align="center">Skins</TableCell>
                        <TableCell>Holes won</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {result.totals.map(t => (
                        <TableRow key={t.playerId} hover>
                          <TableCell>{t.name}</TableCell>
                          <TableCell align="center">
                            {t.skins > 0
                              ? <Chip size="small" color="success" label={t.skins} />
                              : <Typography variant="body2" color="text.secondary">0</Typography>}
                          </TableCell>
                          <TableCell>
                            {t.holesWon.length
                              ? t.holesWon.map(h => <Chip key={h} size="small" variant="outlined" label={h} sx={{ mr: 0.5 }} />)
                              : <Typography variant="body2" color="text.secondary">—</Typography>}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>

                  {/* Hole-by-hole */}
                  <Box sx={{ overflowX: 'auto' }}>
                    <Table size="small" sx={{ minWidth: result.holes.length * 52 }}>
                      <TableHead>
                        <TableRow>
                          {result.holes.map(h => <TableCell key={h.holeNumber} align="center" sx={{ px: 0.5 }}>{h.holeNumber}</TableCell>)}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        <TableRow>
                          {result.holes.map(h => {
                            let label = '—', color: any = 'text.secondary';
                            if (!h.complete) { label = '·'; }
                            else if (h.winnerName) {
                              label = h.winnerName.split(' ')[0];
                              color = 'success.main';
                            } else { label = 'push'; color = 'warning.main'; }
                            return (
                              <TableCell key={h.holeNumber} align="center" sx={{ px: 0.5 }}>
                                <Tooltip title={
                                  h.winnerName
                                    ? `${h.winnerName} — ${h.skinsAtStake} skin${h.skinsAtStake === 1 ? '' : 's'} (best ${h.bestScore})`
                                    : (h.complete ? `Push${h.skinsAtStake > 1 ? ` — ${h.skinsAtStake} carrying` : ''}` : 'Not yet complete')
                                }>
                                  <Box>
                                    <Typography variant="caption" sx={{ color, fontWeight: h.winnerName ? 600 : 400, display: 'block', lineHeight: 1.1 }}>
                                      {label}
                                    </Typography>
                                    {h.complete && h.skinsAtStake > 1 && (
                                      <Typography variant="caption" sx={{ color: 'warning.main', fontSize: 10 }}>×{h.skinsAtStake}</Typography>
                                    )}
                                  </Box>
                                </Tooltip>
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      </TableBody>
                    </Table>
                  </Box>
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

      {/* Roster editor */}
      <Dialog open={rosterOpen} onClose={() => setRosterOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{rosterGame?.name} — pick players ({selected.size})</DialogTitle>
        <DialogContent dividers>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }} flexWrap="wrap">
            <Button size="small" onClick={() => setSelected(new Set(fieldByIndex.map(p => p.player_id)))}>All</Button>
            <Button size="small" onClick={() => setSelected(new Set())}>None</Button>
            <Divider orientation="vertical" flexItem />
            <TextField
              size="small" label="Index" value={threshold} onChange={e => setThreshold(e.target.value)}
              sx={{ width: 80 }}
            />
            <Button size="small" onClick={() => selectBucket(true)}>≤ Low pool</Button>
            <Button size="small" onClick={() => selectBucket(false)}>&gt; High pool</Button>
          </Stack>
          <Table size="small">
            <TableBody>
              {fieldByIndex.map(p => (
                <TableRow key={p.player_id} hover onClick={() => toggleSel(p.player_id)} sx={{ cursor: 'pointer' }}>
                  <TableCell padding="checkbox">
                    <Checkbox checked={selected.has(p.player_id)} size="small" />
                  </TableCell>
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
          <Button onClick={() => setRosterOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={saveRoster} disabled={busy}>Save ({selected.size})</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
