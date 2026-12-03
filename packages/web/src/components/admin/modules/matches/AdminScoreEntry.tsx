import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Button,
  Paper,
  Alert,
  CircularProgress,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  IconButton,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
} from '@mui/material';
import { Theme } from '@mui/material/styles';
import {
  Edit as EditIcon,
  ScoreboardOutlined as ScoreIcon,
  PersonOff as PersonOffIcon,
  CheckCircle as CheckCircleIcon,
  ExpandMore as ExpandMoreIcon,
  BugReport as AuditIcon,
  Warning as IssueIcon,
} from '@mui/icons-material';
import {
  adminPageShellSx,
  adminPanelPaperSx,
  adminLoadingPaperSx,
  adminSelectSx,
  adminTableSurfaceSx,
} from '../../common/adminModernStyles';
import SearchableTable from '../../common/SearchableTable';
import AdminHero from '../../common/AdminHero';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import { useMatchPointRules } from '../../../../hooks/useMatchPointRules';
import { CLASSIC_MATCH_POINT_RULES, MatchPointRules } from '@saps-golf/core';
import { useNavigate, useLocation } from 'react-router-dom';
import { RookieChip } from '../../../../components/RookieChip';

interface PlayerMatch {
  id: string;
  player_id?: string;
  opponent_id?: string;
  player_name: string;
  opponent_name: string;
  status: string;
  match_date: string;
  course_name: string;
  week_number: number;
  nine_played: string;
  player_absent?: boolean;
  opponent_absent?: boolean;
}

interface AuditIssue {
  player_match_id: string;
  player_name: string;
  opponent_name: string;
  issue: string;
  severity: 'error' | 'warning';
}

const isValidPoints = (v: number, max: number) => v >= 0 && v <= max && (v * 2) % 1 === 0; // 0–max in 0.5 increments

