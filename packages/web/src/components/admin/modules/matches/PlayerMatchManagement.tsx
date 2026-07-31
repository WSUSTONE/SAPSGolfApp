import React, { useState, useEffect } from 'react';
import {
  Box,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
  Grid,
  Card,
  CardContent,
  TextField,
  ToggleButtonGroup,
  ToggleButton,
  Tooltip,
  Checkbox,
  alpha,
} from '@mui/material';
import {
  Edit as EditIcon,
  Schedule as ScheduleIcon,
  Refresh as RefreshIcon,
  AccessTime as TimeIcon,
  PlayArrow as StartIcon,
  Calculate as CalculateIcon,
  SwapVert as MoveIcon,
  ViewList as TeamViewIcon,
  ViewModule as TeeTimeViewIcon,
  Warning as WarningIcon,
  CheckCircle as CheckCircleIcon,
  ThumbsUpDown as DontCareIcon,
} from '@mui/icons-material';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import PositionBadge from '../../../match/PositionBadge';
import { formatDateLocal } from '@saps-golf/core';
import PlayerMatchEditor from './PlayerMatchEditor';
import AdminHero from '../../common/AdminHero';
import { RookieChip } from '../../../../components/RookieChip';
import { getAdminButtonStyles } from '../../common/adminThemeColors';

interface PlayerMatch {
  id: string;
  match_id: string;
  position?: number | null;
  player_id: string;
  player_name: string;
  opponent_id: string | null;
  opponent_name: string | null;
  tee_time: string | null;
  tee_time_preference?: string | null;
  status: string;
  match_date: string;
  course_name: string;
  home_team_name: string;
  away_team_name: string;
  week_number: number;
  nine_played?: string;
  is_playoff?: boolean;
  is_best_ball?: boolean;
}

