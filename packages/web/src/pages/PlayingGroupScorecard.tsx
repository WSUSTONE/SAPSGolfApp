import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Button, CircularProgress, Alert, Chip,
  Dialog, DialogTitle, DialogContent, DialogActions, Snackbar, Tooltip,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon, Lock as LockIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import { useAuth } from '../contexts/AuthContext';
import { computeStrokesOnHole } from '@saps-golf/core';

// ── types ─────────────────────────────────────────────────────────────────────

interface ScorecardPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  handicap_index: number | null;
  gross_score: number | null;
  net_score: number | null;
  hole_scores: Record<string, number> | null;
  tee_name?: string | null;
  tee_color?: string | null;
}

interface TeeBadgeProps {
  teeName: string | null | undefined;
  teeColor: string | null | undefined;
}

// Tee badge component - shows abbreviated tee name with color
const TeeBadge: React.FC<TeeBadgeProps> = ({ teeName, teeColor }) => {
  if (!teeName) return null;

  // Get abbreviated code
  const getCode = (name: string): string => {
    const lower = name.toLowerCase();
    if (lower.includes('light blue')) return 'LB';
    if (lower.includes('blue')) return 'B';
    if (lower.includes('grey') || lower.includes('gray')) return 'G';
    if (lower.includes('white')) return 'W';
    if (lower.includes('red')) return 'R';
    if (lower.includes('gold')) return 'Gd';
    if (lower.includes('black')) return 'Bk';
    return name.substring(0, 2).toUpperCase();
  };

  // Get color from tee color or derive from name
  const getColor = (name: string, color: string | null | undefined): string => {
    if (color) return color;
    const lower = name.toLowerCase();
    if (lower.includes('light blue')) return '#60a5fa'; // Light blue
    if (lower.includes('blue')) return '#1e40af'; // Dark blue
    if (lower.includes('grey') || lower.includes('gray')) return '#6b7280'; // Grey
    if (lower.includes('white')) return '#f3f4f6'; // White-ish
    if (lower.includes('red')) return '#dc2626'; // Red
    if (lower.includes('gold')) return '#d97706'; // Gold
    if (lower.includes('black')) return '#111827'; // Black
    return '#4b5563'; // Default gray
  };

  const code = getCode(teeName);
  const color = getColor(teeName, teeColor);
  const isLightBg = color.toLowerCase().includes('f3f4f6') || color.toLowerCase().includes('white');

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: 24,
        height: 24,
        borderRadius: '4px',
        backgroundColor: color,
        color: isLightBg ? '#374151' : '#ffffff',
        fontSize: '0.7rem',
        fontWeight: 700,
        border: `2px solid ${color}`,
        boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
        ml: 0.5,
      }}
      title={`Tee: ${teeName}`}
    >
      {code}
    </Box>
  );
};

interface CourseHole {
  hole_number: number;
  par: number;
  stroke_index: number;
}

// ── helpers ───────────────────────────────────────────────────────────────────

