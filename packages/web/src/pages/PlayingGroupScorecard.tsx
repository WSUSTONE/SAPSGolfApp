import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Button, CircularProgress, Alert, Chip,
  Dialog, DialogTitle, DialogContent, DialogActions, Snackbar, Tooltip,
} from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { Lock as LockIcon, Groups as GroupsIcon, Visibility as VisibilityIcon, VisibilityOff as VisibilityOffIcon, Leaderboard as LeaderboardIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import { useAuth } from '../contexts/AuthContext';
import MainHero from '../components/common/MainHero';
import { computeStrokesOnHole } from '@saps-golf/core';
import GrossScore from '../components/GrossScore';
import PlayerLink from '../components/PlayerLink';
import { useComboTeeSources } from '../hooks/useComboTeeSources';
import { ComboHoleDot } from '../components/ComboHoleDot';

// ── types ─────────────────────────────────────────────────────────────────────

interface ScorecardPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  ghost_for_team_id?: string | null;
  ghost_for_team_name?: string | null;
  handicap_index: number | null;
  gross_score: number | null;
  net_score: number | null;
  hole_scores: Record<string, number> | null;
  tee_name?: string | null;
  tee_color?: string | null;
  best_ball_team_id?: number | null;
  tee_id?: string | null;
  tee_slope?: number | null;
  tee_rating?: number | null;
  tee_par_total?: number | null;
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
  const supabase = useSupabase();
  const muiTheme = useTheme();
  const { player: authPlayer, adminModeEnabled } = useAuth();
  const [isAdmin, setIsAdmin] = useState(false);
  const [roundDate, setRoundDate] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [tournamentName, setTournamentName] = useState('');
  const [tournamentScoringType, setTournamentScoringType] = useState<string | null>(null);
  const [roundName, setRoundName] = useState('');
  const [teeTime, setTeeTime] = useState<string | null>(null);
  const [startingHole, setStartingHole] = useState(1);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [players, setPlayers] = useState<ScorecardPlayer[]>([]);
  const [companionGroupIds, setCompanionGroupIds] = useState<string[]>([]); // away players' groups — realtime subscriptions
  const [liveTeamIds, setLiveTeamIds] = useState<string[]>([]); // teams resolved across groups (split-team live scoring)
  const [playerGroupMap, setPlayerGroupMap] = useState<Record<string, string>>({}); // playerId -> groupId
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  // Combo-tee per-hole tee-box dots (only render for players on a combo tee).
  const comboTeeIds = useMemo(() => players.map(p => p.tee_id ?? null), [players]);
  const combo = useComboTeeSources(comboTeeIds);
  const [defaultTee, setDefaultTee] = useState<{ slope: number; rating: number; par_total: number } | null>(null);
  const [holeCount, setHoleCount] = useState(18);

  // Local editable inputs — keyed by `playerId-hole`
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [savingCell, setSavingCell] = useState<string | null>(null);

  const [submitDialogOpen, setSubmitDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [snack, setSnack] = useState<{ msg: string; sev: 'success' | 'error' } | null>(null);
  const [showGhostScores, setShowGhostScores] = useState<boolean>(() => {
    try { return localStorage.getItem('bb_show_ghost_scores') !== 'false'; } catch { return true; }
  });

  const toggleGhostScores = () => {
    setShowGhostScores(prev => {
      const next = !prev;
      try { localStorage.setItem('bb_show_ghost_scores', String(next)); } catch {}
      return next;
    });
  };

  const realtimeRef = useRef<any>(null);

  // ── data loading ────────────────────────────────────────────────────────────

  const loadScorecard = useCallback(async () => {
    if (!tournamentId || !roundId || !groupId) return;
    try {
      // Fetch tournament + round + group metadata in parallel
      const [tRes, rRes, gRes, icRes] = await Promise.all([
        (supabase as any).from('tournaments').select('name, scoring_type').eq('id', tournamentId).single(),
        (supabase as any).from('tournament_rounds').select('name, round_number, course_id, date, scoring_type').eq('id', roundId).single(),
        (supabase as any).from('tournament_playing_groups').select('tee_time, starting_hole, is_submitted').eq('id', groupId).single(),
        (supabase as any).from('tournament_individual_configs').select('hole_count').eq('tournament_id', tournamentId).maybeSingle(),
      ]);

      const t = tRes.data;
      const r = rRes.data;
      const g = gRes.data;
      const ic = icRes.data;

      // Per-round scoring override wins over the tournament's type, so an
      // individual round inside a team tournament scores as individual (no
      // best-ball allowance / team aggregation).
      const effType = (r?.scoring_type || t?.scoring_type) ?? null;
      if (t) { setTournamentName(t.name); setTournamentScoringType(effType); }
      setHoleCount(ic?.hole_count === '9' ? 9 : 18);
      if (r) { setRoundName(r.name ?? `Round ${r.round_number}`); setRoundDate(r.date ?? null); }
      if (g) { setTeeTime(g.tee_time); setStartingHole(g.starting_hole ?? 1); setIsSubmitted(g.is_submitted); }

      // Resolve course_id: round overrides tournament
      const courseId = r?.course_id ?? tRes.data?.course_id;
      if (courseId) {
        const { data: tees } = await (supabase as any)
          .rpc('get_course_tees', { p_course_id: courseId });
        if (tees?.[0]) setDefaultTee(tees[0]);

        // Use the first (highest-rated) tee for Par/SI row as default
        const primaryTeeId = tees?.[0]?.id;
        if (primaryTeeId) {
          const { data: holes } = await (supabase as any)
            .rpc('get_course_holes', { p_course_id: courseId, p_tee_id: primaryTeeId });
          setCourseHoles(holes ?? []);
        }
      }

      // ── Resolve split teams across groups (best_ball_2) ─────────────────────
      // The entry table is THIS group's players (editable). For the caller's own
      // team — or every team in the group, for admins — pull any teammates who
      // are playing in a *different* group via get_team_live_scorecard, so a
      // 2-man team split across tee times shows one live combined best ball.
      const isBB2 = effType === 'best_ball_2';

      const localRes = await (supabase as any)
        .rpc('get_playing_group_scorecard', { p_group_id: groupId });
      const localPlayers: ScorecardPlayer[] = localRes.data?.players ?? [];

      const pgMap: Record<string, string> = {};
      localPlayers.forEach(p => { pgMap[p.player_id] = groupId; });

      const awayPlayers: ScorecardPlayer[] = [];
      let teamIdsToResolve: string[] = [];
      if (isBB2) {
        const localTeamIds = [...new Set(localPlayers.map(p => p.team_id).filter(Boolean) as string[])];
        const myTeamId = localPlayers.find(p => p.player_id === authPlayer?.id)?.team_id ?? null;
        teamIdsToResolve = isAdmin ? localTeamIds : (myTeamId ? [myTeamId] : []);

        if (teamIdsToResolve.length > 0) {
          const teamResults = await Promise.all(
            teamIdsToResolve.map(tid =>
              (supabase as any).rpc('get_team_live_scorecard', { p_team_id: tid, p_round_id: roundId })
            )
          );
          teamResults.forEach((res: any) => {
            (res.data?.players ?? []).forEach((p: any) => {
              if (pgMap[p.player_id]) return; // already a local (editable) player
              awayPlayers.push(p as ScorecardPlayer);
              pgMap[p.player_id] = p.playing_group_id ?? 'away';
            });
          });
        }
      }

      // Away players' groups feed the realtime subscription (best-effort instant
      // updates); the periodic poll covers cases where RLS blocks delivery.
      const awayGroupIds = [...new Set(
        awayPlayers
          .map(p => pgMap[p.player_id])
          .filter(gid => gid && gid !== groupId && gid !== 'away')
      )] as string[];
      setCompanionGroupIds(awayGroupIds);
      setLiveTeamIds(teamIdsToResolve);
      setPlayerGroupMap(pgMap);

      const allRawPlayers: ScorecardPlayer[] = [...localPlayers, ...awayPlayers];

      if (allRawPlayers.length > 0) {
        const sorted = [...allRawPlayers].sort((a, b) => {
          if (a.team_name !== b.team_name) return (a.team_name ?? '').localeCompare(b.team_name ?? '');
          return a.player_name.localeCompare(b.player_name);
        });

        setPlayers(sorted);
        const newInputs: Record<string, string> = {};
        sorted.forEach((p: ScorecardPlayer) => {
          if (p.hole_scores) {
            Object.entries(p.hole_scores).forEach(([hole, gross]) => {
              newInputs[`${p.player_id}-${hole}`] = String(gross);
            });
          }
        });
        setInputs(newInputs);
      } else {
        setPlayers([]);
      }
    } catch (err) {
      console.error('Error loading scorecard:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, roundId, groupId, supabase, authPlayer?.id, isAdmin]);

  useEffect(() => { loadScorecard(); }, [loadScorecard]);

  useEffect(() => {
    if (!authPlayer?.id) return;
    (supabase as any)
      .from('admins')
      .select('player_id')
      .eq('player_id', authPlayer.id)
      .maybeSingle()
      .then(({ data }: any) => setIsAdmin(!!data));
  }, [authPlayer?.id, supabase]);

  // ── realtime subscription ────────────────────────────────────────────────────

  useEffect(() => {
    if (!groupId) return;
    const allIds = [groupId, ...companionGroupIds];
    let ch = (supabase as any).channel(`playing_group_scorecard_${groupId}`);
    allIds.forEach(gid => {
      ch = ch.on('postgres_changes', {
        event: '*', schema: 'public', table: 'tournament_scores',
        filter: `playing_group_id=eq.${gid}`,
      }, () => { loadScorecard(); });
    });
    ch.subscribe();
    realtimeRef.current = ch;
    return () => { (supabase as any).removeChannel(ch); };
  }, [groupId, companionGroupIds, supabase, loadScorecard]);

  // Periodic refresh of away (different-group) teammates' scores — the fallback
  // for when cross-group realtime isn't delivered. Only away players' cells are
  // updated; local in-progress edits are never clobbered.
  const refreshAwayScores = useCallback(async () => {
    if (!roundId || liveTeamIds.length === 0) return;
    try {
      const teamResults = await Promise.all(
        liveTeamIds.map(tid =>
          (supabase as any).rpc('get_team_live_scorecard', { p_team_id: tid, p_round_id: roundId })
        )
      );
      const updates: Record<string, string> = {};
      teamResults.forEach((res: any) => {
        (res.data?.players ?? []).forEach((p: any) => {
          if ((p.playing_group_id ?? 'away') === groupId) return; // skip local (editable) players
          if (p.hole_scores) {
            Object.entries(p.hole_scores).forEach(([hole, gross]) => {
              updates[`${p.player_id}-${hole}`] = String(gross);
            });
          }
        });
      });
      if (Object.keys(updates).length > 0) {
        setInputs(prev => ({ ...prev, ...updates }));
      }
    } catch {
      /* best-effort */
    }
  }, [roundId, groupId, liveTeamIds, supabase]);

  useEffect(() => {
    if (isSubmitted || liveTeamIds.length === 0) return;
    const hasAway = players.some(p => (playerGroupMap[p.player_id] ?? groupId) !== groupId);
    if (!hasAway) return;
    const id = window.setInterval(() => { refreshAwayScores(); }, 25000);
    return () => window.clearInterval(id);
  }, [isSubmitted, liveTeamIds, players, playerGroupMap, groupId, refreshAwayScores]);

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

  const isBestBall2 = tournamentScoringType === 'best_ball_2';

  // USGA course handicap: (index × slope / 113) + (rating - par)
  // SAPS indexes are 9-hole; double to 18-hole before calculating.
  // For best_ball_2: apply 85% allowance.
  const courseHandicap = (p: ScorecardPlayer): number => {
    const idx = (p.handicap_index ?? 0) * 2;
    const slope = p.tee_slope ?? defaultTee?.slope ?? 113;
    const rating = p.tee_rating ?? defaultTee?.rating ?? 72;
    const par = p.tee_par_total ?? defaultTee?.par_total ?? 72;
    const full = Math.round((idx * slope) / 113 + (rating - par));
    return isBestBall2 ? Math.round(full * 0.85) : full;
  };

  const fullCourseHandicap = (p: ScorecardPlayer): number => {
    const idx = (p.handicap_index ?? 0) * 2;
    const slope = p.tee_slope ?? defaultTee?.slope ?? 113;
    const rating = p.tee_rating ?? defaultTee?.rating ?? 72;
    const par = p.tee_par_total ?? defaultTee?.par_total ?? 72;
    return Math.round((idx * slope) / 113 + (rating - par));
  };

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

  // Per-hole best net per team (keyed by team_id) — for best_ball_2 live team scoring.
  // Includes ghost player scores on their secondary team (ghost_for_team_id).
  const bestBallNetByTeam = useMemo(() => {
    const result: Record<string, Record<number, number>> = {}; // teamId -> hole -> bestNet
    if (!isBestBall2 || courseHoles.length === 0) return result;
    const applyPlayer = (p: ScorecardPlayer, teamId: string) => {
      const ch = courseHandicap(p);
      for (const h of holes) {
        const raw = inputs[`${p.player_id}-${h}`];
        if (!raw || isNaN(Number(raw))) continue;
        const hole = holeMap[h];
        if (!hole) continue;
        const net = netOnHole(Number(raw), ch, hole.stroke_index);
        if (!result[teamId]) result[teamId] = {};
        const prev = result[teamId][h];
        result[teamId][h] = prev == null ? net : Math.min(prev, net);
      }
    };
    for (const p of players) {
      if (p.team_id) applyPlayer(p, p.team_id);
      if (p.ghost_for_team_id) applyPlayer(p, p.ghost_for_team_id);
    }
    return result;
  }, [isBestBall2, players, inputs, holes, holeMap, courseHoles.length]);

  // Ordered list of team_ids present (players are already sorted by team_name),
  // plus a team_id -> team_name lookup for the summary rows.
  const bestBallTeamIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    players.forEach(p => {
      if (p.team_id && !seen.has(p.team_id)) { seen.add(p.team_id); ids.push(p.team_id); }
    });
    return ids;
  }, [players]);

  const teamNameById = useMemo(() => {
    const m: Record<string, string> = {};
    players.forEach(p => {
      if (p.team_id) m[p.team_id] = p.team_name ?? 'Team';
      if (p.ghost_for_team_id && p.ghost_for_team_name) m[p.ghost_for_team_id] = p.ghost_for_team_name;
    });
    return m;
  }, [players]);

  // Ghost players keyed by their secondary team id
  const ghostsBySecondaryTeam = useMemo(() => {
    const m: Record<string, ScorecardPlayer[]> = {};
    for (const p of players) {
      if (!p.ghost_for_team_id) continue;
      if (!m[p.ghost_for_team_id]) m[p.ghost_for_team_id] = [];
      m[p.ghost_for_team_id].push(p);
    }
    return m;
  }, [players]);

  const allHolesFilled = useMemo(() => {
    // Only check players actually in this group — companion players (disjointed partners)
    // submit their own group separately.
    const localPlayers = players.filter(p => (playerGroupMap[p.player_id] ?? groupId) === groupId);
    if (localPlayers.length === 0) return false;
    return localPlayers.every(p =>
      holes.every(h => {
        const v = inputs[`${p.player_id}-${h}`];
        return v !== undefined && v !== '' && !isNaN(Number(v));
      })
    );
  }, [players, holes, inputs, playerGroupMap, groupId]);

  const callerInGroup = useMemo(() =>
    isAdmin || players.some(p => p.player_id === authPlayer?.id),
    [players, authPlayer, isAdmin]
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
      const targetGroupId = playerGroupMap[playerId] ?? groupId;
      const { data, error } = await (supabase as any).rpc('upsert_b3o4_hole_score', {
        p_group_id: targetGroupId,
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

  // Upcoming sessions are view-only until the round's date. Admins in admin mode
  // are exempt (can pre-enter / correct). Editable on the session date and after.
  const canAdminEdit = isAdmin && adminModeEnabled;
  const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local
  const sessionLocked = !!roundDate && !canAdminEdit && todayStr < String(roundDate).slice(0, 10);
  const readOnly = isSubmitted || !callerInGroup || sessionLocked;

  const subtitle = `${roundName}${teeTime ? ` · Tee ${fmtTeeTime(teeTime)}` : ''}${` · Hole ${startingHole}`}`;

  const leaderboardUrl = tournamentScoringType === 'best_ball_2'
    ? `/tournaments/${tournamentId}/best-ball-leaderboard`
    : `/tournaments/${tournamentId}/rounds/${roundId}/scores`;

  return (
    <Box sx={{ p: { xs: 1, sm: 3 } }}>
      <MainHero
        title={tournamentName}
        subtitle={subtitle}
        showBackButton
        backHref={`/tournaments/${tournamentId}`}
        customActions={(
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
            <Button
              variant="outlined"
              size="small"
              startIcon={<LeaderboardIcon />}
              component={Link}
              to={leaderboardUrl}
            >
              Leaderboard
            </Button>
            {isSubmitted && <Chip icon={<LockIcon />} label="Submitted" color="success" size="small" />}
          </Box>
        )}
      />

      {!isAdmin && !callerInGroup && !isSubmitted && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You are not in this group. Scores will be visible after the group submits.
        </Alert>
      )}

      {sessionLocked && (
        <Alert severity="info" sx={{ mb: 2 }}>
          View only — scoring opens on {roundDate ? new Date(`${roundDate}T00:00:00`).toLocaleDateString() : 'the session date'}.
        </Alert>
      )}

      {/* Best ball legend */}
      {isBestBall2 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, mb: 1, flexWrap: 'wrap' }}>
          <Box
            sx={{
              width: 16, height: 16, borderRadius: '3px',
              bgcolor: 'rgba(46,125,50,0.12)',
              boxShadow: 'inset 0 0 0 2px rgba(46,125,50,0.55)',
            }}
          />
          <Typography variant="caption" color="text.secondary">
            Green = the net score currently counting toward the team's best ball on that hole
          </Typography>
          {players.some(p => p.ghost_for_team_id) && (
            <Button
              size="small"
              variant="outlined"
              startIcon={showGhostScores ? <VisibilityOffIcon /> : <VisibilityIcon />}
              onClick={toggleGhostScores}
              sx={{ ml: 1, fontSize: '0.7rem', py: 0.25, px: 1 }}
            >
              {showGhostScores ? 'Hide Ghost Rows' : 'Show Ghost Rows'}
            </Button>
          )}
        </Box>
      )}

      {/* Scorecard table */}
      <Paper elevation={2} sx={{ mb: 2 }}>
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: holeCount * 52 + 200 }}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ minWidth: 140, position: 'sticky', left: 0, bgcolor: 'action.hover', zIndex: 1, fontWeight: 'bold' }}>
                  Player
                </TableCell>
                {holes.map(h => (
                  <React.Fragment key={h}>
                    {holeCount === 18 && h === 10 && (
                      <TableCell align="center" sx={{ minWidth: 48, px: 0.5, fontWeight: 'bold' }}>OUT</TableCell>
                    )}
                    <TableCell align="center" sx={{ minWidth: 48, px: 0.5, fontWeight: 'bold' }}>{h}</TableCell>
                  </React.Fragment>
                ))}
                {holeCount === 18 && (
                  <TableCell align="center" sx={{ minWidth: 48, px: 0.5, fontWeight: 'bold' }}>IN</TableCell>
                )}
                <TableCell align="center" sx={{ minWidth: 52, fontWeight: 'bold' }}>Gross</TableCell>
                <TableCell align="center" sx={{ minWidth: 52, fontWeight: 'bold' }}>Net</TableCell>
              </TableRow>
              {/* Par row */}
              {courseHoles.length > 0 && (
                <TableRow sx={{ bgcolor: 'action.selected' }}>
                  <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'action.selected', zIndex: 1, fontSize: '0.7rem', color: 'text.secondary' }}>
                    Par / SI
                  </TableCell>
                  {holes.map(h => {
                    const hole = holeMap[h];
                    return (
                      <React.Fragment key={h}>
                        {holeCount === 18 && h === 10 && (
                          <TableCell align="center" sx={{ px: 0.5, fontSize: '0.7rem', color: 'text.secondary' }}>
                            {courseHoles.slice(0, 9).reduce((s, ch) => s + ch.par, 0) || '—'}
                          </TableCell>
                        )}
                        <TableCell align="center" sx={{ px: 0.5, fontSize: '0.7rem', color: 'text.secondary', lineHeight: 1.2 }}>
                          {hole ? (
                            <>
                              <div>{hole.par}</div>
                              <div style={{ opacity: 0.6 }}>{hole.stroke_index}</div>
                            </>
                          ) : '—'}
                        </TableCell>
                      </React.Fragment>
                    );
                  })}
                  {holeCount === 18 && (
                    <TableCell align="center" sx={{ px: 0.5, fontSize: '0.7rem', color: 'text.secondary' }}>
                      {courseHoles.slice(9, 18).reduce((s, ch) => s + ch.par, 0) || '—'}
                    </TableCell>
                  )}
                  <TableCell align="center" sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>
                    {courseHoles.slice(0, holeCount).reduce((s, h) => s + h.par, 0) || '—'}
                  </TableCell>
                  <TableCell />
                </TableRow>
              )}
            </TableHead>
            <TableBody>
              {/* Team Best-Net summary rows on top (matches mobile full scorecard) */}
              {isBestBall2 && bestBallTeamIds.map(teamId => {
                const teamHoles = bestBallNetByTeam[teamId] ?? {};
                const teamPlayers = players.filter(p => p.team_id === teamId);
                const teamNetTotal = holes.every(h => teamHoles[h] != null)
                  ? holes.reduce((sum, h) => sum + (teamHoles[h] ?? 0), 0)
                  : null;
                const totalPar = courseHoles.slice(0, holeCount).reduce((s, h) => s + h.par, 0);
                const scoreToPar = teamNetTotal != null ? teamNetTotal - totalPar : null;
                // Partial = a teammate is playing in another group, so the combined
                // best ball keeps filling in as their group enters/submits scores.
                const teamHasAway = teamPlayers.some(p => (playerGroupMap[p.player_id] ?? groupId) !== groupId);
                return (
                  <TableRow key={`bb-team-${teamId}`} sx={theme => ({ bgcolor: alpha(theme.palette.primary.main, 0.1), borderTop: '2px solid', borderColor: 'primary.main' })}>
                    <TableCell sx={theme => ({ position: 'sticky', left: 0, bgcolor: alpha(theme.palette.primary.main, 0.15), zIndex: 1 })}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <GroupsIcon fontSize="small" color="primary" />
                        <Typography variant="body2" fontWeight={700} color="primary">{teamNameById[teamId] ?? 'Team'}</Typography>
                        {teamHasAway && (
                          <Chip label="partial" size="small" color="info" variant="outlined" sx={{ fontSize: '0.6rem', height: 16 }} />
                        )}
                      </Box>
                      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.25 }}>
                        {teamPlayers.map((p, i) => (
                          <React.Fragment key={p.player_id}>
                            {i > 0 && (
                              <Typography variant="caption" color="text.secondary">{' & '}</Typography>
                            )}
                            <PlayerLink playerId={p.player_id} playerName={p.player_name} variant="caption" color="text.secondary" />
                          </React.Fragment>
                        ))}
                        {(ghostsBySecondaryTeam[teamId] ?? []).map(g => (
                          <React.Fragment key={g.player_id}>
                            <Typography variant="caption" color="text.secondary">{' & '}</Typography>
                            <PlayerLink playerId={g.player_id} playerName={g.player_name} variant="caption" color="warning.main" />
                            <Typography variant="caption" color="warning.main"> 👻</Typography>
                          </React.Fragment>
                        ))}
                        <Typography variant="caption" color="text.secondary">{' · Best Net'}</Typography>
                      </Box>
                    </TableCell>
                    {holes.map(h => {
                      const bestNet = teamHoles[h];
                      const hole = holeMap[h];
                      const diff = bestNet != null && hole ? bestNet - hole.par : null;
                      const bbOutTotal = holeCount === 18 && h === 10 ? (() => {
                        let s = 0;
                        for (let i = 1; i <= 9; i++) {
                          if (teamHoles[i] == null) return null;
                          s += teamHoles[i]!;
                        }
                        return s;
                      })() : undefined;
                      return (
                        <React.Fragment key={h}>
                          {holeCount === 18 && h === 10 && (
                            <TableCell align="center" sx={theme => ({ px: 0.25, py: 0.5, bgcolor: alpha(theme.palette.primary.main, 0.12), fontWeight: 'bold' })}>
                              <Typography variant="body2" fontWeight="bold" color="primary">{bbOutTotal ?? '—'}</Typography>
                            </TableCell>
                          )}
                        <TableCell align="center" sx={theme => ({ px: 0.25, py: 0.5, bgcolor: alpha(theme.palette.primary.main, 0.12) })}>
                          {bestNet != null ? (
                            <Box textAlign="center">
                              <Typography variant="body2" fontWeight={700}
                                sx={{ color: diff != null ? (diff < 0 ? 'success.main' : diff > 0 ? 'error.main' : 'text.primary') : 'text.primary' }}
                              >
                                {bestNet}
                              </Typography>
                              {diff != null && (
                                <Typography variant="caption" color="text.secondary">
                                  {diff === 0 ? 'E' : diff > 0 ? `+${diff}` : `${diff}`}
                                </Typography>
                              )}
                            </Box>
                          ) : <Typography variant="body2" color="text.secondary">—</Typography>}
                        </TableCell>
                        </React.Fragment>
                      );
                    })}
                    {/* BB IN subtotal for 18-hole */}
                    {holeCount === 18 && (
                      <TableCell align="center" sx={theme => ({ px: 0.25, py: 0.5, bgcolor: alpha(theme.palette.primary.main, 0.12), fontWeight: 'bold' })}>
                        <Typography variant="body2" fontWeight="bold" color="primary">
                          {(() => {
                            let s = 0;
                            for (let i = 10; i <= 18; i++) {
                              if (teamHoles[i] == null) return '—';
                              s += teamHoles[i]!;
                            }
                            return s;
                          })()}
                        </Typography>
                      </TableCell>
                    )}
                    <TableCell align="center" sx={theme => ({ bgcolor: alpha(theme.palette.primary.main, 0.12) })}>
                      <Typography variant="body2" fontWeight={700} color="primary">
                        {teamNetTotal ?? '—'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center" sx={theme => ({ bgcolor: alpha(theme.palette.primary.main, 0.12) })}>
                      <Typography variant="body2" fontWeight={700}
                        sx={{ color: scoreToPar != null ? (scoreToPar < 0 ? 'success.main' : scoreToPar > 0 ? 'error.main' : 'text.primary') : 'text.primary' }}
                      >
                        {scoreToPar != null ? (scoreToPar === 0 ? 'E' : scoreToPar > 0 ? `+${scoreToPar}` : `${scoreToPar}`) : '—'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                );
              })}
              {players.map((p, pIdx) => {
                const ch = courseHandicap(p);
                const grossTotal = playerGrossTotal(p);
                const netTotal = playerNetTotal(p);
                // Away = teammate playing in a different group; their scores are
                // read-only here (they enter them on their own group's card).
                const isAway = (playerGroupMap[p.player_id] ?? groupId) !== groupId;
                const rowReadOnly = readOnly || isAway;
                return (
                  <React.Fragment key={p.player_id}>
                  {/* Ghost mirror row: if this player is a ghost for another team and showGhostScores is on,
                      render a read-only row tagged with the secondary team name BEFORE the regular player row
                      but only when we are rendering that secondary team's section */}
                  <TableRow key={p.player_id} sx={pIdx % 2 === 0 ? undefined : { bgcolor: 'action.hover' }}>
                    <TableCell sx={{ position: 'sticky', left: 0, bgcolor: pIdx % 2 === 0 ? 'background.paper' : 'action.hover', zIndex: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <PlayerLink playerId={p.player_id} playerName={p.player_name} variant="body2" color="text.primary" />
                        <TeeBadge teeName={p.tee_name} teeColor={p.tee_color} />
                        {isBestBall2 && isAway && (
                          <Chip label="Away" size="small" color="info" sx={{ fontSize: '0.6rem', height: 16 }} />
                        )}
                      </Box>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {p.team_name ?? 'No team'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap display="block">
                        {p.tee_slope != null
                          ? isBestBall2
                            ? `Idx ${(p.handicap_index ?? 0).toFixed(1)} → ${fullCourseHandicap(p)} → ${ch}`
                            : `Idx ${(p.handicap_index ?? 0).toFixed(1)} → ${ch}`
                          : `Idx ${(p.handicap_index ?? 0).toFixed(1)}`
                        }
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
                      // Best-ball: does this player's net currently count for the team on this hole?
                      const teamBestNet = isBestBall2 && p.team_id ? bestBallNetByTeam[p.team_id]?.[h] : undefined;
                      const isCounting = isBestBall2 && net !== null && teamBestNet != null && net === teamBestNet;
                      const isSaving = savingCell === key;
                      const outTotal = holeCount === 18 && h === 10 ? (() => {
                        let s = 0;
                        for (let i = 1; i <= 9; i++) {
                          const v = inputs[`${p.player_id}-${i}`];
                          if (!v || isNaN(Number(v))) return null;
                          s += Number(v);
                        }
                        return s;
                      })() : undefined;
                      return (
                        <React.Fragment key={h}>
                          {holeCount === 18 && h === 10 && (
                            <TableCell align="center" sx={{ px: 0.25, py: 0.5, fontWeight: 'bold' }}>
                              <Typography variant="body2" fontWeight="bold">{outTotal ?? '—'}</Typography>
                            </TableCell>
                          )}
                        <TableCell align="center" sx={{ px: 0.25, py: 0.5, position: 'relative',
                          bgcolor: isCounting ? 'rgba(46,125,50,0.12)' : undefined,
                          boxShadow: isCounting ? 'inset 0 0 0 2px rgba(46,125,50,0.55)' : undefined,
                        }}>
                          {/* Stroke dots — one dot per stroke received on this hole */}
                          {hole && (() => {
                            const strokes = computeStrokesOnHole(ch, hole.stroke_index);
                            if (strokes <= 0) return null;
                            return (
                              <Box sx={{ position: 'absolute', top: 2, right: 3, display: 'flex', gap: '2px' }}>
                                {Array.from({ length: Math.min(strokes, 2) }).map((_, i) => (
                                  <Box key={i} sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: 'primary.main', opacity: 0.75 }} />
                                ))}
                              </Box>
                            );
                          })()}
                          {/* Combo-tee dot — which tee box this hole plays from */}
                          {combo.isCombo(p.tee_id) && (
                            <Box sx={{ position: 'absolute', top: 2, left: 3 }}>
                              <ComboHoleDot info={combo.holeInfo(p.tee_id, h)} size={6} />
                            </Box>
                          )}
                          {rowReadOnly ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
                              <GrossScore score={grossNum} par={hole?.par} emptyPlaceholder="—" />
                              {net !== null && (
                                <Typography
                                  component="span"
                                  variant="caption"
                                  sx={{
                                    display: 'block',
                                    lineHeight: 1,
                                    mt: '2px',
                                    fontSize: '0.62rem',
                                    fontWeight: isCounting ? 700 : 400,
                                    color: isBestBall2
                                      ? (isCounting ? 'success.main' : 'text.disabled')
                                      : 'text.secondary',
                                  }}
                                >
                                  {net}
                                </Typography>
                              )}
                            </Box>
                          ) : (
                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                              <Tooltip
                                title={hole ? `SI ${hole.stroke_index}${computeStrokesOnHole(ch, hole.stroke_index) > 0 ? ` · +${computeStrokesOnHole(ch, hole.stroke_index)} stroke` : ''}${net !== null ? ` · Net: ${net}` : ''}${isCounting ? ' · Counts for team' : ''}` : ''}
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
                                    style: {
                                      textAlign: 'center',
                                      padding: '4px 2px',
                                      fontSize: '0.85rem',
                                      fontWeight: 700,
                                      color: (() => {
                                        if (grossNum == null || !hole) return undefined;
                                        const diff = grossNum - hole.par;
                                        if (diff < 0) return muiTheme.palette.error.main;
                                        if (diff === 0) return muiTheme.palette.primary.main;
                                        return muiTheme.palette.text.primary;
                                      })(),
                                    },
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
                              {/* Live net under the entry — green/bold when it's the team's counting score */}
                              {isBestBall2 && net !== null && (
                                <Typography
                                  component="span"
                                  variant="caption"
                                  sx={{
                                    display: 'block',
                                    lineHeight: 1,
                                    mt: '2px',
                                    fontSize: '0.62rem',
                                    fontWeight: isCounting ? 700 : 400,
                                    color: isCounting ? 'success.main' : 'text.disabled',
                                  }}
                                >
                                  {net}
                                </Typography>
                              )}
                            </Box>
                          )}
                        </TableCell>
                        </React.Fragment>
                      );
                    })}
                    {/* IN subtotal for 18-hole */}
                    {holeCount === 18 && (
                      <TableCell align="center" sx={{ px: 0.25, py: 0.5, fontWeight: 'bold' }}>
                        <Typography variant="body2" fontWeight="bold">
                          {(() => {
                            let s = 0;
                            for (let i = 10; i <= 18; i++) {
                              const v = inputs[`${p.player_id}-${i}`];
                              if (!v || isNaN(Number(v))) return '—';
                              s += Number(v);
                            }
                            return s;
                          })()}
                        </Typography>
                      </TableCell>
                    )}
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
                  </React.Fragment>
                );
              })}
              {/* Best Ball team rows — only for best_ball_2 tournaments */}
              {/* Ghost player read-only rows — shown in each secondary-team section */}
              {isBestBall2 && showGhostScores && players
                .filter(p => p.ghost_for_team_id)
                .map(ghost => {
                  const ch = courseHandicap(ghost);
                  const colCount = holeCount + (holeCount === 18 ? 4 : 2);
                  return (
                    <React.Fragment key={`ghost-row-${ghost.player_id}`}>
                      <TableRow sx={theme => ({ bgcolor: alpha(theme.palette.warning.main, 0.1) })}>
                        <TableCell
                          colSpan={colCount}
                          sx={{ py: 0.5, px: 1.5, fontWeight: 'bold', fontSize: '0.75rem',
                                color: 'warning.dark', borderBottom: '2px solid', borderColor: 'warning.light' }}
                        >
                          👻 Ghost for {ghost.ghost_for_team_name ?? 'another team'}
                        </TableCell>
                      </TableRow>
                      <TableRow sx={{ bgcolor: 'rgba(255,167,38,0.07)' }}>
                        <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'rgba(255,167,38,0.07)', zIndex: 1 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <PlayerLink playerId={ghost.player_id} playerName={ghost.player_name} variant="body2" color="text.primary" />
                            <Chip label="Ghost" size="small" color="warning" sx={{ fontSize: '0.6rem', height: 16 }} />
                          </Box>
                          <Typography variant="caption" color="text.secondary" noWrap display="block">
                            {ghost.ghost_for_team_name ?? ''}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" noWrap display="block">
                            {`Idx ${(ghost.handicap_index ?? 0).toFixed(1)} → ${ch}`}
                          </Typography>
                        </TableCell>
                        {holes.map(h => {
                          const key = `${ghost.player_id}-${h}`;
                          const grossVal = inputs[key];
                          const grossNum = grossVal && !isNaN(Number(grossVal)) ? Number(grossVal) : null;
                          const hole = holeMap[h];
                          const net = grossNum !== null && hole ? netOnHole(grossNum, ch, hole.stroke_index) : null;
                          const teamBestNet = ghost.ghost_for_team_id ? bestBallNetByTeam[ghost.ghost_for_team_id]?.[h] : undefined;
                          const isCounting = net !== null && teamBestNet != null && net === teamBestNet;
                          const outTotal = holeCount === 18 && h === 10 ? (() => {
                            let s = 0;
                            for (let i = 1; i <= 9; i++) {
                              const v = inputs[`${ghost.player_id}-${i}`];
                              if (!v || isNaN(Number(v))) return null;
                              s += Number(v);
                            }
                            return s;
                          })() : undefined;
                          return (
                            <React.Fragment key={h}>
                              {holeCount === 18 && h === 10 && (
                                <TableCell align="center" sx={{ px: 0.25, py: 0.5, fontWeight: 'bold' }}>
                                  <Typography variant="body2" fontWeight="bold">{outTotal ?? '—'}</Typography>
                                </TableCell>
                              )}
                              <TableCell align="center" sx={{ px: 0.25, py: 0.5,
                                bgcolor: isCounting ? 'rgba(46,125,50,0.12)' : undefined,
                                boxShadow: isCounting ? 'inset 0 0 0 2px rgba(46,125,50,0.55)' : undefined,
                              }}>
                                <Box sx={{ textAlign: 'center' }}>
                                  <GrossScore score={grossNum} par={hole?.par} emptyPlaceholder="—" />
                                  {net !== null && (
                                    <Typography variant="caption" sx={{
                                      fontWeight: isCounting ? 700 : 400,
                                      color: isCounting ? 'success.main' : 'text.disabled',
                                    }}>
                                      {net}
                                    </Typography>
                                  )}
                                </Box>
                              </TableCell>
                            </React.Fragment>
                          );
                        })}
                        {holeCount === 18 && (
                          <TableCell align="center" sx={{ px: 0.25, py: 0.5, fontWeight: 'bold' }}>
                            <Typography variant="body2" fontWeight="bold">
                              {(() => {
                                let s = 0;
                                for (let i = 10; i <= 18; i++) {
                                  const v = inputs[`${ghost.player_id}-${i}`];
                                  if (!v || isNaN(Number(v))) return '—';
                                  s += Number(v);
                                }
                                return s;
                              })()}
                            </Typography>
                          </TableCell>
                        )}
                        <TableCell align="center">
                          <Typography variant="body2" fontWeight="bold">
                            {(() => { let s = 0; for (const h of holes) { const v = inputs[`${ghost.player_id}-${h}`]; if (!v || isNaN(Number(v))) return '—'; s += Number(v); } return s; })()}
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          <Typography variant="body2" color="primary" fontWeight="bold">
                            {(() => {
                              let s = 0;
                              for (const h of holes) {
                                const v = inputs[`${ghost.player_id}-${h}`];
                                if (!v || isNaN(Number(v))) return '—';
                                const hole = holeMap[h];
                                s += hole ? netOnHole(Number(v), ch, hole.stroke_index) : Number(v);
                              }
                              return s;
                            })()}
                          </Typography>
                        </TableCell>
                      </TableRow>
                    </React.Fragment>
                  );
                })
              }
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
