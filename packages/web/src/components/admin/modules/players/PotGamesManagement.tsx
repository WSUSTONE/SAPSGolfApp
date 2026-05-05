import React, { useState, useMemo, useEffect, useCallback } from 'react';
import {
  Box,
  Typography,
  Button,
  Grid,
  Paper,
  Switch,
  Tooltip,
  Chip,
  Popover,
  Divider,
  FormControlLabel,
  TextField,
  Checkbox,
  ToggleButtonGroup,
  ToggleButton,
  InputAdornment,
  CircularProgress,
  Alert,
  Autocomplete,
} from '@mui/material';
import {
  Casino as CasinoIcon,
  AttachMoney as MoneyIcon,
  CheckCircle as CheckCircleIcon,
  GolfCourse as GolfCourseIcon,
  MoneyOff as UnpaidIcon,
  PersonRemove as RemovePersonIcon,
  EmojiEvents as TrophyIcon,
  Edit as EditIcon,
  Save as SaveIcon,
  Cancel as CancelIcon,
} from '@mui/icons-material';
import ResponsiveTable, { TableColumn } from '../../common/ResponsiveTable';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import AdminHero from '../../common/AdminHero';
import { RookieChip } from '../../../../components/RookieChip';

type PotGameRow = {
  id: string;
  name: string;
  inPotGame: boolean;
  inKpGame: boolean;
  hasPaid: boolean;
  amountPaid: number;
  expectedFee: number;
  outstanding: number;
};

type KpSlot = { player_id: string; player_name: string; hole_number: number | '' };
const emptyKpSlot = (): KpSlot => ({ player_id: '', player_name: '', hole_number: '' });

type KpPlayerOption = { id: string; name: string };
const KP_NONE_OPTION: KpPlayerOption = { id: '__none__', name: 'None — no winner' };

type WeekOption = { week_number: number; date: string | null };
type MatchScore = {
  player_id: string;
  player_name: string;
  gross_score: number | null;
  net_score: number | null;
};

const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

