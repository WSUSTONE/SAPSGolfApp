import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  Chip,
  CircularProgress,
  Divider,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Avatar,
  Tooltip,
  useMediaQuery,
  useTheme,
  IconButton,
  Popover,
} from '@mui/material';
import {
  Event as EventIcon,
  PersonOutline as PersonIcon,
  Groups as GroupsIcon,
  EmojiEvents as TrophyIcon,
  DateRange as DateIcon,
  Place as PlaceIcon,
  Palette as PaletteIcon,
  Circle as CircleIcon,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { 
  AdminService,
  Tournament as SharedTournament, 
  TournamentPlayer as SharedTournamentPlayer, 
  TournamentTeam as SharedTournamentTeam, 
  TournamentRound as SharedTournamentRound,
  TournamentDaySchedule,
  TournamentSessionMatch,
  ScoringTypeLabels,
  parseDateLocal,
  getMatchFormatLabel,
  computeTournamentStatus,
} from '@saps-golf/core';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

type SessionProjection = {
  dayNumber: number;
  sessionNumber: number;
  sessionName: string;
  matchFormat: string;
  multiplier: number;
  courseId: string;
  courseName: string;
  slope: number;
  rating: number | null;
  par: number;
};

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`tournament-tabpanel-${index}`}
      aria-labelledby={`tournament-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>
          {children}
        </Box>
      )}
    </div>
  );
}

const TournamentDetails = () => {
  const theme = useTheme();
  const fallbackTeamColors = useMemo(
    () => [
      theme.palette.primary.main,
      theme.palette.secondary.main,
      theme.palette.success.main,
      theme.palette.warning.main,
      theme.palette.error.main,
      theme.palette.info.main,
    ],
    [theme]
  );
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const navigate = useNavigate();
  const supabase = useSupabase();
  const adminService = useMemo(() => new AdminService(supabase), [supabase]);
  const { id } = useParams<{ id: string }>();
  const { isAdmin: hasAdminRole, adminModeEnabled, player: authPlayer } = useAuth();
  const logger = useDebugLogger('tournaments', 'TournamentDetails');
  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<SharedTournament | null>(null);
  const [players, setPlayers] = useState<SharedTournamentPlayer[]>([]);
  const [teams, setTeams] = useState<SharedTournamentTeam[]>([]);
  const [rounds, setRounds] = useState<SharedTournamentRound[]>([]);
  // roundId -> set of teamIds assigned to that round
  const [roundTeamIds, setRoundTeamIds] = useState<Record<string, string[]>>({});
  // roundId -> (teamId -> tee_time)
  const [roundTeamTeeTimes, setRoundTeamTeeTimes] = useState<Record<string, Record<string, string>>>({});
  const [schedule, setSchedule] = useState<TournamentDaySchedule[]>([]);
  const [sessionMatches, setSessionMatches] = useState<Record<string, TournamentSessionMatch[]>>({});
  const [teamPoints, setTeamPoints] = useState<Record<string, number>>({});
  const [playerPoints, setPlayerPoints] = useState<Record<string, { points: number; teamId: string | null }>>({});
  const [matchResults, setMatchResults] = useState<Record<string, any>>({});
  const [courseTees, setCourseTees] = useState<Record<string, { slope: number; rating: number; par_total: number; name: string; courseName: string }>>({});
  const [allCourseTees, setAllCourseTees] = useState<Record<string, Array<{ slope: number; rating: number; par_total: number; name: string; courseName: string }>>>({});
  // Map: teeId -> { slope, rating, par_total, name } for looking up tee by ID
  const [teesById, setTeesById] = useState<Record<string, { slope: number; rating: number; par_total: number; name: string }>>({});
  const [tabValue, setTabValue] = useState(0);
  const [colorPickerAnchor, setColorPickerAnchor] = useState<HTMLElement | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [pendingColor, setPendingColor] = useState<string>(fallbackTeamColors[0]);
  
  // Check if this is a Team Cup tournament (has sessions)
  const isTeamCupTournament = tournament?.format_subtype === 'team_cup_play';
  // Use admin mode toggle instead of local admin state
  const isAdmin = hasAdminRole && adminModeEnabled;

  const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const formatTeeTime = (time: string | null | undefined) => {
    if (!time) return 'TBD';
    try {
      const [hours, minutes] = time.split(':').map(Number);
      const period = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours % 12 || 12;
      return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
    } catch {
      return time;
    }
  };

  const myTeamId = useMemo(
    () => players.find((p) => p.player_id === authPlayer?.id)?.team_id ?? null,
    [players, authPlayer?.id]
  );

  const getRoundTeeTimeDisplay = useCallback((roundId: string) => {
    const assigned = roundTeamIds[roundId] || [];
    const teeTimes = roundTeamTeeTimes[roundId] || {};

    if (myTeamId) {
      if (assigned.length > 0 && !assigned.includes(myTeamId)) {
        return '—';
      }
      return formatTeeTime(teeTimes[myTeamId]);
    }

    const entries = Object.entries(teeTimes).filter(([, teeTime]) => Boolean(teeTime));
    if (entries.length === 0) return 'TBD';

    const preview = entries
      .slice(0, 2)
      .map(([teamId, teeTime]) => {
        const teamName = teams.find((t) => t.id === teamId)?.name || 'Team';
        return `${teamName}: ${formatTeeTime(teeTime)}`;
      })
      .join(' • ');

    return entries.length > 2 ? `${preview} +${entries.length - 2} more` : preview;
  }, [myTeamId, roundTeamIds, roundTeamTeeTimes, teams]);

  const getTeamTeeTimeSummary = useCallback((teamId: string) => {
    const assigned = rounds
      .filter((round) => (roundTeamIds[round.id] || []).includes(teamId))
      .sort((a, b) => a.round_number - b.round_number);

    const withTimes = assigned
      .map((round) => {
        const teeTime = roundTeamTeeTimes[round.id]?.[teamId];
        if (!teeTime) return null;
        return `${round.name}: ${formatTeeTime(teeTime)}`;
      })
      .filter(Boolean) as string[];

    if (withTimes.length === 0) {
      return assigned.length > 0 ? 'TBD' : '—';
    }

    const preview = withTimes.slice(0, 2).join(' • ');
    return withTimes.length > 2 ? `${preview} +${withTimes.length - 2} more` : preview;
  }, [rounds, roundTeamIds, roundTeamTeeTimes]);

  // Get team color helper
  const getTeamColor = useCallback(
    (team: SharedTournamentTeam | undefined, fallbackIndex = 0) => {
      if ((team as any)?.color) return (team as any).color;
      const teamIndex = team ? teams.findIndex((t) => t.id === team.id) : fallbackIndex;
      const resolvedIndex = teamIndex >= 0 ? teamIndex : fallbackIndex;
      return fallbackTeamColors[resolvedIndex % fallbackTeamColors.length];
    },
    [teams, fallbackTeamColors]
  );

  // Handle team color update
  const handleColorChange = async (teamId: string, color: string) => {
    logger('Saving team color', { teamId, color });
    try {
      const { data, error } = await supabase.rpc('update_tournament_team_color', {
        p_team_id: teamId,
        p_color: color
      });
      
      if (error) {
        console.error('Failed to update team color:', error);
        return;
      }
      
      logger('Team color saved successfully', data);
      
      if (!(data as any)?.success) {
        console.error('Update failed:', (data as any)?.error);
        return;
      }
      
      // Update local state
      setTeams(prev => prev.map(t => t.id === teamId ? { ...t, color } as any : t));
      setColorPickerAnchor(null);
      setEditingTeamId(null);
    } catch (err) {
      console.error('Error updating team color:', err);
    }
  };

  // Admin status is now handled by AuthContext with admin mode toggle

  // Fetch tournament data
  useEffect(() => {
    const fetchTournamentData = async () => {
      if (!id) return;
      
      setLoading(true);
      try {
        // Get tournament details
        const tournamentResult = await adminService.getTournamentById(id);
        if (tournamentResult.success && tournamentResult.data) {
          setTournament(tournamentResult.data);

          // Get tournament players
          const playersResult = await adminService.getTournamentPlayers(id);
          if (playersResult.success) {
            setPlayers(playersResult.data || []);
          } else {
            logger('Error fetching tournament players', playersResult.error);
          }

          // Get tournament teams if this is a team tournament or Team Cup
          if (tournamentResult.data.format_subtype === 'team_cup_play' || 
              (tournamentResult.data.scoring_type !== 'net' && tournamentResult.data.scoring_type !== 'gross')) {
            const teamsResult = await adminService.getTournamentTeams(id);
            if (teamsResult.success) {
              setTeams(teamsResult.data || []);
            } else {
              logger('Error fetching tournament teams', teamsResult.error);
            }
          }

          // Get tournament rounds
          const roundsResult = await adminService.getTournamentRounds(id);
          if (roundsResult.success) {
            const fetchedRounds = roundsResult.data || [];
            setRounds(fetchedRounds);

            // Fetch round→team assignments so we can show Enter Score only for the player's round
            if (fetchedRounds.length > 0 && tournamentResult.data.scoring_type === 'scramble_6') {
              let { data: rtRows, error: rtRowsError } = await supabase
                .from('tournament_round_teams' as any)
                .select('round_id, team_id, tee_time')
                .in('round_id', fetchedRounds.map(r => r.id));

              if (rtRowsError) {
                const message = (rtRowsError as any)?.message || '';
                if (message.includes('tee_time')) {
                  const fallback = await supabase
                    .from('tournament_round_teams' as any)
                    .select('round_id, team_id')
                    .in('round_id', fetchedRounds.map(r => r.id));
                  rtRows = fallback.data;
                  rtRowsError = fallback.error;
                }
              }

              if (rtRowsError) {
                throw rtRowsError;
              }

              const map: Record<string, string[]> = {};
              const teeMap: Record<string, Record<string, string>> = {};
              for (const row of (rtRows ?? []) as any[]) {
                if (!map[row.round_id]) map[row.round_id] = [];
                map[row.round_id].push(row.team_id);

                if (row.tee_time) {
                  if (!teeMap[row.round_id]) teeMap[row.round_id] = {};
                  teeMap[row.round_id][row.team_id] = row.tee_time;
                }
              }
              setRoundTeamIds(map);
              setRoundTeamTeeTimes(teeMap);
            }
          } else {
            logger('Error fetching tournament rounds', roundsResult.error);
          }

          // For Team Cup tournaments, fetch schedule (days/sessions) and session matches
          if (tournamentResult.data.format_subtype === 'team_cup_play') {
            // Fetch tournament days with sessions and course info
            const { data: daysData } = await supabase
              .from('tournament_days')
              .select('*, course:courses(id, name), sessions:tournament_sessions(*, course:courses(id, name))')
              .eq('tournament_id', id)
              .order('day_number');
            
            if (daysData) {
              logger('Raw daysData', daysData);
              setSchedule(daysData as TournamentDaySchedule[]);
              
              // Collect all unique course IDs from days and sessions
              const courseIds = new Set<string>();
              for (const day of daysData as any[]) {
                logger('Day course', { course: day.course, course_id: day.course_id });
                if (day.course?.id) courseIds.add(day.course.id);
                // Also check direct course_id field
                if (day.course_id) courseIds.add(day.course_id);
                for (const session of day.sessions || []) {
                  logger('Session course', { course: session.course, course_id: session.course_id });
                  if (session.course?.id) courseIds.add(session.course.id);
                  // Also check direct course_id field
                  if (session.course_id) courseIds.add(session.course_id);
                }
              }
              logger('Collected courseIds', Array.from(courseIds));

              // Fetch tees and course names for all courses
              if (courseIds.size > 0) {
                // Fetch course names
                const { data: coursesData } = await supabase
                  .from('courses')
                  .select('id, name')
                  .in('id', Array.from(courseIds));
                const courseNameMap: Record<string, string> = {};
                for (const c of coursesData || []) {
                  courseNameMap[c.id] = c.name;
                }

                // Fetch tees via RPC (bypasses RLS)
                const { data: teesData, error: teesError } = await supabase
                  .rpc('get_tees_by_course_ids', { p_course_ids: Array.from(courseIds) });
                logger('Tees query result', { teesData, teesError, courseIds: Array.from(courseIds) });
                
                if (teesData) {
                  // Build map: courseId -> all tees for that course
                  const teesByCourse: Record<string, any[]> = {};
                  // Build map: teeId -> tee data (for looking up current values by ID)
                  const teeByIdMap: Record<string, { slope: number; rating: number; par_total: number; name: string }> = {};
                  
                  for (const tee of teesData) {
                    if (!teesByCourse[tee.course_id]) teesByCourse[tee.course_id] = [];
                    teesByCourse[tee.course_id].push(tee);
                    // Store by tee ID for direct lookup
                    teeByIdMap[tee.id] = {
                      slope: tee.slope,
                      rating: Number(tee.rating),
                      par_total: tee.par_total ?? 72,
                      name: tee.name,
                    };
                  }
                  
                  // Store all Green and Gold tees per course
                  const allTeesMap: Record<string, Array<{ slope: number; rating: number; par_total: number; name: string; courseName: string }>> = {};
                  const teeMap: Record<string, { slope: number; rating: number; par_total: number; name: string; courseName: string }> = {};
                  
                  for (const [courseId, tees] of Object.entries(teesByCourse)) {
                    // Filter to only Green and Gold tees, sorted by name
                    const relevantTees = tees
                      .filter((t: any) => ['green', 'gold'].includes(t.name?.toLowerCase()))
                      .sort((a: any, b: any) => a.name.localeCompare(b.name))
                      .map((t: any) => ({
                        slope: t.slope,
                        rating: Number(t.rating),
                        par_total: t.par_total ?? 72,
                        name: t.name,
                        courseName: courseNameMap[courseId] || 'Unknown',
                      }));
                    
                    if (relevantTees.length > 0) {
                      allTeesMap[courseId] = relevantTees;
                    }
                    
                    // Default tee for calculations (Green preferred)
                    const greenTee = tees.find((t: any) => t.name?.toLowerCase() === 'green');
                    const defaultTee = greenTee || tees[0];
                    if (defaultTee) {
                      teeMap[courseId] = {
                        slope: defaultTee.slope,
                        rating: Number(defaultTee.rating),
                        par_total: defaultTee.par_total ?? 72,
                        name: defaultTee.name,
                        courseName: courseNameMap[courseId] || 'Unknown',
                      };
                    }
                  }
                  setAllCourseTees(allTeesMap);
                  setCourseTees(teeMap);
                  setTeesById(teeByIdMap);
                  logger('Loaded tees by course', { teeMap, allTeesMap, teeByIdMap });
                }
              }

              // Fetch session matches for all sessions
              const sessionIds = daysData.flatMap((day: any) => 
                (day.sessions || []).map((s: any) => s.id)
              );
              
              if (sessionIds.length > 0) {
                const { data: matchesData } = await supabase
                  .from('tournament_session_matches')
                  .select('*')
                  .in('tournament_session_id', sessionIds)
                  .order('sequence_number');
                
                if (matchesData) {
                  // Group matches by session_id
                  const matchesBySession: Record<string, TournamentSessionMatch[]> = {};
                  for (const match of matchesData as TournamentSessionMatch[]) {
                    const sessionId = match.tournament_session_id;
                    if (!matchesBySession[sessionId]) {
                      matchesBySession[sessionId] = [];
                    }
                    matchesBySession[sessionId].push(match);
                  }
                  setSessionMatches(matchesBySession);

                  const matchIds = (matchesData as TournamentSessionMatch[]).map((m) => m.id);
                  if (matchIds.length > 0) {
                    const { data: resultsData } = await supabase
                      .from('tournament_match_results')
                      .select('session_match_id, home_team_points, away_team_points, winning_team_id, status, points_available')
                      .in('session_match_id', matchIds);
                    if (resultsData) {
                      const resultMap: Record<string, any> = {};
                      resultsData.forEach((result) => {
                        resultMap[result.session_match_id] = result;
                      });
                      setMatchResults(resultMap);
                    }
                  }
                }
              }

              // Fetch team and player points from tournament_player_points
              const { data: pointsData } = await supabase
                .from('tournament_player_points')
                .select('team_id, player_id, points')
                .eq('tournament_id', id);
              
              if (pointsData) {
                // Sum points by team
                const pointsByTeam: Record<string, number> = {};
                // Sum points by player
                const pointsByPlayer: Record<string, { points: number; teamId: string | null }> = {};
                
                for (const row of pointsData) {
                  if (row.team_id) {
                    pointsByTeam[row.team_id] = (pointsByTeam[row.team_id] || 0) + (row.points || 0);
                  }
                  if (row.player_id) {
                    if (!pointsByPlayer[row.player_id]) {
                      pointsByPlayer[row.player_id] = { points: 0, teamId: row.team_id };
                    }
                    pointsByPlayer[row.player_id].points += (row.points || 0);
                  }
                }
                setTeamPoints(pointsByTeam);
                setPlayerPoints(pointsByPlayer);
              }
            }
          }

        } else {
          logger('Error fetching tournament details', tournamentResult.error);
          setTournament(null);
        }
      } catch (error) {
        logger('Error fetching tournament data', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTournamentData();
  }, [id, adminService]);

  const formatDate = (dateString: string) => {
    const date = parseDateLocal(dateString);
    if (!date) return dateString;
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  // Get format multiplier for handicap calculation
  const getFormatMultiplier = useCallback((matchFormat: string): number => {
    switch (matchFormat) {
      case 'shamble':
        return 0.75;
      case 'best_ball':
      case 'fourball':
        return 0.85;
      case 'scramble':
        return 0.35; // Low player gets 35%, but we show individual
      case 'singles':
      case 'individual':
      default:
        return 1.0;
    }
  }, []);

  const renderSessionMatchResult = (matchId: string, homeName: string, awayName: string) => {
    const result = matchResults[matchId];
    if (!result) return null;

    const { home_team_points, away_team_points, status } = result;
    const hasPoints = typeof home_team_points === 'number' && typeof away_team_points === 'number';
    if (!hasPoints) return null;

    let label = `Tied ${home_team_points}-${away_team_points}`;
    if (home_team_points > away_team_points) {
      label = `${homeName || 'Home'} won ${home_team_points}-${away_team_points}`;
    } else if (away_team_points > home_team_points) {
      label = `${awayName || 'Away'} won ${away_team_points}-${home_team_points}`;
    }

    const statusPrefix = status === 'pending_confirmation' ? 'Pending confirmation • ' : '';

    return (
      <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontWeight: 600, color: status === 'pending_confirmation' ? 'warning.main' : 'success.main' }}>
        {statusPrefix}{label}
      </Typography>
    );
  };

  // Build session info for handicap projection table
  const sessionProjections = useMemo<SessionProjection[]>(() => {
    const projections: SessionProjection[] = [];

    logger('[Projection HCP] courseTees state', courseTees);

    schedule.forEach((day) => {
      day.sessions?.forEach((session) => {
        const matchFormat = session.match_format || 'individual';
        const multiplier = getFormatMultiplier(matchFormat);

        const courseId = session.course_id || day.course_id || '';
        const teeInfo = courseId ? courseTees[courseId] : undefined;
        const courseName =
          teeInfo?.courseName ?? (session as any).course?.name ?? (day as any).course?.name ?? 'Unknown';

        const slope = teeInfo?.slope ?? 113;
        const rating = teeInfo?.rating ?? null;
        const par = teeInfo?.par_total ?? 72;

        logger('[Projection HCP] Session course lookup', {
          courseId,
          courseName,
          hasTeeInfo: !!teeInfo,
          slope,
          rating,
        });

        projections.push({
          dayNumber: day.day_number,
          sessionNumber: session.session_number,
          sessionName: session.name || `Session ${session.session_number}`,
          matchFormat,
          multiplier,
          courseId,
          courseName,
          slope,
          rating,
          par,
        });
      });
    });

    logger(
      '[Projection HCP] Session summary',
      projections.map((p) => ({
        day: p.dayNumber,
        session: p.sessionNumber,
        format: p.matchFormat,
        course: p.courseName,
        slope: p.slope,
        rating: p.rating,
        par: p.par,
      }))
    );

    return projections;
  }, [courseTees, getFormatMultiplier, logger, schedule]);

  // Build a map of player tee assignments from session match metadata
  // Structure: { sessionId -> { playerId -> { slope, rating, par, teeName, teeId } } }
  // Uses tee_id to look up CURRENT values from teesById (not cached metadata values)
  const playerTeeAssignments = useMemo(() => {
    const assignments: Record<string, Record<string, { slope: number; rating: number; par: number; teeName: string; teeId: string | null }>> = {};
    
    for (const [sessionId, matches] of Object.entries(sessionMatches)) {
      if (!assignments[sessionId]) {
        assignments[sessionId] = {};
      }
      
      for (const match of matches) {
        const metadata = match.metadata as any;
        if (!metadata) continue;
        
        // Process home players - look up tee data from teesById using tee_id
        for (const p of metadata.home_players || []) {
          if (p.player_id && p.tee_id) {
            const currentTee = teesById[p.tee_id];
            if (currentTee) {
              assignments[sessionId][p.player_id] = {
                slope: currentTee.slope,
                rating: currentTee.rating,
                par: currentTee.par_total,
                teeName: currentTee.name,
                teeId: p.tee_id,
              };
            }
            // If tee not found in teesById, player will use session default
          }
        }
        
        // Process away players - look up tee data from teesById using tee_id
        for (const p of metadata.away_players || []) {
          if (p.player_id && p.tee_id) {
            const currentTee = teesById[p.tee_id];
            if (currentTee) {
              assignments[sessionId][p.player_id] = {
                slope: currentTee.slope,
                rating: currentTee.rating,
                par: currentTee.par_total,
                teeName: currentTee.name,
                teeId: p.tee_id,
              };
            }
            // If tee not found in teesById, player will use session default
          }
        }
      }
    }
    
    logger('[Projection HCP] Player tee assignments', assignments);
    return assignments;
  }, [sessionMatches, teesById]);

  // Also build a map to look up session ID by day/session number
  const sessionIdMap = useMemo(() => {
    const map: Record<string, string> = {}; // "dayNum-sessionNum" -> sessionId
    for (const day of schedule) {
      for (const session of day.sessions || []) {
        map[`${day.day_number}-${session.session_number}`] = session.id;
      }
    }
    return map;
  }, [schedule]);

  const getStatusChipColor = (status: SharedTournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'warning';
      case 'in_progress':
        return 'primary';
      case 'completed':
        return 'success';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: SharedTournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'Scheduled';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      default:
        return status;
    }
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
        <Button component={Link} to="/tournaments" sx={{ mt: 2 }}>
          Back to Tournaments
        </Button>
      </Box>
    );
  }

  const computedStatus = computeTournamentStatus(tournament.start_date, tournament.end_date);

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Box sx={{ 
        display: 'flex', 
        flexDirection: { xs: 'column', sm: 'row' },
        justifyContent: 'space-between', 
        alignItems: { xs: 'flex-start', sm: 'center' }, 
        gap: { xs: 1, sm: 2 },
        mb: { xs: 2, sm: 3 } 
      }}>
        <Box>
          <Typography 
            variant="h5" 
            component="h1" 
            sx={{ 
              display: 'flex', 
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
              fontSize: { xs: '1.25rem', sm: '1.5rem' }
            }}
          >
            <EventIcon sx={{ mr: 0.5, fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
            {tournament.name}
            <Chip
              label={getStatusLabel(computedStatus)}
              color={getStatusChipColor(computedStatus) as any}
              size="small"
            />
          </Typography>
          <Typography variant="subtitle1" color="text.secondary" sx={{ mt: 0.5, fontSize: { xs: '0.875rem', sm: '1rem' } }}>
            {tournament.season?.name}
          </Typography>
        </Box>
        {isAdmin && (
          <Button
            variant="outlined"
            component={Link}
            to={`/admin/tournaments/edit/${tournament.id}`}
            size={isMobile ? 'small' : 'medium'}
          >
            Edit Tournament
          </Button>
        )}
      </Box>

      <Paper elevation={2} sx={{ mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>
          <Box sx={{ 
            display: 'flex', 
            flexDirection: { xs: 'column', sm: 'row' },
            flexWrap: 'wrap', 
            gap: { xs: 1.5, sm: 3 }, 
            mb: 2 
          }}>
            <Box sx={{ display: 'flex', alignItems: 'center' }}>
              <DateIcon sx={{ mr: 1, color: 'primary.main', fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
              <Box>
                <Typography variant="body2" color="text.secondary">Dates</Typography>
                <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                  {formatDate(tournament.start_date)} - {formatDate(tournament.end_date)}
                </Typography>
              </Box>
            </Box>
            
            {!isTeamCupTournament && (
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <TrophyIcon sx={{ mr: 1, color: 'primary.main', fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                <Box>
                  <Typography variant="body2" color="text.secondary">Scoring Type</Typography>
                  <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>{ScoringTypeLabels[tournament.scoring_type]}</Typography>
                </Box>
              </Box>
            )}
            
            {tournament.course && !isTeamCupTournament && (
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <PlaceIcon sx={{ mr: 1, color: 'primary.main', fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                <Box>
                  <Typography variant="body2" color="text.secondary">Course</Typography>
                  <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>{tournament.course.name}</Typography>
                </Box>
              </Box>
            )}
          </Box>

          {tournament.description && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>{tournament.description}</Typography>
            </>
          )}
        </Box>
      </Paper>

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs 
            value={tabValue} 
            onChange={handleTabChange} 
            aria-label="tournament tabs"
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
          >
            <Tab label="Overview" id="tournament-tab-0" />
            <Tab label="Players" id="tournament-tab-1" />
            {teams.length > 0 && <Tab label="Teams" id="tournament-tab-2" />}
            {isTeamCupTournament ? (
              <Tab label="Schedule" id="tournament-tab-3" />
            ) : (
              <Tab label="Rounds" id="tournament-tab-3" />
            )}
          </Tabs>
        </Box>

        <TabPanel value={tabValue} index={0}>
          <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
            Tournament Overview
          </Typography>
          
          {/* Team Standings for Team Cup tournaments */}
          {isTeamCupTournament && teams.length === 2 && (
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
              <Typography 
                variant="h6" 
                gutterBottom 
                sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: 1, 
                  justifyContent: 'center',
                  fontSize: { xs: '1rem', sm: '1.25rem' }
                }}
              >
                <TrophyIcon color="primary" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                Team Standings
              </Typography>
              <Box sx={{ 
                display: 'flex', 
                justifyContent: 'center', 
                alignItems: 'center', 
                gap: { xs: 2, sm: 4 }, 
                py: { xs: 1, sm: 2 } 
              }}>
                {[...teams].sort((a, b) => (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)).map((team, idx) => {
                  const teamColor = getTeamColor(team, idx);
                  return (
                    <Box key={team.id} sx={{ textAlign: 'center', minWidth: { xs: 80, sm: 120 } }}>
                      <Avatar sx={{ 
                        width: { xs: 40, sm: 50 }, 
                        height: { xs: 40, sm: 50 }, 
                        mx: 'auto', 
                        mb: 1, 
                        bgcolor: teamColor 
                      }}>
                        <GroupsIcon sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                      </Avatar>
                      <Typography variant="h6" fontWeight="bold" sx={{ fontSize: { xs: '0.875rem', sm: '1.25rem' } }}>
                        {team.name}
                      </Typography>
                      <Typography 
                        variant="h3" 
                        fontWeight="bold"
                        sx={{ color: teamColor, fontSize: { xs: '1.75rem', sm: '3rem' } }}
                      >
                        {teamPoints[team.id]?.toFixed(1) || '0'}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Paper>
          )}

          {/* Player Points Leaderboard for Team Cup tournaments */}
          {isTeamCupTournament && Object.keys(playerPoints).length > 0 && (
            <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
              <Typography 
                variant="h6" 
                gutterBottom 
                sx={{ 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: 1,
                  fontSize: { xs: '1rem', sm: '1.25rem' }
                }}
              >
                <PersonIcon color="primary" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                Top Scorers
              </Typography>
              <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                <Table size="small" sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: 50 }}>#</TableCell>
                      <TableCell>Player</TableCell>
                      <TableCell>Team</TableCell>
                      <TableCell align="right">Points</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {Object.entries(playerPoints)
                      .map(([playerId, data]) => {
                        const tournamentPlayer = players.find(p => p.player_id === playerId);
                        const team = teams.find(t => t.id === data.teamId);
                        const teamColor = getTeamColor(team);
                        return {
                          playerId,
                          playerName: tournamentPlayer?.player?.name || 'Unknown',
                          teamName: team?.name || '',
                          teamId: data.teamId,
                          teamColor,
                          points: data.points
                        };
                      })
                      .sort((a, b) => b.points - a.points)
                      .map((entry, idx) => (
                        <TableRow key={entry.playerId} hover>
                          <TableCell>
                            {idx < 3 ? (
                              <Avatar sx={{ 
                                bgcolor: idx === 0 ? 'gold' : idx === 1 ? 'silver' : '#cd7f32',
                                width: 28,
                                height: 28,
                                fontSize: '0.875rem'
                              }}>
                                {idx + 1}
                              </Avatar>
                            ) : (
                              idx + 1
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}>
                              {entry.playerName}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <CircleIcon sx={{ fontSize: '0.75rem', color: entry.teamColor }} />
                              <Typography variant="body2" sx={{ fontSize: { xs: '0.75rem', sm: '0.85rem' } }}>
                                {entry.teamName}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell align="right">
                            <Typography 
                              variant="body2" 
                              fontWeight="bold"
                              sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}
                            >
                              {entry.points.toFixed(1)}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      ))
                    }
                  </TableBody>
                </Table>
              </TableContainer>
            </Paper>
          )}

          {computedStatus === 'scheduled' ? (
            <Box sx={{ textAlign: 'center', py: 3 }}>
              <Typography variant="body1">
                This tournament is scheduled to start on {formatDate(tournament.start_date)}.
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                Check back once the tournament begins for live scores and results.
              </Typography>
            </Box>
          ) : computedStatus === 'in_progress' ? (
            <Box>
              <Typography variant="subtitle1" gutterBottom>Current Standings</Typography>
              {/* Render current standings based on tournament type */}
              {/* This would be different for individual vs team tournaments */}
              {tournament.scoring_type === 'net' || tournament.scoring_type === 'gross' ? (
                <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                  <Table size="small" sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Player</TableCell>
                        <TableCell align="right">Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {players.length > 0 ? (
                        players.map((player, index) => (
                          <TableRow key={player.id} hover>
                            <TableCell>{player.position || index + 1}</TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <PersonIcon fontSize="small" />
                                </Avatar>
                                {player.player?.name || 'Unknown Player'}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{player.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No scores recorded yet</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                  <Table size="small" sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Team</TableCell>
                        <TableCell align="right">Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {teams.length > 0 ? (
                        teams.map((team, index) => (
                          <TableRow key={team.id} hover>
                            <TableCell>{team.position || index + 1}</TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <GroupsIcon fontSize="small" />
                                </Avatar>
                                {team.name}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{team.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No team scores recorded yet</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          ) : (
            <Box>
              <Typography variant="subtitle1" gutterBottom>Final Results</Typography>
              {/* Similar to in_progress but with final results */}
              {tournament.scoring_type === 'net' || tournament.scoring_type === 'gross' ? (
                <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                  <Table size="small" sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Player</TableCell>
                        <TableCell align="right">Final Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {players.length > 0 ? (
                        players.map((player, index) => (
                          <TableRow key={player.id} hover>
                            <TableCell>
                              {index < 3 ? (
                                <Avatar sx={{ 
                                  bgcolor: index === 0 ? 'gold' : index === 1 ? 'silver' : '#cd7f32',
                                  width: 30,
                                  height: 30
                                }}>
                                  {index + 1}
                                </Avatar>
                              ) : (
                                player.position || index + 1
                              )}
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <PersonIcon fontSize="small" />
                                </Avatar>
                                {player.player?.name || 'Unknown Player'}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{player.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No final results available</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                  <Table size="small" sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Position</TableCell>
                        <TableCell>Team</TableCell>
                        <TableCell align="right">Final Score</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {teams.length > 0 ? (
                        teams.map((team, index) => (
                          <TableRow key={team.id} hover>
                            <TableCell>
                              {index < 3 ? (
                                <Avatar sx={{ 
                                  bgcolor: index === 0 ? 'gold' : index === 1 ? 'silver' : '#cd7f32',
                                  width: 30,
                                  height: 30
                                }}>
                                  {index + 1}
                                </Avatar>
                              ) : (
                                team.position || index + 1
                              )}
                            </TableCell>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <GroupsIcon fontSize="small" />
                                </Avatar>
                                {team.name}
                              </Box>
                            </TableCell>
                            <TableCell align="right">{team.total_score || 'N/A'}</TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={3} align="center">No final results available</TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Box>
          )}
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          {/* For Team Cup tournaments with sessions, show the projection table */}
          {isTeamCupTournament && sessionProjections.length > 0 && players.length > 0 ? (
            <Box>
              <Typography variant="h6" gutterBottom>Handicap Projections by Session</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Projected playing handicaps based on each session's format and course.
              </Typography>
              
              <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 'bold', minWidth: 150, position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1 }}>
                        Player
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 'bold', minWidth: 60 }}>
                        Index
                      </TableCell>
                      {sessionProjections.map((session, idx) => (
                        <TableCell 
                          key={idx} 
                          align="center" 
                          sx={{ 
                            fontWeight: 'bold', 
                            minWidth: 80,
                            borderLeft: '1px solid',
                            borderColor: 'divider'
                          }}
                        >
                          <Box>
                            <Typography variant="caption" display="block" sx={{ fontWeight: 'bold' }}>
                              Day {session.dayNumber}
                            </Typography>
                            <Typography variant="caption" display="block" color="text.secondary">
                              {session.sessionName.includes('Morning') ? 'AM' : session.sessionName.includes('Afternoon') ? 'PM' : `S${session.sessionNumber}`}
                            </Typography>
                            <Chip 
                              label={getMatchFormatLabel(session.matchFormat)} 
                              size="small" 
                              sx={{ fontSize: '0.6rem', height: 18, mt: 0.5 }}
                            />
                          </Box>
                        </TableCell>
                      ))}
                    </TableRow>
                    {/* Course row */}
                    <TableRow sx={{ bgcolor: theme.palette.mode === 'dark' ? 'background.default' : 'grey.50' }}>
                      <TableCell sx={{ position: 'sticky', left: 0, bgcolor: theme.palette.mode === 'dark' ? 'background.default' : 'grey.50', zIndex: 1 }}>
                        <Typography variant="caption" color="text.secondary">Course</Typography>
                      </TableCell>
                      <TableCell />
                      {sessionProjections.map((session, idx) => (
                        <TableCell 
                          key={idx} 
                          align="center"
                          sx={{ borderLeft: '1px solid', borderColor: 'divider' }}
                        >
                          <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                            {session.courseName}
                          </Typography>
                        </TableCell>
                      ))}
                    </TableRow>
                    {/* Green tee row */}
                    <TableRow sx={{ bgcolor: theme.palette.mode === 'dark' ? 'action.hover' : 'grey.100' }}>
                      <TableCell sx={{ position: 'sticky', left: 0, bgcolor: theme.palette.mode === 'dark' ? 'action.hover' : 'grey.100', zIndex: 1 }}>
                        <Typography variant="caption" color="text.secondary">Green (S/R/P)</Typography>
                      </TableCell>
                      <TableCell />
                      {sessionProjections.map((session, idx) => {
                        const tees = session.courseId ? allCourseTees[session.courseId] : null;
                        const greenTee = tees?.find(t => t.name?.toLowerCase() === 'green');
                        return (
                          <TableCell 
                            key={idx} 
                            align="center"
                            sx={{ borderLeft: '1px solid', borderColor: 'divider' }}
                          >
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                              {greenTee ? `${greenTee.slope} / ${greenTee.rating} / ${greenTee.par_total}` : '—'}
                            </Typography>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                    {/* Gold tee row */}
                    <TableRow sx={{ bgcolor: theme.palette.mode === 'dark' ? 'background.default' : 'grey.50' }}>
                      <TableCell sx={{ position: 'sticky', left: 0, bgcolor: theme.palette.mode === 'dark' ? 'background.default' : 'grey.50', zIndex: 1 }}>
                        <Typography variant="caption" color="text.secondary">Gold (S/R/P)</Typography>
                      </TableCell>
                      <TableCell />
                      {sessionProjections.map((session, idx) => {
                        const tees = session.courseId ? allCourseTees[session.courseId] : null;
                        const goldTee = tees?.find(t => t.name?.toLowerCase() === 'gold');
                        return (
                          <TableCell 
                            key={idx} 
                            align="center"
                            sx={{ borderLeft: '1px solid', borderColor: 'divider' }}
                          >
                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
                              {goldTee ? `${goldTee.slope} / ${goldTee.rating} / ${goldTee.par_total}` : '—'}
                            </Typography>
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {players
                      .sort((a, b) => {
                        const aIndex = a.index_override ?? (a.player as any)?.index ?? 99;
                        const bIndex = b.index_override ?? (b.player as any)?.index ?? 99;
                        return Number(aIndex) - Number(bIndex);
                      })
                      .map((player) => {
                        const rawIndex = player.index_override ?? (player.player as any)?.index ?? null;
                        
                        return (
                          <TableRow key={player.id} hover>
                            <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1 }}>
                              <Typography variant="body2">{player.player?.name || 'Unknown'}</Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                {rawIndex != null ? Number(rawIndex).toFixed(1) : '—'}
                              </Typography>
                            </TableCell>
                            {sessionProjections.map((session, idx) => {
                              // Look up player's assigned tee for this session
                              const sessionKey = `${session.dayNumber}-${session.sessionNumber}`;
                              const sessionId = sessionIdMap[sessionKey];
                              const playerId = player.player_id;
                              const playerTee = sessionId && playerId ? playerTeeAssignments[sessionId]?.[playerId] : null;
                              
                              // Use player's assigned tee if available, otherwise fall back to session default
                              const useSlope = playerTee?.slope ?? session.slope;
                              const useRating = playerTee?.rating ?? session.rating;
                              // Use par directly from playerTee (looked up from teesById) or fall back to session default
                              const usePar = playerTee?.par ?? session.par;
                              const useTeeName = playerTee?.teeName ?? null;
                              
                              // USGA Course Handicap: (AdjustedIndex × Slope / 113) + (Rating − Par)
                              let courseHcp: number | null = null;
                              let adjustedIndex: number | null = null;
                              let rawCalc: number | null = null;
                              
                              if (rawIndex != null) {
                                adjustedIndex = Number(rawIndex) * session.multiplier;
                                if (useSlope != null && useRating != null) {
                                  rawCalc = (adjustedIndex * useSlope) / 113 + (useRating - usePar);
                                  courseHcp = Math.round(rawCalc);
                                } else {
                                  // Fallback: just round the adjusted index
                                  courseHcp = Math.round(adjustedIndex);
                                }
                              }
                              const projectedHcp = rawIndex != null 
                                ? Math.round(Number(rawIndex) * session.multiplier)
                                : null;
                              
                              // Build tooltip showing the calculation
                              const tooltipContent = rawIndex != null && useSlope != null && useRating != null ? (
                                <Box sx={{ p: 0.5 }}>
                                  <Typography variant="caption" sx={{ fontWeight: 'bold', display: 'block' }}>
                                    {session.courseName}
                                  </Typography>
                                  <Typography variant="caption" sx={{ display: 'block', color: 'info.main' }}>
                                    {useTeeName || 'Green'} Tee: {useSlope} / {useRating} / Par {usePar}
                                  </Typography>
                                  <Divider sx={{ my: 0.5 }} />
                                  <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace', fontSize: '0.65rem' }}>
                                    (AdjIndex × Slope ÷ 113) + (Rating − Par)
                                  </Typography>
                                  <Typography variant="caption" sx={{ display: 'block' }}>
                                    Index: {Number(rawIndex).toFixed(1)} × {(session.multiplier * 100).toFixed(0)}% = {adjustedIndex?.toFixed(2)}
                                  </Typography>
                                  <Typography variant="caption" sx={{ display: 'block' }}>
                                    ({adjustedIndex?.toFixed(2)} × {useSlope} ÷ 113) + ({useRating} − {usePar})
                                  </Typography>
                                  <Typography variant="caption" sx={{ display: 'block' }}>
                                    = {rawCalc?.toFixed(2)} → <strong>{courseHcp}</strong>
                                  </Typography>
                                </Box>
                              ) : 'Missing tee data';
                              
                              const displayValue = courseHcp ?? projectedHcp;

                              return (
                                <TableCell 
                                  key={idx} 
                                  align="center"
                                  sx={{ borderLeft: '1px solid', borderColor: 'divider' }}
                                >
                                  <Tooltip title={tooltipContent} arrow placement="top">
                                    <Typography 
                                      variant="body2" 
                                      sx={{ 
                                        fontWeight: session.multiplier < 1 ? 'bold' : 'normal',
                                        color: session.multiplier < 1 ? 'primary.main' : 'text.primary',
                                        cursor: 'help'
                                      }}
                                    >
                                      {displayValue != null ? displayValue : '—'}
                                    </Typography>
                                  </Tooltip>
                                  {projectedHcp != null && courseHcp == null && (
                                    <Typography variant="caption" color="text.secondary">
                                      Adj: {projectedHcp}
                                    </Typography>
                                  )}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          ) : (
            /* Fallback simple player list for non-Team Cup tournaments */
            <Box>
              <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Participants</Typography>
              <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                <Table sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                  <TableHead>
                    <TableRow>
                      <TableCell>Player</TableCell>
                      <TableCell>Handicap</TableCell>
                      {(tournament.scoring_type !== 'net' && tournament.scoring_type !== 'gross') && (
                        <TableCell>Team</TableCell>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {players.length > 0 ? (
                      players.map((player) => {
                        const playerTeam = teams.find(team => team.id === player.team_id);
                        return (
                          <TableRow key={player.id} hover>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ width: 30, height: 30, mr: 1 }}>
                                  <PersonIcon fontSize="small" />
                                </Avatar>
                                <Typography variant="body2">{player.player?.name || 'Unknown Player'}</Typography>
                              </Box>
                            </TableCell>
                            <TableCell>{player.index_override?.toFixed(1) || player.player?.index?.toFixed(1) || 'N/A'}</TableCell>
                            {(tournament.scoring_type !== 'net' && tournament.scoring_type !== 'gross') && (
                              <TableCell>{playerTeam?.name || 'Not Assigned'}</TableCell>
                            )}
                          </TableRow>
                        );
                      })
                    ) : (
                      <TableRow>
                        <TableCell colSpan={3} align="center">No players have been added to this tournament yet</TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </TabPanel>

        {teams.length > 0 && (
          <TabPanel value={tabValue} index={2}>
            <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Teams</Typography>
            
            <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
              <Table sx={{ minWidth: { xs: 350, sm: 'auto' } }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Team</TableCell>
                    <TableCell>Players</TableCell>
                    {tournament!.scoring_type === 'scramble_6' && <TableCell>Tee Times</TableCell>}
                    <TableCell align="right">Points</TableCell>
                    {isAdmin && <TableCell align="center">Color</TableCell>}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...teams].sort((a, b) => (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)).map((team, index) => {
                    const teamPlayers = players.filter(player => player.team_id === team.id);
                    const teamColor = getTeamColor(team, index);
                    
                    return (
                      <TableRow key={team.id} hover>
                        <TableCell>
                          <Box sx={{ display: 'flex', alignItems: 'center' }}>
                            <Avatar sx={{ width: 30, height: 30, mr: 1, bgcolor: teamColor }}>
                              <GroupsIcon fontSize="small" />
                            </Avatar>
                            {team.name}
                          </Box>
                        </TableCell>
                        <TableCell>
                          {teamPlayers.length > 0 ? (
                            <Box>
                              {teamPlayers.map((player, idx) => (
                                <Typography key={player.id} variant="body2" component="span" sx={{ mr: 1 }}>
                                  {player.player?.name || 'Unknown Player'}
                                  {idx < teamPlayers.length - 1 ? ', ' : ''}
                                </Typography>
                              ))}
                            </Box>
                          ) : (
                            'No players assigned'
                          )}
                        </TableCell>
                        {tournament!.scoring_type === 'scramble_6' && (
                          <TableCell>{getTeamTeeTimeSummary(team.id)}</TableCell>
                        )}
                        <TableCell align="right">
                          <Typography variant="body1" fontWeight="bold">
                            {teamPoints[team.id]?.toFixed(1) || '0'}
                          </Typography>
                        </TableCell>
                        {isAdmin && (
                          <TableCell align="center">
                            <IconButton
                              size="small"
                              onClick={(e) => {
                                setEditingTeamId(team.id);
                                setPendingColor(teamColor);
                                setColorPickerAnchor(e.currentTarget);
                              }}
                              sx={{ 
                                bgcolor: teamColor, 
                                color: theme.palette.getContrastText(teamColor),
                                '&:hover': { bgcolor: teamColor, opacity: 0.8 }
                              }}
                            >
                              <PaletteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>

            {/* Color Picker Popover */}
            <Popover
              open={Boolean(colorPickerAnchor)}
              anchorEl={colorPickerAnchor}
              onClose={() => {
                setColorPickerAnchor(null);
                setEditingTeamId(null);
              }}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
              transformOrigin={{ vertical: 'top', horizontal: 'center' }}
            >
              <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <Typography variant="subtitle2">Select Team Color</Typography>
                <input
                  type="color"
                  value={pendingColor}
                  onChange={(e) => setPendingColor(e.target.value)}
                  style={{
                    width: 80,
                    height: 80,
                    border: 'none',
                    borderRadius: 8,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                />
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => {
                      setColorPickerAnchor(null);
                      setEditingTeamId(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => editingTeamId && handleColorChange(editingTeamId, pendingColor)}
                  >
                    Save
                  </Button>
                </Box>
              </Box>
            </Popover>
          </TabPanel>
        )}

        <TabPanel value={tabValue} index={teams.length > 0 ? 3 : 2}>
          {isTeamCupTournament ? (
            <>
              <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                Match Schedule
              </Typography>
              
              {schedule.length > 0 ? (
                schedule.map((day) => {
                  // Collect all matches from all sessions for this day
                  const dayMatches = ((day as any).sessions || []).flatMap((session: any) => 
                    (sessionMatches[session.id] || []).map((match: any) => ({
                      ...match,
                      sessionFormat: session.match_format,
                      sessionPoints: session.points_per_match
                    }))
                  );
                  
                  if (dayMatches.length === 0) return null;
                  
                  return (
                    <Paper key={day.id} variant="outlined" sx={{ mb: { xs: 2, sm: 3 }, p: { xs: 1.5, sm: 2 } }}>
                      <Typography variant="subtitle1" fontWeight="bold" gutterBottom sx={{ fontSize: { xs: '0.9rem', sm: '1rem' } }}>
                        {(day as any).date && formatDate((day as any).date)}
                      </Typography>
                      <Divider sx={{ mb: 2 }} />
                      
                      <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
                        <Table size="small" sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
                          <TableHead>
                            <TableRow>
                              <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>#</TableCell>
                              <TableCell>Tee Time</TableCell>
                              <TableCell>Players</TableCell>
                              <TableCell align="right">Result</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {dayMatches.map((match: any) => {
                              const metadata = (match.metadata || {}) as any;
                              const homeTeam = teams.find(t => t.id === match.home_team_id);
                              const awayTeam = teams.find(t => t.id === match.away_team_id);
                              const homeColor = getTeamColor(homeTeam, 0);
                              const awayColor = getTeamColor(awayTeam, 1);
                              // Look up player names from metadata player_ids
                              const homePlayers = (metadata.home_players || []).map((p: any) => {
                                if (p.name) return p.name;
                                const tp = players.find(pl => pl.player_id === p.player_id);
                                return tp?.player?.name || 'Unknown';
                              }).join(', ');
                              const awayPlayers = (metadata.away_players || []).map((p: any) => {
                                if (p.name) return p.name;
                                const tp = players.find(pl => pl.player_id === p.player_id);
                                return tp?.player?.name || 'Unknown';
                              }).join(', ');
                              
                              // Format tee time for display (e.g., "8:30 AM")
                              const formatTeeTime = (time: string | null) => {
                                if (!time) return '—';
                                try {
                                  // Parse time string (HH:MM:SS or HH:MM)
                                  const [hours, minutes] = time.split(':').map(Number);
                                  const period = hours >= 12 ? 'PM' : 'AM';
                                  const displayHours = hours % 12 || 12;
                                  return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
                                } catch {
                                  return time;
                                }
                              };
                              
                              return (
                                <TableRow 
                                  key={match.id} 
                                  hover
                                  onClick={() => {
                                    if (isAdmin) {
                                      // Admin mode: go to admin session match scorecard
                                      navigate(`/admin/tournaments/${tournament!.id}/session-match/${match.id}/scorecard`);
                                    } else {
                                      // User mode (including admins with toggle off): go to tournament session match view
                                      navigate(`/tournaments/${tournament!.id}/session-match/${match.id}`);
                                    }
                                  }}
                                  sx={{ cursor: 'pointer' }}
                                >
                                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.sequence_number}</TableCell>
                                  <TableCell>
                                    <Typography variant="body2" sx={{ fontWeight: 'medium', fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                                      {formatTeeTime((match as any).tee_time)}
                                    </Typography>
                                  </TableCell>
                                  <TableCell>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                      <CircleIcon sx={{ fontSize: '0.6rem', color: homeColor }} />
                                      <Typography variant="body2" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                                        {homePlayers || 'TBD'}
                                      </Typography>
                                    </Box>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                                      <CircleIcon sx={{ fontSize: '0.6rem', color: awayColor }} />
                                      <Typography variant="body2" color="text.secondary" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                                        {awayPlayers || 'TBD'}
                                      </Typography>
                                    </Box>
                                  </TableCell>
                                  <TableCell align="right">
                                    {renderSessionMatchResult(match.id, homeTeam?.name || 'Home', awayTeam?.name || 'Away')}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Paper>
                  );
                }).filter(Boolean)
              ) : (
                <Box sx={{ textAlign: 'center', py: 3 }}>
                  <Typography variant="body1">
                    No schedule has been configured for this tournament yet.
                  </Typography>
                </Box>
              )}
            </>
          ) : (
            <>
              <Typography variant="h6" gutterBottom>Rounds</Typography>
              
              {rounds.length > 0 ? (
                <TableContainer>
                  <Table>
                    <TableHead>
                      <TableRow>
                        <TableCell>Round</TableCell>
                        <TableCell>Date</TableCell>
                        {tournament!.scoring_type === 'scramble_6' && <TableCell>Tee Time</TableCell>}
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rounds.map((round) => (
                        <TableRow key={round.id} hover>
                          <TableCell>{round.name?.trim() || `Round ${round.round_number}`}</TableCell>
                          <TableCell>{round.date && formatDate(round.date)}</TableCell>
                          {tournament!.scoring_type === 'scramble_6' && (
                            <TableCell>{getRoundTeeTimeDisplay(round.id)}</TableCell>
                          )}
                          <TableCell>
                            <Chip
                              label={getStatusLabel(round.status)}
                              color={getStatusChipColor(round.status) as any}
                              size="small"
                            />
                          </TableCell>
                          <TableCell align="right" sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
                            {tournament!.scoring_type === 'scramble_6' && (() => {
                              const myTeamId = players.find(p => p.player_id === authPlayer?.id)?.team_id;
                              const assigned = roundTeamIds[round.id];
                              const inThisRound = myTeamId && (!assigned?.length || assigned.includes(myTeamId));
                              return inThisRound ? (
                                <Button
                                  size="small"
                                  variant="contained"
                                  component={Link}
                                  to={`/tournaments/${tournament!.id}/rounds/${round.id}/enter`}
                                >
                                  Enter Score
                                </Button>
                              ) : null;
                            })()}
                            <Button
                              size="small"
                              variant="outlined"
                              component={Link}
                              to={`/tournaments/${tournament!.id}/rounds/${round.id}/scores`}
                            >
                              Leaderboard
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Box sx={{ textAlign: 'center', py: 3 }}>
                  <Typography variant="body1">
                    No rounds have been scheduled for this tournament yet.
                  </Typography>
                </Box>
              )}
            </>
          )}
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default TournamentDetails;
