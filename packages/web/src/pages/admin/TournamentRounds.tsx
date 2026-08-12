import { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  CircularProgress,
  TextField,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  Alert,
  Tooltip,
  Grid,
  Checkbox,
  FormControlLabel,
  FormGroup,
  Divider,
  Switch,
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Edit as EditIcon,
  ArrowBack as ArrowBackIcon,
  Score as ScoreIcon,
  Visibility as VisibilityIcon,
} from '@mui/icons-material';
import { Tournament, TournamentRound, TournamentTeam, TournamentStatus, TEAM_SCORING_TYPES, ScoringTypeLabels, formatDateForDB, parseDateLocal } from '@saps-golf/core';
import { TableChart as TeeSheetIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

type CourseOption = {
  id: string;
  name: string;
  city?: string | null;
  state?: string | null;
  country?: string | null;
};

const normalizeCourseDisplay = (course?: {
  name?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}) => {
  if (!course) return undefined;
  return {
    name: course.name ?? 'Unnamed Course',
    city: course.city ?? undefined,
    state: course.state ?? undefined,
    country: course.country ?? undefined,
  };
};

const normalizeTournamentRound = (round: any): TournamentRound => ({
  ...round,
  status: (round?.status ?? 'scheduled') as TournamentStatus,
  course: normalizeCourseDisplay(round?.course),
});

const normalizeTournament = (raw: any): Tournament => ({
  ...raw,
  description: raw?.description ?? undefined,
});

const TournamentRounds = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [rounds, setRounds] = useState<TournamentRound[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);

  const [openRoundDialog, setOpenRoundDialog] = useState(false);
  const [currentRound, setCurrentRound] = useState<TournamentRound | null>(null);
  const [roundName, setRoundName] = useState('');
  const [roundDate, setRoundDate] = useState<Date | null>(new Date());
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [courseId, setCourseId] = useState('');
  const [numHoles, setNumHoles] = useState<number>(18);
  const [nineHoleSelection, setNineHoleSelection] = useState<'front' | 'back'>('front');
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [teamTeeTimes, setTeamTeeTimes] = useState<Record<string, string>>({});
  const [roundTeeTime, setRoundTeeTime] = useState<string>('');
  const [teeTimeMode, setTeeTimeMode] = useState<'shotgun' | 'sequential'>('shotgun');
  const [teeTimeGapMinutes, setTeeTimeGapMinutes] = useState<number>(10);
  const [indivStartTime, setIndivStartTime] = useState<string>('');
  const [indivIntervalMinutes, setIndivIntervalMinutes] = useState<number>(10);
  // '' = inherit the tournament's scoring type; a value overrides it for this round.
  const [roundScoringType, setRoundScoringType] = useState<string>('');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [deleteRoundDialogOpen, setDeleteRoundDialogOpen] = useState(false);
  const [roundToDelete, setRoundToDelete] = useState<TournamentRound | null>(null);

  // Tees for the selected course + which are chosen for this round
  const [availableTees, setAvailableTees] = useState<Array<{ id: string; name: string; slope: number; rating: number }>>([]);
  const [selectedTeeIds, setSelectedTeeIds] = useState<string[]>([]);
  const [teesLoading, setTeesLoading] = useState(false);

  const supabase = useSupabase();

  // Fetch tees whenever the selected course changes
  useEffect(() => {
    if (!courseId) { setAvailableTees([]); setTeesLoading(false); return; }
    setTeesLoading(true);
    setAvailableTees([]);
    (supabase as any).rpc('get_course_tees', { p_course_id: courseId })
      .then(({ data, error }: any) => {
        console.log('[TournamentRounds] tees fetch', { courseId, count: data?.length, error });
        setAvailableTees(Array.isArray(data) ? data : []);
        setTeesLoading(false);
      });
  }, [courseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchData = useCallback(async () => {
    if (!id) return;

    setLoading(true);
    try {
      // Fetch tournament details
      const { data: tournamentData, error: tournamentError } = await supabase
        .from('tournaments')
        .select('*')
        .eq('id', id)
        .single();

      if (tournamentError) throw tournamentError;
      const normalizedTournament = normalizeTournament(tournamentData);
      setTournament(normalizedTournament);

      // Fetch all courses
      const { data: coursesData, error: coursesError } = await supabase
        .from('courses')
        .select('id, name, city, state, country')
        .order('name');

      if (coursesError) throw coursesError;
      const normalizedCourses = (coursesData || []).map((course) => ({
        id: course.id,
        name: course.name ?? 'Unnamed Course',
        city: course.city,
        state: course.state,
        country: course.country,
      }));
      setCourses(normalizedCourses);

      // Fetch teams for team-based scoring types
      if (
        normalizedTournament.scoring_type &&
        TEAM_SCORING_TYPES.includes(normalizedTournament.scoring_type as any)
      ) {
        const { data: teamsData, error: teamsError } = await supabase
          .from('tournament_teams')
          .select('*')
          .eq('tournament_id', id)
          .order('position', { ascending: true });
        if (!teamsError) setTeams((teamsData ?? []) as TournamentTeam[]);
      }

      // Fetch tournament rounds
      const { data: roundsData, error: roundsError } = await supabase
        .from('tournament_rounds')
        .select('*')
        .eq('tournament_id', id)
        .order('round_number', { ascending: true });

      if (roundsError) throw roundsError;

      const courseById = new Map(normalizedCourses.map((course) => [course.id, course]));
      setRounds(
        ((roundsData ?? []) as any[]).map((round) => {
          const course = round.course_id ? courseById.get(round.course_id) : undefined;
          return normalizeTournamentRound({
            ...round,
            course: course
              ? {
                  name: course.name,
                  city: course.city,
                  state: course.state,
                  country: course.country,
                }
              : undefined,
          });
        })
      );
    } catch (error) {
      console.error('Error fetching data:', error);
    } finally {
      setLoading(false);
    }
  }, [id, supabase]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openAddRoundDialog = () => {
    // Set the next round number
    const nextRoundNumber = rounds.length > 0 
      ? Math.max(...rounds.map(r => r.round_number)) + 1 
      : 1;

    const sortedRounds = [...rounds].sort((a, b) => a.round_number - b.round_number);
    const previousRound = sortedRounds.length > 0 ? sortedRounds[sortedRounds.length - 1] : null;
    const defaultCourseId = previousRound?.course_id || tournament?.course_id || (courses.length === 1 ? courses[0].id : '');
    const defaultRoundDate = parseDateLocal(tournament?.start_date) || new Date();
    
    // Set default hole count based on tournament individual config
    const defaultNumHoles = tournament?.individual_config?.hole_count === '9' ? 9 : 18;
    const defaultNineHoleSelection: 'front' | 'back' =
      tournament?.individual_config?.nine_hole_selection === 'back' ? 'back' : 'front';
    const defaultRoundName = defaultNumHoles === 9
      ? (defaultNineHoleSelection === 'back' ? 'Back 9' : 'Front 9')
      : `Round ${nextRoundNumber}`;

    setCurrentRound(null);
    setRoundName(defaultRoundName);
    setRoundDate(defaultRoundDate);
    setRoundNumber(nextRoundNumber);
    setCourseId(defaultCourseId);
    setNumHoles(defaultNumHoles);
    setNineHoleSelection(defaultNineHoleSelection);
    // Default: all teams are playing
    setSelectedTeamIds(teams.map((t) => t.id));
    setTeamTeeTimes({});
    setIndivStartTime('');
    setIndivIntervalMinutes(tournament?.individual_config?.tee_time_interval_minutes ?? 10);
    setRoundScoringType('');
    setSaveError(null);
    setErrors({});
    setOpenRoundDialog(true);
  };

  const courseOptions = useMemo(() => {
    const options = [...courses];

    const addFallbackCourse = (id?: string | null, name?: string | null) => {
      if (!id) return;
      if (options.some((course) => course.id === id)) return;
      options.unshift({
        id,
        name: name || 'Selected Course',
      });
    };

    addFallbackCourse(
      tournament?.course_id,
      tournament?.course_id ? courses.find((course) => course.id === tournament.course_id)?.name : undefined
    );
    addFallbackCourse(currentRound?.course_id, currentRound?.course?.name);

    return options;
  }, [courses, tournament, currentRound]);

  const openEditRoundDialog = async (round: TournamentRound) => {
    setCurrentRound(round);
    setRoundName(round.name || '');
    setRoundDate(parseDateLocal(round.date) || new Date());
    setRoundNumber(round.round_number);
    setCourseId(round.course_id || tournament?.course_id || '');
    setNumHoles(round.num_holes ?? 18);
    const inferredSelection: 'front' | 'back' =
      (round.name || '').toLowerCase().includes('back') ? 'back' : 'front';
    setNineHoleSelection(inferredSelection);

    // Load existing team assignments for this round
    let { data: assignedRows, error: assignedRowsError } = await supabase
      .from('tournament_round_teams' as any)
      .select('team_id, tee_time')
      .eq('round_id', round.id);

    if (assignedRowsError) {
      const message = (assignedRowsError as any)?.message || '';
      if (message.includes('tee_time')) {
        const fallback = await supabase
          .from('tournament_round_teams' as any)
          .select('team_id')
          .eq('round_id', round.id);
        assignedRows = fallback.data;
        assignedRowsError = fallback.error;
      }
    }

    if (assignedRowsError) {
      throw assignedRowsError;
    }

    const assignedIds = (assignedRows ?? []).map((r: any) => r.team_id as string);
    const loadedTeeTimes: Record<string, string> = {};
    for (const row of (assignedRows ?? []) as any[]) {
      const raw = row?.tee_time as string | null;
      if (!raw) continue;
      loadedTeeTimes[row.team_id] = raw.slice(0, 5);
    }
    // If no rows exist yet, treat as "all teams assigned"
    setSelectedTeamIds(assignedIds.length > 0 ? assignedIds : teams.map((t) => t.id));
    setTeamTeeTimes(loadedTeeTimes);
    // For best_ball_2: derive single round tee time from any team's tee time
    const firstTeeTime = Object.values(loadedTeeTimes)[0] ?? '';
    setRoundTeeTime(firstTeeTime);
    setTeeTimeMode('shotgun');
    setTeeTimeGapMinutes(10);
    setIndivStartTime('');
    setIndivIntervalMinutes(tournament?.individual_config?.tee_time_interval_minutes ?? 10);
    setRoundScoringType((round as any)?.scoring_type ?? '');

    // Load existing round tees if editing
    if (round?.id) {
      let ids: string[] = [];
      const { data: rtData, error: rtError } = await (supabase as any).rpc('get_round_tees', { p_round_id: round.id });
      if (!rtError && Array.isArray(rtData)) {
        ids = rtData.map((t: any) => t.id as string);
      } else {
        // Fallback: direct table query
        const { data: directData } = await (supabase as any)
          .from('tournament_round_tees')
          .select('tee_id')
          .eq('round_id', round.id);
        ids = (directData ?? []).map((r: any) => r.tee_id as string);
      }
      setSelectedTeeIds(ids);
    } else {
      setSelectedTeeIds([]);
    }

    setSaveError(null);
    setErrors({});
    setOpenRoundDialog(true);
  };

  const closeRoundDialog = () => {
    setOpenRoundDialog(false);
  };

  const openDeleteRoundDialog = (round: TournamentRound) => {
    setRoundToDelete(round);
    setDeleteRoundDialogOpen(true);
  };

  const closeDeleteRoundDialog = () => {
    setRoundToDelete(null);
    setDeleteRoundDialogOpen(false);
  };

  const validateRoundForm = () => {
    const newErrors: { [key: string]: string } = {};
    
    if (!roundName.trim()) {
      newErrors.roundName = 'Round name is required';
    }
    
    if (!roundDate) {
      newErrors.roundDate = 'Round date is required';
    }
    
    if (!roundNumber || roundNumber < 1) {
      newErrors.roundNumber = 'Valid round number is required';
    }
    
    if (!courseId) {
      newErrors.courseId = 'Course is required';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSaveRound = async () => {
    if (!validateRoundForm() || !id) return;

    try {
      const payload: Record<string, any> = {
        p_tournament_id: id,
        p_round_id: currentRound?.id ?? null,
        p_name: roundName,
        p_date: formatDateForDB(roundDate)!,
        p_round_number: roundNumber,
        p_course_id: courseId || null,
        p_num_holes: numHoles,
        p_status: currentRound?.status ?? 'scheduled',
        p_team_ids: teams.length > 0 ? selectedTeamIds : null,
        p_scoring_type: roundScoringType || null,
      };

      if (teams.length > 0) {
        const isBestBall2 = tournament?.scoring_type === 'best_ball_2';
        if (isBestBall2) {
          // Sequential: store a placeholder — actual gap is applied by auto-generate RPC
          // Shotgun: same time for all teams
          payload.p_team_tee_times = selectedTeamIds.map((teamId, idx) => ({
            team_id: teamId,
            tee_time: (teeTimeMode === 'sequential' && roundTeeTime)
              ? (() => {
                  const [h, m] = roundTeeTime.split(':').map(Number);
                  const total = h * 60 + m + idx * teeTimeGapMinutes;
                  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
                })()
              : (roundTeeTime || null),
          }));
        } else {
          payload.p_team_tee_times = selectedTeamIds.map((teamId) => ({
            team_id: teamId,
            tee_time: teamTeeTimes[teamId] || null,
          }));
        }
      }

      let { data, error } = await (supabase as any).rpc('admin_upsert_tournament_round', payload);

      // Save round tees via SECURITY DEFINER RPC (bypasses RLS)
      const savedRoundId = (data as any)?.id ?? currentRound?.id;
      if (savedRoundId) {
        const { error: teeSetError } = await (supabase as any).rpc('admin_set_round_tees', {
          p_round_id: savedRoundId,
          p_tee_ids: selectedTeeIds,
        });
        if (teeSetError) console.error('Failed to save round tees:', teeSetError);
      }

      // Backward-compatible fallback while DB function signature rolls out
      if (error && (payload.p_team_tee_times || payload.p_scoring_type)) {
        const message = (error as any)?.message || '';
        if (
          message.includes('p_team_tee_times') ||
          message.includes('p_scoring_type') ||
          message.includes('admin_upsert_tournament_round')
        ) {
          delete payload.p_team_tee_times;
          delete payload.p_scoring_type;
          const fallbackResult = await (supabase as any).rpc('admin_upsert_tournament_round', payload);
          data = fallbackResult.data;
          error = fallbackResult.error;
        }
      }

      if (error) throw error;

      const result = (data || {}) as { success?: boolean; message?: string; id?: string };
      if (!result.success) throw new Error(result.message || 'Failed to save round');

      // For individual formats: auto-generate sequential playing groups if a start time was set.
      // Honors a per-round scoring override so an individual round inside a team
      // tournament still generates individual playing groups.
      const effRoundType = roundScoringType || tournament?.scoring_type;
      const isIndividual = !effRoundType || !TEAM_SCORING_TYPES.includes(effRoundType as any);
      const genRoundId = (result as any)?.id ?? currentRound?.id;
      if (isIndividual && genRoundId && indivStartTime) {
        await (supabase as any).rpc('admin_generate_playing_groups_individual', {
          p_tournament_id: id,
          p_round_id: genRoundId,
          p_start_time: indivStartTime,
          p_interval_minutes: indivIntervalMinutes,
          p_group_size: 4,
          p_overwrite: true,
        });
      }

      setSaveError(null);
      await fetchData();
      closeRoundDialog();
    } catch (error) {
      console.error('Error saving round:', error);
      setSaveError(error instanceof Error ? error.message : 'Failed to save round');
    }
  };

  // Set score_multiplier for a single round. Optimistic update with revert on failure.
  const handleSetRoundMultiplier = async (round: TournamentRound, multiplier: number) => {
    const original = (round as any).score_multiplier ?? 1;
    setRounds((prev) =>
      prev.map((r) => (r.id === round.id ? ({ ...r, score_multiplier: multiplier } as any) : r))
    );
    try {
      const { data, error } = await (supabase as any).rpc(
        'admin_set_tournament_round_score_multiplier',
        { p_round_id: round.id, p_multiplier: multiplier }
      );
      if (error) throw error;
      const result = (data || {}) as { success?: boolean; message?: string };
      if (!result.success) throw new Error(result.message || 'Failed to update multiplier');
      setSaveError(null);
    } catch (err) {
      console.error('Error setting score_multiplier:', err);
      setRounds((prev) =>
        prev.map((r) => (r.id === round.id ? ({ ...r, score_multiplier: original } as any) : r))
      );
      setSaveError(err instanceof Error ? err.message : 'Failed to update multiplier');
    }
  };

  // Toggle exclude_from_index for a single round. Optimistic update with a
  // revert on RPC failure so the Switch feels instant even when offline.
  const handleToggleRoundIndex = async (round: TournamentRound, nextExclude: boolean) => {
    const original = (round as any).exclude_from_index ?? false;
    setRounds((prev) =>
      prev.map((r) => (r.id === round.id ? ({ ...r, exclude_from_index: nextExclude } as any) : r))
    );
    try {
      const { data, error } = await (supabase as any).rpc(
        'admin_set_tournament_round_exclude_from_index',
        { p_round_id: round.id, p_exclude: nextExclude }
      );
      if (error) throw error;
      const result = (data || {}) as { success?: boolean; message?: string };
      if (!result.success) throw new Error(result.message || 'Failed to update round');
      setSaveError(null);
    } catch (err) {
      console.error('Error toggling exclude_from_index:', err);
      // Revert local state
      setRounds((prev) =>
        prev.map((r) => (r.id === round.id ? ({ ...r, exclude_from_index: original } as any) : r))
      );
      setSaveError(err instanceof Error ? err.message : 'Failed to update round');
    }
  };

  // Toggle whether a round's scores count toward the overall tournament standings.
  const handleToggleRoundOverall = async (round: TournamentRound, nextCounts: boolean) => {
    const original = (round as any).counts_toward_overall ?? true;
    setRounds((prev) =>
      prev.map((r) => (r.id === round.id ? ({ ...r, counts_toward_overall: nextCounts } as any) : r))
    );
    try {
      const { error } = await (supabase as any).rpc(
        'admin_set_round_counts_toward_overall',
        { p_round_id: round.id, p_counts: nextCounts }
      );
      if (error) throw error;
      setSaveError(null);
    } catch (err) {
      console.error('Error toggling counts_toward_overall:', err);
      setRounds((prev) =>
        prev.map((r) => (r.id === round.id ? ({ ...r, counts_toward_overall: original } as any) : r))
      );
      setSaveError(err instanceof Error ? err.message : 'Failed to update round');
    }
  };

  const handleDeleteRound = async () => {
    if (!roundToDelete || !id) return;
    
    try {
      const { data, error } = await supabase.rpc('admin_delete_tournament_round' as any, {
        p_tournament_id: id,
        p_round_id: roundToDelete.id,
      });

      if (error) throw error;

      const result = (data || {}) as { success?: boolean; message?: string };
      if (!result.success) {
        throw new Error(result.message || 'Failed to delete round');
      }

      await fetchData();
      closeDeleteRoundDialog();
    } catch (error) {
      console.error('Error deleting round:', error);
      alert(error instanceof Error ? error.message : 'Error deleting round');
      closeDeleteRoundDialog();
    }
  };

  const handleManageScores = (roundId: string) => {
    if (tournament?.scoring_type === 'best_ball_2') {
      navigate(`/admin/tournaments/${id}/rounds/${roundId}/tee-sheet`);
    } else {
      navigate(`/admin/tournaments/${id}/rounds/${roundId}/scores`);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'N/A';
    const date = parseDateLocal(dateString);
    if (!date) return 'N/A';
    return date.toLocaleDateString();
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">
          Tournament not found
        </Typography>
        <Button component={Link} to={`/admin/tournaments/${id}`} sx={{ mt: 2 }}>
          Back to Tournament
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          component={Link}
          to={`/admin/tournaments/${id}`}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h5" component="h1">
          Rounds Management: {tournament.name}
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Typography variant="subtitle1" gutterBottom>
              Tournament Details
            </Typography>
            <Typography variant="body1">
              <strong>Start Date:</strong> {formatDate(tournament.start_date)}
            </Typography>
            <Typography variant="body1">
              <strong>End Date:</strong> {formatDate(tournament.end_date)}
            </Typography>
            <Typography variant="body1">
              <strong>Number of Rounds:</strong> {rounds.length}
            </Typography>
          </Grid>
          <Grid item xs={12} md={6} sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<AddIcon />}
              onClick={openAddRoundDialog}
            >
              Add Round
            </Button>
          </Grid>
        </Grid>
      </Paper>

      <Paper elevation={2} sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Tournament Rounds
        </Typography>

        {rounds.length > 0 ? (
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Round Number</TableCell>
                  <TableCell>Name</TableCell>
                  <TableCell>Date</TableCell>
                  <TableCell>Course</TableCell>
                  <TableCell>Holes</TableCell>
                  <TableCell align="center">Counts toward index?</TableCell>
                  <TableCell align="center">Index weight</TableCell>
                  <TableCell align="center">Counts toward overall?</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rounds.sort((a, b) => a.round_number - b.round_number).map((round) => (
                  <TableRow key={round.id} hover>
                    <TableCell>{round.round_number}</TableCell>
                    <TableCell>{round.name}</TableCell>
                    <TableCell>{formatDate(round.date)}</TableCell>
                    <TableCell>{round.course?.name || 'N/A'}</TableCell>
                    <TableCell>{round.num_holes ?? 18}</TableCell>
                    <TableCell align="center">
                      <Tooltip
                        title={
                          tournament?.exclude_from_index
                            ? 'Whole tournament is excluded from index — turn that off on the tournament first.'
                            : ((round as any).exclude_from_index
                                ? 'This round is excluded — toggle on to count'
                                : 'This round counts toward player indexes')
                        }
                      >
                        <span>
                          <Switch
                            size="small"
                            color="success"
                            checked={
                              !tournament?.exclude_from_index &&
                              !((round as any).exclude_from_index ?? false)
                            }
                            disabled={!!tournament?.exclude_from_index}
                            onChange={(_e, checked) =>
                              handleToggleRoundIndex(round, !checked /* exclude = !counts */)
                            }
                          />
                        </span>
                      </Tooltip>
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip
                        title={
                          tournament?.exclude_from_index || ((round as any).exclude_from_index ?? false)
                            ? 'Round is excluded from index — enable it first'
                            : 'How many times this round counts in the index average (1× normal, 2× mid-year, 3× year-end)'
                        }
                      >
                        <span>
                          <Select
                            size="small"
                            value={(round as any).score_multiplier ?? 1}
                            disabled={
                              !!tournament?.exclude_from_index ||
                              !!((round as any).exclude_from_index ?? false)
                            }
                            onChange={(e) =>
                              handleSetRoundMultiplier(round, Number(e.target.value))
                            }
                            sx={{ fontSize: '0.8rem', minWidth: 64 }}
                          >
                            <MenuItem value={1}>1×</MenuItem>
                            <MenuItem value={2}>2×</MenuItem>
                            <MenuItem value={3}>3×</MenuItem>
                          </Select>
                        </span>
                      </Tooltip>
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip
                        title={
                          ((round as any).counts_toward_overall ?? true)
                            ? 'Counts toward the overall tournament standings'
                            : 'Excluded from the overall standings (e.g. a practice round)'
                        }
                      >
                        <Switch
                          size="small"
                          color="success"
                          checked={(round as any).counts_toward_overall ?? true}
                          onChange={(_e, checked) => handleToggleRoundOverall(round, checked)}
                        />
                      </Tooltip>
                    </TableCell>
                    <TableCell align="right">
                      <Tooltip title="Preview Scorecard">
                        <IconButton
                          color="default"
                          component="a"
                          href={`/tournaments/${id}/rounds/${round.id}/scores`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <VisibilityIcon />
                        </IconButton>
                      </Tooltip>
                      {tournament.scoring_type !== 'scramble_2'
                        && tournament.scoring_type !== 'scramble_4'
                        && tournament.scoring_type !== 'scramble_6' && (
                        <Tooltip title="Build Tee Sheet">
                          <IconButton
                            color="primary"
                            component={Link}
                            to={`/admin/tournaments/${id}/rounds/${round.id}/tee-sheet`}
                          >
                            <TeeSheetIcon />
                          </IconButton>
                        </Tooltip>
                      )}
                      <Tooltip title="Manage Scores">
                        <IconButton
                          color="primary"
                          onClick={() => handleManageScores(round.id)}
                        >
                          <ScoreIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Edit Round">
                        <IconButton
                          color="primary"
                          onClick={() => openEditRoundDialog(round)}
                        >
                          <EditIcon />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete Round">
                        <IconButton
                          color="error"
                          onClick={() => openDeleteRoundDialog(round)}
                        >
                          <DeleteIcon />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        ) : (
          <Box sx={{ textAlign: 'center', py: 3 }}>
            <Typography variant="body1">
              No rounds have been added yet.
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Click "Add Round" to create your first tournament round.
            </Typography>
          </Box>
        )}
      </Paper>

      {/* Round Dialog */}
      <Dialog open={openRoundDialog} onClose={closeRoundDialog} maxWidth="sm" fullWidth>
        <DialogTitle>{currentRound ? 'Edit Round' : 'Add Round'}</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                autoFocus
                margin="dense"
                label="Round Name"
                type="text"
                fullWidth
                value={roundName}
                onChange={(e) => setRoundName(e.target.value)}
                error={!!errors.roundName}
                helperText={errors.roundName}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                margin="dense"
                label="Round Number"
                type="number"
                fullWidth
                value={roundNumber}
                onChange={(e) => setRoundNumber(parseInt(e.target.value) || 0)}
                error={!!errors.roundNumber}
                helperText={errors.roundNumber}
                InputProps={{ inputProps: { min: 1 } }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <LocalizationProvider dateAdapter={AdapterDateFns}>
                <DatePicker
                  label="Round Date"
                  value={roundDate}
                  onChange={(newValue) => setRoundDate(newValue)}
                  slotProps={{
                    textField: {
                      fullWidth: true,
                      margin: 'dense',
                      error: !!errors.roundDate,
                      helperText: errors.roundDate,
                    },
                  }}
                />
              </LocalizationProvider>
            </Grid>
            <Grid item xs={12} sm={numHoles === 9 ? 6 : 6}>
              <FormControl fullWidth margin="dense">
                <InputLabel id="num-holes-select-label">Holes</InputLabel>
                <Select
                  labelId="num-holes-select-label"
                  value={numHoles}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setNumHoles(val);
                    // Auto-update name when switching hole count
                    if (val === 9) {
                      setRoundName(nineHoleSelection === 'back' ? 'Back 9' : 'Front 9');
                    } else {
                      const nextNum = currentRound?.round_number ?? roundNumber;
                      setRoundName(`Round ${nextNum}`);
                    }
                  }}
                  label="Holes"
                >
                  <MenuItem value={9}>9 Holes</MenuItem>
                  <MenuItem value={18}>18 Holes</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            {numHoles === 9 && (
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth margin="dense">
                  <InputLabel id="nine-hole-select-label">Nine Hole Selection</InputLabel>
                  <Select
                    labelId="nine-hole-select-label"
                    value={nineHoleSelection}
                    onChange={(e) => {
                      const val = e.target.value as 'front' | 'back';
                      setNineHoleSelection(val);
                      setRoundName(val === 'back' ? 'Back 9' : 'Front 9');
                    }}
                    label="Nine Hole Selection"
                  >
                    <MenuItem value="front">Front 9 (Holes 1–9)</MenuItem>
                    <MenuItem value="back">Back 9 (Holes 10–18)</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            )}
            <Grid item xs={12}>
              <FormControl fullWidth margin="dense" error={!!errors.courseId}>
                <InputLabel id="course-select-label">Course</InputLabel>
                <Select
                  labelId="course-select-label"
                  value={courseId}
                  onChange={(e) => { setCourseId(e.target.value as string); setSelectedTeeIds([]); }}
                  label="Course"
                >
                  {courseOptions.map((course) => (
                    <MenuItem key={course.id} value={course.id}>
                      {course.name}
                    </MenuItem>
                  ))}
                </Select>
                {errors.courseId && <FormHelperText>{errors.courseId}</FormHelperText>}
              </FormControl>
            </Grid>

            <Grid item xs={12}>
              <FormControl fullWidth margin="dense">
                <InputLabel id="round-scoring-type-label">Scoring Type</InputLabel>
                <Select
                  labelId="round-scoring-type-label"
                  // 'gross' collapses onto the single Individual option (identical
                  // data — the leaderboard shows both net and gross regardless).
                  value={roundScoringType === 'gross' ? 'net' : roundScoringType}
                  onChange={(e) => setRoundScoringType(e.target.value as string)}
                  label="Scoring Type"
                >
                  <MenuItem value="">
                    Same as tournament{tournament?.scoring_type ? ` (${ScoringTypeLabels[tournament.scoring_type] ?? tournament.scoring_type})` : ''}
                  </MenuItem>
                  <MenuItem value="net">Individual — stroke play (shows net &amp; gross)</MenuItem>
                  {Object.entries(ScoringTypeLabels)
                    .filter(([value]) => value !== 'net' && value !== 'gross')
                    .map(([value, label]) => (
                      <MenuItem key={value} value={value}>{label}</MenuItem>
                    ))}
                </Select>
                <FormHelperText>
                  Override the format for just this round — e.g. an individual stroke-play round inside a team tournament.
                </FormHelperText>
              </FormControl>
            </Grid>

            {courseId && !teesLoading && availableTees.length === 0 && (
              <Grid item xs={12}>
                <Typography variant="caption" color="warning.main">
                  No tees found for this course — add tees in Course Management before assigning them here.
                </Typography>
              </Grid>
            )}

            {availableTees.length > 0 && (
              <Grid item xs={12}>
                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Tees Available This Round</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  Select which tee boxes players can be assigned to.
                </Typography>
                <FormGroup row sx={{ gap: 1 }}>
                  {availableTees.map((tee) => (
                    <FormControlLabel
                      key={tee.id}
                      control={
                        <Checkbox
                          size="small"
                          checked={selectedTeeIds.includes(tee.id)}
                          onChange={(e) =>
                            setSelectedTeeIds((prev) =>
                              e.target.checked ? [...prev, tee.id] : prev.filter((id) => id !== tee.id)
                            )
                          }
                          sx={{}}
                        />
                      }
                      label={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          <Typography variant="body2">{tee.name}</Typography>
                          <Typography variant="caption" color="text.secondary">{`(${tee.slope}/${tee.rating})`}</Typography>
                        </Box>
                      }
                    />
                  ))}
                </FormGroup>
              </Grid>
            )}

            {teams.length === 0 && (
              <Grid item xs={12}>
                <Divider sx={{ my: 1 }} />
                <Typography variant="subtitle2" sx={{ mb: 1 }}>Tee Times</Typography>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  <Typography variant="caption" color="text.secondary">
                    Optional: set a start time to auto-generate sequential tee times when the round is saved.
                  </Typography>
                  <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-end' }}>
                    <TextField
                      label="Start Time"
                      type="time"
                      value={indivStartTime}
                      onChange={e => setIndivStartTime(e.target.value)}
                      size="small"
                      InputLabelProps={{ shrink: true }}
                      inputProps={{ step: 60 }}
                      sx={{ width: 150 }}
                    />
                    <TextField
                      label="Minutes between groups"
                      type="number"
                      value={indivIntervalMinutes}
                      onChange={e => setIndivIntervalMinutes(Math.max(1, Number(e.target.value)))}
                      size="small"
                      inputProps={{ min: 1, max: 60 }}
                      sx={{ width: 180 }}
                    />
                  </Box>
                </Box>
              </Grid>
            )}

            {teams.length > 0 && (
              <Grid item xs={12}>
                <Divider sx={{ my: 1 }} />
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="subtitle2">Teams Playing This Round</Typography>
                  <Box>
                    <Button size="small" onClick={() => setSelectedTeamIds(teams.map((t) => t.id))}>
                      All
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        setSelectedTeamIds([]);
                        setTeamTeeTimes({});
                      }}
                    >
                      None
                    </Button>
                  </Box>
                </Box>
                <FormGroup row sx={{ gap: 0 }}>
                  {teams.map((team) => (
                    <FormControlLabel
                      key={team.id}
                      sx={{ width: '50%', m: 0, pr: 1 }}
                      control={
                        <Checkbox
                          size="small"
                          checked={selectedTeamIds.includes(team.id)}
                          onChange={(e) =>
                            setSelectedTeamIds((prev) => {
                              if (e.target.checked) {
                                return prev.includes(team.id) ? prev : [...prev, team.id];
                              }

                              setTeamTeeTimes((prevTimes) => {
                                const nextTimes = { ...prevTimes };
                                delete nextTimes[team.id];
                                return nextTimes;
                              });

                              return prev.filter((tid) => tid !== team.id);
                            })
                          }
                        />
                      }
                      label={<Typography variant="body2">{team.name}</Typography>}
                    />
                  ))}
                </FormGroup>

                {selectedTeamIds.length > 0 && (
                  <Box sx={{ mt: 1.5 }}>
                    {tournament?.scoring_type === 'best_ball_2' ? (
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <Box sx={{ display: 'flex', gap: 1, mt: 0.5 }}>
                          <Button
                            size="small"
                            variant={teeTimeMode === 'shotgun' ? 'contained' : 'outlined'}
                            onClick={() => setTeeTimeMode('shotgun')}
                          >Shotgun</Button>
                          <Button
                            size="small"
                            variant={teeTimeMode === 'sequential' ? 'contained' : 'outlined'}
                            onClick={() => setTeeTimeMode('sequential')}
                          >Sequential</Button>
                        </Box>
                        <TextField
                          label={teeTimeMode === 'shotgun' ? 'Start Time (all groups)' : 'First Group Tee Time'}
                          type="time"
                          value={roundTeeTime}
                          onChange={(e) => setRoundTeeTime(e.target.value)}
                          fullWidth
                          margin="dense"
                          InputLabelProps={{ shrink: true }}
                          inputProps={{ step: 60 }}
                        />
                        {teeTimeMode === 'sequential' && (
                          <TextField
                            label="Minutes between groups"
                            type="number"
                            value={teeTimeGapMinutes}
                            onChange={(e) => setTeeTimeGapMinutes(Math.max(1, Number(e.target.value)))}
                            fullWidth
                            margin="dense"
                            inputProps={{ min: 1, max: 30 }}
                          />
                        )}
                      </Box>
                    ) : (
                      <>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                          Optional: Set tee time for each selected group/team in this round.
                        </Typography>
                        <Grid container spacing={1.5}>
                          {selectedTeamIds
                            .map((teamId) => teams.find((team) => team.id === teamId))
                            .filter(Boolean)
                            .map((team) => (
                              <Grid item xs={12} sm={6} key={team!.id}>
                                <TextField
                                  label={`${team!.name} Tee Time`}
                                  type="time"
                                  value={teamTeeTimes[team!.id] || ''}
                                  onChange={(e) =>
                                    setTeamTeeTimes((prev) => ({
                                      ...prev,
                                      [team!.id]: e.target.value,
                                    }))
                                  }
                                  fullWidth
                                  margin="dense"
                                  InputLabelProps={{ shrink: true }}
                                  inputProps={{ step: 60 }}
                                />
                              </Grid>
                            ))}
                        </Grid>
                      </>
                    )}
                  </Box>
                )}
              </Grid>
            )}
          </Grid>
        </DialogContent>
        {saveError && (
          <Box sx={{ px: 3, pb: 1 }}>
            <Alert severity="error" onClose={() => setSaveError(null)}>{saveError}</Alert>
          </Box>
        )}
        <DialogActions>
          <Button onClick={closeRoundDialog}>Cancel</Button>
          <Button onClick={handleSaveRound} color="primary">
            {currentRound ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Round Confirmation Dialog */}
      <Dialog open={deleteRoundDialogOpen} onClose={closeDeleteRoundDialog}>
        <DialogTitle>Delete Round</DialogTitle>
        <DialogContent>
          <Typography>
            Are you sure you want to delete the round "{roundToDelete?.name}"?
          </Typography>
          <Alert severity="warning" sx={{ mt: 2 }}>
            This action cannot be undone. All scores associated with this round will be lost.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDeleteRoundDialog}>Cancel</Button>
          <Button onClick={handleDeleteRound} color="error">
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default TournamentRounds;
