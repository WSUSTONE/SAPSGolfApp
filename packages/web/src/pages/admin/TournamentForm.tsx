import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormHelperText,
  Grid,
  CircularProgress,
  Divider,
  Alert,
  AlertTitle,
  Stepper,
  Step,
  StepLabel,
  Switch,
  FormControlLabel,
  IconButton,
  Tooltip,
  Stack,
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider, DatePicker } from '@mui/x-date-pickers';
import { AddCircleOutline, Delete as DeleteIcon } from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAdmin } from '../../contexts/AdminContext';
import { useDebugLogger } from '../../contexts/DebugLoggingContext';
import {
  Tournament,
  ScoringTypeLabels,
  ScoringTypeRequiresTeams,
  ScoringTypeTeamSize,
  TournamentScoringType,
  TournamentFormatCategory,
  TournamentFormatSubtype,
  UpsertTournamentDayInput,
  UpsertTournamentTeamConfigInput,
  UpsertTournamentIndividualConfigInput,
  formatDateForDB,
  parseDateLocal,
} from '@saps-golf/core';
import { SelectChangeEvent } from '@mui/material/Select';

type TeamConfigState = {
  team_size?: number;
  total_teams?: number;
  roster_type?: string;
  points_rule?: string;
  allow_substitutions?: boolean;
  notes?: string;
  // Points-to-win configuration
  total_points_available?: string;
  default_points_to_win?: string;
  defending_champion_advantage?: string;
  last_champion?: string;
};

type IndividualConfigState = {
  tee_time_interval_minutes?: string;
  cut_line?: string;
  handicap_adjustment_rule?: string;
  notes?: string;
  hole_count?: '9' | '18';
  nine_hole_selection?: 'front' | 'back';
  max_handicap?: string;
};

type ScheduleSessionState = {
  id?: string;
  session_number: number;
  name: string;
  match_format: string;
  is_team_format?: boolean;
  max_matches?: string;
  points_per_match?: string;
};

type ScheduleDayState = {
  id?: string;
  day_number: number;
  date: string;
  course_id?: string;
  sessions: ScheduleSessionState[];
};

const DEFAULT_TOURNAMENT: Partial<Tournament> = {
  name: '',
  description: '',
  season_id: '',
  start_date: new Date().toISOString().split('T')[0],
  end_date: new Date().toISOString().split('T')[0],
  status: 'scheduled',
  scoring_type: 'net',
  team_size: undefined,
  course_id: undefined,
  format_category: 'individual',
  format_subtype: 'stroke_play',
};

const FORMAT_SUBTYPE_OPTIONS: Record<TournamentFormatCategory, { value: TournamentFormatSubtype; label: string }[]> = {
  individual: [
    { value: 'stroke_play', label: 'Stroke Play' },
    { value: 'match_play', label: 'Match Play' },
    { value: 'scramble', label: 'Scramble' },
    { value: 'skins', label: 'Skins' },
  ],
  team: [
    { value: 'scramble', label: 'Scramble' },
    { value: 'best_ball', label: 'Best Ball' },
    { value: 'stableford', label: 'Stableford' },
    { value: 'team_cup_play', label: 'Team Cup Play' },
  ],
};

const MATCH_FORMAT_OPTIONS = [
  { value: 'fourball', label: 'Four-Ball' },
  { value: 'foursomes', label: 'Foursomes' },
  { value: 'singles', label: 'Singles' },
  { value: 'scramble', label: 'Scramble' },
  { value: 'best_ball', label: 'Best Ball' },
  { value: 'shamble', label: 'Shamble' },
];

const ROSTER_TYPES = [
  { value: 'fixed', label: 'Fixed Roster' },
  { value: 'rolling', label: 'Rolling Lineup' },
  { value: 'flex', label: 'Flexible / Subs' },
];

