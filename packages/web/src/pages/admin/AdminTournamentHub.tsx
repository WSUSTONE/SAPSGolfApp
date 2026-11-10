import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Box,
  Typography,
  Paper,
  Tabs,
  Tab,
  Button,
  CircularProgress,
  Chip,
  Divider,
  Card,
  CardContent,
  CardActions,
  Grid,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Snackbar,
  Tooltip,
  TextField,
  Switch,
  FormControlLabel,
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Edit as EditIcon,
  Visibility as VisibilityIcon,
  Group as GroupIcon,
  DateRange as RoundsIcon,
  Place as CourseIcon,
  EmojiEvents as TrophyIcon,
  DateRange as DateIcon,
  DirectionsRun as HorseRaceIcon,
  Leaderboard as LeaderboardIcon,
  Calculate as CalculateIcon,
  Lock as LockIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import TournamentSignupsTab from '../../components/tournament/TournamentSignupsTab';
import TournamentDraftPanel from '../../components/tournament/TournamentDraftPanel';
import { ScoringTypeLabels, computeTournamentStatus } from '@saps-golf/core';
import { formatDate, getStatusLabel, getStatusChipColor } from '../tournament-details/utils';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel({ children, value, index }: TabPanelProps) {
  return (
    <div hidden={value !== index}>
      {value === index && <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>{children}</Box>}
    </div>
  );
}