const fmtTeeTime = (t: string | null) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const period = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${period}`;
};

const netOnHole = (gross: number, ch: number, si: number) =>
  gross - computeStrokesOnHole(ch, si);

// ── component ─────────────────────────────────────────────────────────────────

const PlayingGroupScorecard: React.FC = () => {
  const { tournamentId, roundId, groupId } = useParams<{
    tournamentId: string; roundId: string; groupId: string;
  }>();
  const { supabase } = useSupabase();
  const { player: authPlayer } = useAuth();

  const [loading, setLoading] = useState(true);
  const [tournamentName, setTournamentName] = useState('');
  const [roundName, setRoundName] = useState('');
  const [teeTime, setTeeTime] = useState<string | null>(null);
  const [startingHole, setStartingHole] = useState(1);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [players, setPlayers] = useState<ScorecardPlayer[]>([]);
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [holeCount, setHoleCount] = useState(18);

  // Local editable inputs — keyed by `playerId-hole`
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [savingCell, setSavingCell] = useState<string | null>(null);

  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [snack, setSnack] = useState<{ msg: string; sev: 'success' | 'error' } | null>(null);

  const realtimeRef = useRef<any>(null);

  // ── data loading ────────────────────────────────────────────────────────────

  const loadScorecard = useCallback(async () => {
    if (!tournamentId || !roundId || !groupId) return;
    try {
      // Fetch tournament + round + group metadata in parallel
      const [tRes, rRes, gRes] = await Promise.all([
        (supabase as any).from('tournaments').select('name, hole_count').eq('id', tournamentId).single(),
        (supabase as any).from('tournament_rounds').select('name, round_number, course_id').eq('id', roundId).single(),
        (supabase as any).from('tournament_playing_groups').select('tee_time, starting_hole, is_submitted').eq('id', groupId).single(),
      ]);

      const t = tRes.data;
      const r = rRes.data;
      const g = gRes.data;

      if (t) { setTournamentName(t.name); setHoleCount(t.hole_count ?? 18); }
      if (r) setRoundName(r.name ?? `Round ${r.round_number}`);
      if (g) { setTeeTime(g.tee_time); setStartingHole(g.starting_hole ?? 1); setIsSubmitted(g.is_submitted); }

      // Resolve course_id: round overrides tournament
      const courseId = r?.course_id ?? tRes.data?.course_id;
      if (courseId) {
        const { data: holes } = await (supabase as any)
          .from('course_data')
          .select('hole_number, par, stroke_index')
          .eq('course_id', courseId)
          .order('hole_number');
        setCourseHoles(holes ?? []);
      }

      // Fetch scorecard via RPC (respects visibility gate)
      const { data: sc } = await (supabase as any).rpc('get_playing_group_scorecard', {
        p_group_id: groupId,
      });
      if (sc?.players) {
        const sorted = [...sc.players].sort((a: ScorecardPlayer, b: ScorecardPlayer) =>
          a.player_name.localeCompare(b.player_name)
        );

        // Fetch tee assignments for these players
        const playerIds = sorted.map((p: ScorecardPlayer) => p.player_id);
        const { data: teeData } = await (supabase as any)
          .from('tournament_players')
          .select('player_id, tee_assignment, tees(name, color)')
          .eq('tournament_id', tournamentId)
          .in('player_id', playerIds);

        // Merge tee data with players
        const playersWithTees = sorted.map((p: ScorecardPlayer) => {
          const teeRow = teeData?.find((t: any) => t.player_id === p.player_id);
          return {
            ...p,
            tee_name: teeRow?.tee_assignment ?? teeRow?.tees?.name ?? null,
            tee_color: teeRow?.tees?.color ?? null,
          };
        });

        setPlayers(playersWithTees);
        // Sync local inputs with DB state
        const newInputs: Record<string, string> = {};
        playersWithTees.forEach((p: ScorecardPlayer) => {
          if (p.hole_scores) {
            Object.entries(p.hole_scores).forEach(([hole, gross]) => {
              newInputs[`${p.player_id}-${hole}`] = String(gross);
            });
          }
        });
        setInputs(newInputs);
      }
    } catch (err) {
      console.error('Error loading scorecard:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, roundId, groupId, supabase]);

  useEffect(() => { loadScorecard(); }, [loadScorecard]);

  // ── realtime subscription ────────────────────────────────────────────────────

  useEffect(() => {
    if (!groupId) return;
    const channel = (supabase as any)
      .channel(`playing_group_scorecard_${groupId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tournament_scores',
          filter: `playing_group_id=eq.${groupId}`,
        },
        () => { loadScorecard(); }
      )
      .subscribe();
    realtimeRef.current = channel;
    return () => { (supabase as any).removeChannel(channel); };
  }, [groupId, supabase, loadScorecard]);

  // ── derived state ─────────────────────────────────────────────────────────--

  const holeMap = useMemo(() => {
    const m: Record<number, CourseHole> = {};
    courseHoles.forEach(h => { m[h.hole_number] = h; });
    return m;
  }, [courseHoles]);

  const holes = useMemo(
    () => Array.from({ length: holeCount }, (_, i) => i + 1),
    [holeCount]
  );

  const courseHandicap = (p: ScorecardPlayer): number =>
    Math.round(Math.max(0, p.handicap_index ?? 0));

  const playerGrossTotal = (p: ScorecardPlayer): number | null => {
    let total = 0;
    for (const h of holes) {
      const v = inputs[`${p.player_id}-${h}`];
      if (!v || isNaN(Number(v))) return null;
      total += Number(v);
    }
    return total;
  };

  const playerNetTotal = (p: ScorecardPlayer): number | null => {
    const gross = playerGrossTotal(p);
    if (gross === null) return null;
    let strokes = 0;
    const ch = courseHandicap(p);
    holes.forEach(h => {
      const hole = holeMap[h];
      if (hole) strokes += computeStrokesOnHole(ch, hole.stroke_index);
    });
    return gross - strokes;
  };

  const allHolesFilled = useMemo(() => {
    if (players.length === 0) return false;
    return players.every(p =>
      holes.every(h => {
        const v = inputs[`${p.player_id}-${h}`];
        return v !== undefined && v !== '' && !isNaN(Number(v));
      })
    );
  }, [players, holes, inputs]);

  const callerInGroup = useMemo(() =>
    players.some(p => p.player_id === authPlayer?.id),
    [players, authPlayer]
  );

  // ── score entry ──────────────────────────────────────────────────────────────

  const handleCellChange = (playerId: string, hole: number, value: string) => {
    setInputs(prev => ({ ...prev, [`${playerId}-${hole}`]: value }));
  };

  const handleCellBlur = async (playerId: string, hole: number) => {
    const raw = inputs[`${playerId}-${hole}`];
    if (!raw || isNaN(Number(raw)) || Number(raw) <= 0) return;
    const gross = Math.round(Number(raw));
    const key = `${playerId}-${hole}`;
    setSavingCell(key);
    try {
      const { data, error } = await (supabase as any).rpc('upsert_b3o4_hole_score', {
        p_group_id: groupId,
        p_player_id: playerId,
        p_hole: hole,
        p_gross: gross,
      });
      if (error || !data?.success) {
        throw new Error(data?.message ?? error?.message ?? 'Save failed');
      }
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error saving score', sev: 'error' });
    } finally {
      setSavingCell(null);
    }
  };

  // ── submit ────────────────────────────────────────────────────────────────────

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const { data, error } = await (supabase as any).rpc('submit_playing_group', {
        p_group_id: groupId,
      });
      if (error || !data?.success) {
        throw new Error(data?.message ?? error?.message ?? 'Submit failed');
      }
      setIsSubmitted(true);
      setSubmitDialogOpen(false);
      setSnack({ msg: 'Scorecard submitted!', sev: 'success' });
      await loadScorecard();
    } catch (err: any) {
      setSnack({ msg: err.message ?? 'Error submitting', sev: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  // ── render ────────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  const readOnly = isSubmitted || !callerInGroup;

  return (
    <Box sx={{ p: { xs: 1, sm: 3 } }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2, flexWrap: 'wrap' }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to={`/tournaments/${tournamentId}`}
          size="small"
        >
          Back
        </Button>
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6">{tournamentName}</Typography>
          <Typography variant="body2" color="text.secondary">
            {roundName}
            {teeTime && ` · Tee ${fmtTeeTime(teeTime)}`}
            {` · Hole ${startingHole}`}
          </Typography>
        </Box>
        {isSubmitted && (
          <Chip icon={<LockIcon />} label="Submitted" color="success" size="small" />
        )}
      </Box>

      {!callerInGroup && !isSubmitted && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You are not in this group. Scores will be visible after the group submits.
        </Alert>
      )}

      {/* Scorecard table */}
      <Paper elevation={2} sx={{ mb: 2 }}>
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: holeCount * 52 + 200 }}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.100' }}>
                <TableCell sx={{ minWidth: 140, position: 'sticky', left: 0, bgcolor: 'grey.100', zIndex: 1, fontWeight: 'bold' }}>
                  Player
                </TableCell>
                {holes.map(h => (
                  <TableCell key={h} align="center" sx={{ minWidth: 48, px: 0.5, fontWeight: 'bold' }}>
                    {h}
                  </TableCell>
                ))}
                <TableCell align="center" sx={{ minWidth: 52, fontWeight: 'bold' }}>Gross</TableCell>
                <TableCell align="center" sx={{ minWidth: 52, fontWeight: 'bold' }}>Net</TableCell>
              </TableRow>
              {/* Par row */}
              {courseHoles.length > 0 && (
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'grey.50', zIndex: 1, fontSize: '0.7rem', color: 'text.secondary' }}>
                    Par / SI
                  </TableCell>
                  {holes.map(h => {
                    const hole = holeMap[h];
                    return (
                      <TableCell key={h} align="center" sx={{ px: 0.5, fontSize: '0.7rem', color: 'text.secondary', lineHeight: 1.2 }}>
                        {hole ? (
                          <>
                            <div>{hole.par}</div>
                            <div style={{ opacity: 0.6 }}>{hole.stroke_index}</div>
                          </>
                        ) : '—'}
                      </TableCell>
                    );
                  })}
                  <TableCell align="center" sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
                    {courseHoles.slice(0, holeCount).reduce((s, h) => s + h.par, 0) || '—'}
                  </TableCell>
                  <TableCell />
                </TableRow>
              )}
            </TableHead>
            <TableBody>
              {players.map((p, pIdx) => {
                const ch = courseHandicap(p);
                const grossTotal = playerGrossTotal(p);
                const netTotal = playerNetTotal(p);
                return (
                  <TableRow key={p.player_id} sx={{ bgcolor: pIdx % 2 === 0 ? 'transparent' : 'grey.50' }}>
                    <TableCell sx={{ position: 'sticky', left: 0, bgcolor: pIdx % 2 === 0 ? 'background.paper' : 'grey.50', zIndex: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <Typography variant="body2" fontWeight="medium" noWrap>{p.player_name}</Typography>
                        <TeeBadge teeName={p.tee_name} teeColor={p.tee_color} />
                      </Box>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {p.team_name ?? 'No team'} · +{ch}
                      </Typography>
                    </TableCell>
                    {holes.map(h => {
                      const key = `${p.player_id}-${h}`;
                      const gross = inputs[key];
                      const grossNum = gross && !isNaN(Number(gross)) ? Number(gross) : null;
                      const hole = holeMap[h];
                      const net = grossNum !== null && hole
                        ? netOnHole(grossNum, ch, hole.stroke_index)
                        : null;
                      const isSaving = savingCell === key;
                      return (
                        <TableCell key={h} align="center" sx={{ px: 0.25, py: 0.5 }}>
                          {readOnly ? (
                            <Box sx={{ textAlign: 'center' }}>
                              <Typography variant="body2">{grossNum ?? '—'}</Typography>
                              {net !== null && (
                                <Typography variant="caption" color="text.secondary">{net}</Typography>
                              )}
                            </Box>
                          ) : (
                            <Tooltip
                              title={net !== null ? `Net: ${net}` : ''}
                              placement="top"
                              arrow
                            >
                              <TextField
                                value={gross ?? ''}
                                onChange={e => handleCellChange(p.player_id, h, e.target.value)}
                                onBlur={() => handleCellBlur(p.player_id, h)}
                                onKeyDown={e => {
                                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                                }}
                                inputProps={{
                                  style: { textAlign: 'center', padding: '4px 2px', fontSize: '0.85rem' },
                                  min: 1, max: 20,
                                }}
                                sx={{
                                  width: 38,
                                  '& .MuiOutlinedInput-root': {
                                    bgcolor: isSaving ? 'action.selected' : undefined,
                                  },
                                }}
                                size="small"
                                type="number"
                                disabled={isSaving}
                              />
                            </Tooltip>
                          )}
                        </TableCell>
                      );
                    })}
                    {/* Totals */}
                    <TableCell align="center">
                      <Typography variant="body2" fontWeight="bold">
                        {grossTotal ?? '—'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Typography variant="body2" color="primary" fontWeight="bold">
                        {netTotal ?? '—'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Submit section */}
      {!readOnly && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 2 }}>
          {!allHolesFilled && (
            <Typography variant="caption" color="text.secondary">
              Fill in all holes for all players to unlock submit
            </Typography>
          )}
          <Button
            variant="contained"
            color="success"
            size="large"
            disabled={!allHolesFilled}
            onClick={() => setSubmitDialogOpen(true)}
          >
            Submit Scorecard
          </Button>
        </Box>
      )}

      {/* Submit confirmation dialog */}
      <Dialog open={submitDialogOpen} onClose={() => !submitting && setSubmitDialogOpen(false)}>
        <DialogTitle>Submit Scorecard?</DialogTitle>
        <DialogContent>
          <Typography>
            This will lock the scorecard for all players in this group. Scores will be
            visible to the rest of the field and cannot be edited.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSubmitDialogOpen(false)} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="success"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? <CircularProgress size={20} /> : 'Confirm Submit'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={!!snack}
        autoHideDuration={4000}
        onClose={() => setSnack(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snack?.sev ?? 'info'} onClose={() => setSnack(null)}>
          {snack?.msg}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default PlayingGroupScorecard;
