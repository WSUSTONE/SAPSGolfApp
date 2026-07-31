import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Typography,
  Button,
  Grid,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  Alert,
  CircularProgress,
  Tabs,
  Tab,
  Divider,
  Card,
  CardContent,
  FormControlLabel,
  Switch,
  FormHelperText,
  Tooltip,
  Stack,
  Checkbox,
  ListItemText,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
} from '@mui/material';
import {
  Edit as EditIcon,
  Delete as DeleteIcon,
  Add as AddIcon,
  Schedule as ScheduleIcon,
  Refresh as RefreshIcon,
  People as PeopleIcon,
  AutoFixHigh as TrueUpIcon,
  EmojiEvents as EmojiEventsIcon,
  SportsGolf as ScorecardIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { useAdmin } from '../../../../contexts/AdminContext';
import { useServiceFactory } from '../../../../contexts/ServiceContext';
import { useSupabase } from '../../../../contexts/SupabaseContext';
import {
  TeamMatch,
  Team,
  Season,
  TournamentDaySchedule,
  TournamentSessionMatch,
  TournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  Tee,
  TournamentSessionMatchMetadata,
  TournamentSessionMatchPlayerMetadata,
  formatDateLocal,
  formatDateForDB,
  calculateSessionHandicaps,
  getHandicapFormatFromMatchFormat,
  PlayerIndexInput,
  DiscordService,
} from '@saps-golf/core';
import AdminHero from '../../common/AdminHero';
import { getAdminButtonStyles } from '../../common/adminThemeColors';

interface MatchFormData {
  id?: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course_id: string;
  match_date: Date | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  is_playoff: boolean;
  week_number?: number;
  notes?: string;
}

type SeasonMatchRow = TeamMatch & {
  tee_time?: string | null;
  home_team_name?: string | null;
  away_team_name?: string | null;
  course_name?: string | null;
};

type ScheduleViewMode = 'weekly' | 'detailed';

type WeeklyScheduleRow = {
  week: number;
  date: string | null;
  courseId: string | null;
  availableCourseIds: string[];
  courseLabel: string;
  statusLabel: string;
  matchupLabels: string[];
  matchCount: number;
  skipReason: string | null;
};

const WEEKDAY_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Sunday' },
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
];

const getLocalWeekdayFromDateString = (dateString?: string | null): number => {
  if (!dateString) return new Date().getDay();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);
    return new Date(year, monthIndex, day, 12, 0, 0, 0).getDay();
  }
  const parsed = new Date(dateString);
  return Number.isNaN(parsed.getTime()) ? new Date().getDay() : parsed.getDay();
};

type ScheduleCourseRotation = 'weekly' | 'per_match';

type CourseTeeInfo = Tee & {
  par_total?: number | null;
  par_front?: number | null;
  par_back?: number | null;
  front_nine_rating?: number | null;
  back_nine_rating?: number | null;
  front_nine_slope?: number | null;
  back_nine_slope?: number | null;
};

type PlayerTeeSelection = {
  teeId?: string;
  teeName?: string | null;
  teeSlope?: number | null;
  teeRating?: number | null;
  handicap?: number | null;
};

interface SessionMatchFormState {
  id?: string;
  sessionId: string;
  dayId: string;
  sequenceNumber: number;
  homeTeamId: string;
  awayTeamId: string;
  pointsPerMatch: number;
  courseId: string | null;
  sessionCourseId?: string | null;
  matchFormat: string;
  homePlayers: string[];
  awayPlayers: string[];
  teeTime: string;
}