const AdminTournamentHub = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();

  const [tournament, setTournament] = useState<any>(null);
  const [playerCount, setPlayerCount] = useState<number>(0);
  const [teamCount, setTeamCount] = useState<number>(0);
  const [roundCount, setRoundCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [recalcOpen, setRecalcOpen] = useState(false);
  const [recalcRunning, setRecalcRunning] = useState(false);
  const [recalcToast, setRecalcToast] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'warning' | 'error';
  }>({ open: false, message: '', severity: 'success' });

  const [lockOpen, setLockOpen] = useState(false);
  const [lockWeek, setLockWeek] = useState<number>(17);
  const [lockRunning, setLockRunning] = useState(false);

  const [indexDiag, setIndexDiag] = useState<{
    result_rows: number;
    differential_rows: number;
    active_season_id: string | null;
    season_matches: boolean;
    rounds: { round_number: number; num_holes: number | null }[];
  } | null>(null);

  const fetchData = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);

      const [
        { data: tournamentData, error: tErr },
        { count: players },
        { count: teams },
        { count: rounds },
      ] = await Promise.all([
        supabase
          .from('tournaments')
          .select(`
            id, name, start_date, end_date, status, scoring_type, format_subtype,
            is_registration_open, max_participants, entry_fee, registration_deadline,
            description, exclude_from_index, uses_draft,
            course:courses(id, name),
            season:seasons(id, name)
          `)
          .eq('id', id)
          .single(),
        supabase
          .from('tournament_players')
          .select('id', { count: 'exact', head: true })
          .eq('tournament_id', id),
        supabase
          .from('tournament_teams')
          .select('id', { count: 'exact', head: true })
          .eq('tournament_id', id),
        supabase
          .from('tournament_rounds')
          .select('id', { count: 'exact', head: true })
          .eq('tournament_id', id),
      ]);

      if (tErr) throw tErr;
      setTournament(tournamentData);
      setPlayerCount(players ?? 0);
      setTeamCount(teams ?? 0);
      setRoundCount(rounds ?? 0);
    } catch (err: any) {
      setError(err.message || 'Failed to load tournament');
    } finally {
      setLoading(false);
    }
  }, [id, supabase]);

  const fetchIndexDiag = useCallback(async () => {
    if (!id) return;
    const [
      { data: resultRows },
      { data: rounds },
      { data: activeSeason },
    ] = await Promise.all([
      (supabase as any)
        .from('tournament_round_results')
        .select('differential')
        .eq('tournament_id', id),
      (supabase as any)
        .from('tournament_rounds')
        .select('round_number, num_holes')
        .eq('tournament_id', id)
        .order('round_number', { ascending: true }),
      (supabase as any)
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .single(),
    ]);

    const rows = (resultRows ?? []) as { differential: number | null }[];
    setIndexDiag({
      result_rows: rows.length,
      differential_rows: rows.filter(r => r.differential != null).length,
      active_season_id: activeSeason?.id ?? null,
      season_matches: !!activeSeason?.id && !!tournament,
      rounds: (rounds ?? []) as { round_number: number; num_holes: number | null }[],
    });
  }, [id, supabase, tournament]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Horse race tournaments have their own unified management page.
  useEffect(() => {
    if (tournament?.format_subtype === 'horse_race' && id) {
      navigate(`/admin/tournaments/${id}/horse-race`, { replace: true });
    }
  }, [tournament, id, navigate]);

  useEffect(() => {
    if (tournament) fetchIndexDiag();
  }, [tournament, fetchIndexDiag]);

  // Re-run the per-round aggregator + index update for every player in the
  // tournament. Use case: after applying the 20260619 pipeline fix or after
  // toggling exclude_from_index on a closed tournament. Touches every score
  // row + every player's index, so it's behind a confirmation dialog.
  const handleRecalcIndexContributions = async () => {
    if (!id) return;
    setRecalcRunning(true);
    try {
      const { data, error: rpcErr } = await (supabase as any).rpc(
        'admin_recalc_tournament_results',
        { p_tournament_id: id }
      );
      if (rpcErr) throw rpcErr;
      const result = (data || {}) as {
        success?: boolean;
        message?: string;
        scores_touched?: number;
        result_rows?: number;
        differential_rows?: number;
      };
      if (!result.success) throw new Error(result.message || 'Recalc failed');
      await fetchIndexDiag();
      const scoresTouched = result.scores_touched ?? 0;
      const resultRows = result.result_rows ?? 0;
      const diffRows = result.differential_rows ?? 0;
      const diagMsg = diffRows === 0 && resultRows > 0
        ? ` (0 differentials — check tee rating/slope on the course or num_holes on rounds)`
        : diffRows > 0
        ? ` — ${diffRows} with differential, will count toward player indexes`
        : '';
      setRecalcToast({
        open: true,
        message: `Recalculated. ${scoresTouched} score rows touched, ${resultRows} round results${diagMsg}.`,
        severity: diffRows > 0 || scoresTouched === 0 ? 'success' : 'warning',
      });
      setRecalcOpen(false);
    } catch (err: any) {
      setRecalcToast({
        open: true,
        message: err?.message || 'Recalc failed.',
        severity: 'error',
      });
    } finally {
      setRecalcRunning(false);
    }
  };

  const handleLockHandicaps = async () => {
    if (!id) return;
    setLockRunning(true);
    try {
      const { data, error: rpcErr } = await (supabase as any).rpc(
        'lock_tournament_handicaps_as_of',
        { p_tournament_id: id, p_week_number: lockWeek }
      );
      if (rpcErr) throw rpcErr;
      const result = (data || {}) as {
        week_number?: number;
        week_date?: string;
        updated?: number;
        skipped?: number;
      };
      setRecalcToast({
        open: true,
        message: `Locked week ${result.week_number ?? lockWeek} indexes (as of ${result.week_date ?? '?'}): ${result.updated ?? 0} players updated, ${result.skipped ?? 0} skipped.`,
        severity: (result.skipped ?? 0) > 0 ? 'warning' : 'success',
      });
      setLockOpen(false);
    } catch (err: any) {
      setRecalcToast({
        open: true,
        message: err?.message || 'Lock failed.',
        severity: 'error',
      });
    } finally {
      setLockRunning(false);
    }
  };

  const handleMarkCompleted = async () => {
    if (!id || !tournament) return;
    const { error: updateErr } = await supabase
      .from('tournaments')
      .update({ status: 'completed' })
      .eq('id', id);
    if (updateErr) {
      setRecalcToast({ open: true, message: updateErr.message, severity: 'error' });
      return;
    }
    setTournament((prev: any) => ({ ...prev, status: 'completed' }));

    // The auto-recalc trigger only fires when transitioning from an in-progress
    // state. Call the RPC directly so it always runs regardless of prior status.
    if (!tournament.exclude_from_index) {
      const { error: recalcErr } = await (supabase as any).rpc('admin_recalc_tournament_results', {
        p_tournament_id: id,
      });
      if (recalcErr) {
        setRecalcToast({ open: true, message: `Completed but recalc failed: ${recalcErr.message}`, severity: 'warning' });
        return;
      }
    }

    setRecalcToast({
      open: true,
      message: tournament.exclude_from_index
        ? 'Tournament marked as completed. Scores are excluded from indexes (exclude toggle is on).'
        : 'Tournament marked as completed — scores folded into player indexes.',
      severity: 'success',
    });
  };

  const handleToggleExcludeFromIndex = async () => {
    if (!id || !tournament) return;
    const newValue = !tournament.exclude_from_index;
    const { error: updateErr } = await supabase
      .from('tournaments')
      .update({ exclude_from_index: newValue })
      .eq('id', id);
    if (updateErr) {
      setRecalcToast({ open: true, message: updateErr.message, severity: 'error' });
    } else {
      setTournament((prev: any) => ({ ...prev, exclude_from_index: newValue }));
      setRecalcToast({
        open: true,
        message: newValue
          ? 'Tournament excluded from index — scores will no longer update player indexes.'
          : 'Tournament included in index — scores will update player indexes.',
        severity: 'success',
      });
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error || !tournament) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">{error || 'Tournament not found'}</Alert>
        <Button component={Link} to="/admin/tournaments" sx={{ mt: 2 }} startIcon={<ArrowBackIcon />}>
          Back to Tournaments
        </Button>
      </Box>
    );
  }

  const computedStatus = tournament.status === 'completed'
    ? 'completed'
    : computeTournamentStatus(tournament.start_date, tournament.end_date);
  const isHorseRace = tournament.format_subtype === 'horse_race';
  const isBestBall2 = tournament.scoring_type === 'best_ball_2';

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Breadcrumb / back nav */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to="/admin/tournaments"
          size="small"
          variant="text"
        >
          Tournaments
        </Button>
        <Typography variant="body2" color="text.secondary">/</Typography>
        <Typography variant="body2" color="text.secondary" noWrap>
          {tournament.name}
        </Typography>
      </Box>

      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 3, flexWrap: 'wrap', gap: 2 }}>
        <Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h5" component="h1">
              {tournament.name}
            </Typography>
            <Chip
              label={getStatusLabel(computedStatus)}
              color={getStatusChipColor(computedStatus)}
              size="small"
            />
          </Box>
          {tournament.season?.name && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              {tournament.season.name}
            </Typography>
          )}
        </Box>
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
          {tournament.status !== 'completed' && (
            <Button
              variant="contained"
              size="small"
              color="success"
              startIcon={<TrophyIcon />}
              onClick={handleMarkCompleted}
            >
              Mark as Completed
            </Button>
          )}
          <Button
            variant="outlined"
            size="small"
            startIcon={<VisibilityIcon />}
            component={Link}
            to={`/tournaments/${id}`}
          >
            Player View
          </Button>
          {isBestBall2 && (
            <Button
              variant="outlined"
              size="small"
              startIcon={<LeaderboardIcon />}
              component={Link}
              to={`/tournaments/${id}/best-ball-leaderboard`}
            >
              Leaderboard
            </Button>
          )}
          {tournament.exclude_from_index && (
            <Chip
              label="Excluded from Index"
              color="error"
              size="small"
              variant="filled"
            />
          )}
          <Tooltip title="Lock each player’s handicap index as-of a specific league week. Reads from the index history graph so test scores entered after that week have no effect.">
            <span>
              <Button
                variant="outlined"
                size="small"
                color="secondary"
                startIcon={<LockIcon />}
                onClick={() => setLockOpen(true)}
                disabled={lockRunning}
              >
                Lock Handicaps
              </Button>
            </span>
          </Tooltip>
          <Tooltip
            title={
              tournament.exclude_from_index
                ? "Tournament excluded from index — recalc still works (will clear out any prior contributions)."
                : "Re-aggregate scores, recompute differentials, and refresh every player’s index. Returns scores touched, result rows, and how many have a computed differential."
            }
          >
            <span>
              <Button
                variant="outlined"
                size="small"
                color="warning"
                startIcon={<CalculateIcon />}
                onClick={() => setRecalcOpen(true)}
                disabled={recalcRunning}
              >
                Recalc Index
              </Button>
            </span>
          </Tooltip>
          <Button
            variant="contained"
            size="small"
            startIcon={<EditIcon />}
            component={Link}
            to={`/admin/tournaments/edit/${id}`}
          >
            Edit Settings
          </Button>
        </Box>
      </Box>

      {isHorseRace && (
        <Alert
          severity="info"
          icon={<HorseRaceIcon />}
          sx={{ mb: 2, alignItems: 'center' }}
          action={
            <Button
              variant="contained"
              size="small"
              onClick={() => navigate(`/admin/tournaments/${id}/horse-race`)}
            >
              Manage Horse Race
            </Button>
          }
        >
          Horse race tournaments use a dedicated bracket-style admin page for teams, sessions, rounds, and scoring.
        </Alert>
      )}

      {/* Tabs */}
      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs
            value={tab}
            onChange={(_e, v) => setTab(v)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
          >
            <Tab label="Overview" />
            <Tab label="Signups" />
            <Tab label="Roster & Teams" />
            <Tab label="Rounds" />
            {(tournament as any)?.uses_draft && <Tab label="Draft" />}
          </Tabs>
        </Box>

        {/* Overview */}
        <TabPanel value={tab} index={0}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <DateIcon fontSize="small" color="primary" />
                  <Typography variant="caption" color="text.secondary">Dates</Typography>
                </Box>
                <Typography variant="body2">
                  {formatDate(tournament.start_date)} – {formatDate(tournament.end_date)}
                </Typography>
              </Paper>
            </Grid>

            {tournament.course && (
              <Grid item xs={12} sm={6} md={3}>
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <CourseIcon fontSize="small" color="primary" />
                    <Typography variant="caption" color="text.secondary">Course</Typography>
                  </Box>
                  <Typography variant="body2">{tournament.course.name}</Typography>
                </Paper>
              </Grid>
            )}

            <Grid item xs={12} sm={6} md={3}>
              <Paper variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <TrophyIcon fontSize="small" color="primary" />
                  <Typography variant="caption" color="text.secondary">Scoring</Typography>
                </Box>
                <Typography variant="body2">
                  {(ScoringTypeLabels as Record<string, string>)[tournament.scoring_type] ?? tournament.scoring_type}
                </Typography>
              </Paper>
            </Grid>

            {tournament.is_registration_open && (
              <Grid item xs={12} sm={6} md={3}>
                <Paper variant="outlined" sx={{ p: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                    <GroupIcon fontSize="small" color="primary" />
                    <Typography variant="caption" color="text.secondary">Registration</Typography>
                  </Box>
                  <Typography variant="body2">
                    Open
                    {tournament.entry_fee ? ` · $${tournament.entry_fee}` : ''}
                    {tournament.registration_deadline
                      ? ` · Deadline ${formatDate(tournament.registration_deadline)}`
                      : ''}
                  </Typography>
                </Paper>
              </Grid>
            )}
          </Grid>

          {/* Exclude from index toggle */}
          <Divider sx={{ my: 2 }} />
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
            <Box>
              <Typography variant="subtitle2">Exclude from Handicap Index</Typography>
              <Typography variant="caption" color="text.secondary">
                Turn on to permanently exclude this tournament's scores from handicap indexes (practice or test events only).
                Leave off for normal tournaments — scores are held until the tournament is marked Completed, then automatically count.
              </Typography>
            </Box>
            <FormControlLabel
              control={
                <Switch
                  checked={!!tournament.exclude_from_index}
                  onChange={handleToggleExcludeFromIndex}
                  color="warning"
                />
              }
              label={tournament.exclude_from_index ? 'Excluded' : 'Included'}
            />
          </Box>

          {/* Index contribution diagnostics */}
          {!tournament.exclude_from_index && indexDiag && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ mb: 1 }}>
                Index Contribution Diagnostics
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>

                {/* Season linkage */}
                {!tournament.season ? (
                  <Alert severity="error" sx={{ py: 0.5 }}>
                    No season linked — tournament scores cannot feed any player's index. Edit tournament settings and assign a season.
                  </Alert>
                ) : !indexDiag.active_season_id ? (
                  <Alert severity="warning" sx={{ py: 0.5 }}>
                    No active season found. Scores are linked to a season but the system has no active season set.
                  </Alert>
                ) : null}

                {/* Round result rows */}
                {indexDiag.result_rows === 0 ? (
                  <Alert severity="warning" sx={{ py: 0.5 }}>
                    No round results written yet — run Recalc Index, or check that scores have been submitted.
                  </Alert>
                ) : indexDiag.differential_rows === 0 ? (
                  <Alert severity="error" sx={{ py: 0.5 }}>
                    {indexDiag.result_rows} result row{indexDiag.result_rows !== 1 ? 's' : ''} exist but none have a computed differential.
                    Check that the course has tee rating/slope set and that each round's <strong>num_holes</strong> matches the number of holes entered.
                  </Alert>
                ) : (
                  <Alert severity="success" sx={{ py: 0.5 }}>
                    {indexDiag.differential_rows} of {indexDiag.result_rows} result row{indexDiag.result_rows !== 1 ? 's' : ''} have a differential and will count toward player indexes.
                  </Alert>
                )}

                {/* Round num_holes */}
                {indexDiag.rounds.length > 0 && (
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Typography variant="caption" color="text.secondary">Rounds:</Typography>
                    {indexDiag.rounds.map(r => (
                      <Chip
                        key={r.round_number}
                        size="small"
                        label={`R${r.round_number}: ${r.num_holes ?? '?'} holes`}
                        color={r.num_holes == null ? 'warning' : 'default'}
                        variant="outlined"
                      />
                    ))}
                    {indexDiag.rounds.some(r => r.num_holes == null) && (
                      <Typography variant="caption" color="warning.main">
                        — rounds with unknown hole count default to 18; set num_holes in Rounds admin to be explicit.
                      </Typography>
                    )}
                  </Box>
                )}
              </Box>
            </>
          )}

          {tournament.description && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="body2" color="text.secondary">
                {tournament.description}
              </Typography>
            </>
          )}
        </TabPanel>

        {/* Signups */}
        <TabPanel value={tab} index={1}>
          <TournamentSignupsTab
            tournamentId={id!}
            entryFee={tournament.entry_fee ?? null}
            isRegistrationOpen={tournament.is_registration_open ?? false}
            maxParticipants={tournament.max_participants ?? null}
          />
        </TabPanel>

        {/* Roster & Teams */}
        <TabPanel value={tab} index={2}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Card variant="outlined">
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <GroupIcon color="primary" />
                    <Typography variant="h6">Roster</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Add and remove tournament players, set handicap index overrides,
                    and assign players to teams.
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Chip label={`${playerCount} players`} size="small" color="primary" />
                    <Chip label={`${teamCount} teams`} size="small" />
                  </Box>
                </CardContent>
                <CardActions>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={() => navigate(`/admin/tournaments/${id}/teams`)}
                  >
                    Manage Roster & Teams
                  </Button>
                </CardActions>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Rounds */}
        <TabPanel value={tab} index={3}>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <Card variant="outlined">
                <CardContent>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                    <RoundsIcon color="primary" />
                    <Typography variant="h6">Rounds</Typography>
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    Create and configure rounds, assign teams, set tee times,
                    and manage tee sheets and score entry.
                  </Typography>
                  <Chip label={`${roundCount} round${roundCount !== 1 ? 's' : ''}`} size="small" color="primary" />
                </CardContent>
                <CardActions>
                  <Button
                    variant="contained"
                    size="small"
                    onClick={() => navigate(`/admin/tournaments/${id}/rounds`)}
                  >
                    Manage Rounds
                  </Button>
                </CardActions>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Draft (only for draft-format tournaments) */}
        {(tournament as any)?.uses_draft && id && (
          <TabPanel value={tab} index={4}>
            <TournamentDraftPanel tournamentId={id} />
          </TabPanel>
        )}
      </Paper>

      {/* Lock handicaps dialog */}
      <Dialog open={lockOpen} onClose={() => !lockRunning && setLockOpen(false)}>
        <DialogTitle>Lock handicap indexes as-of week</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Reads each player's handicap index from the index history graph for the selected
            league week and stamps it into their tournament override. Scores entered after
            that week (test rounds, future tournament scores) will have no effect.
          </DialogContentText>
          <TextField
            label="League week number"
            type="number"
            value={lockWeek}
            onChange={e => setLockWeek(Math.max(1, parseInt(e.target.value) || 17))}
            size="small"
            sx={{ mt: 2, width: 180 }}
            inputProps={{ min: 1, max: 30 }}
            helperText="Week 17 = Aug 3 for the 2026 season"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLockOpen(false)} disabled={lockRunning}>Cancel</Button>
          <Button
            variant="contained"
            color="secondary"
            onClick={handleLockHandicaps}
            disabled={lockRunning}
            startIcon={lockRunning ? <CircularProgress size={16} /> : <LockIcon />}
          >
            {lockRunning ? 'Locking…' : `Lock as of Week ${lockWeek}`}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Recalculate index contributions confirmation */}
      <Dialog open={recalcOpen} onClose={() => !recalcRunning && setRecalcOpen(false)}>
        <DialogTitle>Recalculate index contributions?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This re-aggregates every score row in <strong>{tournament.name}</strong> and refreshes
            the stored handicap index for every player who has a result. Run this after applying
            a schema/trigger fix, or after toggling whether the tournament (or a specific round)
            counts toward the index.
          </DialogContentText>
          <DialogContentText sx={{ mt: 1.5 }}>
            Safe to run multiple times. It does not change any scores.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRecalcOpen(false)} disabled={recalcRunning}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="warning"
            onClick={handleRecalcIndexContributions}
            disabled={recalcRunning}
            startIcon={recalcRunning ? <CircularProgress size={16} /> : <CalculateIcon />}
          >
            {recalcRunning ? 'Recalculating…' : 'Recalculate'}
          </Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={recalcToast.open}
        autoHideDuration={5000}
        onClose={() => setRecalcToast({ ...recalcToast, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setRecalcToast({ ...recalcToast, open: false })}
          severity={recalcToast.severity}
          variant="filled"
        >
          {recalcToast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default AdminTournamentHub;
