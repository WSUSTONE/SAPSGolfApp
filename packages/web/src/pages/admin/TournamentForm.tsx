import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  CircularProgress,
  Divider,
  Alert,
  AlertTitle,
  Stepper,
  Step,
  StepLabel,
} from '@mui/material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { useAdmin } from '../../contexts/AdminContext';
import { useDebugLogger } from '../../contexts/DebugLoggingContext';
import {
  Tournament,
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
import {
  TeamConfigState,
  IndividualConfigState,
  ScheduleDayState,
  ScheduleSessionState,
  DEFAULT_TOURNAMENT,
  FORMAT_SUBTYPE_OPTIONS,
} from './tournament-form/types';
import BasicsStep from './tournament-form/BasicsStep';
import ConfigurationStep from './tournament-form/ConfigurationStep';
import ScheduleStep from './tournament-form/ScheduleStep';
import CupActions from './tournament-form/CupActions';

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
    scramble_percentages: [],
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
  const isHorseRace = tournament.format_subtype === 'horse_race';
  const isNetScoring = tournament.scoring_type === 'net';

  const courseSelectValue = useMemo(() => {
    const selected = tournament.course_id;
    if (!selected) return '';
    return courses.some((course) => course.id === selected) ? selected : '';
  }, [tournament.course_id, courses]);

  const steps = useMemo(() => {
    // Horse Race has its own dedicated setup page (sessions/rounds/teams/scoring)
    // managed from TournamentDetails — skip the Team Cup Schedule step.
    if (isHorseRace) return ['Basics & Format', 'Configuration'];
    return formatCategory === 'team'
      ? ['Basics & Format', 'Configuration', 'Schedule']
      : ['Basics & Format', 'Configuration'];
  }, [formatCategory, isHorseRace]);

  // Fetch seasons and courses for dropdowns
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

        // Only apply the default season on new tournaments (create mode). Use
        // the functional updater to read prev.season_id so a racing fetchTournament
        // that already loaded a real season_id doesn't get overwritten.
        if (seasonsData?.length) {
          setTournament((prev) => {
            if (prev.season_id) return prev;
            return { ...prev, season_id: seasonsData[0].id };
          });
        }
      } catch (error) {
        console.error('Error fetching dropdown data:', error);
      }
    };

    fetchData();
  }, [supabase]);

  // Clamp activeStep if steps shrink (e.g. switching from team to individual)
  useEffect(() => {
    if (activeStep > steps.length - 1) {
      setActiveStep(steps.length - 1);
    }
  }, [steps, activeStep]);

  // Load existing tournament in edit mode
  useEffect(() => {
    if (!isEditMode || !id) return;
    console.log('[TournamentForm] Loading tournament for edit:', id);
    const fetchTournament = async () => {
      setFetchingData(true);
      try {
        const { data, error } = await supabase.from('tournaments').select('*').eq('id', id).single();
        console.log('[TournamentForm] Raw DB data:', data);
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
          is_registration_open: (data as any).is_registration_open ?? false,
          registration_deadline: (data as any).registration_deadline ?? undefined,
          max_participants: (data as any).max_participants ?? undefined,
          entry_fee: (data as any).entry_fee ?? undefined,
          uses_draft: (data as any).uses_draft ?? false,
        };
        logger('[fetchTournament] Loaded normalized data:', normalized);
        logger('[fetchTournament] Registration fields:', {
          is_registration_open: normalized.is_registration_open,
          registration_deadline: normalized.registration_deadline,
          max_participants: normalized.max_participants,
          entry_fee: normalized.entry_fee,
        });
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
              scramble_percentages: ((individual_config as any).scramble_percentages ?? []).map(
                (p: number) => Math.round(p * 100).toString()
              ),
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
              course_id: day.course_id ?? normalized.course_id ?? '',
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

  // --- Validation ---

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
      if (!tournament.scoring_type && tournament.format_subtype !== 'team_cup_play') {
        newErrors.scoring_type = 'Scoring type is required';
      }
      if (!tournament.format_category) newErrors.format_category = 'Format category required';
      if (!tournament.format_subtype) newErrors.format_subtype = 'Format subtype required';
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
          } catch {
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

  // --- Handlers ---

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement> | SelectChangeEvent<unknown>
  ) => {
    const target = e.target as HTMLInputElement | { name?: string; value?: unknown; checked?: boolean; type?: string };
    const { name } = target;
    if (!name) return;
    clearFieldError(name);

    // Handle Switch/checkbox (use checked) vs other inputs (use value)
    const isCheckbox = target.type === 'checkbox';
    const rawValue = isCheckbox ? target.checked : target.value;

    // Convert number fields
    let value: unknown = rawValue;
    if (name === 'max_participants' || name === 'entry_fee' || name === 'team_size') {
      value = rawValue === '' ? undefined : Number(rawValue);
    }

    setTournament((prev) => {
      if (name === 'scoring_type') {
        const scoringType = value as Tournament['scoring_type'];
        const teamSizeValue = ScoringTypeRequiresTeams(scoringType)
          ? ScoringTypeTeamSize[scoringType] || prev.team_size
          : undefined;
        if (teamSizeValue) {
          setTeamConfig((config) => ({ ...config, team_size: teamSizeValue }));
        }
        const isScrambleType = scoringType === 'scramble_2' || scoringType === 'scramble_4' || scoringType === 'scramble_6';
        const excludeFromIndex = isScrambleType ? true : prev.exclude_from_index;
        const autoSubtype =
          isScrambleType ? 'scramble' :
          scoringType === 'best_3_of_4_net' ? 'best_3_of_4' :
          scoringType === 'horse_race' ? 'horse_race' :
          prev.format_subtype;
        return {
          ...prev,
          scoring_type: scoringType,
          team_size: teamSizeValue ?? prev.team_size,
          exclude_from_index: excludeFromIndex,
          format_subtype: autoSubtype,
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
        return { ...prev, format_subtype: value as TournamentFormatSubtype };
      }

      return { ...prev, [name]: value };
    });
  };

  const handleDateChange = (name: string, date: Date | null) => {
    clearFieldError(name);
    logger('[handleDateChange]', name, date);
    setTournament((prev) => ({ ...prev, [name]: date ? formatDateForDB(date) || '' : undefined }));
  };

  const handleTeamSizeInput = (value: string) => {
    clearFieldError('team_size');
    if (value === '') {
      setTournament((prev) => ({ ...prev, team_size: undefined }));
      return;
    }
    const numeric = Number(value);
    if (Number.isNaN(numeric)) return;
    setTournament((prev) => ({ ...prev, team_size: Math.max(2, Math.min(6, numeric)) }));
  };

  const handleTeamConfigChange = (field: keyof TeamConfigState, value: string | number | boolean) => {
    clearFieldError(`team_config.${field}`);
    setTeamConfig((prev) => ({ ...prev, [field]: value === '' ? undefined : value }));
  };

  const handleIndividualConfigChange = (field: keyof IndividualConfigState, value: string) => {
    clearFieldError(`individual_config.${field}`);
    setIndividualConfig((prev) => ({ ...prev, [field]: value }));
  };

  // Schedule handlers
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
          return { ...day, date: formattedDate };
        }
        return { ...day, [field]: value };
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
          sessions: day.sessions
            .filter((_, sIdx) => sIdx !== sessionIndex)
            .map((session, sIdx) => ({ ...session, session_number: sIdx + 1 })),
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
            return { ...session, [field]: value };
          }),
        };
      })
    );
  };

  // Cup action handlers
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

  // --- Persistence ---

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
    const isScrambleType = tournament.scoring_type === 'scramble_2'
      || tournament.scoring_type === 'scramble_4'
      || tournament.scoring_type === 'scramble_6';
    const parsedPercentages = (individualConfig.scramble_percentages ?? [])
      .map((p) => (p === undefined || p === '' ? NaN : Number(p) / 100));
    const hasValidPercentages = isScrambleType
      && parsedPercentages.length > 0
      && parsedPercentages.every((p) => !Number.isNaN(p));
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
      scramble_percentages: hasValidPercentages ? parsedPercentages : null,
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
    console.log('[TournamentForm] handleSubmit called');
    setSubmitError(null);
    if (!validateAll()) {
      console.log('[TournamentForm] Validation failed');
      return;
    }
    setLoading(true);
    try {
      if (!adminService) throw new Error('Admin service not initialized yet.');
      console.log('[TournamentForm] isEditMode:', isEditMode, 'id:', id);
      if (isEditMode && id) {
        const updatePayload: Record<string, unknown> = {
          name: tournament.name?.trim(),
          season_id: tournament.season_id,
          start_date: tournament.start_date,
          end_date: tournament.end_date,
          status: tournament.status,
          scoring_type: tournament.scoring_type,
          format_category: formatCategory,
          format_subtype: tournament.format_subtype,
          is_hidden: tournament.is_hidden ?? false,
        };
        if (tournament.exclude_from_index !== undefined) {
          updatePayload.exclude_from_index = tournament.exclude_from_index;
        }
        if (tournament.description?.trim()) {
          updatePayload.description = tournament.description.trim();
        }
        if (tournament.team_size) {
          updatePayload.team_size = tournament.team_size;
        }
        if (tournament.course_id) {
          updatePayload.course_id = tournament.course_id;
        }
        updatePayload.is_registration_open = tournament.is_registration_open ?? false;
        updatePayload.registration_deadline = tournament.registration_deadline || null;
        updatePayload.max_participants = tournament.max_participants || null;
        updatePayload.entry_fee = tournament.entry_fee ?? null;

        console.log('[TournamentForm] Saving - tournament state:', tournament);
        console.log('[TournamentForm] updatePayload:', updatePayload);
        console.log('[TournamentForm] Registration values being saved:', {
          is_registration_open: updatePayload.is_registration_open,
          registration_deadline: updatePayload.registration_deadline,
          max_participants: updatePayload.max_participants,
          entry_fee: updatePayload.entry_fee,
        });
        console.log('[TournamentForm] Calling admin_update_tournament RPC');
        const { data: updateData, error } = await (supabase as any).rpc('admin_update_tournament', {
          p_tournament_id: id,
          p_name: tournament.name?.trim(),
          p_season_id: tournament.season_id,
          p_start_date: tournament.start_date,
          p_end_date: tournament.end_date,
          p_status: tournament.status,
          p_scoring_type: tournament.scoring_type,
          p_format_category: formatCategory,
          p_format_subtype: tournament.format_subtype,
          p_is_registration_open: tournament.is_registration_open ?? false,
          p_registration_deadline: tournament.registration_deadline || null,
          p_max_participants: tournament.max_participants || null,
          p_entry_fee: tournament.entry_fee ?? null,
          p_description: tournament.description?.trim() || null,
          p_team_size: tournament.team_size || null,
          p_course_id: tournament.course_id || null,
          p_is_hidden: tournament.is_hidden ?? false,
          p_exclude_from_index: tournament.exclude_from_index ?? false,
        });
        console.log('[TournamentForm] RPC response:', updateData);
        if (error) {
          console.log('[TournamentForm] RPC error:', error);
          throw error;
        }
        console.log('[TournamentForm] Update successful');

        await persistExtendedData(id);
        // uses_draft isn't part of admin_update_tournament; persist it via its
        // own admin RPC (a raw table update is blocked for the admin role).
        const { error: draftErr } = await (supabase as any).rpc('admin_set_tournament_uses_draft', {
          p_tournament_id: id,
          p_uses_draft: !!tournament.uses_draft,
        });
        if (draftErr) throw draftErr;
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
          is_registration_open: tournament.is_registration_open ?? false,
          registration_deadline: tournament.registration_deadline || undefined,
          max_participants: tournament.max_participants || undefined,
          entry_fee: tournament.entry_fee ?? undefined,
          team_config: sanitizeTeamConfig(),
          individual_config: sanitizeIndividualConfig(),
          schedule: formatCategory === 'team' ? sanitizeSchedule() : undefined,
        };

        const result = await adminService.createTournament(payload);
        if (!result.success || !result.data) {
          throw result.error || new Error('Failed to create tournament');
        }
        // uses_draft isn't part of create_tournament; persist it via its admin RPC.
        const newTournamentId = (result.data as any)?.id;
        if (newTournamentId && tournament.uses_draft) {
          const { error: draftErr } = await (supabase as any).rpc('admin_set_tournament_uses_draft', {
            p_tournament_id: newTournamentId,
            p_uses_draft: true,
          });
          if (draftErr) throw draftErr;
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

  // --- Step renderer ---

  const renderStepContent = () => {
    switch (activeStep) {
      case 0:
        return (
          <BasicsStep
            tournament={tournament}
            errors={errors}
            seasons={seasons}
            courses={courses}
            formatCategory={formatCategory}
            isTeamCup={isTeamCup}
            courseSelectValue={courseSelectValue}
            individualConfig={individualConfig}
            setIndividualConfig={setIndividualConfig}
            onInputChange={handleInputChange}
            onDateChange={handleDateChange}
            onTeamSizeInput={handleTeamSizeInput}
          />
        );
      case 1:
        return (
          <ConfigurationStep
            formatCategory={formatCategory}
            teamConfig={teamConfig}
            individualConfig={individualConfig}
            errors={errors}
            isNetScoring={isNetScoring}
            usesDraft={!!tournament.uses_draft}
            onUsesDraftChange={(v) => setTournament((prev) => ({ ...prev, uses_draft: v }))}
            onTeamConfigChange={handleTeamConfigChange}
            onIndividualConfigChange={handleIndividualConfigChange}
          />
        );
      case 2:
        return (
          <ScheduleStep
            schedule={schedule}
            courses={courses}
            errors={errors}
            onAddDay={addDay}
            onRemoveDay={removeDay}
            onUpdateDayField={updateDayField}
            onAddSession={addSession}
            onRemoveSession={removeSession}
            onUpdateSessionField={updateSessionField}
          />
        );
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
        {isEditMode && id && (
          <CupActions
            tournamentId={id}
            formatCategory={formatCategory}
            scoringType={tournament.scoring_type}
            loading={cupActionLoading}
            onManageRounds={() => navigate(`/admin/tournaments/${id}/rounds`)}
            onImportSeasonTeams={handleImportSeasonTeams}
            onGenerateCupMatches={handleGenerateCupMatches}
            onRecordCupPoints={handleRecordCupPoints}
          />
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