const PotGamesManagement: React.FC = () => {
  const { adminService, players, playerSideGames, seasons, fetchData, showNotification, showConfirmDialog } = useAdmin();
  const supabase = useSupabase();

  const activeSeason = seasons.find(s => s.is_active);
  const potFee = activeSeason?.pot_game_fee ?? 0;
  const kpFee = activeSeason?.kp_game_fee ?? 0;
  const excludeCount = activeSeason?.pot_game_gross_exclude ?? 1;

  const getExpectedFee = (inPotGame: boolean, inKpGame: boolean) =>
    (inPotGame ? potFee : 0) + (inKpGame ? kpFee : 0);

  // Active tab: 'players' | 'payout'
  const [activeTab, setActiveTab] = useState<'players' | 'payout'>('players');

  // Fee config editing
  const [editingFee, setEditingFee] = useState(false);
  const [potFeeInput, setPotFeeInput] = useState('');
  const [kpFeeInput, setKpFeeInput] = useState('');
  const [excludeInput, setExcludeInput] = useState('');
  const [feeSaving, setFeeSaving] = useState(false);

  const handleStartEditFee = () => {
    setPotFeeInput(potFee > 0 ? potFee.toString() : '');
    setKpFeeInput(kpFee > 0 ? kpFee.toString() : '');
    setExcludeInput(excludeCount.toString());
    setEditingFee(true);
  };

  const handleSaveFee = async () => {
    if (!activeSeason) return;
    setFeeSaving(true);
    const newPotFee = parseFloat(potFeeInput) || 0;
    const newKpFee = parseFloat(kpFeeInput) || 0;
    const newExclude = parseInt(excludeInput, 10) || 1;
    try {
      const { data, error } = await (supabase as any).rpc('update_season_pot_fees', {
        p_season_id: activeSeason.id,
        p_pot_game_fee: newPotFee,
        p_kp_game_fee: newKpFee,
        p_pot_game_gross_exclude: newExclude,
      });
      if (error) throw error;
      if (!data?.success) throw new Error(data?.error ?? 'Failed to save');
      await fetchData();
      showNotification('Pot game settings saved', 'success');
      setEditingFee(false);
    } catch (e) {
      showNotification(e instanceof Error ? e.message : 'Failed to save', 'error');
    }
    setFeeSaving(false);
  };

  // Show all players toggle
  const [showAll, setShowAll] = useState(false);

  // Payment popover state
  const [payAnchorEl, setPayAnchorEl] = useState<HTMLElement | null>(null);
  const [payRow, setPayRow] = useState<PotGameRow | null>(null);
  const [payHasPaid, setPayHasPaid] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [paySaving, setPaySaving] = useState(false);

  // Bulk selection
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkSaving, setBulkSaving] = useState(false);

  // Payout tab state
  const [weeks, setWeeks] = useState<WeekOption[]>([]);
  const [selectedWeek, setSelectedWeek] = useState<number | null>(null);
  const [weekScores, setWeekScores] = useState<MatchScore[]>([]);
  const [loadingScores, setLoadingScores] = useState(false);
  const [selectedPositions, setSelectedPositions] = useState<Set<number> | null>(null);
  const [teamPositionMap, setTeamPositionMap] = useState<Map<string, number>>(new Map());

  // KP winners state — 4 slots (2 front nine, 2 back nine)
  const [kpSlots, setKpSlots] = useState<KpSlot[]>([emptyKpSlot(), emptyKpSlot(), emptyKpSlot(), emptyKpSlot()]);
  const [kpSaving, setKpSaving] = useState(false);

  const currentYear = new Date().getFullYear();
  const rookiePlayerIds = useMemo(
    () => new Set(players.filter(p => (p as any).year_joined === currentYear).map(p => p.id)),
    [players, currentYear]
  );

  const rows: PotGameRow[] = useMemo(() => {
    return players.map(player => {
      const sg = playerSideGames.find(s => s.player_id === player.id);
      const inPotGame = sg?.in_pot_game ?? false;
      const inKpGame = sg?.in_kp_game ?? false;
      const amountPaid = sg?.amount_paid ?? 0;
      const hasPaid = sg?.has_paid ?? false;
      const expectedFee = getExpectedFee(inPotGame, inKpGame);
      return {
        id: player.id,
        name: player.name,
        inPotGame,
        inKpGame,
        hasPaid,
        amountPaid,
        expectedFee,
        // If marked paid, treat as settled regardless of amount entered
        outstanding: hasPaid ? 0 : (expectedFee > 0 ? Math.max(0, expectedFee - amountPaid) : 0),
      };
    });
  }, [players, playerSideGames, getExpectedFee]);

  const filteredRows = showAll ? rows : rows.filter(r => r.inPotGame || r.inKpGame);

  // Stats — cover both pot-only, KP-only, and both-enrolled players
  const enrolledPot = rows.filter(r => r.inPotGame).length;
  const enrolledKp = rows.filter(r => r.inKpGame).length;
  const enrolledAny = rows.filter(r => r.inPotGame || r.inKpGame);
  const paidCount = enrolledAny.filter(r => r.hasPaid).length;
  const totalCollected = enrolledAny.reduce((sum, r) => sum + r.amountPaid, 0);
  const totalOutstanding = enrolledAny.reduce((sum, r) => sum + r.outstanding, 0);
  const anyFeeSet = potFee > 0 || kpFee > 0;

  // Load team positions for pot game players
  useEffect(() => {
    if (!supabase || !activeSeason?.id) return;
    (supabase as any)
      .from('team_players')
      .select('player_id, position, teams!inner(season_id)')
      .eq('teams.season_id', activeSeason.id)
      .then(({ data }: { data: any[] | null }) => {
        const map = new Map<string, number>();
        for (const row of (data ?? [])) {
          if (row.player_id && row.position != null) map.set(row.player_id, row.position);
        }
        setTeamPositionMap(map);
      });
  }, [supabase, activeSeason?.id]);

  // Load weeks for payout tab
  const loadWeeks = useCallback(async () => {
    if (!supabase || !activeSeason?.id) return;
    const { data } = await (supabase as any)
      .from('matches')
      .select('week_number, date')
      .eq('season_id', activeSeason.id)
      .order('week_number', { ascending: true });

    const seen = new Map<number, string | null>();
    for (const m of (data ?? [])) {
      if (!seen.has(m.week_number)) seen.set(m.week_number, m.date ?? null);
    }
    const weekList: WeekOption[] = Array.from(seen.entries()).map(([wn, date]) => ({ week_number: wn, date }));
    setWeeks(weekList);
    if (weekList.length > 0 && selectedWeek == null) {
      // Default to the most recent week that has already occurred (date <= today),
      // falling back to the highest week number if dates aren't set.
      const today = new Date().toISOString().slice(0, 10);
      const pastWeeks = weekList.filter(w => !w.date || w.date <= today);
      const best = pastWeeks.length > 0
        ? pastWeeks[pastWeeks.length - 1]
        : weekList[weekList.length - 1];
      setSelectedWeek(best.week_number);
    }
  }, [supabase, activeSeason?.id]);

  const loadWeekScores = useCallback(async () => {
    if (!supabase || !activeSeason?.id || selectedWeek == null) return;
    setLoadingScores(true);

    // Get match IDs for this season/week
    const { data: matchData } = await supabase
      .from('matches')
      .select('id')
      .eq('season_id', activeSeason.id)
      .eq('week_number', selectedWeek);

    const matchIds = (matchData ?? []).map((m: any) => m.id);

    if (matchIds.length === 0) {
      setWeekScores([]);
      setLoadingScores(false);
      return;
    }

    // Fetch scores from both sides of each player_match
    const { data: pmData } = await supabase
      .from('player_matches')
      .select('player_id, opponent_id, gross_score, net_score, opponent_gross_score, opponent_net_score')
      .in('match_id', matchIds);

    const playerNameById = new Map(players.map(p => [p.id, p.name]));
    const scoreMap = new Map<string, { gross_score: number | null; net_score: number | null }>();
    for (const pm of (pmData ?? []) as any[]) {
      if (pm.player_id && !scoreMap.has(pm.player_id) && pm.gross_score !== 0) {
        scoreMap.set(pm.player_id, { gross_score: pm.gross_score, net_score: pm.net_score });
      }
      if (pm.opponent_id && !scoreMap.has(pm.opponent_id) && pm.opponent_gross_score !== 0) {
        scoreMap.set(pm.opponent_id, { gross_score: pm.opponent_gross_score, net_score: pm.opponent_net_score });
      }
    }
    const scores: MatchScore[] = Array.from(scoreMap.entries()).map(([player_id, s]) => ({
      player_id,
      player_name: playerNameById.get(player_id) ?? 'Unknown',
      gross_score: s.gross_score,
      net_score: s.net_score,
    }));

    setWeekScores(scores);
    setLoadingScores(false);
  }, [supabase, activeSeason?.id, selectedWeek, players]);

  const loadKpWinners = useCallback(async () => {
    if (!supabase || !activeSeason?.id || selectedWeek == null) {
      setKpSlots([emptyKpSlot(), emptyKpSlot(), emptyKpSlot(), emptyKpSlot()]);
      return;
    }
    const { data } = await (supabase as any).rpc('get_kp_winners', {
      p_season_id: activeSeason.id,
      p_week_number: selectedWeek,
    });
    const loaded: KpSlot[] = (data ?? []).map((r: any) => ({
      player_id: r.player_id ?? KP_NONE_OPTION.id,
      player_name: r.player_name ?? KP_NONE_OPTION.name,
      hole_number: r.hole_number,
    }));
    setKpSlots([
      loaded[0] ?? emptyKpSlot(),
      loaded[1] ?? emptyKpSlot(),
      loaded[2] ?? emptyKpSlot(),
      loaded[3] ?? emptyKpSlot(),
    ]);
  }, [supabase, activeSeason?.id, selectedWeek]);

  const updateKpSlot = (index: number, patch: Partial<KpSlot>) => {
    setKpSlots(prev => prev.map((s, i) => i === index ? { ...s, ...patch } : s));
  };

  const saveKpWinners = async () => {
    if (!supabase || !activeSeason?.id || selectedWeek == null) return;
    setKpSaving(true);
    try {
      const winners = kpSlots
        .filter(s => s.hole_number !== '')
        .map(s => ({
          player_id: s.player_id && s.player_id !== KP_NONE_OPTION.id ? s.player_id : null,
          hole_number: s.hole_number,
        }));
      const { error } = await (supabase as any).rpc('set_kp_winners', {
        p_season_id: activeSeason.id,
        p_week_number: selectedWeek,
        p_winners: winners,
      });
      if (error) throw error;
      showNotification('KP winners saved', 'success');
    } catch (e) {
      showNotification(e instanceof Error ? e.message : 'Failed to save', 'error');
    }
    setKpSaving(false);
  };

  const kpPlayers = useMemo(() => rows.filter(r => r.inKpGame), [rows]);

  useEffect(() => { loadWeeks(); }, [loadWeeks]);
  useEffect(() => {
    if (activeTab === 'payout') { loadWeekScores(); loadKpWinners(); }
  }, [activeTab, loadWeekScores, loadKpWinners]);

  // Compute payout leaderboards
  const potPlayerIds = useMemo(() => new Set(rows.filter(r => r.inPotGame).map(r => r.id)), [rows]);

  const leaderboard = useMemo(() => {
    const potScores = weekScores.filter(s => potPlayerIds.has(s.player_id));
    const grossSorted = potScores
      .filter(s => s.gross_score != null)
      .sort((a, b) => (a.gross_score ?? 999) - (b.gross_score ?? 999));
    const netSorted = potScores
      .filter(s => s.net_score != null)
      .sort((a, b) => (a.net_score ?? 999) - (b.net_score ?? 999));
    // Tie-aware rank: players with the same score share the same rank
    const tieRank = (sorted: typeof grossSorted, idx: number, scoreKey: 'gross_score' | 'net_score') => {
      const score = sorted[idx][scoreKey];
      // Rank = index of first player with this score + 1
      const firstIdx = sorted.findIndex(s => s[scoreKey] === score);
      return firstIdx + 1;
    };
    return grossSorted.map((s, i) => {
      const netIdx = netSorted.findIndex(n => n.player_id === s.player_id);
      return {
        player_id: s.player_id,
        player_name: s.player_name,
        gross_score: s.gross_score,
        net_score: s.net_score,
        gross_position: tieRank(grossSorted, i, 'gross_score') as number | null,
        net_position: netIdx >= 0 ? tieRank(netSorted, netIdx, 'net_score') : (null as number | null),
        team_position: teamPositionMap.get(s.player_id) ?? null,
      };
    });
  }, [weekScores, potPlayerIds, teamPositionMap]);

  const displayedLeaderboard = useMemo(() => {
    let sorted = [...leaderboard];

    // Apply position filter first
    if (selectedPositions && selectedPositions.size > 0) {
      sorted = sorted.filter(r => r.team_position != null && selectedPositions.has(r.team_position));
    }

    // Re-rank within the filtered set using tie-aware logic
    const rerank = (entries: typeof sorted, scoreKey: 'gross_score' | 'net_score') => {
      const withScore = [...entries]
        .filter(e => e[scoreKey] != null)
        .sort((a, b) => (a[scoreKey] ?? 999) - (b[scoreKey] ?? 999));
      const rankMap = new Map<string, number>();
      withScore.forEach((e) => {
        if (!rankMap.has(e.player_id)) {
          const firstIdx = withScore.findIndex(s => s[scoreKey] === e[scoreKey]);
          rankMap.set(e.player_id, firstIdx + 1);
        }
      });
      return rankMap;
    };

    const grossRankMap = rerank(sorted, 'gross_score');
    const netRankMap = rerank(sorted, 'net_score');

    sorted = sorted.map(e => ({
      ...e,
      gross_position: grossRankMap.get(e.player_id) ?? (e.gross_score != null ? e.gross_position : null),
      net_position: netRankMap.get(e.player_id) ?? (e.net_score != null ? e.net_position : null),
    }));

    return sorted;
  }, [leaderboard, selectedPositions]);

  const grossLeaderboard = useMemo(() =>
    [...displayedLeaderboard]
      .filter(e => e.gross_score != null)
      .sort((a, b) => (a.gross_position ?? 999) - (b.gross_position ?? 999)),
    [displayedLeaderboard]
  );

  const netLeaderboard = useMemo(() =>
    [...displayedLeaderboard]
      .filter(e => e.net_score != null)
      .sort((a, b) => (a.net_position ?? 999) - (b.net_position ?? 999)),
    [displayedLeaderboard]
  );

  const POSITION_PRESETS = [
    { label: 'All', positions: null as Set<number> | null },
    { label: '1 · 2 · 3', positions: new Set([1, 2, 3]) },
    { label: '4 · 5 · 6', positions: new Set([4, 5, 6]) },
  ];

  const isPresetActive = (preset: { positions: Set<number> | null }) => {
    if (!preset.positions && !selectedPositions) return true;
    if (!preset.positions || !selectedPositions) return false;
    if (preset.positions.size !== selectedPositions.size) return false;
    for (const p of preset.positions) if (!selectedPositions.has(p)) return false;
    return true;
  };

  const togglePosition = (pos: number) => {
    setSelectedPositions(prev => {
      if (!prev) return new Set([pos]);
      const next = new Set(prev);
      if (next.has(pos)) { next.delete(pos); return next.size === 0 ? null : next; }
      next.add(pos);
      return next;
    });
  };

  // Players tab handlers
  const handleToggle = async (row: PotGameRow, field: 'inPotGame' | 'inKpGame') => {
    if (!adminService || row[field]) return;
    try {
      const result = await adminService.setPlayerSideGames({
        playerId: row.id,
        inPotGame: field === 'inPotGame' ? true : row.inPotGame,
        inKpGame: field === 'inKpGame' ? true : row.inKpGame,
        hasPaid: row.hasPaid,
        amountPaid: row.amountPaid,
      });
      if (!result.success) throw new Error(result.error?.message ?? 'Failed');
      await fetchData();
      showNotification(`${row.name} enrolled`, 'success');
    } catch (e) {
      showNotification(e instanceof Error ? e.message : 'Failed to update', 'error');
    }
  };

  const handleUnenroll = async (row: PotGameRow) => {
    const confirmed = await showConfirmDialog(
      'Remove Enrollment',
      `Remove ${row.name} from all side games? This is an admin override and should only be used to correct mistakes.`
    );
    if (!confirmed) return;
    try {
      const result = await adminService!.setPlayerSideGames({
        playerId: row.id,
        inPotGame: false,
        inKpGame: false,
        hasPaid: false,
        amountPaid: 0,
      });
      if (!result.success) throw new Error(result.error?.message ?? 'Failed');
      await fetchData();
      showNotification(`${row.name} removed from side games`, 'success');
    } catch (e) {
      showNotification(e instanceof Error ? e.message : 'Failed to remove', 'error');
    }
  };

  const handleOpenPayPopover = (e: React.MouseEvent<HTMLElement>, row: PotGameRow) => {
    e.stopPropagation();
    setPayRow(row);
    setPayHasPaid(row.hasPaid);
    setPayAmount(row.amountPaid > 0 ? row.amountPaid.toString() : '');
    setPayAnchorEl(e.currentTarget);
  };

  const handleClosePayPopover = () => {
    setPayAnchorEl(null);
    setPayRow(null);
    setPaySaving(false);
  };

  const handleSavePayment = async () => {
    if (!adminService || !payRow) return;
    setPaySaving(true);
    const amount = parseFloat(payAmount) || 0;
    try {
      const result = await adminService.setPlayerSideGames({
        playerId: payRow.id,
        inPotGame: payRow.inPotGame,
        inKpGame: payRow.inKpGame,
        hasPaid: payHasPaid,
        amountPaid: amount,
      });
      if (!result.success) throw new Error(result.error?.message ?? 'Failed');
      await fetchData();
      showNotification('Payment updated', 'success');
    } catch (e) {
      showNotification(e instanceof Error ? e.message : 'Failed to save', 'error');
    }
    handleClosePayPopover();
  };

  const enrolledInView = filteredRows.filter(r => r.inPotGame || r.inKpGame);
  const allSelected = enrolledInView.length > 0 && enrolledInView.every(r => selected.has(r.id));

  const toggleSelectAll = () => {
    setSelected(allSelected ? new Set() : new Set(enrolledInView.map(r => r.id)));
  };

  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleBulkMarkPaid = async () => {
    if (!adminService || selected.size === 0) return;
    setBulkSaving(true);
    try {
      const targets = rows.filter(r => selected.has(r.id));
      await Promise.all(
        targets.map(r => adminService!.setPlayerSideGames({
          playerId: r.id,
          inPotGame: r.inPotGame,
          inKpGame: r.inKpGame,
          hasPaid: true,
          // Set amountPaid to the full expected fee if not already at or above it
          amountPaid: Math.max(r.amountPaid, r.expectedFee),
        }))
      );
      await fetchData();
      setSelected(new Set());
      showNotification(`${targets.length} player(s) marked as paid`, 'success');
    } catch {
      showNotification('Failed to mark as paid', 'error');
    }
    setBulkSaving(false);
  };

  const columns: TableColumn<PotGameRow>[] = [
    {
      id: 'select' as any,
      label: (
        <Checkbox
          checked={allSelected}
          indeterminate={selected.size > 0 && !allSelected}
          onChange={toggleSelectAll}
          size="small"
        />
      ) as any,
      priority: 'high',
      minWidth: 50,
      align: 'center',
      format: (_, row) =>
        row.inPotGame || row.inKpGame ? (
          <Checkbox
            checked={selected.has(row.id)}
            onChange={() => toggleSelect(row.id)}
            size="small"
            onClick={e => e.stopPropagation()}
          />
        ) : null,
    },
    {
      id: 'name',
      label: 'Player',
      priority: 'high',
      minWidth: 160,
      format: (value, row) => (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Typography variant="body2" fontWeight={500}>{value as string}</Typography>
          {rookiePlayerIds.has(row.id) && <RookieChip />}
        </Box>
      ),
    },
    {
      id: 'inPotGame' as any,
      label: 'Pot Game',
      priority: 'high',
      align: 'center',
      minWidth: 100,
      format: (_, row) => (
        <Tooltip title={row.inPotGame ? 'Enrolled' : 'Click to enroll — cannot be undone'} arrow>
          <Switch
            checked={row.inPotGame}
            onChange={() => handleToggle(row, 'inPotGame')}
            disabled={row.inPotGame}
            color="primary"
            size="small"
          />
        </Tooltip>
      ),
    },
    {
      id: 'inKpGame' as any,
      label: 'KP Game',
      priority: 'high',
      align: 'center',
      minWidth: 100,
      format: (_, row) => (
        <Tooltip title={row.inKpGame ? 'Enrolled' : 'Click to enroll — cannot be undone'} arrow>
          <Switch
            checked={row.inKpGame}
            onChange={() => handleToggle(row, 'inKpGame')}
            disabled={row.inKpGame}
            color="secondary"
            size="small"
          />
        </Tooltip>
      ),
    },
    {
      id: 'hasPaid' as any,
      label: 'Payment',
      priority: 'medium',
      align: 'center',
      minWidth: 130,
      format: (_, row) => {
        if (!row.inPotGame && !row.inKpGame) return <Typography variant="body2" color="text.disabled">—</Typography>;
        return (
          <Tooltip title="Click to edit payment" arrow>
            <Box
              onClick={(e) => handleOpenPayPopover(e, row)}
              sx={{ cursor: 'pointer', display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 0.25 }}
            >
              <Chip
                label={row.hasPaid ? 'Paid' : row.amountPaid > 0 ? 'Partial' : 'Unpaid'}
                color={row.hasPaid ? 'success' : row.amountPaid > 0 ? 'info' : 'warning'}
                size="small"
                icon={row.hasPaid ? <CheckCircleIcon /> : <UnpaidIcon />}
              />
              {row.amountPaid > 0 && (
                <Typography variant="caption" color="text.secondary">${row.amountPaid.toFixed(2)}</Typography>
              )}
            </Box>
          </Tooltip>
        );
      },
    },
    ...(anyFeeSet ? [{
      id: 'outstanding' as any,
      label: 'Outstanding',
      priority: 'medium' as const,
      align: 'center' as const,
      minWidth: 110,
      format: (_: any, row: PotGameRow) => {
        if (!row.inPotGame && !row.inKpGame) return <Typography variant="body2" color="text.disabled">—</Typography>;
        if (row.outstanding === 0) return <Chip label="Settled" color="success" size="small" />;
        return (
          <Chip
            label={`$${row.outstanding.toFixed(2)} owed`}
            color="warning"
            size="small"
          />
        );
      },
    }] : []),
    {
      id: 'actions' as any,
      label: '',
      priority: 'low',
      align: 'center',
      minWidth: 60,
      format: (_, row) =>
        row.inPotGame || row.inKpGame ? (
          <Tooltip title="Admin override: remove enrollment" arrow>
            <Box
              component="span"
              onClick={() => handleUnenroll(row)}
              sx={{ cursor: 'pointer', color: 'error.light', display: 'inline-flex', alignItems: 'center' }}
            >
              <RemovePersonIcon fontSize="small" />
            </Box>
          </Tooltip>
        ) : null,
    },
  ];

  return (
    <Box>
      <AdminHero
        title="Pot Games Management"
        subtitle="Manage pot game entries, fees, and player payments"
        theme="green"
      />
      {/* Header */}
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1 }}>
        <Typography variant="h5">
          Pot Games{activeSeason ? ` — ${activeSeason.name}` : ''}
        </Typography>
        {/* Fee config */}
        {!editingFee ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Pot: <strong>{potFee > 0 ? `$${potFee.toFixed(2)}` : 'not set'}</strong>
              {' · '}
              KP: <strong>{kpFee > 0 ? `$${kpFee.toFixed(2)}` : 'not set'}</strong>
              {' · '}
              Excludes: <strong>{excludeCount} low gross</strong>
            </Typography>
            <Tooltip title="Edit fees and net exclusion settings" arrow>
              <Box component="span" onClick={handleStartEditFee} sx={{ cursor: 'pointer', color: 'primary.main', display: 'inline-flex' }}>
                <EditIcon fontSize="small" />
              </Box>
            </Tooltip>
          </Box>
        ) : (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <TextField
              label="Pot Game Fee"
              size="small"
              type="number"
              value={potFeeInput}
              onChange={e => setPotFeeInput(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
              sx={{ width: 130 }}
              inputProps={{ min: 0, step: '0.01' }}
            />
            <TextField
              label="KP Game Fee"
              size="small"
              type="number"
              value={kpFeeInput}
              onChange={e => setKpFeeInput(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
              sx={{ width: 120 }}
              inputProps={{ min: 0, step: '0.01' }}
            />
            <TextField
              label="Exclude (gross)"
              size="small"
              type="number"
              value={excludeInput}
              onChange={e => setExcludeInput(e.target.value)}
              sx={{ width: 130 }}
              inputProps={{ min: 0, step: 1 }}
            />
            <Button size="small" variant="contained" startIcon={<SaveIcon />} onClick={handleSaveFee} disabled={feeSaving}>
              {feeSaving ? 'Saving…' : 'Save'}
            </Button>
            <Button size="small" startIcon={<CancelIcon />} onClick={() => setEditingFee(false)}>Cancel</Button>
          </Box>
        )}
      </Box>

      {/* Stats Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} sm={anyFeeSet ? 2 : 3}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CasinoIcon sx={{ fontSize: 32, color: 'primary.main' }} />
            <Box>
              <Typography variant="h5">{enrolledPot}</Typography>
              <Typography variant="body2" color="text.secondary">In Pot Game</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={anyFeeSet ? 2 : 3}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <GolfCourseIcon sx={{ fontSize: 32, color: 'secondary.main' }} />
            <Box>
              <Typography variant="h5">{enrolledKp}</Typography>
              <Typography variant="body2" color="text.secondary">In KP Game</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={anyFeeSet ? 2 : 3}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <CheckCircleIcon sx={{ fontSize: 32, color: 'success.main' }} />
            <Box>
              <Typography variant="h5" color="success.main">{paidCount}</Typography>
              <Typography variant="body2" color="text.secondary">Paid</Typography>
            </Box>
          </Paper>
        </Grid>
        <Grid item xs={6} sm={anyFeeSet ? 2 : 3}>
          <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <MoneyIcon sx={{ fontSize: 32, color: 'success.dark' }} />
            <Box>
              <Typography variant="h5" color="success.dark">${totalCollected.toFixed(2)}</Typography>
              <Typography variant="body2" color="text.secondary">Collected</Typography>
            </Box>
          </Paper>
        </Grid>
        {anyFeeSet && (
          <Grid item xs={12} sm={4}>
            <Paper sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5, borderLeft: 4, borderColor: 'warning.main' }}>
              <UnpaidIcon sx={{ fontSize: 32, color: 'warning.main' }} />
              <Box>
                <Typography variant="h5" color="warning.main">${totalOutstanding.toFixed(2)}</Typography>
                <Typography variant="body2" color="text.secondary">Outstanding ({enrolledAny.length - paidCount} players)</Typography>
              </Box>
            </Paper>
          </Grid>
        )}
      </Grid>

      {/* Tab toggle */}
      <ToggleButtonGroup
        value={activeTab}
        exclusive
        onChange={(_, v) => v && setActiveTab(v)}
        size="small"
        sx={{ mb: 2 }}
      >
        <ToggleButton value="players">Players</ToggleButton>
        <ToggleButton value="payout">Payout View</ToggleButton>
      </ToggleButtonGroup>

      {/* Players tab */}
      {activeTab === 'players' && (
        <Box>
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 2, flexWrap: 'wrap' }}>
            <Chip
              label={showAll ? 'Showing All Players' : 'Enrolled Only'}
              onClick={() => setShowAll(v => !v)}
              variant={showAll ? 'filled' : 'outlined'}
              color={showAll ? 'primary' : 'default'}
            />
            {selected.size > 0 && (
              <Button
                variant="contained"
                color="success"
                size="small"
                startIcon={<MoneyIcon />}
                onClick={handleBulkMarkPaid}
                disabled={bulkSaving}
              >
                {bulkSaving ? 'Saving…' : `Mark ${selected.size} as Paid`}
              </Button>
            )}
          </Box>

          {filteredRows.length === 0 ? (
            <Box sx={{ textAlign: 'center', py: 4 }}>
              <Typography color="text.secondary" gutterBottom>No players enrolled yet.</Typography>
              <Button onClick={() => setShowAll(true)}>Show All Players to Enroll</Button>
            </Box>
          ) : (
            <ResponsiveTable
              columns={columns}
              data={filteredRows}
              keyField="id"
              emptyMessage="No players found"
              mobileCardTitle={(row) => row.name}
            />
          )}
        </Box>
      )}

      {/* Payout tab */}
      {activeTab === 'payout' && (
        <Box>
          {weeks.length === 0 ? (
            <Alert severity="info">No weeks found for this season.</Alert>
          ) : (
            <>
              {/* Week selector */}
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 3 }}>
                {weeks.map(w => (
                  <Chip
                    key={w.week_number}
                    label={`Week ${w.week_number}`}
                    onClick={() => setSelectedWeek(w.week_number)}
                    color={selectedWeek === w.week_number ? 'primary' : 'default'}
                    variant={selectedWeek === w.week_number ? 'filled' : 'outlined'}
                  />
                ))}
              </Box>

              {loadingScores ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                  <CircularProgress />
                </Box>
              ) : selectedWeek == null ? (
                <Alert severity="info">Select a week to view payout positions.</Alert>
              ) : leaderboard.length === 0 ? (
                <Alert severity="info">No scores recorded for pot game players in Week {selectedWeek}.</Alert>
              ) : (
                <Box>
                  {/* Position filter controls */}
                  <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ mr: 0.25 }}>Team Pos:</Typography>
                      {POSITION_PRESETS.map(preset => (
                        <Chip
                          key={preset.label}
                          label={preset.label}
                          onClick={() => setSelectedPositions(preset.positions ? new Set(preset.positions) : null)}
                          color={isPresetActive(preset) ? 'primary' : 'default'}
                          variant={isPresetActive(preset) ? 'filled' : 'outlined'}
                          size="small"
                        />
                      ))}
                      <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                      {[1,2,3,4,5,6].map(pos => (
                        <Chip
                          key={pos}
                          label={pos}
                          onClick={() => togglePosition(pos)}
                          color={selectedPositions?.has(pos) ? 'secondary' : 'default'}
                          variant={selectedPositions?.has(pos) ? 'filled' : 'outlined'}
                          size="small"
                          sx={{ minWidth: 36 }}
                        />
                      ))}
                    </Box>
                  </Box>

                  {/* KP Winners */}
                  <Paper sx={{ p: 2 }}>
                    <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <GolfCourseIcon color="secondary" />
                      KP Winners
                    </Typography>
                    <Divider sx={{ mb: 1.5 }} />
                    {kpPlayers.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">No players enrolled in the KP game.</Typography>
                    ) : (
                      <>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                          2 Front · 2 Back — enter hole number (1–18) and search for the winning player.
                        </Typography>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mb: 2 }}>
                          {kpSlots.map((slot, i) => (
                            <Box key={i} sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                              <TextField
                                label="Hole"
                                size="small"
                                type="number"
                                value={slot.hole_number}
                                onChange={e => {
                                  const raw = parseInt(e.target.value, 10);
                                  updateKpSlot(i, { hole_number: e.target.value === '' ? '' : Math.min(18, Math.max(1, raw)) });
                                }}
                                inputProps={{ min: 1, max: 18 }}
                                sx={{ width: 80 }}
                              />
                              <Autocomplete<KpPlayerOption>
                                options={[KP_NONE_OPTION, ...kpPlayers.map(p => ({ id: p.id, name: p.name }))]}
                                getOptionLabel={p => p.name}
                                value={
                                  slot.player_id === KP_NONE_OPTION.id ? KP_NONE_OPTION :
                                  slot.player_id ? (kpPlayers.find(p => p.id === slot.player_id) ? { id: slot.player_id, name: slot.player_name } : null) :
                                  null
                                }
                                onChange={(_, player) => updateKpSlot(i, {
                                  player_id: player?.id ?? '',
                                  player_name: player?.id && player.id !== KP_NONE_OPTION.id ? player.name : '',
                                })}
                                isOptionEqualToValue={(opt, val) => opt.id === val.id}
                                renderInput={params => (
                                  <TextField {...params} label={`Winner ${i + 1}`} size="small" />
                                )}
                                sx={{ flex: 1 }}
                              />
                            </Box>
                          ))}
                        </Box>
                        <Button
                          size="small"
                          variant="contained"
                          startIcon={<SaveIcon />}
                          onClick={saveKpWinners}
                          disabled={kpSaving}
                        >
                          {kpSaving ? 'Saving…' : 'Save KP Winners'}
                        </Button>
                      </>
                    )}
                  </Paper>

                  {/* Leaderboard */}
                  <Paper sx={{ p: 2, mt: 2 }}>
                    <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <TrophyIcon color="warning" />
                      Rankings
                      {selectedPositions && selectedPositions.size > 0 && (
                        <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 0.5 }}>
                          — positions {Array.from(selectedPositions).sort((a, b) => a - b).join(', ')}
                        </Typography>
                      )}
                    </Typography>
                    <Divider sx={{ mb: 1 }} />

                    {/* Column headers */}
                    <Box sx={{ display: 'grid', gridTemplateColumns: '36px 1fr 52px 16px 36px 1fr 52px', gap: 0.5, px: 1, mb: 0.5, alignItems: 'center' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>#</Typography>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>Low Gross</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>Gross</Typography>
                      <Box />
                      <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>#</Typography>
                      <Typography variant="caption" color="text.secondary" fontWeight={600}>Low Net</Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'right' }}>Net</Typography>
                    </Box>
                    <Divider sx={{ mb: 0.5 }} />

                    {Array.from({ length: Math.max(grossLeaderboard.length, netLeaderboard.length) }).map((_, i) => {
                      const g = grossLeaderboard[i];
                      const n = netLeaderboard[i];
                      return (
                        <Box
                          key={i}
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: '36px 1fr 52px 16px 36px 1fr 52px',
                            gap: 0.5,
                            alignItems: 'center',
                            py: 0.75,
                            px: 1,
                            borderRadius: 1,
                          }}
                        >
                          {/* Gross side */}
                          <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary' }}>
                            {g?.gross_position != null ? ordinal(g.gross_position) : ''}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            {g && <><Typography variant="body2">{g.player_name}</Typography>{rookiePlayerIds.has(g.player_id) && <RookieChip />}</>}
                          </Box>
                          <Typography variant="body2" fontWeight={700} sx={{ textAlign: 'right' }}>
                            {g?.gross_score ?? ''}
                          </Typography>
                          {/* Center divider */}
                          <Divider orientation="vertical" flexItem sx={{ mx: 'auto' }} />
                          {/* Net side */}
                          <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary' }}>
                            {n?.net_position != null ? ordinal(n.net_position) : ''}
                          </Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                            {n && <><Typography variant="body2">{n.player_name}</Typography>{rookiePlayerIds.has(n.player_id) && <RookieChip />}</>}
                          </Box>
                          <Typography variant="body2" fontWeight={700} sx={{ textAlign: 'right' }}>
                            {n?.net_score ?? ''}
                          </Typography>
                        </Box>
                      );
                    })}

                    {grossLeaderboard.length === 0 && netLeaderboard.length === 0 && (
                      <Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>
                        No players at selected positions.
                      </Typography>
                    )}
                  </Paper>

                </Box>
              )}
            </>
          )}
        </Box>
      )}

      {/* Payment Popover */}
      <Popover
        open={Boolean(payAnchorEl)}
        anchorEl={payAnchorEl}
        onClose={handleClosePayPopover}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        transformOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Box sx={{ p: 2, width: 220 }}>
          <Typography variant="subtitle2" gutterBottom>{payRow?.name}</Typography>
          {payRow && anyFeeSet && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
              {[
                payRow.inPotGame && potFee > 0 && `Pot $${potFee.toFixed(2)}`,
                payRow.inKpGame && kpFee > 0 && `KP $${kpFee.toFixed(2)}`,
              ].filter(Boolean).join(' + ')}
              {' = '}
              <strong>${payRow.expectedFee.toFixed(2)} owed</strong>
            </Typography>
          )}
          <Divider sx={{ mb: 1.5 }} />
          <FormControlLabel
            control={
              <Switch
                checked={payHasPaid}
                onChange={(_, c) => {
                  setPayHasPaid(c);
                  // Auto-fill amount to expected fee when marking paid in full
                  if (c && payRow && parseFloat(payAmount || '0') < payRow.expectedFee) {
                    setPayAmount(payRow.expectedFee.toFixed(2));
                  }
                }}
                color="success"
                size="small"
              />
            }
            label="Paid in full"
            sx={{ mb: 1, display: 'flex' }}
          />
          <TextField
            label="Amount Paid ($)"
            type="number"
            fullWidth
            size="small"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            inputProps={{ min: 0, step: '0.01' }}
            sx={{ mb: 1.5 }}
          />
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" onClick={handleClosePayPopover} fullWidth>Cancel</Button>
            <Button size="small" variant="contained" onClick={handleSavePayment} disabled={paySaving} fullWidth>
              {paySaving ? 'Saving…' : 'Save'}
            </Button>
          </Box>
        </Box>
      </Popover>
    </Box>
  );
};

export default PotGamesManagement;