// Point checks follow the season's rules: classic 12 per match (8 for an absent
// opponent), 9 and 9 is 9 per match (5 for an absent opponent).
function auditRows(rows: any[], nameMap: Map<string, string>, rules: MatchPointRules = CLASSIC_MATCH_POINT_RULES): AuditIssue[] {
  const issues: AuditIssue[] = [];

  const name = (id: string) => nameMap.get(id) ?? id?.slice(0, 8) ?? '?';

  for (const r of rows) {
    const pName = name(r.player_id);
    const oName = name(r.opponent_id);
    const add = (issue: string, severity: 'error' | 'warning') =>
      issues.push({ player_match_id: r.id, player_name: pName, opponent_name: oName, issue, severity });

    const isCompleted = r.status === 'completed';
    const pAbsent = r.player_absent;
    const oAbsent = r.opponent_absent;

    // ── Points sanity ──────────────────────────────────────────────────────
    if (isCompleted) {
      const pPts = Number(r.points ?? 0);
      const oPts = Number(r.opponent_points ?? 0);

      if (!isValidPoints(pPts, rules.maxPoints))
        add(`${pName} has invalid points value: ${pPts} (must be 0–${rules.maxPoints} in 0.5 increments)`, 'error');
      if (!isValidPoints(oPts, rules.maxPoints))
        add(`${oName} has invalid points value: ${oPts} (must be 0–${rules.maxPoints} in 0.5 increments)`, 'error');

      // ── Points-sum check (both present = playedTotal, one absent = absentPoints, both absent = 0) ──
      const expectedSum = (pAbsent && oAbsent) ? 0 : (pAbsent || oAbsent) ? rules.absentPoints : rules.playedTotal;
      const actualSum = Math.round((pPts + oPts) * 2) / 2; // round to nearest 0.5
      if (Math.abs(actualSum - expectedSum) > 0.01)
        add(`Points don't sum to ${expectedSum} (${pPts} + ${oPts} = ${actualSum})`, 'error');

      // ── Score vs absent consistency ─────────────────────────────────────
      if (!pAbsent && !oAbsent) {
        if (r.gross_score === null || r.gross_score === undefined)
          add(`${pName} has points (${pPts}) but no gross score`, 'error');
        if (r.opponent_gross_score === null || r.opponent_gross_score === undefined)
          add(`${oName} has opponent points (${oPts}) but no gross score`, 'error');
        if (r.net_score === null || r.net_score === undefined)
          add(`${pName} has no net score`, 'warning');
        if (r.opponent_net_score === null || r.opponent_net_score === undefined)
          add(`${oName} has no opponent net score`, 'warning');
      }

      // ── Absent player should have 0 gross and 0 points ─────────────────
      if (pAbsent && !oAbsent) {
        if (Number(r.gross_score ?? 0) !== 0)
          add(`${pName} is absent but has a non-zero gross score (${r.gross_score})`, 'error');
        if (pPts !== 0)
          add(`${pName} is absent but has ${pPts} points (expected 0)`, 'error');
        if (oPts !== rules.absentPoints)
          add(`${oName} should have ${rules.absentPoints} points for ${pName}'s absence, has ${oPts}`, 'error');
      }
      if (oAbsent && !pAbsent) {
        if (Number(r.opponent_gross_score ?? 0) !== 0)
          add(`${oName} is absent but has a non-zero gross score (${r.opponent_gross_score})`, 'error');
        if (oPts !== 0)
          add(`${oName} is absent but has ${oPts} points (expected 0)`, 'error');
        if (pPts !== rules.absentPoints)
          add(`${pName} should have ${rules.absentPoints} points for ${oName}'s absence, has ${pPts}`, 'error');
      }
      if (pAbsent && oAbsent) {
        if (pPts !== 0 || oPts !== 0)
          add(`Both absent but points are not 0 (${pPts} / ${oPts})`, 'error');
        if (Number(r.gross_score ?? 0) !== 0)
          add(`${pName} is absent but has a non-zero gross score (${r.gross_score})`, 'error');
        if (Number(r.opponent_gross_score ?? 0) !== 0)
          add(`${oName} is absent but has a non-zero gross score (${r.opponent_gross_score})`, 'error');
      }

      // ── Gross score implausibly low for 9 holes ─────────────────────────
      if (!pAbsent && r.gross_score !== null && r.gross_score < 18)
        add(`${pName} gross score looks too low for 9 holes: ${r.gross_score}`, 'warning');
      if (!oAbsent && r.opponent_gross_score !== null && r.opponent_gross_score < 18)
        add(`${oName} gross score looks too low for 9 holes: ${r.opponent_gross_score}`, 'warning');

      // ── Adjusted gross score checks ─────────────────────────────────────
      // adj_gross = sum of hole scores capped at par+2+strokes_received (WHS net dbl-bogey).
      // It must be ≤ gross_score (capping never increases) and ≥ 0.
      // For most players adj == gross (no holes capped). gross − adj > 5 is worth a look.
      if (!pAbsent) {
        const adj = r.adjusted_gross_score;
        const gross = r.gross_score;
        if (adj !== null && adj !== undefined) {
          if (adj < 0)
            add(`${pName} has negative adjusted gross score (${adj})`, 'error');
          if (gross !== null && gross !== undefined && adj > Number(gross))
            add(`${pName} adjusted gross (${adj}) is higher than gross (${gross}) — should never happen`, 'error');
          if (gross !== null && gross !== undefined && (Number(gross) - adj) > 5)
            add(`${pName} adjusted gross (${adj}) is more than 5 strokes below gross (${gross}) — verify score entry`, 'warning');
        }
      }
      if (!oAbsent) {
        const adj = r.opponent_adjusted_gross_score;
        const gross = r.opponent_gross_score;
        if (adj !== null && adj !== undefined) {
          if (adj < 0)
            add(`${oName} has negative adjusted gross score (${adj})`, 'error');
          if (gross !== null && gross !== undefined && adj > Number(gross))
            add(`${oName} adjusted gross (${adj}) is higher than gross (${gross}) — should never happen`, 'error');
          if (gross !== null && gross !== undefined && (Number(gross) - adj) > 5)
            add(`${oName} adjusted gross (${adj}) is more than 5 strokes below gross (${gross}) — verify score entry`, 'warning');
        }
      }

      // ── Hole scores exist but gross_score not recorded ───────────────────
      if (!pAbsent && r.p_hole_sum > 0 && (r.gross_score === null || r.gross_score === undefined || r.gross_score === 0))
        add(`${pName} has hole scores totalling ${r.p_hole_sum} but no gross score recorded`, 'error');
      if (!oAbsent && r.o_hole_sum > 0 && (r.opponent_gross_score === null || r.opponent_gross_score === undefined || r.opponent_gross_score === 0))
        add(`${oName} has hole scores totalling ${r.o_hole_sum} but no gross score recorded`, 'error');

      // ── Gross score doesn't match hole sum ───────────────────────────────
      if (!pAbsent && r.p_hole_sum > 0 && r.gross_score > 0 && Math.abs(r.p_hole_sum - r.gross_score) > 1)
        add(`${pName} hole sum (${r.p_hole_sum}) doesn't match gross score (${r.gross_score})`, 'warning');
      if (!oAbsent && r.o_hole_sum > 0 && r.opponent_gross_score > 0 && Math.abs(r.o_hole_sum - r.opponent_gross_score) > 1)
        add(`${oName} hole sum (${r.o_hole_sum}) doesn't match gross score (${r.opponent_gross_score})`, 'warning');

      // ── Adj gross = 0 but gross is non-zero (missing recalc) ───────────
      if (!pAbsent && r.gross_score > 0 && Number(r.adjusted_gross_score ?? 0) === 0)
        add(`${pName} has adj gross of 0 but gross score is ${r.gross_score} — adj score may not have been calculated`, 'error');
      if (!oAbsent && r.opponent_gross_score > 0 && Number(r.opponent_adjusted_gross_score ?? 0) === 0)
        add(`${oName} has adj gross of 0 but gross score is ${r.opponent_gross_score} — adj score may not have been calculated`, 'error');

      // ── Adj gross null on completed non-absent row ───────────────────────
      if (!pAbsent && r.gross_score > 0 && (r.adjusted_gross_score === null || r.adjusted_gross_score === undefined))
        add(`${pName} has no adjusted gross score on a completed match`, 'error');
      if (!oAbsent && r.opponent_gross_score > 0 && (r.opponent_adjusted_gross_score === null || r.opponent_adjusted_gross_score === undefined))
        add(`${oName} has no adjusted gross score on a completed match`, 'error');

      // ── Gross score implausibly high for 9 holes (> 65) ─────────────────
      if (!pAbsent && r.gross_score !== null && r.gross_score > 65)
        add(`${pName} gross score looks too high for 9 holes: ${r.gross_score}`, 'warning');
      if (!oAbsent && r.opponent_gross_score !== null && r.opponent_gross_score > 65)
        add(`${oName} gross score looks too high for 9 holes: ${r.opponent_gross_score}`, 'warning');

      // ── Net score should equal gross − handicap ──────────────────────────
      if (!pAbsent && r.gross_score !== null && r.net_score !== null && r.player_handicap !== null) {
        const expectedNet = Number(r.gross_score) - Number(r.player_handicap);
        if (Math.abs(Number(r.net_score) - expectedNet) > 0.5)
          add(`${pName} net score (${r.net_score}) doesn't match gross − handicap (${r.gross_score} − ${r.player_handicap} = ${expectedNet})`, 'warning');
      }
      if (!oAbsent && r.opponent_gross_score !== null && r.opponent_net_score !== null && r.opponent_handicap !== null) {
        const expectedNet = Number(r.opponent_gross_score) - Number(r.opponent_handicap);
        if (Math.abs(Number(r.opponent_net_score) - expectedNet) > 0.5)
          add(`${oName} net score (${r.opponent_net_score}) doesn't match gross − handicap (${r.opponent_gross_score} − ${r.opponent_handicap} = ${expectedNet})`, 'warning');
      }

      // ── Net > gross (should never happen with positive handicap) ────────
      if (!pAbsent && r.net_score !== null && r.gross_score !== null && Number(r.net_score) > r.gross_score)
        add(`${pName} net score (${r.net_score}) exceeds gross (${r.gross_score})`, 'warning');
      if (!oAbsent && r.opponent_net_score !== null && r.opponent_gross_score !== null && Number(r.opponent_net_score) > r.opponent_gross_score)
        add(`${oName} net score (${r.opponent_net_score}) exceeds gross (${r.opponent_gross_score})`, 'warning');

      // ── Handicap sanity ─────────────────────────────────────────────────
      if (r.player_handicap !== null && (r.player_handicap < 0 || r.player_handicap > 36))
        add(`${pName} has suspicious handicap: ${r.player_handicap}`, 'warning');
      if (r.opponent_handicap !== null && (r.opponent_handicap < 0 || r.opponent_handicap > 36))
        add(`${oName} has suspicious handicap: ${r.opponent_handicap}`, 'warning');
    }

    // ── player_match completed but parent match status is not ────────────────
    if (r.status === 'completed' && r.match_status && r.match_status !== 'completed')
      add(`Player match is completed but parent match status is '${r.match_status}'`, 'warning');

    // ── Both absent ─────────────────────────────────────────────────────────
    if (pAbsent && oAbsent)
      add(`Both players are marked absent`, 'error');

    // ── Missing tee assignment ───────────────────────────────────────────────
    if (!r.player_tee_id)
      add(`${pName} has no tee assigned`, 'warning');
    if (!r.opponent_tee_id)
      add(`${oName} has no tee assigned`, 'warning');

    // ── Duplicate opponent reference: same player appears as both sides ──────
    if (r.player_id && r.opponent_id && r.player_id === r.opponent_id)
      add(`player_id and opponent_id are the same player`, 'error');

    // ── Completed but neither side confirmed (admin-only entry) ──────────────
    if (isCompleted && !pAbsent && !oAbsent && !r.player_confirmed && !r.opponent_confirmed)
      add(`Completed with no player confirmation on either side`, 'warning');
  }

  return issues;
}