const MatchScheduleManagement: React.FC = () => {
  const { 
    adminService, 
    seasons, 
    teams, 
    courses, 
    tournaments, 
    tournamentSchedule, 
    tournamentPlayers, 
    showNotification, 
    showConfirmDialog 
  } = useAdmin();
  const serviceFactory = useServiceFactory();
  const supabase = useSupabase();
  const navigate = useNavigate();
  
  // Get centralized button styles
  const buttonStyles = getAdminButtonStyles('green');

  // Tab state
  const [tabValue, setTabValue] = useState(0);

  // State management
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState<SeasonMatchRow[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string>('');
  const [selectedTournament, setSelectedTournament] = useState<string>('');
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [seasonTeams, setSeasonTeams] = useState<Team[]>([]);
  const [tournamentTeams, setTournamentTeams] = useState<SharedTournamentTeam[]>([]);
  const [sessionMatches, setSessionMatches] = useState<Record<string, TournamentSessionMatch[]>>({});
  
  // Dialog states
  const [matchDialog, setMatchDialog] = useState(false);
  const [generateDialog, setGenerateDialog] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [scheduleCourseRotation, setScheduleCourseRotation] = useState<ScheduleCourseRotation>('weekly');
  const [mappedSeasonCourses, setMappedSeasonCourses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedScheduleCourseIds, setSelectedScheduleCourseIds] = useState<string[]>([]);
  const [firstScheduleCourseId, setFirstScheduleCourseId] = useState<string>('');
  const [matchDayOfWeek, setMatchDayOfWeek] = useState<number>(1);
  const [mappedCoursesLoading, setMappedCoursesLoading] = useState(false);
  const [currentMatch, setCurrentMatch] = useState<MatchFormData>({
    season_id: '',
    home_team_id: '',
    away_team_id: '',
    course_id: '',
    match_date: null,
    status: 'scheduled',
    is_playoff: false
  });
  
  // Search and filter states
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [scheduleViewMode, setScheduleViewMode] = useState<ScheduleViewMode>('weekly');
  const [weekCourseSelections, setWeekCourseSelections] = useState<Record<number, string>>({});
  // Per-week date entry (YYYY-MM-DD) for the "Set Date" action.
  const [weekDateSelections, setWeekDateSelections] = useState<Record<number, string>>({});
  const [tournamentLoading, setTournamentLoading] = useState(false);
  const [sessionMatchDialog, setSessionMatchDialog] = useState(false);
  const [sessionMatchForm, setSessionMatchForm] = useState<SessionMatchFormState>({
    sessionId: '',
    dayId: '',
    sequenceNumber: 1,
    homeTeamId: '',
    awayTeamId: '',
    pointsPerMatch: 1,
    courseId: null,
    sessionCourseId: null,
    matchFormat: '',
    homePlayers: [],
    awayPlayers: [],
    teeTime: '',
  });
  const [courseTees, setCourseTees] = useState<Record<string, CourseTeeInfo[]>>({});
  const [playerTeeSelections, setPlayerTeeSelections] = useState<Record<string, PlayerTeeSelection>>({});
  const [courseTeesLoading, setCourseTeesLoading] = useState(false);

  // Keep seasonTeams in sync whenever the teams list or selected season changes
  useEffect(() => {
    if (selectedSeason && teams.length > 0) {
      setSeasonTeams(teams.filter(t => t.season_id === selectedSeason));
    }
  }, [teams, selectedSeason]);

  // Load data on component mount and season change
  useEffect(() => {
    if (selectedSeason) {
      loadSeasonData();
    }
  }, [selectedSeason]);

  useEffect(() => {
    // Set default season to active season
    const activeSeason = seasons.find(s => s.is_active);
    if (activeSeason && !selectedSeason) {
      setSelectedSeason(activeSeason.id);
    }
  }, [seasons, selectedSeason]);

  const loadSeasonMappedCourses = useCallback(async (): Promise<Array<{ id: string; name: string }>> => {
    if (!selectedSeason || !supabase) {
      setMappedSeasonCourses([]);
      setSelectedScheduleCourseIds([]);
      return [];
    }

    setMappedCoursesLoading(true);
    try {
      const { data: seasonMappings, error } = await supabase
        .from('season_tee_mappings' as any)
        .select('course_id')
        .eq('season_id', selectedSeason);

      if (error) {
        throw error;
      }

      const mappedCourseIds = Array.from(
        new Set((seasonMappings || []).map((mapping: any) => mapping.course_id).filter(Boolean))
      );

      const mappedCourses = mappedCourseIds
        .map((courseId) => courses.find((course) => course.id === courseId))
        .filter(Boolean)
        .map((course) => ({ id: course!.id, name: course!.name }))
        .sort((a, b) => a.name.localeCompare(b.name));

      setMappedSeasonCourses(mappedCourses);
      setSelectedScheduleCourseIds((currentSelected) => {
        const validSelected = currentSelected.filter((courseId) => mappedCourses.some((course) => course.id === courseId));
        return validSelected.length > 0 ? validSelected : mappedCourses.map((course) => course.id);
      });

      return mappedCourses;
    } catch (error) {
      console.error('Error loading season tee mapping courses:', error);
      showNotification('Failed to load season tee mapping courses', 'error');
      setMappedSeasonCourses([]);
      setSelectedScheduleCourseIds([]);
      return [];
    } finally {
      setMappedCoursesLoading(false);
    }
  }, [selectedSeason, supabase, courses, showNotification]);

  useEffect(() => {
    void loadSeasonMappedCourses();
  }, [loadSeasonMappedCourses]);

  useEffect(() => {
    if (selectedScheduleCourseIds.length === 0) {
      setFirstScheduleCourseId('');
      return;
    }

    if (!selectedScheduleCourseIds.includes(firstScheduleCourseId)) {
      setFirstScheduleCourseId(selectedScheduleCourseIds[0]);
    }
  }, [selectedScheduleCourseIds, firstScheduleCourseId]);

  const loadSeasonData = async () => {
    if (!selectedSeason) return;
    
    setLoading(true);
    try {
      // Load season details
      const season = seasons.find(s => s.id === selectedSeason);
      setCurrentSeason(season || null);

      // Load teams for this season
      const seasonTeamsData = teams.filter(t => t.season_id === selectedSeason);
      setSeasonTeams(seasonTeamsData);

      // Load matches
      await loadMatches();
      await loadTournamentsForSeason(selectedSeason);
      setSelectedTournament('');
      setTournamentTeams([]);
      setSessionMatches({});
    } catch (error) {
      console.error('Error loading season data:', error);
      showNotification('Error loading season data', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadTournamentsForSeason = async (seasonId: string) => {
    if (!adminService) return;
    
    try {
      const result = await adminService.getTournamentsBySeason(seasonId);
      if (result.success && result.data) {
        setSelectedTournament(result.data[0]?.id || '');
      }
    } catch (error) {
      console.error('Error loading tournaments for season:', error);
      showNotification('Error loading tournaments', 'error');
    }
  };

  const loadTournamentSchedule = useCallback(async (tournamentId: string) => {
    if (!adminService) return;
    
    try {
      const result = await adminService.getTournamentSchedule(tournamentId);
      if (result.success && result.data) {
        // Handle tournament schedule data
      }
    } catch (error) {
      console.error('Error loading tournament schedule:', error);
      showNotification('Error loading tournament schedule', 'error');
    }
  }, [adminService, showNotification]);

  const loadTournamentPlayers = useCallback(async (tournamentId: string) => {
    if (!adminService) return;
    
    try {
      const result = await adminService.getTournamentPlayers(tournamentId);
      if (result.success && result.data) {
        // Handle tournament players data
      }
    } catch (error) {
      console.error('Error loading tournament players:', error);
      showNotification('Error loading tournament players', 'error');
    }
  }, [adminService, showNotification]);

  const handlePlayerSlotChange = useCallback(
    (side: 'home' | 'away', slotIndex: number, playerId?: string) => {
      setSessionMatchForm((prev) => {
        const key = side === 'home' ? 'homePlayers' : 'awayPlayers';
        const updated = [...prev[key]];
        updated[slotIndex] = playerId || '';
        return { ...prev, [key]: updated };
      });
    },
    []
  );

  const getTeamName = useCallback(
    (teamId?: string | null) =>
      teamId ? tournamentTeams.find((team) => team.id === teamId)?.name ?? 'Team' : 'Team',
    [tournamentTeams]
  );

  // Map player_id → tee_time_preference for conflict detection
  const playerTeePrefsMap = useMemo(() => {
    const map: Record<string, string | null> = {};
    for (const tp of tournamentPlayers) {
      if (tp.player_id && tp.player?.tee_time_preference !== undefined) {
        map[tp.player_id] = tp.player.tee_time_preference ?? null;
      }
    }
    return map;
  }, [tournamentPlayers]);

  const getTeeTimeConflict = (playerId: string | undefined, teeTime: string | null | undefined): string | null => {
    if (!playerId || !teeTime) return null;
    const pref = playerTeePrefsMap[playerId];
    if (!pref || pref === 'dont_care' || pref === 'other') return null;
    const hhmm = teeTime.substring(0, 5);
    if (pref === 'before_4pm' && hhmm >= '16:00') return 'Scheduled at or after 4 PM (prefers before 4 PM)';
    if (pref === 'after_4pm' && hhmm < '16:00') return 'Scheduled before 4 PM (prefers after 4 PM)';
    return null;
  };

  const renderMetadataCell = (match: TournamentSessionMatch) => {
    const metadata = (match.metadata || {}) as TournamentSessionMatchMetadata;
    const homePlayers: TournamentSessionMatchPlayerMetadata[] = metadata.home_players || [];
    const awayPlayers: TournamentSessionMatchPlayerMetadata[] = metadata.away_players || [];

    if (!homePlayers.length && !awayPlayers.length) {
      return <Typography variant="caption">—</Typography>;
    }

    const renderPlayerChip = (player: TournamentSessionMatchPlayerMetadata, side: string) => {
      const teeDescription = player.tee_name || 'No tee selected';
      const handicapLabel = typeof player.handicap === 'number' ? `Hcp ${player.handicap}` : 'Hcp —';
      const conflict = getTeeTimeConflict(player.player_id, match.tee_time);
      return (
        <Tooltip
          key={`${match.id}-${side}-${player.tournament_player_id || player.player_id}`}
          title={conflict ? `⚠️ ${conflict} • ${teeDescription} • ${handicapLabel}` : `${teeDescription} • ${handicapLabel}`}
          arrow
        >
          <Chip
            size="small"
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                {conflict && <WarningIcon sx={{ fontSize: 14, color: 'warning.main' }} />}
                <span>{`${player.name || 'Player'} • ${handicapLabel}`}</span>
              </Box>
            }
            sx={conflict ? { borderColor: 'warning.main', border: '1px solid' } : undefined}
          />
        </Tooltip>
      );
    };

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
        <Box>
          <Typography variant="caption" color="text.secondary">
            {getTeamName(match.home_team_id)}
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {homePlayers.map((player) => renderPlayerChip(player, 'home'))}
          </Box>
        </Box>
        <Box>
          <Typography variant="caption" color="text.secondary">
            {getTeamName(match.away_team_id)}
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {awayPlayers.map((player) => renderPlayerChip(player, 'away'))}
          </Box>
        </Box>
      </Box>
    );
  };

  const loadTournamentData = useCallback(async () => {
    if (!adminService || !selectedTournament) {
      setSessionMatches({});
      setTournamentTeams([]);
      return;
    }

    setTournamentLoading(true);
    try {
      await Promise.all([
        loadTournamentSchedule(selectedTournament),
        loadTournamentPlayers(selectedTournament),
      ]);

      const [teamsResult, matchesResult] = await Promise.all([
        adminService.getTournamentTeams(selectedTournament),
        adminService.getTournamentSessionMatches(selectedTournament),
      ]);

      if (teamsResult.success) {
        setTournamentTeams(teamsResult.data || []);
      } else {
        showNotification('Failed to load tournament teams', 'error');
      }

      if (matchesResult.success) {
        const grouped = (matchesResult.data || []).reduce<Record<string, TournamentSessionMatch[]>>((acc, match) => {
          if (!acc[match.tournament_session_id]) {
            acc[match.tournament_session_id] = [];
          }
          acc[match.tournament_session_id].push(match);
          return acc;
        }, {});
        setSessionMatches(grouped);
      } else {
        showNotification('Failed to load session matches', 'error');
      }
    } catch (error) {
      console.error('Error loading tournament data:', error);
      showNotification('Error loading tournament data', 'error');
    } finally {
      setTournamentLoading(false);
    }
  }, [adminService, selectedTournament, loadTournamentSchedule, loadTournamentPlayers, showNotification]);

  useEffect(() => {
    let isMounted = true;
    
    const fetchData = async () => {
      if (!adminService || !selectedTournament) {
        if (isMounted) {
          setSessionMatches({});
          setTournamentTeams([]);
        }
        return;
      }

      if (isMounted) setTournamentLoading(true);
      try {
        await Promise.all([
          loadTournamentSchedule(selectedTournament),
          loadTournamentPlayers(selectedTournament),
        ]);

        const [teamsResult, matchesResult] = await Promise.all([
          adminService.getTournamentTeams(selectedTournament),
          adminService.getTournamentSessionMatches(selectedTournament),
        ]);

        if (!isMounted) return;

        if (teamsResult.success) {
          setTournamentTeams(teamsResult.data || []);
        } else {
          showNotification('Failed to load tournament teams', 'error');
        }

        if (matchesResult.success) {
          const grouped = (matchesResult.data || []).reduce<Record<string, TournamentSessionMatch[]>>((acc, match) => {
            if (!acc[match.tournament_session_id]) {
              acc[match.tournament_session_id] = [];
            }
            acc[match.tournament_session_id].push(match);
            return acc;
          }, {});
          setSessionMatches(grouped);
        } else {
          showNotification('Failed to load session matches', 'error');
        }
      } catch (error) {
        if (!isMounted) return;
        console.error('Error loading tournament data:', error);
        showNotification('Error loading tournament data', 'error');
      } finally {
        if (isMounted) setTournamentLoading(false);
      }
    };

    fetchData();
    
    return () => {
      isMounted = false;
    };
  }, [adminService, selectedTournament, loadTournamentSchedule, loadTournamentPlayers, showNotification]);

  const loadMatches = async () => {
    if (!selectedSeason) return;
    
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getMatchesBySeason(selectedSeason);
      if (result.success && result.data) {
        setMatches((result.data || []) as SeasonMatchRow[]);
      } else {
        showNotification('Error loading matches', 'error');
      }
    } catch (error) {
      console.error('Error loading matches:', error);
      showNotification('Error loading matches', 'error');
    }
  };

  // ==================== SCHEDULE TAB FUNCTIONS ====================

  const handleOpenGenerateDialog = async () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    if (seasonTeams.length < 2) {
      showNotification('At least 2 teams are required to generate a schedule', 'warning');
      return;
    }

    const mappedCourses = await loadSeasonMappedCourses();
    if (mappedCourses.length === 0) {
      showNotification('No courses are configured in Season Tee Mappings for this season', 'warning');
      return;
    }

    setFirstScheduleCourseId((current) => current || mappedCourses[0]?.id || '');
    setMatchDayOfWeek(getLocalWeekdayFromDateString(currentSeason?.start_date));

    setGenerateDialog(true);
  };

  const handleGenerateSchedule = async () => {
    if (!selectedSeason || !currentSeason) {
      showNotification('Missing required data to generate schedule', 'error');
      return;
    }

    if (selectedScheduleCourseIds.length === 0) {
      showNotification('Select at least one mapped course to generate a schedule', 'warning');
      return;
    }

    setLoading(true);
    
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      const season = { id: currentSeason.id, start_date: currentSeason.start_date };
      
      const result = await matchesService.generateSchedule(season, seasonTeams, {
        courseRotation: scheduleCourseRotation,
        selectedCourseIds: selectedScheduleCourseIds,
        firstCourseId: firstScheduleCourseId || undefined,
        matchDayOfWeek,
      });
      
      if (result.success) {
        showNotification(`Successfully generated ${result.data?.length || 0} matches`, 'success');
        await loadMatches();
      } else {
        throw new Error(result.error || 'Failed to generate schedule');
      }
      
      setGenerateDialog(false);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to generate schedule';
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAllMatches = async () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const confirmed = await showConfirmDialog(
      'Delete All Matches',
      'Are you sure you want to delete all matches for this season? This action cannot be undone.',
      'Delete',
      'Cancel'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      const result = await matchesService.deleteMatchesForSeason(selectedSeason);
      
      if (result.success) {
        showNotification('All matches deleted successfully', 'success');
        await loadMatches();
      } else {
        throw new Error(result.error || 'Failed to delete matches');
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Failed to delete matches';
      showNotification(errorMessage, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ==================== MATCH EDITOR TAB FUNCTIONS ====================

  const handleCreateMatch = () => {
    setCurrentMatch({
      season_id: selectedSeason,
      home_team_id: '',
      away_team_id: '',
      course_id: '',
      match_date: null,
      status: 'scheduled',
      is_playoff: false
    });
    setEditMode(false);
    setMatchDialog(true);
  };

  const handleEditMatch = (match: TeamMatch) => {
    setCurrentMatch({
      id: match.id,
      season_id: match.season_id,
      home_team_id: match.home_team_id,
      away_team_id: match.away_team_id,
      course_id: match.course_id || '',
      match_date: match.date ? new Date(match.date) : null,
      status: match.status as any,
      is_playoff: match.is_playoff || false,
      week_number: match.week_number,
      notes: match.notes || ''
    });
    setEditMode(true);
    setMatchDialog(true);
  };

  const handleSaveMatch = async () => {
    try {
      const matchesService = serviceFactory.getMatchesService();
      
      if (editMode && currentMatch.id) {
        // Update existing match
        const result = await matchesService.updateMatch(currentMatch.id, {
          home_team_id: currentMatch.home_team_id,
          away_team_id: currentMatch.away_team_id,
          course_id: currentMatch.course_id || undefined,
          match_date: formatDateForDB(currentMatch.match_date) || undefined,
          status: currentMatch.status,
          is_playoff: currentMatch.is_playoff,
          notes: currentMatch.notes || undefined
        });

        if (result.success) {
          showNotification('Match updated successfully', 'success');
          // Notify Discord about match update
          try {
            const homeTeam = teams.find(t => t.id === currentMatch.home_team_id);
            const awayTeam = teams.find(t => t.id === currentMatch.away_team_id);
            const course = courses.find(c => c.id === currentMatch.course_id);
            const discord = new DiscordService(supabase as any);
            await discord.notifyMatchTimeChanged({
              homeTeam: homeTeam?.name || 'TBD',
              awayTeam: awayTeam?.name || 'TBD',
              date: currentMatch.match_date ? currentMatch.match_date.toLocaleDateString() : 'TBD',
              courseName: course?.name || 'TBD',
              notes: currentMatch.notes,
            });
          } catch (discordErr) {
            console.warn('[MatchSchedule] Discord notification failed (non-blocking):', discordErr);
          }
        } else {
          throw new Error(result.error || 'Failed to update match');
        }
      } else {
        // Create new match using the createMatch method
        const result = await matchesService.createMatch({
          season_id: currentMatch.season_id,
          home_team_id: currentMatch.home_team_id,
          away_team_id: currentMatch.away_team_id,
          course_id: currentMatch.course_id || undefined,
          match_date: formatDateForDB(currentMatch.match_date) || undefined,
          status: currentMatch.status,
          week_number: currentMatch.week_number,
          is_playoff: currentMatch.is_playoff,
          notes: currentMatch.notes || undefined
        });

        if (result.success) {
          showNotification('Match created successfully', 'success');
        } else {
          throw new Error(result.error || 'Failed to create match');
        }
      }

      setMatchDialog(false);
      await loadMatches();
    } catch (error) {
      console.error('Error saving match:', error);
      showNotification(error instanceof Error ? error.message : 'Error saving match', 'error');
    }
  };

  const handleDeleteMatch = async (matchId: string) => {
    const confirmed = await showConfirmDialog(
      'Delete Match',
      'Are you sure you want to delete this match?'
    );

    if (!confirmed) return;

    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.deleteMatch(matchId);
      
      if (result.success) {
        showNotification('Match deleted successfully', 'success');
        await loadMatches();
      } else {
        throw new Error(result.error || 'Failed to delete match');
      }
    } catch (error) {
      console.error('Error deleting match:', error);
      showNotification('Error deleting match', 'error');
    }
  };

  // ==================== PLAYER ASSIGNMENTS TAB FUNCTIONS ====================

  const handleTrueUpMatch = async (matchId: string) => {
    const confirmed = await showConfirmDialog(
      'True Up Player Matches',
      'This will rebuild player-vs-opponent pairings for this match based on current team rosters and initialize scores. Continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      const result = await matchesService.trueUpPlayerMatches(matchId);
      
      if (result.success) {
        showNotification('Player matches successfully rebuilt', 'success');
      } else {
        throw new Error(result.error || 'Failed to true up player matches');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to true up player matches';
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleTrueUpAllMatches = async () => {
    const confirmed = await showConfirmDialog(
      'True Up All Matches',
      'This will rebuild player-vs-opponent pairings for ALL matches in this season based on current team rosters. Continue?'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      const result = await matchesService.trueUpAllMatchesForSeason(selectedSeason);
      
      if (result.success) {
        const details = result.data;
        showNotification(
          `Successfully rebuilt ${details?.successful || 0} of ${details?.total || 0} matches`, 
          'success'
        );
      } else {
        throw new Error(result.error || 'Failed to true up matches');
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Failed to true up matches';
      showNotification(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ==================== UTILITY FUNCTIONS ====================

  const formatTime = (timeString: string | null) => {
    if (!timeString) return 'TBD';
    return timeString;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'success';
      case 'in_progress': return 'info';
      case 'cancelled': return 'error';
      default: return 'default';
    }
  };

  const getPlayersPerSide = (matchFormat: string) => {
    switch (matchFormat) {
      case 'singles':
        return 1;
      case 'foursomes':
      case 'fourball':
      case 'scramble':
      case 'best_ball':
        return 2;
      default:
        return 2;
    }
  };

  const normalizePlayersArray = useCallback((players: string[], requiredSlots: number) => {
    if (!requiredSlots) return [];
    const normalized = players.slice(0, requiredSlots);
    while (normalized.length < requiredSlots) {
      normalized.push('');
    }
    return normalized;
  }, []);

  const arraysEqual = (a: string[], b: string[]) => {
    if (a.length !== b.length) return false;
    return a.every((value, index) => value === b[index]);
  };

  const tournamentOptions = useMemo(() => {
    return tournaments.filter((tournament) => tournament.season_id === selectedSeason);
  }, [tournaments, selectedSeason]);

  const sessionPlayersByTeam = useMemo(() => {
    return tournamentPlayers.reduce<Record<string, TournamentPlayer[]>>((acc, player) => {
      if (!player.team_id) return acc;
      if (!acc[player.team_id]) acc[player.team_id] = [];
      acc[player.team_id].push(player);
      return acc;
    }, {});
  }, [tournamentPlayers]);

  const tournamentCourseId = useMemo(() => {
    if (!selectedTournament) return null;
    return tournaments.find((tournament) => tournament.id === selectedTournament)?.course_id || null;
  }, [selectedTournament, tournaments]);

  const currentSession = useMemo(() => {
    if (!sessionMatchForm.sessionId) return null;
    for (const day of tournamentSchedule) {
      const session = day.sessions.find((s) => s.id === sessionMatchForm.sessionId);
      if (session) return session;
    }
    return null;
  }, [sessionMatchForm.sessionId, tournamentSchedule]);

  const playersPerSide = useMemo(() => (currentSession ? getPlayersPerSide(currentSession.match_format) : 0), [currentSession]);

  const resolvedCourseId = useMemo(() => {
    return (
      sessionMatchForm.courseId ||
      sessionMatchForm.sessionCourseId ||
      currentSession?.course_id ||
      tournamentCourseId ||
      null
    );
  }, [sessionMatchForm.courseId, sessionMatchForm.sessionCourseId, currentSession, tournamentCourseId]);

  const currentCourseTees = resolvedCourseId ? courseTees[resolvedCourseId] || [] : [];

  const loadCourseTees = useCallback(
    async (courseId: string) => {
      if (!supabase || !courseId || courseTees[courseId]) return;
      setCourseTeesLoading(true);
      try {
        const { data, error } = await supabase.rpc('get_course_tees', { p_course_id: courseId });
        if (error) throw error;
        setCourseTees((prev) => ({ ...prev, [courseId]: (data as CourseTeeInfo[]) || [] }));
      } catch (error) {
        console.error('Error loading course tees:', error);
        showNotification('Failed to load tees for the selected course', 'error');
      } finally {
        setCourseTeesLoading(false);
      }
    },
    [supabase, courseTees, showNotification]
  );

  useEffect(() => {
    if (resolvedCourseId) {
      void loadCourseTees(resolvedCourseId);
    }
  }, [resolvedCourseId, loadCourseTees]);

  useEffect(() => {
    setPlayerTeeSelections((prev) => {
      const activeIds = new Set([...sessionMatchForm.homePlayers, ...sessionMatchForm.awayPlayers].filter(Boolean));
      const next: Record<string, PlayerTeeSelection> = {};
      activeIds.forEach((playerId) => {
        next[playerId] = prev[playerId] || {};
      });
      return next;
    });
  }, [sessionMatchForm.homePlayers, sessionMatchForm.awayPlayers]);

  useEffect(() => {
    if (!currentSession) return;
    const requiredSlots = getPlayersPerSide(currentSession.match_format);
    setSessionMatchForm((prev) => {
      const normalizedHome = normalizePlayersArray(prev.homePlayers, requiredSlots);
      const normalizedAway = normalizePlayersArray(prev.awayPlayers, requiredSlots);
      if (arraysEqual(prev.homePlayers, normalizedHome) && arraysEqual(prev.awayPlayers, normalizedAway)) {
        return prev;
      }
      return { ...prev, homePlayers: normalizedHome, awayPlayers: normalizedAway };
    });
  }, [currentSession, normalizePlayersArray]);

  const computeCourseHandicap = useCallback((player: TournamentPlayer | undefined, tee: CourseTeeInfo | undefined) => {
    if (!player || !tee) return null;
    const indexValue =
      typeof player.index_override === 'number'
        ? player.index_override
        : typeof player.player?.index === 'number'
        ? player.player.index
        : null;
    if (indexValue === null) return null;
    const slope = tee.slope ?? tee.front_nine_slope ?? tee.back_nine_slope ?? 113;
    const rating = tee.rating ?? tee.front_nine_rating ?? tee.back_nine_rating ?? 0;
    const par = tee.par_total ?? 72;
    return Math.round((indexValue * slope) / 113 + (rating - par));
  }, []);

  const handlePlayerTeeChange = useCallback(
    (playerId: string, teeId?: string) => {
      if (!resolvedCourseId) return;
      const tee = currentCourseTees.find((item) => item.id === teeId);
      const player = tournamentPlayers.find((tp) => tp.id === playerId);
      const handicap = computeCourseHandicap(player, tee);
      setPlayerTeeSelections((prev) => ({
        ...prev,
        [playerId]: {
          teeId,
          teeName: tee?.name ?? null,
          teeSlope: tee?.slope ?? null,
          teeRating: tee?.rating ?? null,
          handicap,
        },
      }));
    },
    [resolvedCourseId, currentCourseTees, tournamentPlayers, computeCourseHandicap]
  );

  const renderLineupSection = (side: 'home' | 'away', title: string) => {
    const teamId = side === 'home' ? sessionMatchForm.homeTeamId : sessionMatchForm.awayTeamId;
    const selectedPlayers = side === 'home' ? sessionMatchForm.homePlayers : sessionMatchForm.awayPlayers;
    const teamPlayers = teamId ? sessionPlayersByTeam[teamId] || [] : [];
    const slotCount = playersPerSide || 0;

    const rows = slotCount > 0 ? Array.from({ length: slotCount }) : [];

    return (
      <Box sx={{ mb: side === 'home' ? 3 : 0 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>
          {title}
        </Typography>
        {rows.length ? (
          <Stack spacing={1.5}>
            {rows.map((_, slotIndex) => {
              const selectedPlayerId = selectedPlayers?.[slotIndex] || '';
              const teeSelection = selectedPlayerId ? playerTeeSelections[selectedPlayerId] || {} : undefined;
              const teeLabel = teeSelection?.teeId
                ? `${teeSelection.teeName || 'Tee'} (${teeSelection.teeRating ?? '—'}/${teeSelection.teeSlope ?? '—'})`
                : 'Select Tee';
              const optionIsDisabled = (playerId: string) =>
                !!playerId && selectedPlayers.some((id, idx) => idx !== slotIndex && id === playerId);

              return (
                <Stack
                  key={`${side}-slot-${slotIndex}`}
                  direction={{ xs: 'column', lg: 'row' }}
                  spacing={1.5}
                  alignItems={{ lg: 'center', xs: 'flex-start' }}
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 2,
                    p: 2,
                    backgroundColor: 'background.paper',
                  }}
                >
                  <FormControl fullWidth size="small" sx={{ minWidth: 220 }} disabled={!teamPlayers.length}>
                    <InputLabel>Select Player</InputLabel>
                    <Select
                      value={selectedPlayerId}
                      label="Select Player"
                      onChange={(e) => handlePlayerSlotChange(side, slotIndex, (e.target.value as string) || undefined)}
                    >
                      <MenuItem value="">
                        <em>{teamPlayers.length ? 'Select Player' : 'No players available'}</em>
                      </MenuItem>
                      {teamPlayers.map((player) => (
                        <MenuItem key={player.id} value={player.id} disabled={optionIsDisabled(player.id)}>
                          {player.player?.name || 'Player'}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <FormControl
                    size="small"
                    sx={{ minWidth: 220 }}
                    disabled={!currentCourseTees.length || !selectedPlayerId}
                  >
                    <InputLabel>Tee</InputLabel>
                    <Select
                      value={teeSelection?.teeId || ''}
                      label="Tee"
                      onChange={(e) =>
                        selectedPlayerId &&
                        handlePlayerTeeChange(selectedPlayerId, (e.target.value as string) || undefined)
                      }
                    >
                      <MenuItem value="">
                        <em>
                          {selectedPlayerId
                            ? currentCourseTees.length
                              ? 'Select Tee'
                              : 'No tees available'
                            : 'Choose player first'}
                        </em>
                      </MenuItem>
                      {currentCourseTees.map((tee) => (
                        <MenuItem key={tee.id} value={tee.id}>
                          {tee.name} ({tee.rating ?? '—'}/{tee.slope ?? '—'})
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  <Typography variant="body2" color="text.secondary" sx={{ minWidth: 160 }}>
                    {selectedPlayerId
                      ? currentCourseTees.length
                        ? teeLabel
                        : 'Tee data unavailable'
                      : 'Select a player'}
                    {' '}
                    • Hcp: {selectedPlayerId && typeof teeSelection?.handicap === 'number' ? teeSelection?.handicap : '—'}
                  </Typography>
                </Stack>
              );
            })}
          </Stack>
        ) : (
          <Alert severity="info">Select a session format to configure this lineup.</Alert>
        )}
        <FormHelperText sx={{ mt: 1 }}>
          {playersPerSide
            ? `${playersPerSide} player${playersPerSide > 1 ? 's' : ''} required`
            : 'Select a session to configure players'}
        </FormHelperText>
      </Box>
    );
  };

  const openSessionMatchDialog = (sessionId: string, day: TournamentDaySchedule['sessions'][number], dayInfo: TournamentDaySchedule, existing?: TournamentSessionMatch) => {
    const matchesForSession = sessionMatches[sessionId] || [];
    const defaultCourse = day.course_id || dayInfo.course_id || null;
    const metadata = (existing?.metadata || {}) as TournamentSessionMatchMetadata;
    const initialTeeSelections: Record<string, PlayerTeeSelection> = {};
    const allPlayers: TournamentSessionMatchPlayerMetadata[] = [...(metadata.home_players || []), ...(metadata.away_players || [])];
    allPlayers.forEach((playerMeta) => {
      const key = playerMeta.tournament_player_id || playerMeta.player_id;
      if (!key) return;
      // Only restore tee_id - all other data (name, slope, rating, handicap) is looked up at runtime
      initialTeeSelections[key] = {
        teeId: playerMeta.tee_id,
        teeName: null, // Looked up from tees table by tee_id
        teeSlope: null,
        teeRating: null,
        handicap: null, // Calculated from tournament_players.index_override
      };
    });
    const slots = getPlayersPerSide(day.match_format);
    const homePlayers: TournamentSessionMatchPlayerMetadata[] = metadata.home_players || [];
    const awayPlayers: TournamentSessionMatchPlayerMetadata[] = metadata.away_players || [];
    const initialHomePlayers = normalizePlayersArray(
      homePlayers.map((player) => player.tournament_player_id ?? player.player_id ?? '').filter(Boolean),
      slots
    );
    const initialAwayPlayers = normalizePlayersArray(
      awayPlayers.map((player) => player.tournament_player_id ?? player.player_id ?? '').filter(Boolean),
      slots
    );
    setSessionMatchForm({
      id: existing?.id,
      sessionId,
      dayId: dayInfo.id,
      sequenceNumber: existing?.sequence_number || matchesForSession.length + 1,
      homeTeamId: existing?.home_team_id || '',
      awayTeamId: existing?.away_team_id || '',
      pointsPerMatch: existing?.points_per_match ?? day.points_per_match,
      courseId: existing?.course_id || defaultCourse,
      sessionCourseId: defaultCourse,
      matchFormat: existing?.match_format || day.match_format,
      homePlayers: initialHomePlayers,
      awayPlayers: initialAwayPlayers,
      teeTime: existing?.tee_time ? existing.tee_time.substring(0, 5) : '',
    });
    setPlayerTeeSelections(initialTeeSelections);
    setSessionMatchDialog(true);
  };

  const handleSaveSessionMatch = async () => {
    if (!adminService || !selectedTournament) return;
    const { sessionId, dayId, sequenceNumber, homeTeamId, awayTeamId, matchFormat, pointsPerMatch, courseId, homePlayers, awayPlayers, teeTime } = sessionMatchForm;
    const requiredPlayers = getPlayersPerSide(matchFormat);
    if (!homeTeamId || !awayTeamId) {
      showNotification('Select both teams for the match', 'warning');
      return;
    }
    if (
      homePlayers.length !== requiredPlayers ||
      awayPlayers.length !== requiredPlayers ||
      homePlayers.some((playerId) => !playerId) ||
      awayPlayers.some((playerId) => !playerId)
    ) {
      showNotification(`Assign ${requiredPlayers} player${requiredPlayers > 1 ? 's' : ''} per side`, 'warning');
      return;
    }

    const existingMatches = sessionMatches[sessionId] || [];
    const sequenceConflict = existingMatches.some(
      (match) => match.sequence_number === sequenceNumber && match.id !== sessionMatchForm.id
    );
    if (sequenceConflict) {
      showNotification('That session already has a match with this sequence number. Pick a different sequence.', 'warning');
      return;
    }

    if (currentCourseTees.length && [...homePlayers, ...awayPlayers].some((playerId) => !playerTeeSelections[playerId]?.teeId)) {
      showNotification('Select tees for each player before saving', 'warning');
      return;
    }

    try {
      // Determine handicap format from match format
      const handicapFormat = getHandicapFormatFromMatchFormat(matchFormat);

      // Build player index inputs for home and away sides
      // Returns index for each player, defaulting to 0 if not set
      const buildPlayerInputs = (playerIds: string[]): PlayerIndexInput[] => {
        const results: PlayerIndexInput[] = [];
        const is18HoleFormat = ['best_ball', 'shamble', 'scramble'].includes(handicapFormat);
        for (const playerId of playerIds) {
          const tp = tournamentPlayers.find((p) => p.id === playerId);
          if (!tp) continue;
          let idx =
            typeof tp.index_override === 'number'
              ? tp.index_override
              : typeof tp.player?.index === 'number'
              ? tp.player.index
              : 0; // Default to 0 if no index set
          // SAPS indexes are 9-hole; double to 18-hole for team formats
          if (is18HoleFormat) idx = idx * 2;
          results.push({ playerId: tp.id, name: tp.player?.name, index: idx });
        }
        return results;
      };

      const homeInputs = buildPlayerInputs(homePlayers);
      const awayInputs = buildPlayerInputs(awayPlayers);

      // Calculate team handicaps for the scoring summary
      const homeHandicapResult = calculateSessionHandicaps(homeInputs, { format: handicapFormat });
      const awayHandicapResult = calculateSessionHandicaps(awayInputs, { format: handicapFormat });

      const metadata: TournamentSessionMatchMetadata = {
        home_team_id: homeTeamId,
        away_team_id: awayTeamId,
        home_team_name: getTeamName(homeTeamId),
        away_team_name: getTeamName(awayTeamId),
        scoring: {
          format: handicapFormat,
          calculated_at: new Date().toISOString(),
          home_team_handicap: homeHandicapResult.teamHandicap,
          away_team_handicap: awayHandicapResult.teamHandicap,
        },
        // Only store identification and tee selection - handicap data is calculated at runtime
        // from tournament_players.index_override and tee slope/rating
        home_players: homePlayers.map((playerId) => {
          const player = tournamentPlayers.find((tp) => tp.id === playerId);
          const teeSelection = playerTeeSelections[playerId];
          const teeDetails = teeSelection?.teeId ? currentCourseTees.find((tee) => tee.id === teeSelection.teeId) : undefined;
          return {
            tournament_player_id: player?.id,
            player_id: player?.player_id,
            name: player?.player?.name,
            tee_id: teeDetails?.id,
          };
        }),
        away_players: awayPlayers.map((playerId) => {
          const player = tournamentPlayers.find((tp) => tp.id === playerId);
          const teeSelection = playerTeeSelections[playerId];
          const teeDetails = teeSelection?.teeId ? currentCourseTees.find((tee) => tee.id === teeSelection.teeId) : undefined;
          return {
            tournament_player_id: player?.id,
            player_id: player?.player_id,
            name: player?.player?.name,
            tee_id: teeDetails?.id,
          };
        }),
      };

      // Check if we're updating an existing match or creating a new one
      const isUpdate = !!sessionMatchForm.id;
      
      let result;
      if (isUpdate) {
        // Update existing match
        result = await adminService.updateTournamentSessionMatch({
          id: sessionMatchForm.id!,
          sequence_number: sequenceNumber,
          home_team_id: homeTeamId,
          away_team_id: awayTeamId,
          match_format: matchFormat,
          course_id: courseId || undefined,
          points_per_match: pointsPerMatch,
          tee_time: teeTime || null,
          metadata: metadata as Record<string, unknown>,
        });
      } else {
        // Create new match
        result = await adminService.insertTournamentSessionMatch({
          tournament_id: selectedTournament,
          tournament_day_id: dayId,
          tournament_session_id: sessionId,
          sequence_number: sequenceNumber,
          home_team_id: homeTeamId,
          away_team_id: awayTeamId,
          match_format: matchFormat,
          course_id: courseId || undefined,
          points_per_match: pointsPerMatch,
          tee_time: teeTime || null,
          metadata: metadata as Record<string, unknown>,
        });
      }

      if (!result.success || !result.data) {
        throw result.error || new Error(`Failed to ${isUpdate ? 'update' : 'create'} session match`);
      }

      showNotification(`Session match ${isUpdate ? 'updated' : 'created'}`, 'success');
      setSessionMatchDialog(false);
      await loadTournamentData();
    } catch (error) {
      console.error('Error creating session match:', error);
      const message = error instanceof Error ? error.message : 'Failed to create session match';
      showNotification(message, 'error');
    }
  };

  const handleDeleteSessionMatch = async (matchId: string) => {
    if (!adminService) return;
    const confirmed = await showConfirmDialog('Delete Session Match', 'This match will be removed from the session. Continue?', 'Delete', 'Cancel');
    if (!confirmed) return;

    try {
      const result = await adminService.deleteTournamentSessionMatch(matchId);
      if (!result.success) {
        throw result.error || new Error('Failed to delete session match');
      }
      showNotification('Session match deleted', 'success');
      await loadTournamentData();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to delete session match';
      showNotification(message, 'error');
    }
  };

  const teamAvailabilityWarning = useMemo(() => {
    if (!currentSession) return null;
    const requiredPlayers = getPlayersPerSide(currentSession.match_format);
    if (!requiredPlayers) return null;
    const warnings: string[] = [];
    const homeCount = sessionMatchForm.homeTeamId ? (sessionPlayersByTeam[sessionMatchForm.homeTeamId]?.length || 0) : 0;
    const awayCount = sessionMatchForm.awayTeamId ? (sessionPlayersByTeam[sessionMatchForm.awayTeamId]?.length || 0) : 0;
    if (sessionMatchForm.homeTeamId && homeCount < requiredPlayers) {
      warnings.push(`${getTeamName(sessionMatchForm.homeTeamId)} only has ${homeCount} player(s)`);
    }
    if (sessionMatchForm.awayTeamId && awayCount < requiredPlayers) {
      warnings.push(`${getTeamName(sessionMatchForm.awayTeamId)} only has ${awayCount} player(s)`);
    }
    return warnings.length ? warnings.join('. ') : null;
  }, [currentSession, sessionMatchForm.homeTeamId, sessionMatchForm.awayTeamId, sessionPlayersByTeam, getTeamName]);

  // Filter matches based on search and filters
  const filteredMatches = matches.filter(match => {
    const matchesSearch = searchTerm === '' || 
      match.home_team_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      match.away_team_name?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'all' || match.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const weeklyScheduleRows = useMemo<WeeklyScheduleRow[]>(() => {
    const seasonTeamNames = new Map(seasonTeams.map((team) => [team.id, team.name]));

    const groupedByWeek = new Map<number, {
      date: string | null;
      courseIds: Set<string>;
      courses: Set<string>;
      statuses: Set<string>;
      matchupLabels: Set<string>;
      matchCount: number;
      skipReason: string | null;
    }>();

    for (const match of matches) {
      const week = typeof match.week_number === 'number' ? match.week_number : 0;
      if (!groupedByWeek.has(week)) {
        groupedByWeek.set(week, {
          date: match.date ?? null,
          courseIds: new Set<string>(),
          courses: new Set<string>(),
          statuses: new Set<string>(),
          matchupLabels: new Set<string>(),
          matchCount: 0,
          skipReason: (match as any).skip_reason || null,
        });
      }

      const group = groupedByWeek.get(week)!;
      if (!group.date && match.date) {
        group.date = match.date;
      }

      if (match.course_id) {
        group.courseIds.add(match.course_id);
        group.courses.add(match.course_name || 'TBD');
      } else if (match.home_team_id || match.away_team_id) {
        group.courses.add(match.course_name || 'TBD');
      }
      group.statuses.add(match.status || 'scheduled');
      group.matchCount += 1;

      // Skip matchup label for cancelled skip-marker rows (no teams assigned)
      if (match.home_team_id || match.away_team_id) {
        const homeName = (match.home_team_id ? seasonTeamNames.get(match.home_team_id) : null) || match.home_team_name || 'TBD';
        const awayName = (match.away_team_id ? seasonTeamNames.get(match.away_team_id) : null) || match.away_team_name || 'TBD';
        group.matchupLabels.add(`${homeName} vs ${awayName}`);
      }
    }

    // Determine the full range of weeks to display.
    // Show all weeks from 1 to max(week_number) so gaps remain visible.
    const weekNumbers = Array.from(groupedByWeek.keys()).filter((w) => w > 0);
    const maxWeek = weekNumbers.length > 0 ? Math.max(...weekNumbers) : 0;
    const allWeeks: number[] = [];
    if (groupedByWeek.has(0)) {
      allWeeks.push(0);
    }
    for (let w = 1; w <= maxWeek; w++) {
      allWeeks.push(w);
    }

    return allWeeks.map((week) => {
      const group = groupedByWeek.get(week);
      if (!group) {
        // Empty placeholder week (no matches exist for this week number)
        return {
          week,
          date: null,
          courseId: null,
          availableCourseIds: [],
          courseLabel: '—',
          statusLabel: 'no matches',
          matchupLabels: [],
          matchCount: 0,
          skipReason: null,
        };
      }
      const courseLabel = group.courses.size === 1 ? Array.from(group.courses)[0] : `${group.courses.size} courses`;
      const statusLabel = group.statuses.size === 1 ? Array.from(group.statuses)[0] : 'mixed';

      return {
        week,
        date: group.date,
        courseId: group.courseIds.size > 0 ? Array.from(group.courseIds)[0] : null,
        availableCourseIds: Array.from(group.courseIds),
        courseLabel,
        statusLabel,
        matchupLabels: Array.from(group.matchupLabels),
        matchCount: group.matchCount,
        skipReason: group.skipReason,
      };
    });
  }, [matches, seasonTeams]);

  useEffect(() => {
    setWeekCourseSelections((current) => {
      const next: Record<number, string> = {};

      for (const row of weeklyScheduleRows) {
        const currentSelection = current[row.week];
        if (currentSelection) {
          next[row.week] = currentSelection;
          continue;
        }

        if (row.courseId) {
          next[row.week] = row.courseId;
        }
      }

      return next;
    });
  }, [weeklyScheduleRows]);

  const getCourseOptionsForWeek = useCallback((row: WeeklyScheduleRow) => {
    if (mappedSeasonCourses.length > 0) {
      return mappedSeasonCourses;
    }

    return row.availableCourseIds
      .map((courseId) => {
        const course = courses.find((item) => item.id === courseId);
        return course ? { id: course.id, name: course.name } : null;
      })
      .filter((course): course is { id: string; name: string } => Boolean(course));
  }, [mappedSeasonCourses, courses]);

  const handleDeleteWeek = async (weekNumber: number) => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const confirmed = await showConfirmDialog(
      `Remove Week ${weekNumber}`,
      `Delete all matches for week ${weekNumber} and renumber subsequent weeks? This cannot be undone.`,
      'Remove & Renumber',
      'Cancel'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      // Use deleteAndRenumberWeek to maintain continuous week numbering
      const result = await matchesService.deleteAndRenumberWeek(selectedSeason, weekNumber);

      if (!result.success) {
        throw new Error(result.error || 'Failed to remove week');
      }

      const splitMsg = result.newSplitWeek !== result.oldSplitWeek 
        ? ` (Split week adjusted: ${result.oldSplitWeek || 'none'} → ${result.newSplitWeek || 'none'})`
        : '';
      showNotification(`Removed week ${weekNumber}, renumbered ${result.renumberedMatches} matches${splitMsg}`, 'success');
      await loadMatches();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to remove week';
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateWeekCourse = async (weekNumber: number) => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const selectedCourseId = weekCourseSelections[weekNumber];
    if (!selectedCourseId) {
      showNotification('Choose a course for this week first', 'warning');
      return;
    }

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      const result = await matchesService.updateCourseForWeek(selectedSeason, weekNumber, selectedCourseId);

      if (!result.success) {
        throw new Error(result.error || 'Failed to update week course');
      }

      showNotification(`Updated course for week ${weekNumber}`, 'success');
      await loadMatches();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to update week course';
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // Change only the date for every match in a week (no other fields touched).
  const handleUpdateWeekDate = async (weekNumber: number) => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }
    const newDate = weekDateSelections[weekNumber];
    if (!newDate) {
      showNotification('Pick a date for this week first', 'warning');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await (supabase as any).rpc('admin_update_week_date', {
        p_season_id: selectedSeason,
        p_week_number: weekNumber,
        p_new_date: newDate,
      });
      if (error) throw error;
      if (data && data.success === false) throw new Error(data.error || 'Failed to update week date');

      showNotification(`Set week ${weekNumber} to ${newDate} (${data?.updated_matches ?? 0} matches)`, 'success');
      await loadMatches();
    } catch (error) {
      showNotification(error instanceof Error ? error.message : 'Failed to update week date', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSetSkipReason = async (weekNumber: number, skipReason: string | null) => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      const result = await matchesService.setWeekSkipReason(selectedSeason, weekNumber, skipReason);

      if (!result.success) {
        throw new Error(result.error || 'Failed to set skip reason');
      }

      const message = skipReason 
        ? `Marked week ${weekNumber} as "${skipReason}"`
        : `Cleared skip reason for week ${weekNumber}`;
      showNotification(message, 'success');
      await loadMatches();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to set skip reason';
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleInsertWeek = async (weekNumber: number) => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const confirmed = await showConfirmDialog(
      `Insert Week Before Week ${weekNumber}`,
      `Insert a new week before week ${weekNumber}? This will renumber subsequent weeks (${weekNumber}→${weekNumber + 1}, ${weekNumber + 1}→${weekNumber + 2}, etc.) and adjust split week if needed.`,
      'Insert Week',
      'Cancel'
    );

    if (!confirmed) return;

    setLoading(true);
    try {
      const matchesService = serviceFactory.getMatchesService() as any;
      
      // Calculate a date for the new week (interpolate between prev and next week)
      const prevWeekMatch = matches.find(m => m.week_number === weekNumber - 1);
      const nextWeekMatch = matches.find(m => m.week_number === weekNumber); // will be renumbered to weekNumber+1
      
      let weekDate: string | undefined;
      if (prevWeekMatch?.date && nextWeekMatch?.date) {
        const prevDate = new Date(prevWeekMatch.date);
        const nextDate = new Date(nextWeekMatch.date);
        const midDate = new Date((prevDate.getTime() + nextDate.getTime()) / 2);
        weekDate = midDate.toISOString().split('T')[0];
      } else if (prevWeekMatch?.date) {
        const prevDate = new Date(prevWeekMatch.date);
        prevDate.setDate(prevDate.getDate() + 7);
        weekDate = prevDate.toISOString().split('T')[0];
      }

      const result = await matchesService.insertAndRenumberWeek(selectedSeason, weekNumber, weekDate);

      if (!result.success) {
        throw new Error(result.error || 'Failed to insert week');
      }

      const splitMsg = result.newSplitWeek !== result.oldSplitWeek 
        ? ` (Split week: ${result.oldSplitWeek || 'none'} → ${result.newSplitWeek || 'none'})`
        : '';
      showNotification(`Inserted week ${weekNumber}, renumbered ${result.renumberedMatches} matches${splitMsg}. Created ${result.createdMatches} placeholder match(es).`, 'success');
      await loadMatches();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to insert week';
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleAppendWeek = async () => {
    if (!selectedSeason) {
      showNotification('Please select a season first', 'warning');
      return;
    }

    const maxWeek = weeklyScheduleRows.length > 0
      ? Math.max(...weeklyScheduleRows.map((r) => r.week))
      : 0;
    const newWeek = maxWeek + 1;

    // Interpolate date: last week's date + 7 days
    const lastRow = weeklyScheduleRows.find((r) => r.week === maxWeek);
    let weekDate: string | undefined;
    if (lastRow?.date) {
      const d = new Date(lastRow.date);
      d.setDate(d.getDate() + 7);
      weekDate = d.toISOString().split('T')[0];
    }

    setLoading(true);
    try {
      const { data, error } = await (supabase.rpc as any)('admin_append_week', {
        p_season_id:   selectedSeason,
        p_week_number: newWeek,
        p_week_date:   weekDate ?? null,
      });

      if (error) throw error;
      const result = data as any;
      if (result && !result.success) throw new Error(result.error || 'Failed to append week');

      showNotification(`Added week ${newWeek} to the schedule.`, 'success');
      await loadMatches();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to append week';
      showNotification(message, 'error');
    } finally {
      setLoading(false);
    }
  };

  // ==================== RENDER ====================

  return (
    <LocalizationProvider dateAdapter={AdapterDateFns}>
      <>
        <AdminHero
          title="Match & Schedule Management"
          subtitle="Comprehensive match scheduling with season management, team assignments, and tournament session coordination"
          actions={
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<RefreshIcon />}
              onClick={loadSeasonData}
              disabled={loading || !selectedSeason}
              sx={{ ...buttonStyles.base, ...buttonStyles.outlined }}
            >
              Refresh
            </Button>
          }
        />

        {/* Season selector */}
        <FormControl fullWidth margin="normal" sx={{ mb: 3 }}>
          <InputLabel id="season-select-label">Select Season</InputLabel>
          <Select
            labelId="season-select-label"
            value={selectedSeason}
            label="Select Season"
            onChange={(e) => setSelectedSeason(e.target.value)}
          >
            <MenuItem value="">
              <em>Select a season</em>
            </MenuItem>
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active ? '(Active)' : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {/* Tabs */}
        <Tabs 
          value={tabValue} 
          onChange={(_, newValue) => setTabValue(newValue)} 
          sx={{ mb: 3 }}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
        >
          <Tab label="Season Schedule" icon={<ScheduleIcon />} iconPosition="start" />
          <Tab label="Match Editor" icon={<EditIcon />} iconPosition="start" />
          <Tab label="Player Assignments" icon={<PeopleIcon />} iconPosition="start" />
          <Tab label="Tournaments" icon={<EmojiEventsIcon />} iconPosition="start" />
        </Tabs>

        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
            <CircularProgress />
          </Box>
        )}

        {/* TAB 1: SEASON SCHEDULE */}
        {tabValue === 0 && !loading && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Season Overview</Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <FormControl size="small" sx={{ minWidth: 210 }}>
                    <InputLabel>View</InputLabel>
                    <Select
                      value={scheduleViewMode}
                      label="View"
                      onChange={(e) => setScheduleViewMode(e.target.value as ScheduleViewMode)}
                    >
                      <MenuItem value="weekly">Weekly Team Summary</MenuItem>
                      <MenuItem value="detailed">Detailed Match Rows</MenuItem>
                    </Select>
                  </FormControl>
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<AddIcon />}
                    onClick={handleOpenGenerateDialog}
                    disabled={!selectedSeason || seasonTeams.length < 2}
                    sx={{ mr: 1 }}
                  >
                    Generate Schedule
                  </Button>
                  <Button
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteIcon />}
                    onClick={handleDeleteAllMatches}
                    disabled={!selectedSeason || matches.length === 0}
                  >
                    Clear Schedule
                  </Button>
                </Box>
              </Box>

              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>
                        Teams
                      </Typography>
                      <Typography variant="h4">
                        {seasonTeams.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>
                        Total Matches
                      </Typography>
                      <Typography variant="h4">
                        {matches.length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={4}>
                  <Card>
                    <CardContent>
                      <Typography color="text.secondary" gutterBottom>
                        Completed
                      </Typography>
                      <Typography variant="h4">
                        {matches.filter(m => m.status === 'completed').length}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>

              {seasonTeams.length < 2 && (
                <Alert severity="warning" sx={{ mt: 2 }}>
                  At least 2 teams are needed to generate a schedule. Please add more teams to this season.
                </Alert>
              )}
            </Paper>

            {/* Matches table */}
            {selectedSeason && (
              <TableContainer component={Paper}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Week</TableCell>
                      <TableCell>Date</TableCell>
                      {scheduleViewMode === 'weekly' ? (
                        <>
                          <TableCell>Team Matchups</TableCell>
                          <TableCell>Matches</TableCell>
                        </>
                      ) : (
                        <>
                          <TableCell>Time</TableCell>
                          <TableCell>Home Team</TableCell>
                          <TableCell>Away Team</TableCell>
                        </>
                      )}
                      <TableCell>Course</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell>Skip Reason</TableCell>
                      {scheduleViewMode === 'weekly' && <TableCell>Actions</TableCell>}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {scheduleViewMode === 'weekly' ? (
                      weeklyScheduleRows.length > 0 ? (
                        weeklyScheduleRows.map((row) => (
                          <TableRow key={`week-${row.week}`}>
                            <TableCell>{row.week || '-'}</TableCell>
                            <TableCell>{formatDateLocal(row.date)}</TableCell>
                            <TableCell>
                              {row.skipReason ? (
                                <span style={{ color: '#999', fontStyle: 'italic' }}>
                                  No matches ({row.skipReason})
                                </span>
                              ) : (
                                <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                                  {row.matchupLabels.slice(0, 4).map((label) => (
                                    <Chip key={`${row.week}-${label}`} label={label} size="small" variant="outlined" />
                                  ))}
                                  {row.matchupLabels.length > 4 && (
                                    <Chip
                                      label={`+${row.matchupLabels.length - 4} more`}
                                      size="small"
                                      variant="outlined"
                                    />
                                  )}
                                </Stack>
                              )}
                            </TableCell>
                            <TableCell>{row.matchCount}</TableCell>
                            <TableCell>{row.courseLabel}</TableCell>
                            <TableCell>
                              <Chip
                                label={row.statusLabel}
                                color={getStatusColor(row.statusLabel) as any}
                                size="small"
                              />
                            </TableCell>
                            <TableCell>
                              {row.skipReason ? (
                                <Chip
                                  label={row.skipReason}
                                  color="warning"
                                  size="small"
                                  onDelete={() => handleSetSkipReason(row.week, null)}
                                />
                              ) : (
                                <span style={{ color: '#999' }}>—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
                                <FormControl size="small" sx={{ minWidth: 100 }}>
                                  <InputLabel>Skip</InputLabel>
                                  <Select
                                    value=""
                                    label="Skip"
                                    onChange={(event) => {
                                      const value = event.target.value;
                                      if (value) handleSetSkipReason(row.week, value);
                                    }}
                                  >
                                    <MenuItem value="">Mark...</MenuItem>
                                    <MenuItem value="Playoff">Playoff Week</MenuItem>
                                    <MenuItem value="End of Year Scramble">End of Year Scramble</MenuItem>
                                    <MenuItem value="Holiday">Holiday</MenuItem>
                                    <MenuItem value="Weather">Weather</MenuItem>
                                    <MenuItem value="Course Closed">Course Closed</MenuItem>
                                    <MenuItem value="Other">Other</MenuItem>
                                  </Select>
                                </FormControl>
                                <FormControl size="small" sx={{ minWidth: 170 }}>
                                  <InputLabel>Week Course</InputLabel>
                                  <Select
                                    value={weekCourseSelections[row.week] || ''}
                                    label="Week Course"
                                    onChange={(event) => {
                                      const value = event.target.value;
                                      setWeekCourseSelections((current) => ({
                                        ...current,
                                        [row.week]: value,
                                      }));
                                    }}
                                  >
                                    {getCourseOptionsForWeek(row).map((course) => (
                                      <MenuItem key={`${row.week}-${course.id}`} value={course.id}>
                                        {course.name}
                                      </MenuItem>
                                    ))}
                                  </Select>
                                </FormControl>
                                <Button size="small" variant="outlined" onClick={() => handleUpdateWeekCourse(row.week)}>
                                  Set Course
                                </Button>
                                <TextField
                                  size="small"
                                  type="date"
                                  label="Week Date"
                                  InputLabelProps={{ shrink: true }}
                                  value={weekDateSelections[row.week] ?? (row.date ? row.date.slice(0, 10) : '')}
                                  onChange={(event) =>
                                    setWeekDateSelections((current) => ({ ...current, [row.week]: event.target.value }))
                                  }
                                  sx={{ minWidth: 150 }}
                                />
                                <Button size="small" variant="outlined" onClick={() => handleUpdateWeekDate(row.week)}>
                                  Set Date
                                </Button>
                                <Button
                                  size="small"
                                  color="info"
                                  variant="outlined"
                                  onClick={() => handleInsertWeek(row.week - 1)}
                                  title={`Insert week ${row.week - 1} before this week and renumber subsequent weeks`}
                                >
                                  Insert Week {row.week - 1}
                                </Button>
                                <Button
                                  size="small"
                                  color="error"
                                  variant="outlined"
                                  onClick={() => handleDeleteWeek(row.week)}
                                >
                                  Remove Week
                                </Button>
                              </Stack>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={8} align="center">
                            No matches found for this season
                          </TableCell>
                        </TableRow>
                      )
                    ) : (
                      matches.length > 0 ? (
                        matches.map((match) => (
                          <TableRow key={match.id}>
                            <TableCell>{match.week_number || '-'}</TableCell>
                            <TableCell>{formatDateLocal(match.date)}</TableCell>
                            <TableCell>{formatTime(match.tee_time ?? null)}</TableCell>
                            <TableCell>{match.home_team_name}</TableCell>
                            <TableCell>{match.away_team_name}</TableCell>
                            <TableCell>{match.course_name || 'TBD'}</TableCell>
                            <TableCell>
                              <Chip
                                label={match.status}
                                color={getStatusColor(match.status) as any}
                                size="small"
                              />
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={7} align="center">
                            No matches found for this season
                          </TableCell>
                        </TableRow>
                      )
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            {scheduleViewMode === 'weekly' && selectedSeason && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1 }}>
                <Button
                  size="small"
                  variant="outlined"
                  color="primary"
                  onClick={handleAppendWeek}
                  disabled={loading}
                >
                  + Add Week at End
                </Button>
              </Box>
            )}
          </Box>
        )}

        {/* TAB 2: MATCH EDITOR */}
        {tabValue === 1 && !loading && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Match Details</Typography>
                <Button
                  variant="contained"
                  startIcon={<AddIcon />}
                  onClick={handleCreateMatch}
                  disabled={!selectedSeason}
                >
                  Create Match
                </Button>
              </Box>

              <Grid container spacing={2} sx={{ mb: 2 }}>
                <Grid item xs={12} md={6}>
                  <TextField
                    fullWidth
                    label="Search matches"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by team name..."
                  />
                </Grid>
                <Grid item xs={12} md={6}>
                  <FormControl fullWidth>
                    <InputLabel>Status Filter</InputLabel>
                    <Select
                      value={statusFilter}
                      label="Status Filter"
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <MenuItem value="all">All Statuses</MenuItem>
                      <MenuItem value="scheduled">Scheduled</MenuItem>
                      <MenuItem value="in_progress">In Progress</MenuItem>
                      <MenuItem value="completed">Completed</MenuItem>
                      <MenuItem value="cancelled">Cancelled</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
            </Paper>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Week</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Teams</TableCell>
                    <TableCell>Course</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {filteredMatches.length > 0 ? (
                    filteredMatches.map((match) => (
                      <TableRow key={match.id}>
                        <TableCell>{match.week_number || '-'}</TableCell>
                        <TableCell>
                          <Typography variant="body2">{formatDateLocal(match.date)}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatTime(match.tee_time ?? null)}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {match.home_team_name} vs {match.away_team_name}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2">{match.course_name || 'TBD'}</Typography>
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
                          <IconButton
                            size="small"
                            onClick={() => handleEditMatch(match)}
                            color="primary"
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => handleDeleteMatch(match.id)}
                            color="error"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} align="center">
                        No matches found
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* TAB 3: PLAYER ASSIGNMENTS */}
        {tabValue === 2 && !loading && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">Player Match Assignments</Typography>
                <Button
                  variant="contained"
                  startIcon={<TrueUpIcon />}
                  onClick={handleTrueUpAllMatches}
                  disabled={!selectedSeason || matches.length === 0}
                >
                  True Up All Matches
                </Button>
              </Box>

              <Alert severity="info" sx={{ mb: 2 }}>
                <Typography variant="subtitle2" gutterBottom>
                  About True-Up
                </Typography>
                <Typography variant="body2">
                  The "True Up" function rebuilds player-vs-opponent pairings for matches based on current team rosters.
                  This is useful when:
                </Typography>
                <ul style={{ marginTop: 8, marginBottom: 0 }}>
                  <li>Team rosters have changed</li>
                  <li>Player rankings have been updated</li>
                  <li>You need to reset player assignments</li>
                </ul>
              </Alert>
            </Paper>

            <TableContainer component={Paper}>
              <Table>
                <TableHead>
                  <TableRow>
                    <TableCell>Week</TableCell>
                    <TableCell>Date</TableCell>
                    <TableCell>Match</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {matches.length > 0 ? (
                    matches.map((match) => (
                      <TableRow key={match.id}>
                        <TableCell>{match.week_number || '-'}</TableCell>
                        <TableCell>{formatDateLocal(match.date)}</TableCell>
                        <TableCell>
                          {match.home_team_name} vs {match.away_team_name}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            label={match.status} 
                            color={getStatusColor(match.status) as any}
                            size="small"
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<TrueUpIcon />}
                            onClick={() => handleTrueUpMatch(match.id)}
                          >
                            True Up
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} align="center">
                        No matches found for this season
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {tabValue === 3 && (
          <Box>
            <Paper sx={{ p: 3, mb: 3 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <FormControl fullWidth>
                    <InputLabel id="tournament-select-label">Select Tournament</InputLabel>
                    <Select
                      labelId="tournament-select-label"
                      value={selectedTournament}
                      label="Select Tournament"
                      onChange={(e) => setSelectedTournament(e.target.value)}
                      disabled={!selectedSeason || tournamentOptions.length === 0}
                    >
                      <MenuItem value="">
                        <em>Select a tournament</em>
                      </MenuItem>
                      {tournamentOptions.map((tournament) => (
                        <MenuItem key={tournament.id} value={tournament.id}>
                          {tournament.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
              {!selectedTournament && (
                <Alert severity="info" sx={{ mt: 2 }}>
                  Choose a tournament within the selected season to view its sessions and create matches.
                </Alert>
              )}
            </Paper>

            {selectedTournament && (
              <>
                {tournamentLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', my: 4 }}>
                    <CircularProgress />
                  </Box>
                ) : tournamentSchedule.length ? (
                  tournamentSchedule.map((day) => (
                    <Paper key={day.id} sx={{ mb: 3, p: 2 }}>
                      <Typography variant="h6">
                        Day {day.day_number} - {formatDateLocal(day.date)}
                      </Typography>
                      <Divider sx={{ my: 2 }} />
                      {day.sessions.length ? (
                        day.sessions.map((session) => {
                          const matchesForSession = sessionMatches[session.id] || [];
                          const playersPerSide = getPlayersPerSide(session.match_format);
                          return (
                            <Box key={session.id} sx={{ mb: 3 }}>
                              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Box>
                                  <Typography variant="subtitle1">Session {session.session_number}: {session.name}</Typography>
                                  <Typography variant="body2" color="text.secondary">
                                    Format: {session.match_format} • Points: {session.points_per_match} • Players/side: {playersPerSide}
                                  </Typography>
                                </Box>
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                  <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<AddIcon />}
                                    onClick={() => openSessionMatchDialog(session.id, session, day)}
                                    disabled={!tournamentTeams.length}
                                  >
                                    Add Match
                                  </Button>
                                </Box>
                              </Box>
                              {matchesForSession.length ? (
                                <Table size="small">
                                  <TableHead>
                                    <TableRow>
                                      <TableCell>#</TableCell>
                                      <TableCell>Tee Time</TableCell>
                                      <TableCell>Home Team</TableCell>
                                      <TableCell>Away Team</TableCell>
                                      <TableCell>Course</TableCell>
                                      <TableCell>Assignments</TableCell>
                                      <TableCell align="right">Actions</TableCell>
                                    </TableRow>
                                  </TableHead>
                                  <TableBody>
                                    {matchesForSession.map((match) => (
                                      <TableRow key={match.id}>
                                        <TableCell>{match.sequence_number}</TableCell>
                                        <TableCell>{match.tee_time ? match.tee_time.substring(0, 5) : '-'}</TableCell>
                                        <TableCell>{tournamentTeams.find((team) => team.id === match.home_team_id)?.name || 'Home'}</TableCell>
                                        <TableCell>{tournamentTeams.find((team) => team.id === match.away_team_id)?.name || 'Away'}</TableCell>
                                        <TableCell>{match.course_id ? courses.find((course) => course.id === match.course_id)?.name : 'Session Course'}</TableCell>
                                        <TableCell>{renderMetadataCell(match)}</TableCell>
                                        <TableCell align="right">
                                          <Tooltip title="Scorecard">
                                            <IconButton
                                              size="small"
                                              color="primary"
                                              onClick={() => navigate(`/admin/tournaments/${selectedTournament}/session-match/${match.id}/scorecard`)}
                                            >
                                              <ScorecardIcon fontSize="small" />
                                            </IconButton>
                                          </Tooltip>
                                          <IconButton size="small" onClick={() => openSessionMatchDialog(session.id, session, day, match)}>
                                            <EditIcon fontSize="small" />
                                          </IconButton>
                                          <IconButton size="small" color="error" onClick={() => handleDeleteSessionMatch(match.id)}>
                                            <DeleteIcon fontSize="small" />
                                          </IconButton>
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              ) : (
                                <Typography variant="body2" color="text.secondary" sx={{ ml: 1 }}>
                                  No matches configured yet.
                                </Typography>
                              )}
                            </Box>
                          );
                        })
                      ) : (
                        <Typography variant="body2" color="text.secondary">
                          No sessions configured for this day.
                        </Typography>
                      )}
                    </Paper>
                  ))
                ) : (
                  <Alert severity="info">No schedule has been configured for this tournament yet.</Alert>
                )}
              </>
            )}
          </Box>
        )}

        {/* Generate Schedule Dialog */}
        <Dialog
          open={generateDialog}
          onClose={() => setGenerateDialog(false)}
          maxWidth="sm"
          fullWidth
        >
          <DialogTitle>Generate Schedule</DialogTitle>
          <DialogContent>
            <DialogContentText>
              This will create a round-robin schedule for {seasonTeams.length} teams in {currentSeason?.name || 'this season'}.
              Any existing matches for this season will be deleted.
            </DialogContentText>
            <Alert severity="info" sx={{ mt: 2 }}>
              The generated schedule will:
              <ul>
                <li>Create matches for all teams in a round-robin format</li>
                <li>Assign week numbers starting from the season start date</li>
                <li>Use only courses configured in Season Tee Mappings</li>
                <li>Create team vs team matches only (player matches are not auto-created)</li>
              </ul>
            </Alert>

            <FormControl fullWidth sx={{ mt: 2 }}>
              <InputLabel>Course Rotation</InputLabel>
              <Select
                value={scheduleCourseRotation}
                label="Course Rotation"
                onChange={(event) => setScheduleCourseRotation(event.target.value as ScheduleCourseRotation)}
              >
                <MenuItem value="weekly">Weekly (same course for all matches in a week)</MenuItem>
                <MenuItem value="per_match">Per Match (alternate course every matchup)</MenuItem>
              </Select>
              <FormHelperText>Controls how selected mapped courses are rotated through the generated schedule.</FormHelperText>
            </FormControl>

            <FormControl fullWidth sx={{ mt: 2 }} disabled={mappedCoursesLoading}>
              <InputLabel>Mapped Courses</InputLabel>
              <Select
                multiple
                value={selectedScheduleCourseIds}
                label="Mapped Courses"
                onChange={(event) => {
                  const value = event.target.value;
                  setSelectedScheduleCourseIds(typeof value === 'string' ? value.split(',') : value);
                }}
                renderValue={(selected) => {
                  const selectedIds = selected as string[];
                  return mappedSeasonCourses
                    .filter((course) => selectedIds.includes(course.id))
                    .map((course) => course.name)
                    .join(', ');
                }}
              >
                {mappedSeasonCourses.map((course) => (
                  <MenuItem key={course.id} value={course.id}>
                    <Checkbox checked={selectedScheduleCourseIds.includes(course.id)} />
                    <ListItemText primary={course.name} />
                  </MenuItem>
                ))}
              </Select>
              <FormHelperText>
                Pick one or more courses from this season's tee mappings.
              </FormHelperText>
            </FormControl>

            <FormControl
              fullWidth
              sx={{ mt: 2 }}
              disabled={mappedCoursesLoading || selectedScheduleCourseIds.length <= 1}
            >
              <InputLabel>Starting Course</InputLabel>
              <Select
                value={firstScheduleCourseId}
                label="Starting Course"
                onChange={(event) => setFirstScheduleCourseId(event.target.value)}
              >
                {mappedSeasonCourses
                  .filter((course) => selectedScheduleCourseIds.includes(course.id))
                  .map((course) => (
                    <MenuItem key={course.id} value={course.id}>
                      {course.name}
                    </MenuItem>
                  ))}
              </Select>
              <FormHelperText>
                Choose which selected course to use first when schedule rotation begins.
              </FormHelperText>
            </FormControl>

            <FormControl fullWidth sx={{ mt: 2 }}>
              <InputLabel>Match Day</InputLabel>
              <Select
                value={matchDayOfWeek}
                label="Match Day"
                onChange={(event) => setMatchDayOfWeek(Number(event.target.value))}
              >
                {WEEKDAY_OPTIONS.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </Select>
              <FormHelperText>
                Generated rounds will be set to this weekday each week.
              </FormHelperText>
            </FormControl>

            {mappedSeasonCourses.length === 0 && !mappedCoursesLoading && (
              <Alert severity="warning" sx={{ mt: 2 }}>
                No mapped courses found for this season. Configure Season Tee Mappings first.
              </Alert>
            )}
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setGenerateDialog(false)}>Cancel</Button>
            <Button
              onClick={handleGenerateSchedule}
              variant="contained"
              color="primary"
              disabled={mappedCoursesLoading || selectedScheduleCourseIds.length === 0}
            >
              Generate
            </Button>
          </DialogActions>
        </Dialog>

        {/* Match Editor Dialog */}
        <Dialog
          open={matchDialog}
          onClose={() => setMatchDialog(false)}
          maxWidth="md"
          fullWidth
        >
          <DialogTitle>
            {editMode ? 'Edit Match' : 'Create Match'}
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={2} sx={{ mt: 1 }}>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Home Team</InputLabel>
                  <Select
                    value={currentMatch.home_team_id}
                    label="Home Team"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, home_team_id: e.target.value })}
                  >
                    {seasonTeams.map((team) => (
                      <MenuItem key={team.id} value={team.id}>
                        {team.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Away Team</InputLabel>
                  <Select
                    value={currentMatch.away_team_id}
                    label="Away Team"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, away_team_id: e.target.value })}
                  >
                    {seasonTeams.map((team) => (
                      <MenuItem key={team.id} value={team.id}>
                        {team.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Course</InputLabel>
                  <Select
                    value={currentMatch.course_id}
                    label="Course"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, course_id: e.target.value })}
                  >
                    {courses.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <DateTimePicker
                  label="Match Date & Time"
                  value={currentMatch.match_date}
                  onChange={(newValue) => setCurrentMatch({ ...currentMatch, match_date: newValue })}
                  slotProps={{ textField: { fullWidth: true } }}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Week Number"
                  type="number"
                  value={currentMatch.week_number || ''}
                  onChange={(e) => setCurrentMatch({ ...currentMatch, week_number: parseInt(e.target.value) || undefined })}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={currentMatch.status}
                    label="Status"
                    onChange={(e) => setCurrentMatch({ ...currentMatch, status: e.target.value as any })}
                  >
                    <MenuItem value="scheduled">Scheduled</MenuItem>
                    <MenuItem value="in_progress">In Progress</MenuItem>
                    <MenuItem value="completed">Completed</MenuItem>
                    <MenuItem value="cancelled">Cancelled</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControlLabel
                  control={
                    <Switch
                      checked={currentMatch.is_playoff}
                      onChange={(e) => setCurrentMatch({ ...currentMatch, is_playoff: e.target.checked })}
                    />
                  }
                  label="Playoff Match"
                />
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Notes"
                  multiline
                  rows={3}
                  value={currentMatch.notes || ''}
                  onChange={(e) => setCurrentMatch({ ...currentMatch, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setMatchDialog(false)}>Cancel</Button>
            <Button 
              onClick={handleSaveMatch} 
              variant="contained" 
              color="primary"
              disabled={!currentMatch.home_team_id || !currentMatch.away_team_id}
            >
              {editMode ? 'Update' : 'Create'}
            </Button>
          </DialogActions>
        </Dialog>

        {/* Tournament Session Match Dialog */}
        <Dialog
          open={sessionMatchDialog}
          onClose={() => setSessionMatchDialog(false)}
          maxWidth="lg"
          fullWidth
          PaperProps={{ sx: { width: 'min(1200px, 95vw)' } }}
        >
          <DialogTitle>Create Session Match</DialogTitle>
          <DialogContent>
            {currentSession && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {currentSession.name} • Format: {currentSession.match_format}
              </Typography>
            )}
            {teamAvailabilityWarning && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {teamAvailabilityWarning}. Each side needs {currentSession ? getPlayersPerSide(currentSession.match_format) : '?'} players.
              </Alert>
            )}
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Home Team</InputLabel>
                  <Select
                    value={sessionMatchForm.homeTeamId}
                    label="Home Team"
                    onChange={(e) => setSessionMatchForm((prev) => ({ ...prev, homeTeamId: e.target.value, homePlayers: [] }))}
                  >
                    {tournamentTeams.map((team) => (
                      <MenuItem key={team.id} value={team.id}>
                        {team.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth>
                  <InputLabel>Away Team</InputLabel>
                  <Select
                    value={sessionMatchForm.awayTeamId}
                    label="Away Team"
                    onChange={(e) => setSessionMatchForm((prev) => ({ ...prev, awayTeamId: e.target.value, awayPlayers: [] }))}
                  >
                    {tournamentTeams.map((team) => (
                      <MenuItem key={team.id} value={team.id}>
                        {team.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Sequence"
                  type="number"
                  value={sessionMatchForm.sequenceNumber}
                  onChange={(e) => setSessionMatchForm((prev) => ({ ...prev, sequenceNumber: Number(e.target.value) || 1 }))}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Points"
                  type="number"
                  inputProps={{ min: 0.25, step: 0.25 }}
                  value={sessionMatchForm.pointsPerMatch}
                  onChange={(e) => setSessionMatchForm((prev) => ({ ...prev, pointsPerMatch: Number(e.target.value) || 1 }))}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Tee Time"
                  type="time"
                  value={sessionMatchForm.teeTime}
                  onChange={(e) => setSessionMatchForm((prev) => ({ ...prev, teeTime: e.target.value }))}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid item xs={12}>
                <FormControl fullWidth>
                  <InputLabel>Course</InputLabel>
                  <Select
                    value={sessionMatchForm.courseId || ''}
                    label="Course"
                    onChange={(e) => setSessionMatchForm((prev) => ({ ...prev, courseId: e.target.value || null }))}
                  >
                    <MenuItem value="">
                      <em>Session Default</em>
                    </MenuItem>
                    {courses.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                {resolvedCourseId && (
                  <Stack direction="row" alignItems="center" spacing={1} sx={{ mt: 1 }}>
                    {courseTeesLoading && <CircularProgress size={16} />}
                    <Typography variant="caption" color="text.secondary">
                      {courseTeesLoading
                        ? 'Loading tees for this course...'
                        : currentCourseTees.length
                        ? `${currentCourseTees.length} tees available`
                        : 'No tees found for this course'}
                    </Typography>
                  </Stack>
                )}
              </Grid>
              <Grid item xs={12} md={6}>
                {renderLineupSection('home', 'Home Lineup')}
              </Grid>
              <Grid item xs={12} md={6}>
                {renderLineupSection('away', 'Away Lineup')}
              </Grid>
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setSessionMatchDialog(false)}>Cancel</Button>
            <Button variant="contained" onClick={handleSaveSessionMatch}>
              {sessionMatchForm.id ? 'Update Match' : 'Save Match'}
            </Button>
          </DialogActions>
        </Dialog>
      </>
    </LocalizationProvider>
  );
};

export default MatchScheduleManagement;