const PlayerMatchManagement: React.FC = () => {
  const { seasons, players, showNotification } = useAdmin();
  const currentYear = new Date().getFullYear();
  const rookiePlayerIds = React.useMemo(
    () => new Set(players.filter(p => (p as any).year_joined === currentYear).map(p => p.id)),
    [players, currentYear]
  );
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');
  
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedWeek, setSelectedWeek] = useState<number>(1);
  const [playerMatches, setPlayerMatches] = useState<PlayerMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [starting, setStarting] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [generateDialog, setGenerateDialog] = useState(false);
  const [startWeekDialog, setStartWeekDialog] = useState(false);
  const [editorDialog, setEditorDialog] = useState(false);
  const [currentMatchId, setCurrentMatchId] = useState<string>('');
  const [currentPlayerMatchId, setCurrentPlayerMatchId] = useState<string | null>(null);
  const [nineToPlay, setNineToPlay] = useState<'front' | 'back'>('front');
  const [usePositionSplit, setUsePositionSplit] = useState(false);
  // Per-position nine mapping: position number -> 'front' | 'back'
  const [positionNines, setPositionNines] = useState<Record<string, 'front' | 'back'>>({
    '1': 'front', '2': 'front', '3': 'front',
    '4': 'back', '5': 'back', '6': 'back',
  });
  const [firstTeeTimeStr, setFirstTeeTimeStr] = useState<string>('');
  const [teeTimeGapStr, setTeeTimeGapStr] = useState<string>('8');
  // View mode: 'team' groups by team match, 'teeTime' groups by tee time slot
  const [viewMode, setViewMode] = useState<'team' | 'teeTime'>('team');
  // Move dialog state
  const [moveDialog, setMoveDialog] = useState(false);
  const [moveTarget, setMoveTarget] = useState<PlayerMatch | null>(null);
  const [moveNewTeeTime, setMoveNewTeeTime] = useState<string>('');
  const [prefMap, setPrefMap] = useState<Record<string, string | null>>({});
  // Season's playoff start week — drives which best-ball pairing set applies.
  const [playoffStartWeek, setPlayoffStartWeek] = useState<number | null>(null);
  // Multi-select (tee-time view) — player_match ids selected for a bulk move.
  const [selectedPmIds, setSelectedPmIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (seasons.length > 0 && !selectedSeason) {
      const activeSeason = seasons.find(s => s.is_active) || seasons[0];
      setSelectedSeason(activeSeason.id);
    }
  }, [seasons, selectedSeason]);

  // Load the season's playoff_start_week so we can label best-ball pairs by set.
  useEffect(() => {
    if (!selectedSeason) { setPlayoffStartWeek(null); return; }
    (async () => {
      const { data } = await (supabase as any)
        .from('seasons')
        .select('playoff_start_week')
        .eq('id', selectedSeason)
        .maybeSingle();
      setPlayoffStartWeek((data?.playoff_start_week as number | null) ?? null);
    })();
  }, [supabase, selectedSeason]);

  useEffect(() => {
    if (selectedSeason) {
      loadPlayerMatches();
    }
  }, [selectedSeason, selectedWeek]);

  useEffect(() => {
    if (playerMatches.length === 0) { setPrefMap({}); return; }
    const ids = [...new Set(playerMatches.flatMap(pm => [pm.player_id, pm.opponent_id].filter(Boolean) as string[]))];
    (supabase as any)
      .from('players')
      .select('id, tee_time_preference')
      .in('id', ids)
      .then(({ data }: { data: { id: string; tee_time_preference: string | null }[] | null }) => {
        if (!data) return;
        const map: Record<string, string | null> = {};
        data.forEach(p => { map[p.id] = p.tee_time_preference ?? null; });
        setPrefMap(map);
      });
  }, [playerMatches]);

  const loadPlayerMatches = async () => {
    if (!selectedSeason) return;
    
    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchesByWeek(selectedSeason, selectedWeek);
      
      if (result.success && result.data) {
        const rawMatches = result.data as PlayerMatch[];

        // get_player_matches_by_week may omit position on some environments.
        // Hydrate it from player_matches by id so Pos renders in both views.
        const missingPositionIds = rawMatches
          .filter((pm) => pm.position === null || pm.position === undefined)
          .map((pm) => pm.id);

        let positionById = new Map<string, number | null>();
        if (missingPositionIds.length > 0) {
          const { data: positionRows, error: positionError } = await supabase
            .from('player_matches')
            .select('id, position')
            .in('id', missingPositionIds);
          if (!positionError && positionRows) {
            positionById = new Map<string, number | null>(
              positionRows.map((row) => [row.id, row.position ?? null])
            );
          }
        }

        // Hydrate match-level flags (playoff / best ball) so we can badge them.
        const matchIds = Array.from(new Set(rawMatches.map((pm) => pm.match_id).filter(Boolean)));
        let flagsByMatchId = new Map<string, { is_playoff: boolean; is_best_ball: boolean }>();
        if (matchIds.length > 0) {
          const { data: matchRows, error: matchErr } = await (supabase as any)
            .from('matches')
            .select('id, is_playoff, is_best_ball')
            .in('id', matchIds);
          if (!matchErr && matchRows) {
            flagsByMatchId = new Map(
              matchRows.map((m: any) => [m.id, { is_playoff: !!m.is_playoff, is_best_ball: !!m.is_best_ball }])
            );
          }
        }

        setPlayerMatches(
          rawMatches.map((pm) => ({
            ...pm,
            position: pm.position ?? positionById.get(pm.id) ?? null,
            is_playoff: flagsByMatchId.get(pm.match_id)?.is_playoff ?? false,
            is_best_ball: flagsByMatchId.get(pm.match_id)?.is_best_ball ?? false,
          }))
        );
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

  const showGenerateDialog = () => {
    setGenerateDialog(true);
  };

  const showStartWeekDialog = () => {
    setStartWeekDialog(true);
  };

  const handleStartWeek = async () => {
    if (!selectedSeason) return;
    
    setStarting(true);
    setStartWeekDialog(false);
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.startWeek(selectedWeek, selectedSeason);
      
      if (result.success && result.data) {
        const data = result.data;
        showNotification(
          `Week ${selectedWeek} started! Updated ${data.player_matches_updated || 0} player matches. Handicaps are now locked.`,
          'success'
        );
        await loadPlayerMatches();
      } else {
        throw new Error(result.error || 'Failed to start week');
      }
    } catch (error) {
      console.error('Error starting week:', error);
      showNotification(
        error instanceof Error ? error.message : 'Error starting week',
        'error'
      );
    } finally {
      setStarting(false);
    }
  };

  const handleGeneratePlayerMatches = async () => {
    if (!selectedSeason) return;
    
    setGenerating(true);
    setGenerateDialog(false);
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      
      // When using per-position nines, send 'mixed' as the nine mode
      // and pass the positionNines map so the RPC uses it
      const selectedNine = usePositionSplit ? undefined : nineToPlay;
      const resolvedPositionNines = usePositionSplit ? positionNines : undefined;

      // Format first tee time — value from <input type="time"> is already 'HH:MM'
      const resolvedFirstTeeTime = firstTeeTimeStr ? `${firstTeeTimeStr}:00` : undefined;
      const gapMinutes = Math.max(1, parseInt(teeTimeGapStr) || 8);

      console.log('[Generate] firstTeeTime:', resolvedFirstTeeTime, '| gap:', gapMinutes, '| nine:', selectedNine, '| positionNines:', resolvedPositionNines);
      
      const result = await matchesService.generatePlayerMatchesForWeek(
        selectedWeek,
        selectedSeason,
        selectedNine,
        resolvedFirstTeeTime,
        gapMinutes,
        resolvedPositionNines,
      );
      
      if (result.success) {
        const data = result.data || {};
        const nineText = data.nine_to_play === 'front'
          ? 'Front Nine'
          : data.nine_to_play === 'back'
            ? 'Back Nine'
            : data.nine_to_play === 'mixed'
              ? 'Mixed Front/Back'
              : 'Auto Assigned';
        
        let message = `Generated ${data.player_matches_created || 0} player matches for ${data.matches_processed || 0} team matches (${nineText})`;
        
        if (usePositionSplit && data.season_type === 'individual') {
          message += ' - Note: Position split not applicable for individual matches';
        }
        
        showNotification(message, 'success');
        await loadPlayerMatches();
      } else {
        throw new Error(result.error || 'Failed to generate player matches');
      }
    } catch (error) {
      console.error('Error generating player matches:', error);
      showNotification(error instanceof Error ? error.message : 'Error generating player matches', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleRecalculateHCPs = async () => {
    if (!selectedSeason || playerMatches.length === 0) return;

    setRecalculating(true);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const matchIds = [...new Set(playerMatches.map(pm => pm.match_id))];
      let totalUpdated = 0;

      for (const matchId of matchIds) {
        const result = await matchesService.recalculateMatchHandicaps(matchId);
        if (!result.success) throw new Error(result.error);
        totalUpdated += result.rowsUpdated ?? 0;
      }

      showNotification(`Handicaps recalculated for ${matchIds.length} match${matchIds.length !== 1 ? 'es' : ''} (${totalUpdated} rows updated)`, 'success');
      await loadPlayerMatches();
    } catch (error) {
      console.error('Error recalculating handicaps:', error);
      showNotification(error instanceof Error ? error.message : 'Error recalculating handicaps', 'error');
    } finally {
      setRecalculating(false);
    }
  };


  const handleEditPlayerMatch = (match: PlayerMatch) => {
    setCurrentMatchId(match.match_id);
    setCurrentPlayerMatchId(match.id);
    setEditorDialog(true);
  };

  const handleCreatePlayerMatch = (matchId: string) => {
    setCurrentMatchId(matchId);
    setCurrentPlayerMatchId(null);
    setEditorDialog(true);
  };

  const handleEditorClose = () => {
    setEditorDialog(false);
    setCurrentMatchId('');
    setCurrentPlayerMatchId(null);
  };

  const handleEditorSave = async () => {
    showNotification('Player match saved successfully', 'success');
    setEditorDialog(false);
    await loadPlayerMatches();
  };


  const handleOpenMoveDialog = (match: PlayerMatch) => {
    setMoveTarget(match);
    // Pre-fill with current tee time in HH:MM format for the input
    if (match.tee_time) {
      const timePart = match.tee_time.includes('T')
        ? match.tee_time.split('T')[1]
        : match.tee_time.includes(' ')
          ? match.tee_time.split(' ')[1]
          : match.tee_time;
      setMoveNewTeeTime(timePart.substring(0, 5));
    } else {
      setMoveNewTeeTime('');
    }
    setMoveDialog(true);
  };

  // Move one target (single) or every selected pair (bulk) to the chosen time.
  const handleMovePair = async () => {
    if (!moveNewTeeTime) return;
    const ids = moveTarget ? [moveTarget.id] : Array.from(selectedPmIds);
    if (ids.length === 0) return;

    try {
      const matchesService = serviceFactory.getMatchesService();
      const timeString = `${moveNewTeeTime}:00`;
      const results = await Promise.all(ids.map((id) => matchesService.movePlayerMatchPair(id, timeString)));
      const failed = results.find((r) => !r.success);
      if (failed) throw new Error(failed.error || 'Failed to move one or more pairs');

      showNotification(`Moved ${ids.length} pair${ids.length !== 1 ? 's' : ''} to ${moveNewTeeTime}`, 'success');
      setMoveDialog(false);
      setMoveTarget(null);
      setSelectedPmIds(new Set());
      await loadPlayerMatches();
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Error moving pairs', 'error');
    }
  };

  const toggleSelectPm = (id: string) =>
    setSelectedPmIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  const toggleSelectBlock = (pairs: PlayerMatch[]) =>
    setSelectedPmIds((prev) => {
      const next = new Set(prev);
      const allSelected = pairs.length > 0 && pairs.every((p) => next.has(p.id));
      pairs.forEach((p) => { if (allSelected) next.delete(p.id); else next.add(p.id); });
      return next;
    });

  const handleChangeNine = async (match: PlayerMatch, newNine: 'front' | 'back') => {
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.updatePlayerMatchNine(match.id, newNine);

      if (result.success) {
        showNotification(`Nine changed to ${newNine}`, 'success');
        await loadPlayerMatches();
      } else {
        throw new Error(result.error || 'Failed to update nine');
      }
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Error updating nine', 'error');
    }
  };

  const getTeeTimeConflict = (playerId: string | null | undefined, teeTime: string | null | undefined): string | null => {
    if (!playerId || !teeTime) return null;
    const pref = prefMap[playerId];
    if (!pref || pref === 'dont_care' || pref === 'other') return null;
    const timePart = teeTime.includes('T') ? teeTime.split('T')[1] : teeTime.includes(' ') ? teeTime.split(' ')[1] : teeTime;
    const hhmm = timePart.substring(0, 5);
    if (pref === 'before_4pm' && hhmm >= '16:00') return 'Prefers before 4 PM';
    if (pref === 'after_4pm' && hhmm < '16:00') return 'Prefers after 4 PM';
    return null;
  };

  const isDontCare = (playerId: string | null | undefined): boolean => {
    if (!playerId) return true;
    const pref = prefMap[playerId];
    return !pref || pref === 'dont_care' || pref === 'other';
  };

  // Returns a label if both players share the same non-null preference
  const getBothAgreeLabel = (playerId: string | null | undefined, opponentId: string | null | undefined): string | null => {
    if (!playerId || !opponentId) return null;
    const p1 = prefMap[playerId];
    const p2 = prefMap[opponentId];
    if (!p1 || p1 === 'dont_care' || p1 === 'other') return null;
    if (!p2 || p2 === 'dont_care' || p2 === 'other') return null;
    if (p1 === p2) return p1 === 'before_4pm' ? 'Both prefer before 4 PM' : 'Both prefer after 4 PM';
    return null;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'info';
      case 'scheduled': return 'default';
      default: return 'default';
    }
  };

  const formatTime = (timeString: string | null) => {
    if (!timeString) return 'Not Set';
    // Handle full datetime strings like '2026-02-18 08:00:00' or '2026-02-18T08:00:00'
    const timePart = timeString.includes('T')
      ? timeString.split('T')[1]
      : timeString.includes(' ')
        ? timeString.split(' ')[1]
        : timeString;
    const [hours, minutes] = timePart.split(':');
    const hour = parseInt(hours);
    if (isNaN(hour)) return 'Not Set';
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  // Deduplicate: keep only one row per 1v1 pair (player side)
  const deduplicatedMatches = (() => {
    const seen = new Set<string>();
    return playerMatches.filter((pm) => {
      // Build a canonical key for the pair
      const ids = [pm.player_id, pm.opponent_id || ''].sort().join('|');
      const key = `${pm.match_id}|${ids}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  })();

  // Group matches by team match
  const groupedMatches = deduplicatedMatches.reduce((acc, match) => {
    if (!acc[match.match_id]) {
      acc[match.match_id] = {
        matchInfo: {
          match_date: match.match_date,
          course_name: match.course_name,
          home_team_name: match.home_team_name,
          away_team_name: match.away_team_name,
          week_number: match.week_number,
          is_playoff: match.is_playoff,
          is_best_ball: match.is_best_ball,
        },
        players: []
      };
    }
    acc[match.match_id].players.push(match);
    return acc;
  }, {} as Record<string, { matchInfo: any; players: PlayerMatch[] }>);

  // Group deduplicated matches by tee time for tee time view
  const teeTimeGroups = (() => {
    const groups: Record<string, PlayerMatch[]> = {};
    deduplicatedMatches.forEach((pm) => {
      const key = pm.tee_time || 'unassigned';
      if (!groups[key]) groups[key] = [];
      groups[key].push(pm);
    });
    // Sort groups by time
    return Object.entries(groups).sort(([a], [b]) => {
      if (a === 'unassigned') return 1;
      if (b === 'unassigned') return -1;
      return a.localeCompare(b);
    });
  })();

  // Which best-ball pairing set applies this week (mirrors get_best_ball_match_result):
  //   set 1 (week <= playoff_start_week): 1&6, 2&5, 3&4
  //   set 2 (week  > playoff_start_week): 1&4, 2&5, 3&6
  const bestBallSet: 1 | 2 = (playoffStartWeek != null && selectedWeek > playoffStartWeek) ? 2 : 1;
  const bestBallPairLabel = (position?: number | null): string | null => {
    if (position == null) return null;
    if (bestBallSet === 1) {
      if (position === 1 || position === 6) return '1 & 6';
      if (position === 2 || position === 5) return '2 & 5';
      if (position === 3 || position === 4) return '3 & 4';
    } else {
      if (position === 1 || position === 4) return '1 & 4';
      if (position === 2 || position === 5) return '2 & 5';
      if (position === 3 || position === 6) return '3 & 6';
    }
    return null;
  };

  // Front/back split for the WHOLE field this week (pairs = player_matches),
  // across playoff + best-ball + any other matches, with a per-type breakdown.
  // Two pairs make one foursome, so balancing front ≈ back evens the two-tee start.
  const nineSplit = (() => {
    let front = 0, back = 0, unset = 0;
    let bbFront = 0, bbBack = 0, poFront = 0, poBack = 0;
    deduplicatedMatches.forEach((pm) => {
      const nine = pm.nine_played;
      if (nine === 'front') front++;
      else if (nine === 'back') back++;
      else unset++;
      if (pm.is_best_ball) {
        if (nine === 'front') bbFront++; else if (nine === 'back') bbBack++;
      } else if (pm.is_playoff) {
        if (nine === 'front') poFront++; else if (nine === 'back') poBack++;
      }
    });
    const total = front + back + unset;
    return { total, front, back, unset, bbFront, bbBack, poFront, poBack, has: total > 0 };
  })();

  // Normalize a stored tee_time (text 'HH:MM:SS' or ISO) to 'HH:MM'.
  const toHHMM = (t: string) => {
    const timePart = t.includes('T') ? t.split('T')[1] : t.includes(' ') ? t.split(' ')[1] : t;
    return timePart.substring(0, 5);
  };

  // Collect distinct tee time slots for the move dialog dropdown
  const availableTeeTimeSlots = [...new Set(
    deduplicatedMatches.map((pm) => pm.tee_time).filter(Boolean).map((t) => toHHMM(t!))
  )].sort();

  // What's currently at each tee time (HH:MM) — so the move dialog isn't a guess.
  const teeTimeContents: Record<string, PlayerMatch[]> = {};
  deduplicatedMatches.forEach((pm) => {
    if (!pm.tee_time) return;
    const key = toHHMM(pm.tee_time);
    (teeTimeContents[key] ||= []).push(pm);
  });

  return (
    <>
      <AdminHero
        title="Player Match Management"
        subtitle="Generate, schedule, and manage individual player matches with tee time assignments and nine-side preferences"
        actions={
          <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
            <Button
              variant="contained"
              color="inherit"
              startIcon={generating ? <CircularProgress size={20} /> : <ScheduleIcon />}
              onClick={showGenerateDialog}
              disabled={generating || !selectedSeason}
              sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
            >
              {generating ? 'Generating...' : 'Generate Player Matches'}
            </Button>
            <Button
              variant="contained"
              color="inherit"
              startIcon={starting ? <CircularProgress size={20} /> : <StartIcon />}
              onClick={showStartWeekDialog}
              disabled={starting || !selectedSeason || playerMatches.length === 0}
              sx={{ ...buttonStyles.base, ...buttonStyles.contained }}
            >
              {starting ? 'Starting...' : 'Start Week'}
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={recalculating ? <CircularProgress size={20} /> : <CalculateIcon />}
              onClick={handleRecalculateHCPs}
              disabled={recalculating || playerMatches.length === 0}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              {recalculating ? 'Recalculating...' : 'Recalculate HCPs'}
            </Button>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<RefreshIcon />}
              onClick={loadPlayerMatches}
              disabled={loading}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              Refresh
            </Button>
          </Box>
        }
      />

      {/* Season and Week Selection */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <FormControl fullWidth>
            <InputLabel>Season</InputLabel>
            <Select
              value={selectedSeason}
              onChange={(e) => setSelectedSeason(e.target.value)}
              label="Season"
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
            >
              {Array.from({ length: 18 }, (_, i) => i + 1).map((week) => (
                <MenuItem key={week} value={week}>
                  Week {week}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
      </Grid>

        {/* View mode toggle */}
        {playerMatches.length > 0 && (
          <Box display="flex" alignItems="center" gap={2} mb={2}>
            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(_, val) => { if (val) setViewMode(val); }}
              size="small"
            >
              <ToggleButton value="team">
                <Tooltip title="Group by Team Match"><TeamViewIcon sx={{ mr: 0.5 }} /></Tooltip>
                Team
              </ToggleButton>
              <ToggleButton value="teeTime">
                <Tooltip title="Group by Tee Time"><TeeTimeViewIcon sx={{ mr: 0.5 }} /></Tooltip>
                Tee Time
              </ToggleButton>
            </ToggleButtonGroup>
            <Typography variant="caption" color="text.secondary">
              {deduplicatedMatches.length} pair{deduplicatedMatches.length !== 1 ? 's' : ''}
            </Typography>
          </Box>
        )}

        {/* Whole-field two-tee balance summary (playoff + best-ball) */}
        {!loading && nineSplit.has && (
          <Alert
            severity={nineSplit.front === nineSplit.back && nineSplit.unset === 0 ? 'success' : 'warning'}
            sx={{ mb: 2 }}
          >
            <Box>
              Tee sheet — <strong>{nineSplit.total} pairs</strong> · <strong>Front: {nineSplit.front}</strong> · <strong>Back: {nineSplit.back}</strong>
              {nineSplit.unset > 0 ? ` · ${nineSplit.unset} unassigned` : ''}
              {nineSplit.front !== nineSplit.back ? ` — off by ${Math.abs(nineSplit.front - nineSplit.back)}` : ''}
            </Box>
            <Box sx={{ fontSize: '0.8rem', opacity: 0.85, mt: 0.25 }}>
              Best-ball {nineSplit.bbFront} front / {nineSplit.bbBack} back · Playoff {nineSplit.poFront} front / {nineSplit.poBack} back
              {' '}· 2 pairs = 1 foursome
            </Box>
          </Alert>
        )}

        {/* Player Matches */}
        {loading ? (
          <Box display="flex" justifyContent="center" p={4}>
            <CircularProgress />
          </Box>
        ) : playerMatches.length === 0 ? (
          <Alert severity="info">
            No player matches found for this week. Click "Generate Player Matches" to create them.
          </Alert>
        ) : viewMode === 'team' ? (
          /* ── TEAM VIEW ── */
          <Box>
            {Object.entries(groupedMatches).map(([matchId, { matchInfo, players }]) => (
              <Card key={matchId} sx={{ mb: 2 }}>
                <CardContent>
                  <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                    <Box>
                      <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                        <Typography variant="h6">
                          {matchInfo.home_team_name} vs {matchInfo.away_team_name}
                        </Typography>
                        {matchInfo.is_playoff && (
                          <Chip label="Playoff" size="small" color="warning" sx={{ fontWeight: 700 }} />
                        )}
                        {matchInfo.is_best_ball && (
                          <Chip label="2-Man Best Ball" size="small" color="info" sx={{ fontWeight: 700 }} />
                        )}
                      </Box>
                      <Typography variant="body2" color="text.secondary">
                        Week {matchInfo.week_number} • {formatDateLocal(matchInfo.match_date)} • {matchInfo.course_name}
                      </Typography>
                    </Box>
                    <Box display="flex" alignItems="center" gap={2}>
                      <Typography variant="caption" color="text.secondary">
                        {players.length} pair{players.length !== 1 ? 's' : ''}
                        {(() => {
                          const f = players.filter(p => p.nine_played === 'front').length;
                          const b = players.filter(p => p.nine_played === 'back').length;
                          return (f + b) > 0 ? ` · ${f} front / ${b} back` : '';
                        })()}
                      </Typography>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleCreatePlayerMatch(matchId)}
                      >
                        Add Player Match
                      </Button>
                    </Box>
                  </Box>

                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell>Pos</TableCell>
                          <TableCell>Player</TableCell>
                          <TableCell>Opponent</TableCell>
                          <TableCell>Nine</TableCell>
                          <TableCell>Tee Time</TableCell>
                          <TableCell>Status</TableCell>
                          <TableCell align="right">Actions</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {players.map((match) => (
                          <TableRow key={match.id}>
                            <TableCell>
                              {match.position != null
                                ? <PositionBadge position={match.position} size="small" />
                                : '-'}
                            </TableCell>
                            <TableCell>
                              <Box display="flex" alignItems="center" gap={0.5}>
                                {getTeeTimeConflict(match.player_id, match.tee_time) && (
                                  <Tooltip title={getTeeTimeConflict(match.player_id, match.tee_time)!}>
                                    <WarningIcon sx={{ fontSize: 16, color: 'warning.main' }} />
                                  </Tooltip>
                                )}
                                {getBothAgreeLabel(match.player_id, match.opponent_id) && (
                                  <Tooltip title={getBothAgreeLabel(match.player_id, match.opponent_id)!}>
                                    <CheckCircleIcon sx={{ fontSize: 16, color: 'success.main' }} />
                                  </Tooltip>
                                )}
                                {isDontCare(match.player_id) && isDontCare(match.opponent_id) && (
                                  <Tooltip title="Both players have no tee time preference">
                                    <DontCareIcon sx={{ fontSize: 16, color: 'text.disabled' }} />
                                  </Tooltip>
                                )}
                                {match.player_name}
                                {rookiePlayerIds.has(match.player_id) && <RookieChip />}
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Box display="flex" alignItems="center" gap={0.5}>
                                {match.opponent_name || 'TBD'}
                                {match.opponent_id && rookiePlayerIds.has(match.opponent_id) && <RookieChip />}
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={match.nine_played === 'front' ? 'Front' : 'Back'}
                                size="small"
                                variant="outlined"
                                onClick={() => handleChangeNine(match, match.nine_played === 'front' ? 'back' : 'front')}
                                sx={{ cursor: 'pointer' }}
                              />
                            </TableCell>
                            <TableCell>
                              <Box display="flex" alignItems="center" gap={0.5}>
                                <TimeIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                                <Typography variant="body2">
                                  {formatTime(match.tee_time)}
                                </Typography>
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={match.status}
                                color={getStatusColor(match.status) as any}
                                size="small"
                              />
                            </TableCell>
                            <TableCell align="right">
                              <Box display="flex" gap={0.5} justifyContent="flex-end">
                                <Tooltip title="Edit Player Match">
                                  <IconButton 
                                    size="small" 
                                    onClick={() => handleEditPlayerMatch(match)}
                                    sx={{ 
                                      color: '#64748b',
                                      '&:hover': { 
                                        color: buttonStyles.contained.color.replace(' !important', ''), 
                                        backgroundColor: alpha(buttonStyles.contained.color.replace(' !important', ''), 0.04) 
                                      } 
                                    }}
                                  >
                                    <EditIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Move to Different Tee Time">
                                  <IconButton 
                                    size="small" 
                                    onClick={() => handleOpenMoveDialog(match)}
                                    sx={{ 
                                      color: '#64748b',
                                      '&:hover': { 
                                        color: '#f59e0b', 
                                        backgroundColor: alpha('#f59e0b', 0.04) 
                                      } 
                                    }}
                                  >
                                    <MoveIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </Box>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            ))}
          </Box>
        ) : (
          /* ── TEE TIME VIEW ── */
          <Box>
            {selectedPmIds.size > 0 && (
              <Box
                sx={{
                  position: 'sticky', top: 0, zIndex: 3, mb: 1.5, p: 1,
                  display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap',
                  bgcolor: 'background.paper', border: '1px solid', borderColor: 'primary.main', borderRadius: 1,
                }}
              >
                <Typography variant="body2" fontWeight={700}>{selectedPmIds.size} pair{selectedPmIds.size !== 1 ? 's' : ''} selected</Typography>
                <Button
                  size="small" variant="contained" startIcon={<MoveIcon />}
                  onClick={() => { setMoveTarget(null); setMoveNewTeeTime(''); setMoveDialog(true); }}
                >
                  Move selected
                </Button>
                <Button size="small" onClick={() => setSelectedPmIds(new Set())}>Clear</Button>
              </Box>
            )}
            {teeTimeGroups.map(([teeTimeKey, pairs]) => (
              <Card key={teeTimeKey} sx={{ mb: 2 }}>
                <CardContent>
                  <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                    <Box display="flex" alignItems="center" gap={1}>
                      <Tooltip title="Select all pairs at this tee time">
                        <Checkbox
                          size="small"
                          checked={pairs.length > 0 && pairs.every((p) => selectedPmIds.has(p.id))}
                          indeterminate={pairs.some((p) => selectedPmIds.has(p.id)) && !pairs.every((p) => selectedPmIds.has(p.id))}
                          onChange={() => toggleSelectBlock(pairs)}
                        />
                      </Tooltip>
                      <TimeIcon color="primary" />
                      <Typography variant="h6">
                        {teeTimeKey === 'unassigned' ? 'No Tee Time' : formatTime(teeTimeKey)}
                      </Typography>
                    </Box>
                    <Chip label={`${pairs.length} pair${pairs.length !== 1 ? 's' : ''}`} size="small" />
                  </Box>

                  <TableContainer>
                    <Table size="small">
                      <TableHead>
                        <TableRow>
                          <TableCell padding="checkbox" />
                          <TableCell>Pos</TableCell>
                          <TableCell>Player vs Opponent</TableCell>
                          <TableCell>Teams</TableCell>
                          <TableCell>Nine</TableCell>
                          <TableCell align="right">Actions</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {pairs.map((pm) => (
                          <TableRow key={pm.id} selected={selectedPmIds.has(pm.id)}>
                            <TableCell padding="checkbox">
                              <Checkbox
                                size="small"
                                checked={selectedPmIds.has(pm.id)}
                                onChange={() => toggleSelectPm(pm.id)}
                              />
                            </TableCell>
                            <TableCell>
                              {pm.position != null
                                ? <PositionBadge position={pm.position} size="small" />
                                : '-'}
                            </TableCell>
                            <TableCell>
                              <Box display="flex" alignItems="center" gap={0.5} flexWrap="wrap">
                                <Box display="flex" alignItems="center" gap={0.25}>
                                  {getTeeTimeConflict(pm.player_id, pm.tee_time) && (
                                    <Tooltip title={getTeeTimeConflict(pm.player_id, pm.tee_time)!}>
                                      <WarningIcon sx={{ fontSize: 14, color: 'warning.main' }} />
                                    </Tooltip>
                                  )}
                                  {getBothAgreeLabel(pm.player_id, pm.opponent_id) && (
                                    <Tooltip title={getBothAgreeLabel(pm.player_id, pm.opponent_id)!}>
                                      <CheckCircleIcon sx={{ fontSize: 14, color: 'success.main' }} />
                                    </Tooltip>
                                  )}
                                  {isDontCare(pm.player_id) && isDontCare(pm.opponent_id) && (
                                    <Tooltip title="Both players have no tee time preference">
                                      <DontCareIcon sx={{ fontSize: 14, color: 'text.disabled' }} />
                                    </Tooltip>
                                  )}
                                  <Typography variant="body2">{pm.player_name}</Typography>
                                  {rookiePlayerIds.has(pm.player_id) && <RookieChip />}
                                </Box>
                                <Typography variant="body2" color="text.secondary">vs</Typography>
                                <Box display="flex" alignItems="center" gap={0.25}>
                                  {getTeeTimeConflict(pm.opponent_id, pm.tee_time) && (
                                    <Tooltip title={getTeeTimeConflict(pm.opponent_id, pm.tee_time)!}>
                                      <WarningIcon sx={{ fontSize: 14, color: 'warning.main' }} />
                                    </Tooltip>
                                  )}
                                  <Typography variant="body2">{pm.opponent_name || 'TBD'}</Typography>
                                  {pm.opponent_id && rookiePlayerIds.has(pm.opponent_id) && <RookieChip />}
                                </Box>
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Box display="flex" alignItems="center" gap={0.5} flexWrap="wrap">
                                <Typography variant="caption" color="text.secondary">
                                  {pm.home_team_name} v {pm.away_team_name}
                                </Typography>
                                {pm.is_playoff && (
                                  <Chip label="Playoff" size="small" color="warning" sx={{ height: 18, fontWeight: 700 }} />
                                )}
                                {pm.is_best_ball && (
                                  <Chip label="Best Ball" size="small" color="info" sx={{ height: 18, fontWeight: 700 }} />
                                )}
                                {pm.is_best_ball && bestBallPairLabel(pm.position) && (
                                  <Chip
                                    label={`Pair ${bestBallPairLabel(pm.position)}`}
                                    size="small" color="success" variant="outlined"
                                    sx={{ height: 18, fontWeight: 700 }}
                                  />
                                )}
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={pm.nine_played === 'front' ? 'Front' : 'Back'}
                                size="small"
                                variant="outlined"
                                color={pm.nine_played === 'front' ? 'primary' : 'secondary'}
                                onClick={() => handleChangeNine(pm, pm.nine_played === 'front' ? 'back' : 'front')}
                                sx={{ cursor: 'pointer' }}
                              />
                            </TableCell>
                            <TableCell align="right">
                              <Box display="flex" gap={0.5} justifyContent="flex-end">
                                <Tooltip title="Edit Player Match">
                                  <IconButton 
                                    size="small" 
                                    onClick={() => handleEditPlayerMatch(pm)}
                                    sx={{ 
                                      color: '#64748b',
                                      '&:hover': { 
                                        color: buttonStyles.contained.color.replace(' !important', ''), 
                                        backgroundColor: alpha(buttonStyles.contained.color.replace(' !important', ''), 0.04) 
                                      } 
                                    }}
                                  >
                                    <EditIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                                <Tooltip title="Move to Different Tee Time">
                                  <IconButton 
                                    size="small" 
                                    onClick={() => handleOpenMoveDialog(pm)}
                                    sx={{ 
                                      color: '#64748b',
                                      '&:hover': { 
                                        color: '#f59e0b', 
                                        backgroundColor: alpha('#f59e0b', 0.04) 
                                      } 
                                    }}
                                  >
                                    <MoveIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              </Box>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            ))}
          </Box>
        )}

        {/* Generate Player Matches Configuration Dialog */}
        <Dialog open={generateDialog} onClose={() => setGenerateDialog(false)} maxWidth="md" fullWidth>
          <DialogTitle>Generate Player Matches Configuration</DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 2 }}>
              <Alert severity="info" sx={{ mb: 3 }}>
                Configure which nine holes will be played and tee time schedule for this week's matches.
              </Alert>

              {/* Tee time scheduling */}
              <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="First Tee Time (optional)"
                    type="time"
                    fullWidth
                    value={firstTeeTimeStr}
                    onChange={(e) => setFirstTeeTimeStr(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    helperText="Leave blank to use default (08:00 AM)"
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <TextField
                    label="Gap Between Groups (minutes)"
                    type="number"
                    fullWidth
                    value={teeTimeGapStr}
                    onChange={(e) => setTeeTimeGapStr(e.target.value)}
                    inputProps={{ min: 1, max: 60 }}
                    helperText="Minutes between tee time slots (2 matches per slot)"
                  />
                </Grid>
              </Grid>
              
              {/* Toggle for position-based configuration */}
              <FormControl component="fieldset" sx={{ mb: 3 }}>
                <Box display="flex" alignItems="center" gap={2}>
                  <Typography variant="body2">Match Type:</Typography>
                  <Button
                    variant={!usePositionSplit ? 'contained' : 'outlined'}
                    onClick={() => setUsePositionSplit(false)}
                    size="small"
                  >
                    All Players Same Nine
                  </Button>
                  <Button
                    variant={usePositionSplit ? 'contained' : 'outlined'}
                    onClick={() => setUsePositionSplit(true)}
                    size="small"
                  >
                    Team: Split by Position
                  </Button>
                </Box>
              </FormControl>

              {!usePositionSplit ? (
                // Single nine for all players
                <FormControl fullWidth>
                  <InputLabel>Nine to Play (All Players)</InputLabel>
                  <Select
                    value={nineToPlay}
                    onChange={(e) => setNineToPlay(e.target.value as 'front' | 'back')}
                    label="Nine to Play (All Players)"
                  >
                    <MenuItem value="front">Front Nine (Holes 1-9)</MenuItem>
                    <MenuItem value="back">Back Nine (Holes 10-18)</MenuItem>
                  </Select>
                </FormControl>
              ) : (
                // Per-position nine assignment
                <Box>
                  <Typography variant="subtitle2" gutterBottom sx={{ mt: 2 }}>
                    Assign Nine per Position:
                  </Typography>
                  <Grid container spacing={1}>
                    {[1, 2, 3, 4, 5, 6].map((pos) => (
                      <Grid item xs={6} sm={4} md={2} key={pos}>
                        <FormControl fullWidth size="small">
                          <InputLabel>Pos {pos}</InputLabel>
                          <Select
                            value={positionNines[String(pos)] || 'front'}
                            onChange={(e) => setPositionNines(prev => ({
                              ...prev,
                              [String(pos)]: e.target.value as 'front' | 'back',
                            }))}
                            label={`Pos ${pos}`}
                          >
                            <MenuItem value="front">Front</MenuItem>
                            <MenuItem value="back">Back</MenuItem>
                          </Select>
                        </FormControl>
                      </Grid>
                    ))}
                  </Grid>
                  <Box display="flex" gap={1} mt={1}>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setPositionNines({ '1': 'front', '2': 'front', '3': 'front', '4': 'back', '5': 'back', '6': 'back' })}
                    >
                      1-3 Front / 4-6 Back
                    </Button>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setPositionNines({ '1': 'front', '2': 'front', '3': 'front', '4': 'front', '5': 'front', '6': 'front' })}
                    >
                      All Front
                    </Button>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setPositionNines({ '1': 'back', '2': 'back', '3': 'back', '4': 'back', '5': 'back', '6': 'back' })}
                    >
                      All Back
                    </Button>
                  </Box>
                  <Alert severity="info" sx={{ mt: 2 }}>
                    <Typography variant="caption">
                      After generating, you can rearrange individual pairs between tee time slots
                      and change nine assignments using the Tee Time view.
                    </Typography>
                  </Alert>
                </Box>
              )}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setGenerateDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleGeneratePlayerMatches} 
              variant="contained"
              startIcon={generating ? <CircularProgress size={20} /> : <ScheduleIcon />}
              disabled={generating}
            >
              {generating ? 'Generating...' : 'Generate'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Start Week Confirmation Dialog */}
        <Dialog open={startWeekDialog} onClose={() => setStartWeekDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle>Start Week {selectedWeek}?</DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 2 }}>
              <Alert severity="warning" sx={{ mb: 2 }}>
                <Typography variant="body2" fontWeight="bold" gutterBottom>
                  This will lock handicaps for all player matches in Week {selectedWeek}.
                </Typography>
                <Typography variant="body2">
                  • Handicaps will be recalculated from current player indexes
                </Typography>
                <Typography variant="body2">
                  • Once locked, handicaps cannot be changed for this week
                </Typography>
                <Typography variant="body2">
                  • Match status will change from "scheduled" to "upcoming"
                </Typography>
              </Alert>
              <Typography variant="body2" color="text.secondary">
                Make sure all player indexes are up to date before starting the week.
              </Typography>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setStartWeekDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleStartWeek} 
              variant="contained"
              color="success"
              startIcon={starting ? <CircularProgress size={20} /> : <StartIcon />}
              disabled={starting}
            >
              {starting ? 'Starting...' : 'Start Week'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Move Pair to Different Tee Time Dialog */}
        <Dialog open={moveDialog} onClose={() => setMoveDialog(false)} maxWidth="sm" fullWidth>
          <DialogTitle>
            {moveTarget ? 'Move Pair to Different Tee Time' : `Move ${selectedPmIds.size} Pair${selectedPmIds.size !== 1 ? 's' : ''} to a Tee Time`}
          </DialogTitle>
          <DialogContent>
            <Box sx={{ pt: 2 }}>
              {moveTarget ? (
                <>
                  <Typography variant="body2" color="text.secondary" mb={1}>
                    {moveTarget.player_name} vs {moveTarget.opponent_name || 'TBD'}
                    {moveTarget.tee_time && ` — currently ${formatTime(moveTarget.tee_time)}`}
                  </Typography>

                  {/* Tee time preferences */}
                  {(() => {
                    const playerPref = prefMap[moveTarget.player_id];
                    const oppPref = moveTarget.opponent_id ? prefMap[moveTarget.opponent_id] : undefined;
                    const prefLabel = (pref: string | null | undefined) => {
                      if (!pref || pref === 'dont_care') return 'No preference';
                      if (pref === 'before_4pm') return 'Before 4 PM';
                      if (pref === 'after_4pm') return 'After 4 PM';
                      return 'Other';
                    };
                    const hasPref = (playerPref && playerPref !== 'dont_care') || (oppPref && oppPref !== 'dont_care');
                    if (!hasPref) return null;
                    return (
                      <Box display="flex" gap={1} flexWrap="wrap" mb={2}>
                        {playerPref && playerPref !== 'dont_care' && (
                          <Chip size="small" icon={<ScheduleIcon />} label={`${moveTarget.player_name}: ${prefLabel(playerPref)}`} variant="outlined" />
                        )}
                        {oppPref && oppPref !== 'dont_care' && (
                          <Chip size="small" icon={<ScheduleIcon />} label={`${moveTarget.opponent_name}: ${prefLabel(oppPref)}`} variant="outlined" />
                        )}
                      </Box>
                    );
                  })()}
                </>
              ) : (
                <Typography variant="body2" color="text.secondary" mb={1}>
                  Moving {selectedPmIds.size} selected pair{selectedPmIds.size !== 1 ? 's' : ''} to the chosen tee time.
                </Typography>
              )}

              <TextField
                label="New Tee Time"
                type="time"
                fullWidth
                value={moveNewTeeTime}
                onChange={(e) => setMoveNewTeeTime(e.target.value)}
                InputLabelProps={{ shrink: true }}
                sx={{ mb: 2 }}
              />

              {availableTeeTimeSlots.length > 0 && (
                <Box>
                  <Typography variant="caption" color="text.secondary" gutterBottom display="block">
                    Or pick an existing slot (shows who's already there):
                  </Typography>
                  <Box sx={{ maxHeight: 300, overflowY: 'auto' }}>
                    {availableTeeTimeSlots.map((slot) => {
                      const contents = teeTimeContents[slot] || [];
                      const labels = Array.from(new Set(contents.map((p) => `${p.home_team_name} v ${p.away_team_name}`)));
                      const isSelected = moveNewTeeTime === slot;
                      const playerConflict = moveTarget ? getTeeTimeConflict(moveTarget.player_id, slot) : null;
                      const oppConflict = moveTarget ? getTeeTimeConflict(moveTarget.opponent_id, slot) : null;
                      const hasConflict = !!(playerConflict || oppConflict);
                      return (
                        <Box
                          key={slot}
                          onClick={() => setMoveNewTeeTime(slot)}
                          sx={{
                            p: 1, mb: 0.5, borderRadius: 1, cursor: 'pointer',
                            border: '1px solid',
                            borderColor: isSelected ? 'primary.main' : hasConflict ? 'warning.main' : 'divider',
                            bgcolor: isSelected ? 'action.selected' : 'transparent',
                          }}
                        >
                          <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
                            <Typography variant="body2" fontWeight={700}>{formatTime(slot)}</Typography>
                            <Chip size="small" label={`${contents.length} pair${contents.length !== 1 ? 's' : ''}`} />
                            {hasConflict && (
                              <Tooltip title={[playerConflict, oppConflict].filter(Boolean).join(' · ')}>
                                <WarningIcon sx={{ fontSize: 16, color: 'warning.main' }} />
                              </Tooltip>
                            )}
                          </Box>
                          {labels.length > 0 && (
                            <Typography variant="caption" color="text.secondary">{labels.join(' · ')}</Typography>
                          )}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
              )}
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setMoveDialog(false)}>Cancel</Button>
            <Button onClick={handleMovePair} variant="contained" disabled={!moveNewTeeTime}>
              {moveTarget ? 'Move' : `Move ${selectedPmIds.size}`}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Player Match Editor Dialog */}
        {currentMatchId && (
          <PlayerMatchEditor
            open={editorDialog}
            onClose={handleEditorClose}
            onSave={handleEditorSave}
            matchId={currentMatchId}
            playerMatchId={currentPlayerMatchId}
            seasonId={selectedSeason}
          />
        )}
      </>
  );
};

export default PlayerMatchManagement;