const AdminScoreEntry: React.FC = () => {
  const { seasons, players, showNotification } = useAdmin();
  const currentYear = new Date().getFullYear();
  const rookiePlayerIds = useMemo(
    () => new Set(players.filter(p => (p as any).year_joined === currentYear).map(p => p.id)),
    [players, currentYear]
  );
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const pointRules = useMatchPointRules({ seasonId: selectedSeason || null });
  // Initialised to 1 then updated to the current week of the active season
  // once seasons load (unless we're returning from a scorecard with location state).
  const [selectedWeek, setSelectedWeek] = useState<number>(
    (location.state as any)?.weekNumber ?? 1
  );
  const [weekAutoSet, setWeekAutoSet] = useState<boolean>(
    Boolean((location.state as any)?.weekNumber)
  );
  const [playerMatches, setPlayerMatches] = useState<PlayerMatch[]>([]);
  const [sortBy, setSortBy] = useState<'player' | 'status' | 'nine'>('player');
  const [loading, setLoading] = useState(false);

  const [auditIssues, setAuditIssues] = useState<AuditIssue[] | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [auditExpanded, setAuditExpanded] = useState(false);

  interface AbsentConfirm { id: string; side: 'player' | 'opponent'; name: string; isCompleted?: boolean; isUnmark?: boolean; }
  const [absentConfirm, setAbsentConfirm] = useState<AbsentConfirm | null>(null);
  const [absentProcessing, setAbsentProcessing] = useState(false);

  useEffect(() => {
    if (seasons.length > 0 && !selectedSeason) {
      const activeSeason = seasons.find(s => s.is_active) || seasons[0];
      setSelectedSeason(activeSeason.id);

      // Auto-pick the current week from season start_date (one-time, only if the
      // caller didn't already supply a weekNumber in location state).
      if (!weekAutoSet && activeSeason.start_date) {
        const start = new Date(activeSeason.start_date + 'T00:00:00');
        const today = new Date();
        const msPerWeek = 7 * 24 * 60 * 60 * 1000;
        const diffWeeks = Math.floor((today.getTime() - start.getTime()) / msPerWeek) + 1;
        const week = Math.min(18, Math.max(1, diffWeeks));
        setSelectedWeek(week);
        setWeekAutoSet(true);
      }
    }
  }, [seasons, selectedSeason, weekAutoSet]);

  useEffect(() => {
    if (selectedSeason) {
      loadPlayerMatches();
    }
  }, [selectedSeason, selectedWeek]);

  const loadPlayerMatches = async () => {
    if (!selectedSeason) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchesByWeek(selectedSeason, selectedWeek);

      if (result.success && result.data) {
        setPlayerMatches(result.data);
      } else {
        showNotification(result.error || 'Failed to load player matches', 'error');
      }
    } catch (error) {
      console.error('Error loading player matches:', error);
      showNotification('Error loading player matches', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenScorecard = (playerMatchId: string) => {
    navigate(`/matchDetails/${playerMatchId}/scorecard`, {
      state: { adminReturn: true, weekNumber: selectedWeek },
    });
  };

  const handleMarkAbsent = async () => {
    if (!absentConfirm) return;
    setAbsentProcessing(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const scoreService = serviceFactory.getScoreService();

      // If the match is already completed and we're marking (not unmarking), reopen it first
      if (!absentConfirm.isUnmark && absentConfirm.isCompleted) {
        const reopenResult = await scoreService.reopenMatch(absentConfirm.id);
        if (!reopenResult.success) {
          showNotification(reopenResult.error || 'Failed to reopen match', 'error');
          return;
        }
      }

      const result = absentConfirm.isUnmark
        ? absentConfirm.side === 'player'
          ? await matchesService.unmarkPlayerAbsent(absentConfirm.id)
          : await matchesService.unmarkOpponentAbsent(absentConfirm.id)
        : absentConfirm.side === 'player'
          ? await matchesService.markPlayerAbsent(absentConfirm.id)
          : await matchesService.markOpponentAbsent(absentConfirm.id);
      if (result.success) {
        showNotification(absentConfirm.isUnmark ? `${absentConfirm.name} absence cleared` : `${absentConfirm.name} marked as absent`, 'success');
        setAbsentConfirm(null);
        await loadPlayerMatches();
      } else {
        showNotification(result.error || 'Failed to mark absent', 'error');
      }
    } catch {
      showNotification('Error marking player absent', 'error');
    } finally {
      setAbsentProcessing(false);
    }
  };

  const handleRunAudit = async () => {
    if (playerMatches.length === 0) return;
    setAuditing(true);
    try {
      const matchIds = [...new Set(playerMatches.map(pm => (pm as any).match_id).filter(Boolean))];

      // Primary source: player_matches_extended has names + scores + points +
      // absent + confirmed + handicap + tee all in one query.
      const { data: extRows, error: extErr } = await (supabase as any)
        .from('player_matches_extended')
        .select(
          'id, match_id, player_id, opponent_id, player_name, opponent_name, status, ' +
          'points, opponent_points, gross_score, net_score, ' +
          'opponent_gross_score, opponent_net_score, ' +
          'player_handicap, opponent_handicap, ' +
          'player_tee_id, opponent_tee_id, ' +
          'player_absent, opponent_absent'
        )
        .in('match_id', matchIds);

      if (extErr) throw new Error(extErr.message);

      // Secondary: pull adjusted scores + confirmation flags (not yet in view).
      const { data: adjRows, error: adjErr } = await (supabase as any)
        .from('player_matches')
        .select(
          'id, adjusted_gross_score, opponent_adjusted_gross_score, ' +
          'player_confirmed, opponent_confirmed'
        )
        .in('match_id', matchIds);

      if (adjErr) throw new Error(adjErr.message);

      // Tertiary: parent match status for orphaned-status check.
      const { data: matchRows, error: matchErr } = await (supabase as any)
        .from('matches')
        .select('id, status')
        .in('id', matchIds);

      if (matchErr) throw new Error(matchErr.message);

      // Quaternary: hole-by-hole scores to detect totals missing from player_matches.
      const playerMatchIds = (extRows ?? []).map((r: any) => r.id);
      const { data: scoreRows, error: scoreErr } = await (supabase as any)
        .from('scores')
        .select(
          'id, ' +
          'p_hole1, p_hole2, p_hole3, p_hole4, p_hole5, p_hole6, p_hole7, p_hole8, p_hole9, ' +
          'o_hole1, o_hole2, o_hole3, o_hole4, o_hole5, o_hole6, o_hole7, o_hole8, o_hole9'
        )
        .in('id', playerMatchIds);

      if (scoreErr) throw new Error(scoreErr.message);

      const holeSum = (row: any, prefix: string) =>
        [1,2,3,4,5,6,7,8,9].reduce((s, n) => s + (Number(row[`${prefix}_hole${n}`]) || 0), 0);

      const scoresById = new Map<string, { p_hole_sum: number; o_hole_sum: number }>();
      for (const s of (scoreRows ?? [])) {
        scoresById.set(s.id, { p_hole_sum: holeSum(s, 'p'), o_hole_sum: holeSum(s, 'o') });
      }

      const adjById = new Map<string, any>();
      for (const r of (adjRows ?? [])) adjById.set(r.id, r);

      const matchStatusById = new Map<string, string>();
      for (const m of (matchRows ?? [])) matchStatusById.set(m.id, m.status);

      const merged = (extRows ?? []).map((r: any) => ({
        ...r,
        ...(adjById.get(r.id) ?? {}),
        match_status: matchStatusById.get(r.match_id) ?? null,
        ...(scoresById.get(r.id) ?? { p_hole_sum: 0, o_hole_sum: 0 }),
      }));

      // Build name map from the view rows themselves (no manual map needed)
      const nameMap = new Map<string, string>();
      for (const r of merged) {
        if (r.player_id)   nameMap.set(r.player_id,   r.player_name);
        if (r.opponent_id) nameMap.set(r.opponent_id, r.opponent_name);
      }

      const issues = auditRows(merged, nameMap, pointRules);
      setAuditIssues(issues);
      setAuditExpanded(true); // auto-expand to show results
    } catch (err: any) {
      showNotification(err.message ?? 'Audit failed', 'error');
    } finally {
      setAuditing(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'info';
      case 'upcoming': return 'warning';
      case 'scheduled': return 'default';
      default: return 'default';
    }
  };

  const allMatchesCompleted = useMemo(
    () => playerMatches.length > 0 && playerMatches.every(pm => pm.status === 'completed'),
    [playerMatches]
  );

  // Sort matches for consistent ordering
  const sortedMatches = useMemo(() => {
    const sorted = [...playerMatches];
    switch (sortBy) {
      case 'player':
        return sorted.sort((a, b) => a.player_name.localeCompare(b.player_name));
      case 'status':
        // In progress first, then completed, then others
        const statusOrder: Record<string, number> = { in_progress: 0, upcoming: 1, scheduled: 2, completed: 3 };
        return sorted.sort((a, b) => (statusOrder[a.status] ?? 99) - (statusOrder[b.status] ?? 99));
      case 'nine':
        // Front 9 first, then Back 9
        return sorted.sort((a, b) => (a.nine_played === 'front' ? 0 : 1) - (b.nine_played === 'front' ? 0 : 1));
      default:
        return sorted;
    }
  }, [playerMatches, sortBy]);

  return (
    <>
    <Box sx={(theme) => adminPageShellSx(theme)}>
      <AdminHero
        title="Score Entry"
        subtitle="Enter and review head-to-head scores for the week"
        theme="green"
      />

      <Paper elevation={0} sx={(theme) => adminPanelPaperSx(theme)}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth>
              <InputLabel>Season</InputLabel>
              <Select
                value={selectedSeason}
                onChange={(e) => setSelectedSeason(e.target.value)}
                label="Season"
                sx={(theme) => adminSelectSx(theme)}
              >
                {seasons.map((season) => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active && '(Active)'}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControl fullWidth>
              <InputLabel>Week</InputLabel>
              <Select
                value={selectedWeek}
                onChange={(e) => setSelectedWeek(Number(e.target.value))}
                label="Week"
                sx={(theme) => adminSelectSx(theme)}
              >
                {Array.from({ length: 18 }, (_, i) => i + 1).map((week) => (
                  <MenuItem key={week} value={week}>
                    Week {week}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="body2" color="text.secondary">Sort by:</Typography>
              <ToggleButtonGroup
                value={sortBy}
                exclusive
                onChange={(_, value) => value && setSortBy(value)}
                size="small"
              >
                <ToggleButton value="player">Player Name</ToggleButton>
                <ToggleButton value="status">Status</ToggleButton>
                <ToggleButton value="nine">Front/Back</ToggleButton>
              </ToggleButtonGroup>
              <Box sx={{ flexGrow: 1 }} />
              <Button
                size="small"
                variant="outlined"
                startIcon={auditing ? <CircularProgress size={14} /> : <AuditIcon />}
                disabled={auditing || playerMatches.length === 0}
                onClick={handleRunAudit}
                color={auditIssues !== null && auditIssues.length > 0 ? (auditIssues.some(i => i.severity === 'error') ? 'error' : 'warning') : 'primary'}
              >
                {auditing ? 'Auditing…' : auditIssues !== null ? `Audit (${auditIssues.length})` : 'Run Audit'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </Paper>

      <Accordion
        defaultExpanded
        sx={{ mt: 2, borderRadius: 2, '&:before': { display: 'none' } }}
        elevation={0}
      >
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <ScoreIcon color="action" />
            <Typography variant="subtitle1" fontWeight={600}>
              Score Entry — Week {selectedWeek}
            </Typography>
            {!loading && playerMatches.length > 0 && (
              <Chip
                size="small"
                label={`${sortedMatches.filter(m => m.status === 'completed').length} / ${sortedMatches.length} complete`}
                color={allMatchesCompleted ? 'success' : 'default'}
                sx={{ ml: 1 }}
              />
            )}
          </Box>
        </AccordionSummary>
        <AccordionDetails sx={{ pt: 0, px: 0 }}>
      {loading ? (
        <Paper elevation={0} sx={(theme) => adminLoadingPaperSx(theme)}>
          <CircularProgress />
        </Paper>
      ) : sortedMatches.length === 0 ? (
        <Alert severity="info" sx={{ borderRadius: 2 }}>
          No player matches found for this week.
        </Alert>
      ) : (
        <>
          {allMatchesCompleted && (
            <Alert
              severity="success"
              icon={<CheckCircleIcon fontSize="large" />}
              sx={{
                borderRadius: 2,
                mb: 2,
                py: 2,
                fontSize: '1rem',
                fontWeight: 600,
                alignItems: 'center',
                '& .MuiAlert-icon': { fontSize: 32 },
              }}
            >
              All matches for Week {selectedWeek} have been entered.
            </Alert>
          )}
          <SearchableTable
          data={sortedMatches}
          keyField="id"
          searchFields={['player_name', 'opponent_name', 'course_name']}
          searchPlaceholder="Search by player, opponent, or course..."
          columns={[
            {
              id: 'player_name',
              label: 'Player',
              minWidth: 150,
              format: (value: any, row: any) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <span>{value}</span>
                  {row.player_id && rookiePlayerIds.has(row.player_id) && <RookieChip />}
                </Box>
              ),
            },
            {
              id: 'opponent_name',
              label: 'Opponent',
              minWidth: 150,
              format: (value: any, row: any) => value ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <span>{value}</span>
                  {row.opponent_id && rookiePlayerIds.has(row.opponent_id) && <RookieChip />}
                </Box>
              ) : 'TBD',
            },
            {
              id: 'course_name',
              label: 'Course',
              minWidth: 120,
            },
            {
              id: 'nine_played',
              label: 'Nine',
              minWidth: 80,
              format: (value: any) => (
                <Chip
                  label={value === 'front' ? 'Front 9' : 'Back 9'}
                  size="small"
                  color={value === 'front' ? 'primary' : 'secondary'}
                />
              ),
            },
            {
              id: 'status',
              label: 'Status',
              minWidth: 100,
              format: (value: any) => (
                <Chip
                  label={value}
                  size="small"
                  color={getStatusColor(value)}
                />
              ),
            },
            {
              id: 'actions',
              label: 'Actions',
              minWidth: 180,
              align: 'right',
              format: (_value: any, row: any) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, justifyContent: 'flex-end' }}>
                  {row.player_absent ? (
                    <Tooltip title={`${row.player_name?.split(' ')[0]} is absent — click to change`} placement="top" arrow>
                      <Chip
                        icon={<PersonOffIcon sx={{ fontSize: '0.85rem !important' }} />}
                        label={row.player_name?.split(' ')[0]}
                        size="small"
                        color="error"
                        variant="filled"
                        onClick={(e) => { e.stopPropagation(); setAbsentConfirm({ id: row.id, side: 'player', name: row.player_name, isCompleted: row.status === 'completed', isUnmark: true }); }}
                        sx={{ fontWeight: 700, cursor: 'pointer' }}
                      />
                    </Tooltip>
                  ) : (
                    <Tooltip title={`Mark ${row.player_name?.split(' ')[0]} absent`} placement="top" arrow>
                      <IconButton
                        size="small"
                        color="warning"
                        onClick={(e) => { e.stopPropagation(); setAbsentConfirm({ id: row.id, side: 'player', name: row.player_name, isCompleted: row.status === 'completed' }); }}
                      >
                        <PersonOffIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  {row.opponent_absent ? (
                    <Tooltip title={`${row.opponent_name?.split(' ')[0]} is absent — click to change`} placement="top" arrow>
                      <Chip
                        icon={<PersonOffIcon sx={{ fontSize: '0.85rem !important' }} />}
                        label={row.opponent_name?.split(' ')[0]}
                        size="small"
                        color="error"
                        variant="filled"
                        onClick={(e) => { e.stopPropagation(); setAbsentConfirm({ id: row.id, side: 'opponent', name: row.opponent_name, isCompleted: row.status === 'completed', isUnmark: true }); }}
                        sx={{ fontWeight: 700, cursor: 'pointer' }}
                      />
                    </Tooltip>
                  ) : (
                    <Tooltip title={`Mark ${row.opponent_name?.split(' ')[0]} absent`} placement="top" arrow>
                      <IconButton
                        size="small"
                        color="warning"
                        onClick={(e) => { e.stopPropagation(); setAbsentConfirm({ id: row.id, side: 'opponent', name: row.opponent_name, isCompleted: row.status === 'completed' }); }}
                      >
                        <PersonOffIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                  <Button
                    size="small"
                    variant={row.status === 'completed' ? 'outlined' : 'contained'}
                    startIcon={row.status === 'completed' ? <EditIcon /> : <ScoreIcon />}
                    onClick={() => handleOpenScorecard(row.id)}
                  >
                    {row.status === 'completed' ? 'Edit' : 'Enter'}
                  </Button>
                </Box>
              ),
            },
          ]}
          maxHeight={560}
          sx={(theme: Theme) => adminTableSurfaceSx(theme)}
        />
        </>
      )}
        </AccordionDetails>
      </Accordion>
    </Box>

    <Dialog open={!!absentConfirm} onClose={() => !absentProcessing && setAbsentConfirm(null)}>
      <DialogTitle>{absentConfirm?.isUnmark ? 'Clear Absence' : 'Mark Player Absent'}</DialogTitle>
      <DialogContent>
        {absentConfirm?.isUnmark ? (
          <DialogContentText>
            Clear the absence for <strong>{absentConfirm?.name}</strong>? The match will be reopened for score entry.
          </DialogContentText>
        ) : (
          <DialogContentText>
            Mark <strong>{absentConfirm?.name}</strong> as absent?
            Their opponent will receive {pointRules.absentPoints} points and this match will be completed.
          </DialogContentText>
        )}
        {!absentConfirm?.isUnmark && absentConfirm?.isCompleted && (
          <DialogContentText sx={{ mt: 1, color: 'warning.main', fontSize: '0.875rem' }}>
            This match is already completed — it will be reopened and then re-completed with the absence recorded.
          </DialogContentText>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setAbsentConfirm(null)} disabled={absentProcessing}>Cancel</Button>
        <Button onClick={handleMarkAbsent} color={absentConfirm?.isUnmark ? 'primary' : 'warning'} variant="contained" disabled={absentProcessing}>
          {absentProcessing ? (absentConfirm?.isUnmark ? 'Clearing...' : 'Marking...') : (absentConfirm?.isUnmark ? 'Clear Absence' : 'Mark Absent')}
        </Button>
      </DialogActions>
    </Dialog>

    {/* ── Data Audit Panel ─────────────────────────────────────────────── */}
    <Accordion
      expanded={auditExpanded}
      onChange={(_, v) => setAuditExpanded(v)}
      sx={{ mt: 3, borderRadius: 2, '&:before': { display: 'none' } }}
      elevation={0}
    >
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <AuditIcon color="action" />
          <Typography variant="subtitle1" fontWeight={600}>Data Audit</Typography>
          {auditIssues !== null && (
            <Chip
              size="small"
              label={auditIssues.length === 0 ? 'Clean' : `${auditIssues.length} issue${auditIssues.length !== 1 ? 's' : ''}`}
              color={auditIssues.length === 0 ? 'success' : auditIssues.some(i => i.severity === 'error') ? 'error' : 'warning'}
              sx={{ ml: 1 }}
            />
          )}
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0 }}>
        {auditIssues === null ? (
          <Typography variant="body2" color="text.secondary">
            Click <strong>Run Audit</strong> to scan the loaded week for data anomalies.
          </Typography>
        ) : auditIssues.length === 0 ? (
          <Alert severity="success" icon={<CheckCircleIcon />}>
            No issues found — all player_matches for Week {selectedWeek} look clean.
          </Alert>
        ) : (
          <TableContainer component={Paper} elevation={0} variant="outlined" sx={{ borderRadius: 2 }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell width={28} />
                  <TableCell><strong>Match</strong></TableCell>
                  <TableCell><strong>Issue</strong></TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {auditIssues.map((issue, i) => (
                  <TableRow
                    key={i}
                    sx={{ bgcolor: issue.severity === 'error' ? 'error.50' : 'warning.50' }}
                  >
                    <TableCell>
                      <IssueIcon
                        fontSize="small"
                        color={issue.severity === 'error' ? 'error' : 'warning'}
                      />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {issue.player_name} vs {issue.opponent_name}
                    </TableCell>
                    <TableCell>{issue.issue}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </AccordionDetails>
    </Accordion>
    </>
  );
};

export default AdminScoreEntry;