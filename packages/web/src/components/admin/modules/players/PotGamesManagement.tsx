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
    const { data } = await (supabase as any).rpc('get_player_matches_by_week', {
      p_season_id: activeSeason.id,
      p_week_number: selectedWeek,
    });
    setWeekScores(data ?? []);
    setLoadingScores(false);
  }, [supabase, activeSeason?.id, selectedWeek]);

  useEffect(() => { loadWeeks(); }, [loadWeeks]);
  useEffect(() => {
    if (activeTab === 'payout') loadWeekScores();
  }, [activeTab, loadWeekScores]);

  // Compute payout leaderboards
  const potPlayerIds = useMemo(() => new Set(rows.filter(r => r.inPotGame).map(r => r.id)), [rows]);

  const { grossLeaderboard, netLeaderboard } = useMemo(() => {
    const potScores = weekScores
      .filter(s => potPlayerIds.has(s.player_id) && s.gross_score != null);

    const grossSorted = [...potScores]
      .sort((a, b) => (a.gross_score ?? 999) - (b.gross_score ?? 999));

    const excludedIds = new Set(grossSorted.slice(0, excludeCount).map(s => s.player_id));

    const netSorted = potScores
      .filter(s => !excludedIds.has(s.player_id) && s.net_score != null)
      .sort((a, b) => (a.net_score ?? 999) - (b.net_score ?? 999));

    return {
      grossLeaderboard: grossSorted.map((s, i) => ({ ...s, position: i + 1 })),
      netLeaderboard: netSorted.map((s, i) => ({ ...s, position: i + 1 })),
    };
  }, [weekScores, potPlayerIds, excludeCount]);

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
      format: (value) => <Typography variant="body2" fontWeight={500}>{value as string}</Typography>,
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
              ) : grossLeaderboard.length === 0 ? (
                <Alert severity="info">No scores recorded for pot game players in Week {selectedWeek}.</Alert>
              ) : (
                <Grid container spacing={2}>
                  {/* Gross Leaderboard */}
                  <Grid item xs={12} md={6}>
                    <Paper sx={{ p: 2 }}>
                      <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TrophyIcon color="warning" /> Low Gross
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                        Top {excludeCount} excluded from net competition
                      </Typography>
                      <Divider sx={{ mb: 1 }} />
                      {grossLeaderboard.map((entry, idx) => (
                        <React.Fragment key={entry.player_id}>
                          {idx === 3 && (
                            <Divider sx={{ my: 1 }}>
                              <Chip label="Group B" size="small" color="info" />
                            </Divider>
                          )}
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1.5,
                              py: 0.75,
                              px: 1,
                              borderRadius: 1,
                              bgcolor: entry.position <= 3 ? 'success.50' : entry.position <= 6 ? 'info.50' : 'transparent',
                              opacity: entry.position > 6 ? 0.6 : 1,
                            }}
                          >
                            <Chip
                              label={ordinal(entry.position)}
                              size="small"
                              color={entry.position <= 3 ? 'success' : entry.position <= 6 ? 'info' : 'default'}
                              sx={{ minWidth: 44 }}
                            />
                            <Typography variant="body2" sx={{ flex: 1 }}>{entry.player_name}</Typography>
                            <Typography variant="body2" fontWeight={700}>{entry.gross_score}</Typography>
                          </Box>
                        </React.Fragment>
                      ))}
                    </Paper>
                  </Grid>

                  {/* Net Leaderboard */}
                  <Grid item xs={12} md={6}>
                    <Paper sx={{ p: 2 }}>
                      <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <TrophyIcon color="info" /> Low Net
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1.5 }}>
                        {excludeCount} low gross winner{excludeCount !== 1 ? 's' : ''} excluded
                      </Typography>
                      <Divider sx={{ mb: 1 }} />
                      {netLeaderboard.length === 0 ? (
                        <Typography variant="body2" color="text.secondary">No net scores available.</Typography>
                      ) : netLeaderboard.map((entry, idx) => (
                        <React.Fragment key={entry.player_id}>
                          {idx === 3 && (
                            <Divider sx={{ my: 1 }}>
                              <Chip label="Group B" size="small" color="info" />
                            </Divider>
                          )}
                          <Box
                            sx={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 1.5,
                              py: 0.75,
                              px: 1,
                              borderRadius: 1,
                              bgcolor: entry.position <= 3 ? 'success.50' : entry.position <= 6 ? 'info.50' : 'transparent',
                              opacity: entry.position > 6 ? 0.6 : 1,
                            }}
                          >
                            <Chip
                              label={ordinal(entry.position)}
                              size="small"
                              color={entry.position <= 3 ? 'success' : entry.position <= 6 ? 'info' : 'default'}
                              sx={{ minWidth: 44 }}
                            />
                            <Typography variant="body2" sx={{ flex: 1 }}>{entry.player_name}</Typography>
                            <Typography variant="body2" fontWeight={700}>{entry.net_score}</Typography>
                          </Box>
                        </React.Fragment>
                      ))}
                    </Paper>
                  </Grid>
                </Grid>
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