const TournamentForm = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const {
    adminService,
    showNotification,
    generateCupMatches,
    recordPlayerPoints,
  } = useAdmin();
  const [tournament, setTournament] = useState<Partial<Tournament>>(DEFAULT_TOURNAMENT);
  const [teamConfig, setTeamConfig] = useState<TeamConfigState>({
    total_teams: 2,
    roster_type: 'fixed',
    allow_substitutions: false,
  });
  const [individualConfig, setIndividualConfig] = useState<IndividualConfigState>({
    tee_time_interval_minutes: '10',
    cut_line: '',
    handicap_adjustment_rule: '',
    notes: '',
    hole_count: '18',
    nine_hole_selection: 'front',
  });
  const [schedule, setSchedule] = useState<ScheduleDayState[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(false);
  const [seasons, setSeasons] = useState<{ id: string; name: string }[]>([]);
  const [courses, setCourses] = useState<{ id: string; name: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(0);
  const [cupActionLoading, setCupActionLoading] = useState(false);
  const isEditMode = !!id;
  const logger = useDebugLogger('tournaments', 'TournamentForm');

  const formatCategory = (tournament.format_category || 'individual') as TournamentFormatCategory;
  const isTeamCup = tournament.format_subtype === 'team_cup_play';
  const courseSelectValue = useMemo(() => {
    const selected = tournament.course_id;
    if (!selected) return '';
    return courses.some((course) => course.id === selected) ? selected : '';
  }, [tournament.course_id, courses]);
  const steps = useMemo(
    () => (formatCategory === 'team' ? ['Basics & Format', 'Configuration', 'Schedule'] : ['Basics & Format', 'Configuration']),
    [formatCategory]
  );

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('id, name')
          .order('name');
        if (seasonsError) throw seasonsError;

        const { data: coursesData, error: coursesError } = await supabase
          .from('courses')
          .select('id, name')
          .order('name');
        if (coursesError) throw coursesError;

        setSeasons(seasonsData || []);
        setCourses(coursesData || []);

        if (seasonsData?.length && !tournament.season_id) {
          setTournament((prev) => ({ ...prev, season_id: seasonsData[0].id }));
        }
      } catch (error) {
        console.error('Error fetching dropdown data:', error);
      }
    };

    fetchData();
  }, [supabase, tournament.season_id]);

  useEffect(() => {
    if (activeStep > steps.length - 1) {
      setActiveStep(steps.length - 1);
    }
  }, [steps, activeStep]);

  useEffect(() => {
    if (!isEditMode || !id) return;
    const fetchTournament = async () => {
      setFetchingData(true);
      try {
        const { data, error } = await supabase.from('tournaments').select('*').eq('id', id).single();
        if (error) throw error;

        const normalized: Partial<Tournament> = {
          id: data.id,
          name: data.name ?? '',
          season_id: data.season_id ?? undefined,
          description: data.description ?? undefined,
          course_id: data.course_id ?? undefined,
          team_size: data.team_size ?? undefined,
          status: (data.status as Tournament['status']) ?? 'scheduled',
          scoring_type: (data.scoring_type as Tournament['scoring_type']) ?? 'net',
          format_category: (data.format_category as TournamentFormatCategory) || 'individual',
          format_subtype: (data.format_subtype as TournamentFormatSubtype) || 'stroke_play',
          start_date: data.start_date ?? undefined,
          end_date: data.end_date ?? undefined,
          exclude_from_index: (data as any).exclude_from_index ?? false,
          is_hidden: (data as any).is_hidden ?? false,
        };
        setTournament(normalized);

        if (!adminService) return;
        const configResult = await adminService.getTournamentFormatConfig(id);
        logger('Loaded tournament format config', configResult.data);
        if (configResult.success && configResult.data) {
          const { team_config, individual_config } = configResult.data;
          logger('Team config from DB', team_config);
          if (team_config) {
            setTeamConfig({
              team_size: team_config.team_size ?? normalized.team_size,
              total_teams: team_config.total_teams ?? 2,
              roster_type: team_config.roster_type ?? 'fixed',
              allow_substitutions: team_config.allow_substitutions ?? false,
              points_rule: team_config.points_rule ? JSON.stringify(team_config.points_rule, null, 2) : '',
              notes: team_config.notes ?? '',
              total_points_available: team_config.total_points_available?.toString() ?? '',
              default_points_to_win: team_config.default_points_to_win?.toString() ?? '',
              defending_champion_advantage: team_config.defending_champion_advantage?.toString() ?? '',
              last_champion: team_config.last_champion ?? '',
            });
          }
          if (individual_config) {
            setIndividualConfig({
              tee_time_interval_minutes: individual_config.tee_time_interval_minutes?.toString() ?? '',
              cut_line: individual_config.cut_line?.toString() ?? '',
              handicap_adjustment_rule: individual_config.handicap_adjustment_rule ?? '',
              notes: individual_config.notes ?? '',
              hole_count: (individual_config.hole_count as '9' | '18') ?? '18',
              nine_hole_selection: (individual_config.nine_hole_selection as 'front' | 'back') ?? 'front',
              max_handicap: individual_config.max_handicap?.toString() ?? '',
            });
          }
        }

        const scheduleResult = await adminService.getTournamentSchedule(id);
        logger('[TournamentForm] Loaded schedule', scheduleResult.data);
        if (scheduleResult.success && scheduleResult.data) {
          setSchedule(
            scheduleResult.data.map((day) => ({
              id: day.id,
              day_number: day.day_number,
              date: day.date ?? '',
              course_id: day.course_id ?? tournament.course_id ?? '',
              sessions: (day.sessions || []).map((session) => ({
                id: session.id,
                session_number: session.session_number,
                name: session.name,
                match_format: session.match_format,
                is_team_format: session.is_team_format,
                max_matches: session.max_matches?.toString() ?? '',
                points_per_match: session.points_per_match?.toString() ?? '1',
              })),
            }))
          );
        }
      } catch (error) {
        console.error('Error loading tournament:', error);
        setSubmitError('Failed to load tournament.');
      } finally {
        setFetchingData(false);
      }
    };

    fetchTournament();
  }, [id, isEditMode, supabase, adminService]);

  const getFieldError = (field: string) => errors[field];

  const clearFieldError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const { [field]: _removed, ...rest } = prev;
      return rest;
    });
  };

  const validators = useMemo(() => {
    const basicsValidator = () => {
      const newErrors: Record<string, string> = {};
      if (!tournament.name?.trim()) newErrors.name = 'Tournament name is required';
      if (!tournament.season_id) newErrors.season_id = 'Season is required';
      if (!tournament.start_date) newErrors.start_date = 'Start date is required';
      if (!tournament.end_date) {
        newErrors.end_date = 'End date is required';
      } else if (tournament.start_date && new Date(tournament.end_date) < new Date(tournament.start_date)) {
        newErrors.end_date = 'End date must be after start date';
      }
      // Scoring type not required for Team Cup (scoring is per session match)
      if (!tournament.scoring_type && tournament.format_subtype !== 'team_cup_play') {
        newErrors.scoring_type = 'Scoring type is required';
      }
      if (!tournament.format_category) newErrors.format_category = 'Format category required';
      if (!tournament.format_subtype) newErrors.format_subtype = 'Format subtype required';
      // Only require tournament.team_size for non-Team Cup formats that need teams (fourball/foursomes)
      if (formatCategory !== 'team' && ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type']) && !tournament.team_size) {
        newErrors.team_size = 'Team size is required for this format';
      }
      return { isValid: Object.keys(newErrors).length === 0, errors: newErrors };
    };

    const configurationValidator = () => {
      const newErrors: Record<string, string> = {};
      if (formatCategory === 'team') {
        if (!teamConfig.team_size) newErrors['team_config.team_size'] = 'Roster size is required';
        if (!teamConfig.total_teams || teamConfig.total_teams < 2) {
          newErrors['team_config.total_teams'] = 'Total teams must be at least 2';
        }
        if (!teamConfig.roster_type) newErrors['team_config.roster_type'] = 'Roster type is required';
        if (teamConfig.points_rule) {
          try {
            JSON.parse(teamConfig.points_rule);
          } catch (error) {
            newErrors['team_config.points_rule'] = 'Points rule must be valid JSON';
          }
        }
      } else {
        if (individualConfig.tee_time_interval_minutes && Number(individualConfig.tee_time_interval_minutes) <= 0) {
          newErrors['individual_config.tee_time_interval_minutes'] = 'Interval must be positive';
        }
        if (individualConfig.cut_line && Number(individualConfig.cut_line) <= 0) {
          newErrors['individual_config.cut_line'] = 'Cut line must be positive';
        }
      }
      return { isValid: Object.keys(newErrors).length === 0, errors: newErrors };
    };

    const scheduleValidator = () => {
      const newErrors: Record<string, string> = {};
      if (!schedule.length) newErrors['schedule'] = 'Add at least one tournament day';
      schedule.forEach((day, dayIdx) => {
        if (!day.date) newErrors[`schedule.day_${dayIdx}.date`] = 'Day date is required';
        if (!day.sessions.length) {
          newErrors[`schedule.day_${dayIdx}.sessions`] = 'Add at least one session';
        } else {
          day.sessions.forEach((session, sessionIdx) => {
            if (!session.name.trim()) newErrors[`schedule.day_${dayIdx}.session_${sessionIdx}.name`] = 'Session name required';
            if (!session.match_format) {
              newErrors[`schedule.day_${dayIdx}.session_${sessionIdx}.match_format`] = 'Match format required';
            }
          });
        }
      });
      return { isValid: Object.keys(newErrors).length === 0, errors: newErrors };
    };

    return formatCategory === 'team'
      ? [basicsValidator, configurationValidator, scheduleValidator]
      : [basicsValidator, configurationValidator];
  }, [formatCategory, tournament, teamConfig, individualConfig, schedule]);

  const validateStep = (index: number) => {
    const validator = validators[index];
    if (!validator) return true;
    const result = validator();
    setErrors(result.errors);
    return result.isValid;
  };

  const validateAll = () => {
    let allValid = true;
    const aggregateErrors: Record<string, string> = {};
    validators.slice(0, steps.length).forEach((validator) => {
      const { isValid, errors: stepErrors } = validator();
      if (!isValid) allValid = false;
      Object.assign(aggregateErrors, stepErrors);
    });
    setErrors(aggregateErrors);
    return allValid;
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement> | SelectChangeEvent<unknown>
  ) => {
    const { name, value } = e.target as HTMLInputElement | { name?: string; value: unknown };
    if (!name) return;
    clearFieldError(name);

    setTournament((prev) => {
      if (name === 'scoring_type') {
        const scoringType = value as Tournament['scoring_type'];
        const teamSizeValue = ScoringTypeRequiresTeams(scoringType)
          ? ScoringTypeTeamSize[scoringType] || prev.team_size
          : undefined;
        if (teamSizeValue) {
          setTeamConfig((config) => ({ ...config, team_size: teamSizeValue }));
        }
        // Auto-set exclude_from_index for scramble events
        const excludeFromIndex = scoringType === 'scramble_6' ? true : prev.exclude_from_index;
        return {
          ...prev,
          scoring_type: scoringType,
          team_size: teamSizeValue ?? prev.team_size,
          exclude_from_index: excludeFromIndex,
          format_subtype: scoringType === 'scramble_6' ? 'scramble' : prev.format_subtype,
        };
      }

      if (name === 'format_category') {
        const category = value as TournamentFormatCategory;
        const defaultSubtype = FORMAT_SUBTYPE_OPTIONS[category][0]?.value || 'stroke_play';
        if (category !== 'team') {
          setSchedule([]);
        }
        return {
          ...prev,
          format_category: category,
          format_subtype: defaultSubtype,
        };
      }

      if (name === 'format_subtype') {
        return {
          ...prev,
          format_subtype: value as TournamentFormatSubtype,
        };
      }

      return {
        ...prev,
        [name]: value,
      };
    });
  };

  const handleGenerateCupMatches = async () => {
    if (!id) return;
    setCupActionLoading(true);
    try {
      const { matchesCreated } = await generateCupMatches(id);
      showNotification(`Generated ${matchesCreated} session matches`, 'success');
    } catch (error) {
      console.error('Error generating cup matches:', error);
      showNotification((error as Error)?.message || 'Failed to generate cup matches', 'error');
    } finally {
      setCupActionLoading(false);
    }
  };

  const handleImportSeasonTeams = async () => {
    if (!id || !adminService) return;
    setCupActionLoading(true);
    try {
      const result = await adminService.importSeasonTeams(id);
      if (!result.success) throw result.error ?? new Error('Failed to import teams');
      const { teams_imported, players_imported } = result.data!;
      showNotification(`Imported ${teams_imported} teams and ${players_imported} players from season`, 'success');
    } catch (error) {
      console.error('Error importing season teams:', error);
      showNotification((error as Error)?.message || 'Failed to import season teams', 'error');
    } finally {
      setCupActionLoading(false);
    }
  };

  const handleRecordCupPoints = async () => {
    if (!id || !adminService) return;
    setCupActionLoading(true);
    try {
      const playersResult = await adminService.getTournamentPlayers(id);
      if (!playersResult.success || !playersResult.data?.length) {
        throw playersResult.error ?? new Error('No tournament players available');
      }

      const entries = playersResult.data.map((player) => ({
        tournament_id: player.tournament_id,
        player_id: player.player_id,
        team_id: player.team_id ?? null,
        points: 0,
      }));

      const { entriesUpserted } = await recordPlayerPoints(entries);
      showNotification(`Updated player point rows (${entriesUpserted}).`, 'success');
    } catch (error) {
      console.error('Error recording cup points:', error);
      showNotification((error as Error)?.message || 'Failed to record points', 'error');
    } finally {
      setCupActionLoading(false);
    }
  };

  const handleDateChange = (name: string, date: Date | null) => {
    if (!date) return;
    clearFieldError(name);
    setTournament((prev) => ({ ...prev, [name]: formatDateForDB(date) || '' }));
  };

  const handleTeamConfigChange = (field: keyof TeamConfigState, value: string | number | boolean) => {
    clearFieldError(`team_config.${field}`);
    setTeamConfig((prev) => ({ ...prev, [field]: value === '' ? undefined : value }));
    // Note: team_config.team_size (roster size) is separate from tournament.team_size (match pairing size)
  };

  // This handler is for tournament.team_size (match pairing size for fourball/foursomes)
  const handleTeamSizeInput = (value: string) => {
    clearFieldError('team_size');
    if (value === '') {
      setTournament((prev) => ({ ...prev, team_size: undefined }));
      return;
    }

    const numeric = Number(value);
    if (Number.isNaN(numeric)) {
      return;
    }

    const clamped = Math.max(2, Math.min(6, numeric)); // Match pairing is 2-6
    setTournament((prev) => ({ ...prev, team_size: clamped }));
  };

  const handleIndividualConfigChange = (field: keyof IndividualConfigState, value: string) => {
    clearFieldError(`individual_config.${field}`);
    setIndividualConfig((prev) => ({ ...prev, [field]: value }));
  };

  const addDay = () => {
    setSchedule((prev) => ([
      ...prev,
      {
        day_number: prev.length + 1,
        date: tournament.start_date || formatDateForDB(new Date()) || '',
        course_id: tournament.course_id || '',
        sessions: [],
      },
    ]));
  };

  const removeDay = (index: number) => {
    setSchedule((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateDayField = (index: number, field: keyof ScheduleDayState, value: string | number | Date | null) => {
    const errorField = field === 'date' ? `schedule.day_${index}.date` : `schedule.day_${index}.${field}`;
    clearFieldError(errorField);
    if (field === 'date' && value instanceof Date) {
      logger('[updateDayField] Date selected', value.toString());
      logger('[updateDayField] formatDateForDB result', formatDateForDB(value));
    }
    setSchedule((prev) =>
      prev.map((day, idx) => {
        if (idx !== index) return day;
        if (field === 'date') {
          const formattedDate = value && value instanceof Date ? formatDateForDB(value) || '' : '';
          logger('[updateDayField] Setting date to', formattedDate);
          return {
            ...day,
            date: formattedDate,
          };
        }
        return {
          ...day,
          [field]: value,
        };
      })
    );
  };

  const addSession = (dayIndex: number) => {
    setSchedule((prev) =>
      prev.map((day, idx) => {
        if (idx !== dayIndex) return day;
        return {
          ...day,
          sessions: [
            ...day.sessions,
            {
              session_number: day.sessions.length + 1,
              name: '',
              match_format: 'fourball',
              is_team_format: true,
              points_per_match: '1',
            },
          ],
        };
      })
    );
  };

  const removeSession = (dayIndex: number, sessionIndex: number) => {
    setSchedule((prev) =>
      prev.map((day, idx) => {
        if (idx !== dayIndex) return day;
        return {
          ...day,
          sessions: day.sessions.filter((_, sIdx) => sIdx !== sessionIndex).map((session, sIdx) => ({
            ...session,
            session_number: sIdx + 1,
          })),
        };
      })
    );
  };

  const updateSessionField = (
    dayIndex: number,
    sessionIndex: number,
    field: keyof ScheduleSessionState,
    value: string | number | boolean
  ) => {
    clearFieldError(`schedule.day_${dayIndex}.session_${sessionIndex}.${field}`);
    setSchedule((prev) =>
      prev.map((day, idx) => {
        if (idx !== dayIndex) return day;
        return {
          ...day,
          sessions: day.sessions.map((session, sIdx) => {
            if (sIdx !== sessionIndex) return session;
            return {
              ...session,
              [field]: value,
            };
          }),
        };
      })
    );
  };

  const sanitizeTeamConfig = (): UpsertTournamentTeamConfigInput | undefined => {
    if (formatCategory !== 'team') return undefined;
    if (!teamConfig.team_size) return undefined;
    return {
      team_size: teamConfig.team_size,
      total_teams: teamConfig.total_teams ?? 2,
      roster_type: teamConfig.roster_type || 'fixed',
      allow_substitutions: teamConfig.allow_substitutions ?? false,
      points_rule: teamConfig.points_rule ? JSON.parse(teamConfig.points_rule) : undefined,
      notes: teamConfig.notes?.trim() || undefined,
      total_points_available: teamConfig.total_points_available ? Number(teamConfig.total_points_available) : undefined,
      default_points_to_win: teamConfig.default_points_to_win ? Number(teamConfig.default_points_to_win) : undefined,
      defending_champion_advantage: teamConfig.defending_champion_advantage ? Number(teamConfig.defending_champion_advantage) : undefined,
      last_champion: teamConfig.last_champion?.trim() || undefined,
    };
  };

  const sanitizeIndividualConfig = (): UpsertTournamentIndividualConfigInput | undefined => {
    if (formatCategory !== 'individual') return undefined;
    return {
      tee_time_interval_minutes: individualConfig.tee_time_interval_minutes
        ? Number(individualConfig.tee_time_interval_minutes)
        : undefined,
      cut_line: individualConfig.cut_line ? Number(individualConfig.cut_line) : undefined,
      handicap_adjustment_rule: individualConfig.handicap_adjustment_rule?.trim() || undefined,
      notes: individualConfig.notes?.trim() || undefined,
      hole_count: individualConfig.hole_count || undefined,
      nine_hole_selection: individualConfig.nine_hole_selection || undefined,
      max_handicap: individualConfig.max_handicap ? Number(individualConfig.max_handicap) : null,
    };
  };

  const sanitizeSchedule = (): UpsertTournamentDayInput[] => {
    if (formatCategory !== 'team') return [];
    return schedule.map((day) => ({
      day_number: day.day_number,
      date: day.date,
      course_id: day.course_id || tournament.course_id || undefined,
      sessions: day.sessions.map((session) => ({
        session_number: session.session_number,
        name: session.name.trim(),
        match_format: session.match_format,
        is_team_format: session.is_team_format ?? true,
        max_matches: session.max_matches ? Number(session.max_matches) : undefined,
        points_per_match: session.points_per_match ? Number(session.points_per_match) : 1,
      })),
    }));
  };

  const persistExtendedData = async (tournamentId: string) => {
    if (!adminService) return;
    if (formatCategory === 'team') {
      const teamPayload = sanitizeTeamConfig();
      if (teamPayload) {
        const result = await adminService.upsertTournamentTeamConfig(tournamentId, teamPayload);
        if (!result.success) throw result.error || new Error('Failed to save team config');
      }
      const schedulePayload = sanitizeSchedule();
      logger('[TournamentForm] Saving schedule', schedulePayload);
      for (const day of schedulePayload) {
        logger('[TournamentForm] Saving day', { day_number: day.day_number, date: day.date });
        const result = await adminService.upsertTournamentDay(tournamentId, day);
        if (!result.success) throw result.error || new Error('Failed to save schedule');
      }
      await supabase.from('tournament_individual_configs').delete().eq('tournament_id', tournamentId);
    } else {
      const individualPayload = sanitizeIndividualConfig();
      if (individualPayload) {
        const result = await adminService.upsertTournamentIndividualConfig(tournamentId, individualPayload);
        if (!result.success) throw result.error || new Error('Failed to save individual config');
      }
      await supabase.from('tournament_team_configs').delete().eq('tournament_id', tournamentId);
      await supabase.from('tournament_days').delete().eq('tournament_id', tournamentId);
    }
  };

  const handleSubmit = async () => {
    setSubmitError(null);
    if (!validateAll()) return;
    setLoading(true);
    try {
      if (!adminService) throw new Error('Admin service not initialized yet.');
      if (isEditMode && id) {
        // Build update payload, only including defined values
        const updatePayload: Record<string, unknown> = {
          name: tournament.name?.trim(),
          season_id: tournament.season_id,
          start_date: tournament.start_date,
          end_date: tournament.end_date,
          status: tournament.status,
          scoring_type: tournament.scoring_type,
          format_category: formatCategory,
          format_subtype: tournament.format_subtype,
        };
        
        // Include exclude_from_index
        if (tournament.exclude_from_index !== undefined) {
          updatePayload.exclude_from_index = tournament.exclude_from_index;
        }
        // Include is_hidden
        updatePayload.is_hidden = tournament.is_hidden ?? false;
        // Only include optional fields if they have values
        if (tournament.description?.trim()) {
          updatePayload.description = tournament.description.trim();
        }
        if (tournament.team_size) {
          updatePayload.team_size = tournament.team_size;
        }
        if (tournament.course_id) {
          updatePayload.course_id = tournament.course_id;
        }

        logger('[TournamentForm] Updating tournament with payload', updatePayload);
        const { error } = await supabase.from('tournaments').update(updatePayload).eq('id', id);
        if (error) throw error;

        await persistExtendedData(id);
        showNotification('Tournament updated successfully', 'success');
      } else {
        const payload = {
          name: tournament.name!.trim(),
          season_id: tournament.season_id!,
          start_date: tournament.start_date!,
          end_date: tournament.end_date!,
          scoring_type: tournament.scoring_type as TournamentScoringType,
          status: tournament.status,
          description: tournament.description?.trim() || undefined,
          team_size: tournament.team_size ?? undefined,
          course_id: tournament.course_id ?? undefined,
          exclude_from_index: tournament.exclude_from_index ?? undefined,
          format_category: formatCategory,
          format_subtype: tournament.format_subtype,
          team_config: sanitizeTeamConfig(),
          individual_config: sanitizeIndividualConfig(),
          schedule: formatCategory === 'team' ? sanitizeSchedule() : undefined,
        };

        const result = await adminService.createTournament(payload);
        if (!result.success || !result.data) {
          throw result.error || new Error('Failed to create tournament');
        }
        showNotification('Tournament created successfully', 'success');
      }

      navigate('/admin/tournaments');
    } catch (error: any) {
      console.error('Error saving tournament:', error);
      setSubmitError(error.message || 'An error occurred while saving the tournament');
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    if (validateStep(activeStep)) {
      setActiveStep((prev) => Math.min(prev + 1, steps.length - 1));
    }
  };

  const handleBack = () => {
    setActiveStep((prev) => Math.max(prev - 1, 0));
  };

  const renderBasicsStep = () => (
    <Grid container spacing={3}>
      <Grid item xs={12}>
        <TextField
          name="name"
          label="Tournament Name"
          value={tournament.name || ''}
          onChange={handleInputChange}
          fullWidth
          required
          error={!!getFieldError('name')}
          helperText={getFieldError('name')}
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          name="description"
          label="Description"
          value={tournament.description || ''}
          onChange={handleInputChange}
          fullWidth
          multiline
          rows={3}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth required error={!!getFieldError('season_id')}>
          <InputLabel id="season-label">Season</InputLabel>
          <Select
            labelId="season-label"
            name="season_id"
            value={tournament.season_id || ''}
            onChange={handleInputChange}
            label="Season"
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name}
              </MenuItem>
            ))}
          </Select>
          {getFieldError('season_id') && <FormHelperText>{getFieldError('season_id')}</FormHelperText>}
        </FormControl>
      </Grid>
      {/* Hide tournament-level course for Team Cup - courses are set per day/session */}
      {!isTeamCup && (
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth>
            <InputLabel id="course-label">Course</InputLabel>
            <Select
              labelId="course-label"
              name="course_id"
              value={courseSelectValue}
              onChange={handleInputChange}
              label="Course"
            >
              <MenuItem value="">
                <em>None (TBD)</em>
              </MenuItem>
              {courses.map((course) => (
                <MenuItem key={course.id} value={course.id}>
                  {course.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Grid>
      )}
      <Grid item xs={12}>
        <Divider sx={{ my: 1 }} />
        <Typography variant="subtitle1" sx={{ mb: 2 }}>
          Format & Scoring
        </Typography>
      </Grid>
      {/* Hide scoring type for Team Cup - scoring is determined per session match */}
      {!isTeamCup && (
        <Grid item xs={12} sm={6}>
          <FormControl fullWidth required error={!!getFieldError('scoring_type')}>
            <InputLabel id="scoring-type-label">Scoring Type</InputLabel>
            <Select
              labelId="scoring-type-label"
              name="scoring_type"
              value={tournament.scoring_type || 'net'}
              onChange={handleInputChange}
              label="Scoring Type"
            >
              {Object.entries(ScoringTypeLabels).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </Select>
            {getFieldError('scoring_type') && <FormHelperText>{getFieldError('scoring_type')}</FormHelperText>}
          </FormControl>
        </Grid>
      )}
      {/* Hole configuration for scramble tournaments */}
      {tournament.scoring_type === 'scramble_6' && (
        <>
          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel id="hole-count-label">Holes</InputLabel>
              <Select
                labelId="hole-count-label"
                value={individualConfig.hole_count || '18'}
                onChange={(e) => setIndividualConfig(prev => ({ ...prev, hole_count: e.target.value as '9' | '18' }))}
                label="Holes"
              >
                <MenuItem value="9">9 Holes</MenuItem>
                <MenuItem value="18">18 Holes</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          {individualConfig.hole_count === '9' && (
            <Grid item xs={12} sm={6}>
              <FormControl fullWidth>
                <InputLabel id="nine-hole-selection-label">9 Hole Selection</InputLabel>
                <Select
                  labelId="nine-hole-selection-label"
                  value={individualConfig.nine_hole_selection || 'front'}
                  onChange={(e) => setIndividualConfig(prev => ({ ...prev, nine_hole_selection: e.target.value as 'front' | 'back' }))}
                  label="9 Hole Selection"
                >
                  <MenuItem value="front">Front 9 (Holes 1-9)</MenuItem>
                  <MenuItem value="back">Back 9 (Holes 10-18)</MenuItem>
                </Select>
              </FormControl>
            </Grid>
          )}
        </>
      )}
      {/* Only show tournament-level team_size for non-Team Cup formats (e.g., fourball/foursomes) */}
      {formatCategory !== 'team' && (
        <Grid item xs={12} sm={6}>
          <TextField
            name="team_size"
            label="Team Size (per match)"
            type="number"
            inputProps={{ min: 2, max: 6 }}
            value={tournament.team_size?.toString() ?? ''}
            onChange={(e) => handleTeamSizeInput(e.target.value)}
            fullWidth
            required={ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type'])}
            disabled={!ScoringTypeRequiresTeams(tournament.scoring_type as Tournament['scoring_type'])}
            error={!!getFieldError('team_size')}
            helperText={getFieldError('team_size') || 'Players per side in match (2 for fourball, 4 for foursomes)'}
          />
        </Grid>
      )}
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth required error={!!getFieldError('format_category')}>
          <InputLabel id="format-category-label">Format Category</InputLabel>
          <Select
            labelId="format-category-label"
            name="format_category"
            value={tournament.format_category || 'individual'}
            onChange={handleInputChange}
            label="Format Category"
          >
            <MenuItem value="individual">Individual</MenuItem>
            <MenuItem value="team">Team</MenuItem>
          </Select>
          {getFieldError('format_category') && <FormHelperText>{getFieldError('format_category')}</FormHelperText>}
        </FormControl>
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControl fullWidth required error={!!getFieldError('format_subtype')}>
          <InputLabel id="format-subtype-label">Format Subtype</InputLabel>
          <Select
            labelId="format-subtype-label"
            name="format_subtype"
            value={tournament.format_subtype || FORMAT_SUBTYPE_OPTIONS[formatCategory][0].value}
            onChange={handleInputChange}
            label="Format Subtype"
          >
            {FORMAT_SUBTYPE_OPTIONS[formatCategory].map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
          {getFieldError('format_subtype') && <FormHelperText>{getFieldError('format_subtype')}</FormHelperText>}
        </FormControl>
      </Grid>
      <Grid item xs={12}>
        <Divider sx={{ my: 1 }} />
        <Typography variant="subtitle1" sx={{ mb: 2 }}>
          Tournament Dates & Status
        </Typography>
      </Grid>
      <Grid item xs={12} sm={4}>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <DatePicker
            label="Start Date"
            value={parseDateLocal(tournament.start_date)}
            onChange={(date) => handleDateChange('start_date', date)}
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                error: !!getFieldError('start_date'),
                helperText: getFieldError('start_date'),
              },
            }}
          />
        </LocalizationProvider>
      </Grid>
      <Grid item xs={12} sm={4}>
        <LocalizationProvider dateAdapter={AdapterDateFns}>
          <DatePicker
            label="End Date"
            value={parseDateLocal(tournament.end_date)}
            onChange={(date) => handleDateChange('end_date', date)}
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                error: !!getFieldError('end_date'),
                helperText: getFieldError('end_date'),
              },
            }}
          />
        </LocalizationProvider>
      </Grid>
      <Grid item xs={12} sm={4}>
        <FormControl fullWidth required>
          <InputLabel id="status-label">Status</InputLabel>
          <Select
            labelId="status-label"
            name="status"
            value={tournament.status || 'scheduled'}
            onChange={handleInputChange}
            label="Status"
          >
            <MenuItem value="scheduled">Scheduled</MenuItem>
            <MenuItem value="in_progress">In Progress</MenuItem>
            <MenuItem value="completed">Completed</MenuItem>
          </Select>
        </FormControl>
      </Grid>
      <Grid item xs={12} sm={4}>
        <FormControlLabel
          control={
            <Switch
              checked={tournament.is_hidden ?? false}
              onChange={(e) => setTournament(prev => ({ ...prev, is_hidden: e.target.checked }))}
            />
          }
          label="Hide from public listings"
        />
        <Typography variant="caption" color="text.secondary" display="block">
          Hides this tournament from player dashboards and the tournaments page.
        </Typography>
      </Grid>
    </Grid>
  );

  const renderTeamConfiguration = () => (
    <Grid container spacing={3}>
      <Grid item xs={12} sm={4}>
        <TextField
          label="Roster Size"
          type="number"
          inputProps={{ min: 2, max: 24 }}
          value={teamConfig.team_size ?? ''}
          onChange={(e) => handleTeamConfigChange('team_size', Number(e.target.value))}
          fullWidth
          required
          error={!!getFieldError('team_config.team_size')}
          helperText={getFieldError('team_config.team_size') || 'Players per team roster (e.g., 12)'}
        />
      </Grid>
      <Grid item xs={12} sm={4}>
        <TextField
          label="Total Teams"
          type="number"
          inputProps={{ min: 2 }}
          value={teamConfig.total_teams ?? 2}
          onChange={(e) => handleTeamConfigChange('total_teams', Number(e.target.value))}
          fullWidth
          required
          error={!!getFieldError('team_config.total_teams')}
          helperText={getFieldError('team_config.total_teams')}
        />
      </Grid>
      <Grid item xs={12} sm={4}>
        <FormControl fullWidth required error={!!getFieldError('team_config.roster_type')}>
          <InputLabel id="roster-type-label">Roster Type</InputLabel>
          <Select
            labelId="roster-type-label"
            value={teamConfig.roster_type || 'fixed'}
            label="Roster Type"
            onChange={(e) => handleTeamConfigChange('roster_type', e.target.value)}
          >
            {ROSTER_TYPES.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>
          {getFieldError('team_config.roster_type') && (
            <FormHelperText>{getFieldError('team_config.roster_type')}</FormHelperText>
          )}
        </FormControl>
      </Grid>
      <Grid item xs={12}>
        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 'bold' }}>
          Points to Win Configuration
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Configure the points needed to win the tournament. For Team Cup events, the defending champion may need fewer points.
        </Typography>
      </Grid>
      <Grid item xs={12} sm={4}>
        <TextField
          label="Total Points Available"
          type="number"
          inputProps={{ min: 1, step: 0.5 }}
          value={teamConfig.total_points_available || ''}
          onChange={(e) => handleTeamConfigChange('total_points_available', e.target.value)}
          fullWidth
          helperText="Total points across all matches (e.g., 28)"
        />
      </Grid>
      <Grid item xs={12} sm={4}>
        <TextField
          label="Points to Win (Challenger)"
          type="number"
          inputProps={{ min: 1, step: 0.5 }}
          value={teamConfig.default_points_to_win || ''}
          onChange={(e) => handleTeamConfigChange('default_points_to_win', e.target.value)}
          fullWidth
          helperText="Points needed to win (e.g., 15)"
        />
      </Grid>
      <Grid item xs={12} sm={4}>
        <TextField
          label="Defending Champ Advantage"
          type="number"
          inputProps={{ min: 0, max: 2, step: 0.5 }}
          value={teamConfig.defending_champion_advantage || ''}
          onChange={(e) => handleTeamConfigChange('defending_champion_advantage', e.target.value)}
          fullWidth
          helperText="Points fewer needed (e.g., 1 = needs 14)"
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          label="Last Year's Champion"
          value={teamConfig.last_champion || ''}
          onChange={(e) => handleTeamConfigChange('last_champion', e.target.value)}
          fullWidth
          helperText="Name of the defending champion team (for reference when setting up teams)"
          placeholder="e.g., Team Alpha"
        />
      </Grid>
      <Grid item xs={12}>
        <Divider sx={{ my: 2 }} />
      </Grid>
      <Grid item xs={12}>
        <TextField
          label="Points Rule (JSON)"
          multiline
          rows={4}
          value={teamConfig.points_rule || ''}
          onChange={(e) => handleTeamConfigChange('points_rule', e.target.value)}
          fullWidth
          error={!!getFieldError('team_config.points_rule')}
          helperText={getFieldError('team_config.points_rule') || 'Optional: leave blank to use default 1 point per match.'}
        />
      </Grid>
      <Grid item xs={12}>
        <FormControlLabel
          control={(
            <Switch
              checked={teamConfig.allow_substitutions ?? false}
              onChange={(e) => handleTeamConfigChange('allow_substitutions', e.target.checked)}
            />
          )}
          label="Allow substitutions between sessions"
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          label="Notes"
          multiline
          rows={3}
          value={teamConfig.notes || ''}
          onChange={(e) => handleTeamConfigChange('notes', e.target.value)}
          fullWidth
        />
      </Grid>
    </Grid>
  );

  const isNetScoring = tournament.scoring_type === 'net';

  const renderIndividualConfiguration = () => (
    <Grid container spacing={3}>
      <Grid item xs={12} sm={6}>
        <TextField
          label="Tee Time Interval (minutes)"
          type="number"
          value={individualConfig.tee_time_interval_minutes || ''}
          onChange={(e) => handleIndividualConfigChange('tee_time_interval_minutes', e.target.value)}
          fullWidth
          error={!!getFieldError('individual_config.tee_time_interval_minutes')}
          helperText={getFieldError('individual_config.tee_time_interval_minutes')}
        />
      </Grid>
      <Grid item xs={12} sm={6}>
        <TextField
          label="Cut Line"
          type="number"
          value={individualConfig.cut_line || ''}
          onChange={(e) => handleIndividualConfigChange('cut_line', e.target.value)}
          fullWidth
          error={!!getFieldError('individual_config.cut_line')}
          helperText={getFieldError('individual_config.cut_line')}
        />
      </Grid>
      {isNetScoring && (
        <Grid item xs={12} sm={6}>
          <TextField
            label="Max Handicap Cap"
            type="number"
            inputProps={{ min: 1 }}
            value={individualConfig.max_handicap || ''}
            onChange={(e) => handleIndividualConfigChange('max_handicap', e.target.value)}
            fullWidth
            helperText={`Max strokes any player can receive (${individualConfig.hole_count === '9' ? '9-hole' : '18-hole'}). Leave blank for no cap.`}
          />
        </Grid>
      )}
      <Grid item xs={12}>
        <TextField
          label="Handicap Adjustment Rule"
          value={individualConfig.handicap_adjustment_rule || ''}
          onChange={(e) => handleIndividualConfigChange('handicap_adjustment_rule', e.target.value)}
          fullWidth
        />
      </Grid>
      <Grid item xs={12}>
        <TextField
          label="Notes"
          multiline
          rows={3}
          value={individualConfig.notes || ''}
          onChange={(e) => handleIndividualConfigChange('notes', e.target.value)}
          fullWidth
        />
      </Grid>
    </Grid>
  );

  const renderScheduleStep = () => (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="subtitle1">Tournament Days & Sessions</Typography>
        <Button startIcon={<AddCircleOutline />} variant="outlined" onClick={addDay}>
          Add Day
        </Button>
      </Box>
      {getFieldError('schedule') && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {getFieldError('schedule')}
        </Alert>
      )}
      {schedule.length === 0 ? (
        <Typography color="text.secondary">No days added yet.</Typography>
      ) : (
        schedule.map((day, dayIndex) => (
          <Paper key={dayIndex} variant="outlined" sx={{ p: 2, mb: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
              <Typography variant="subtitle2">Day {day.day_number}</Typography>
              <Tooltip title="Remove day">
                <span>
                  <IconButton color="error" onClick={() => removeDay(dayIndex)}>
                    <DeleteIcon />
                  </IconButton>
                </span>
              </Tooltip>
            </Box>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Day Number"
                  type="number"
                  value={day.day_number}
                  onChange={(e) => updateDayField(dayIndex, 'day_number', Number(e.target.value))}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={4}>
                <LocalizationProvider dateAdapter={AdapterDateFns}>
                  <DatePicker
                    label="Date"
                    value={parseDateLocal(day.date)}
                    onChange={(date) => updateDayField(dayIndex, 'date', date)}
                    slotProps={{
                      textField: {
                        fullWidth: true,
                        error: !!getFieldError(`schedule.day_${dayIndex}.date`),
                        helperText: getFieldError(`schedule.day_${dayIndex}.date`),
                      },
                    }}
                  />
                </LocalizationProvider>
              </Grid>
              <Grid item xs={12} sm={4}>
                <TextField
                  label="Sessions"
                  value={day.sessions.length}
                  InputProps={{ readOnly: true }}
                  fullWidth
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <FormControl fullWidth>
                  <InputLabel id={`course-select-${dayIndex}`}>Course</InputLabel>
                  <Select
                    labelId={`course-select-${dayIndex}`}
                    value={day.course_id || ''}
                    label="Course"
                    onChange={(e) => updateDayField(dayIndex, 'course_id', e.target.value as string)}
                  >
                    <MenuItem value="">
                      <em>Use tournament course</em>
                    </MenuItem>
                    {courses.map((course) => (
                      <MenuItem key={course.id} value={course.id}>
                        {course.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <Divider sx={{ my: 1 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                  <Typography variant="subtitle2">Sessions</Typography>
                  <Button size="small" startIcon={<AddCircleOutline />} onClick={() => addSession(dayIndex)}>
                    Add Session
                  </Button>
                </Box>
                {getFieldError(`schedule.day_${dayIndex}.sessions`) && (
                  <FormHelperText error>{getFieldError(`schedule.day_${dayIndex}.sessions`)}</FormHelperText>
                )}
                {day.sessions.length === 0 ? (
                  <Typography color="text.secondary">No sessions yet.</Typography>
                ) : (
                  day.sessions.map((session, sessionIndex) => (
                    <Paper key={sessionIndex} variant="outlined" sx={{ p: 2, mt: 2 }}>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={3}>
                          <TextField
                            label="Session Name"
                            value={session.name}
                            onChange={(e) => updateSessionField(dayIndex, sessionIndex, 'name', e.target.value)}
                            fullWidth
                            error={!!getFieldError(`schedule.day_${dayIndex}.session_${sessionIndex}.name`)}
                            helperText={getFieldError(`schedule.day_${dayIndex}.session_${sessionIndex}.name`)}
                          />
                        </Grid>
                        <Grid item xs={12} sm={3}>
                          <FormControl fullWidth error={!!getFieldError(`schedule.day_${dayIndex}.session_${sessionIndex}.match_format`)}>
                            <InputLabel id={`match-format-${dayIndex}-${sessionIndex}`}>Match Format</InputLabel>
                            <Select
                              labelId={`match-format-${dayIndex}-${sessionIndex}`}
                              value={session.match_format}
                              label="Match Format"
                              onChange={(e) =>
                                updateSessionField(dayIndex, sessionIndex, 'match_format', e.target.value as string)
                              }
                            >
                              {MATCH_FORMAT_OPTIONS.map((option) => (
                                <MenuItem key={option.value} value={option.value}>
                                  {option.label}
                                </MenuItem>
                              ))}
                            </Select>
                            {getFieldError(`schedule.day_${dayIndex}.session_${sessionIndex}.match_format`) && (
                              <FormHelperText>
                                {getFieldError(`schedule.day_${dayIndex}.session_${sessionIndex}.match_format`)}
                              </FormHelperText>
                            )}
                          </FormControl>
                        </Grid>
                        <Grid item xs={12} sm={2}>
                          <TextField
                            label="Max Matches"
                            type="number"
                            value={session.max_matches || ''}
                            onChange={(e) => updateSessionField(dayIndex, sessionIndex, 'max_matches', e.target.value)}
                            fullWidth
                          />
                        </Grid>
                        <Grid item xs={12} sm={2}>
                          <TextField
                            label="Points / Match"
                            type="number"
                            value={session.points_per_match || '1'}
                            onChange={(e) => updateSessionField(dayIndex, sessionIndex, 'points_per_match', e.target.value)}
                            fullWidth
                          />
                        </Grid>
                        <Grid item xs={12} sm={2}>
                          <FormControlLabel
                            control={(
                              <Switch
                                checked={session.is_team_format ?? true}
                                onChange={(e) => updateSessionField(dayIndex, sessionIndex, 'is_team_format', e.target.checked)}
                              />
                            )}
                            label="Team Format"
                          />
                          <Tooltip title="Remove session">
                            <span>
                              <IconButton color="error" onClick={() => removeSession(dayIndex, sessionIndex)}>
                                <DeleteIcon />
                              </IconButton>
                            </span>
                          </Tooltip>
                        </Grid>
                      </Grid>
                    </Paper>
                  ))
                )}
              </Grid>
            </Grid>
          </Paper>
        ))
      )}
    </Box>
  );

  const renderConfigurationStep = () => (
    <Box>
      {formatCategory === 'team' ? renderTeamConfiguration() : renderIndividualConfiguration()}
    </Box>
  );

  const renderStepContent = () => {
    switch (activeStep) {
      case 0:
        return renderBasicsStep();
      case 1:
        return renderConfigurationStep();
      case 2:
        return renderScheduleStep();
      default:
        return null;
    }
  };

  if (fetchingData) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h5" component="h1">
          {isEditMode ? 'Edit Tournament' : 'Create Tournament'}
        </Typography>
      </Box>

      {submitError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          <AlertTitle>Error</AlertTitle>
          {submitError}
        </Alert>
      )}

      <Paper elevation={2} sx={{ p: 3 }}>
        {isEditMode && (
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mb: 2 }}>
            <Stack direction="row" spacing={1}>
              {id && formatCategory !== 'team' && (
                <Button
                  variant="outlined"
                  disabled={cupActionLoading}
                  onClick={() => navigate(`/admin/tournaments/${id}/rounds`)}
                >
                  Manage Rounds
                </Button>
              )}
              {tournament.scoring_type === 'scramble_6' && (
                <Button
                  variant="outlined"
                  disabled={cupActionLoading}
                  onClick={handleImportSeasonTeams}
                >
                  Import Season Teams
                </Button>
              )}
              {formatCategory === 'team' && (
                <>
                  <Button
                    variant="outlined"
                    disabled={cupActionLoading}
                    onClick={handleGenerateCupMatches}
                  >
                    Generate Cup Matches
                  </Button>
                  <Button
                    variant="outlined"
                    disabled={cupActionLoading}
                    onClick={handleRecordCupPoints}
                  >
                    Record Points
                  </Button>
                </>
              )}
            </Stack>
          </Box>
        )}
        <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 4 }}>
          {steps.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {renderStepContent()}

        <Divider sx={{ my: 3 }} />
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Button variant="outlined" onClick={() => navigate('/admin/tournaments')} disabled={loading}>
            Cancel
          </Button>
          <Box>
            <Button onClick={handleBack} disabled={activeStep === 0 || loading} sx={{ mr: 1 }}>
              Back
            </Button>
            {activeStep === steps.length - 1 ? (
              <Button
                variant="contained"
                color="primary"
                onClick={handleSubmit}
                disabled={loading}
                startIcon={loading ? <CircularProgress size={20} /> : null}
              >
                {isEditMode ? 'Save Changes' : 'Create Tournament'}
              </Button>
            ) : (
              <Button variant="contained" onClick={handleNext}>
                Next
              </Button>
            )}
          </Box>
        </Box>
      </Paper>
    </Box>
  );
};

export default TournamentForm;
