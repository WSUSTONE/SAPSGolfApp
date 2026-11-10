import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Typography, Box, Paper, Tabs, Tab, Chip, CircularProgress,
  Button, Divider, useMediaQuery, useTheme,
  Dialog, DialogTitle, DialogContent, DialogActions, IconButton,
  TextField, List, ListItem, ListItemText, Alert, Tooltip,
} from '@mui/material';
import {
  Event as EventIcon,
  DateRange as DateIcon,
  Place as PlaceIcon,
  EmojiEvents as TrophyIcon,
  Leaderboard as LeaderboardIcon,
  Email as EmailIcon,
  ContentCopy as ContentCopyIcon,
  Check as CheckIcon,
  Close as CloseIcon,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';
import {
  AdminService,
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  TournamentRound as SharedTournamentRound,
  TournamentDaySchedule,
  TournamentSessionMatch,
  ScoringTypeLabels,
  computeTournamentStatus,
} from '@saps-golf/core';

import TournamentOverviewTab from './tournament-details/TournamentOverviewTab';
import TournamentPlayersTab from './tournament-details/TournamentPlayersTab';
import TournamentTeamsTab from './tournament-details/TournamentTeamsTab';
import TournamentRoundsTab from './tournament-details/TournamentRoundsTab';
import TournamentOverallStandings from './tournament-details/TournamentOverallStandings';
import TournamentHorseRaceBracket from './tournament-details/TournamentHorseRaceBracket';
import { SessionProjection, formatDate, getStatusLabel, getStatusChipColor } from './tournament-details/utils';

// ── helpers ───────────────────────────────────────────────────────────────────

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel({ children, value, index, ...other }: TabPanelProps) {
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`tournament-tabpanel-${index}`}
      aria-labelledby={`tournament-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>{children}</Box>
      )}
    </div>
  );
}

// ── component ─────────────────────────────────────────────────────────────────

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
  const adminService = useMemo(() => new AdminService(supabase as any), [supabase]);
  const { id } = useParams<{ id: string }>();
  const { isAdmin: hasAdminRole, adminModeEnabled, player: authPlayer } = useAuth();
  const logger = useDebugLogger('tournaments', 'TournamentDetails');

  const [loading, setLoading] = useState(true);
  const [tournament, setTournament] = useState<SharedTournament | null>(null);
  const [players, setPlayers] = useState<SharedTournamentPlayer[]>([]);
  const [teams, setTeams] = useState<SharedTournamentTeam[]>([]);
  const [rounds, setRounds] = useState<SharedTournamentRound[]>([]);
  const [roundTeamIds, setRoundTeamIds] = useState<Record<string, string[]>>({});
  const [roundTeamTeeTimes, setRoundTeamTeeTimes] = useState<Record<string, Record<string, string>>>({});
  const [playerGroupByRound, setPlayerGroupByRound] = useState<Record<string, string>>({});
  const [playingGroupsByRound, setPlayingGroupsByRound] = useState<Record<string, any[]>>({});
  const [schedule, setSchedule] = useState<TournamentDaySchedule[]>([]);
  const [sessionMatches, setSessionMatches] = useState<Record<string, TournamentSessionMatch[]>>({});
  const [teamPoints, setTeamPoints] = useState<Record<string, number>>({});
  const [playerPoints, setPlayerPoints] = useState<Record<string, { points: number; teamId: string | null }>>({});
  const [matchResults, setMatchResults] = useState<Record<string, any>>({});
  const [courseTees, setCourseTees] = useState<Record<string, { slope: number; rating: number; par_total: number; name: string; courseName: string }>>({});
  const [allCourseTees, setAllCourseTees] = useState<Record<string, Array<{ slope: number; rating: number; par_total: number; name: string; courseName: string }>>>({});
  const [teesById, setTeesById] = useState<Record<string, { slope: number; rating: number; par_total: number; name: string }>>({});
  const [tabValue, setTabValue] = useState(0);
  const [emailDialogOpen, setEmailDialogOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [playerSignup, setPlayerSignup] = useState<any>(null);
  const [playerDecline, setPlayerDecline] = useState<any>(null);
  const [signupLoading, setSignupLoading] = useState(false);
  // Auto-jump to the Bracket tab as soon as we know it's a horse race.
  // Bracket is always index 0 when present (renders first).
  useEffect(() => {
    if (tournament?.format_subtype === 'horse_race') {
      setTabValue(0);
    }
  }, [tournament?.format_subtype]);

  const isTeamCupTournament = tournament?.format_subtype === 'team_cup_play';
  const isHorseRace = tournament?.format_subtype === 'horse_race';
  const isAdmin = hasAdminRole && adminModeEnabled;

  // ── data fetching ──────────────────────────────────────────────────────────

  useEffect(() => {
    const fetchTournamentData = async () => {
      if (!id) return;
      setLoading(true);
      try {
        const tournamentResult = await adminService.getTournamentById(id);
        if (!tournamentResult.success || !tournamentResult.data) {
          logger('Error fetching tournament details', tournamentResult.error);
          setTournament(null);
          return;
        }
        setTournament(tournamentResult.data);

        const playersResult = await adminService.getTournamentPlayers(id);
        if (playersResult.success) {
          setPlayers(playersResult.data || []);
        } else {
          logger('Error fetching tournament players', playersResult.error);
        }

        if (
          tournamentResult.data.format_subtype === 'team_cup_play' ||
          tournamentResult.data.format_subtype === 'horse_race' ||
          (tournamentResult.data.scoring_type !== 'net' && tournamentResult.data.scoring_type !== 'gross')
        ) {
          const teamsResult = await adminService.getTournamentTeams(id);
          if (teamsResult.success) setTeams(teamsResult.data || []);
          else logger('Error fetching tournament teams', teamsResult.error);
        }

        const roundsResult = await adminService.getTournamentRounds(id);
        if (roundsResult.success) {
          const fetchedRounds = roundsResult.data || [];
          setRounds(fetchedRounds);

          const isScrambleTeamType = tournamentResult.data.scoring_type === 'scramble_2'
            || tournamentResult.data.scoring_type === 'scramble_4'
            || tournamentResult.data.scoring_type === 'scramble_6';
          if (fetchedRounds.length > 0 && isScrambleTeamType) {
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
            if (rtRowsError) throw rtRowsError;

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

        const hasPlayingGroups =
          tournamentResult.data.scoring_type === 'best_3_of_4_net' ||
          tournamentResult.data.scoring_type === 'best_ball_2' ||
          tournamentResult.data.scoring_type === 'net' ||
          tournamentResult.data.scoring_type === 'gross' ||
          tournamentResult.data.scoring_type === 'horse_race';

        if (hasPlayingGroups && roundsResult.data?.length) {
          if (authPlayer?.id) {
            const { data: pgpRows } = await (supabase as any)
              .from('tournament_playing_group_players')
              .select('round_id, group_id')
              .eq('player_id', authPlayer.id)
              .in('round_id', roundsResult.data.map((r: any) => r.id));
            if (pgpRows) {
              const groupMap: Record<string, string> = {};
              for (const row of pgpRows as any[]) groupMap[row.round_id] = row.group_id;
              setPlayerGroupByRound(groupMap);
            }
          }

          // Fetch all playing groups for tee sheet display
          const groupsByRound: Record<string, any[]> = {};
          for (const round of roundsResult.data) {
            const { data: groups } = await (supabase as any).rpc('get_playing_groups', {
              p_tournament_id: id,
              p_round_id: round.id,
            });
            if (Array.isArray(groups) && groups.length > 0) {
              groupsByRound[round.id] = groups;
            }
          }
          setPlayingGroupsByRound(groupsByRound);
        }

        if (tournamentResult.data.format_subtype === 'team_cup_play') {
          const { data: daysData } = await supabase
            .from('tournament_days')
            .select('*, course:courses(id, name), sessions:tournament_sessions(*, course:courses(id, name))')
            .eq('tournament_id', id)
            .order('day_number');

          if (daysData) {
            logger('Raw daysData', daysData);
            setSchedule(daysData as TournamentDaySchedule[]);

            const courseIds = new Set<string>();
            for (const day of daysData as any[]) {
              if (day.course?.id) courseIds.add(day.course.id);
              if (day.course_id) courseIds.add(day.course_id);
              for (const session of day.sessions || []) {
                if (session.course?.id) courseIds.add(session.course.id);
                if (session.course_id) courseIds.add(session.course_id);
              }
            }

            if (courseIds.size > 0) {
              const { data: coursesData } = await supabase
                .from('courses')
                .select('id, name')
                .in('id', Array.from(courseIds));
              const courseNameMap: Record<string, string> = {};
              for (const c of coursesData || []) courseNameMap[c.id] = c.name;

              const { data: teesData, error: teesError } = await supabase
                .rpc('get_tees_by_course_ids', { p_course_ids: Array.from(courseIds) });
              logger('Tees query result', { teesData, teesError, courseIds: Array.from(courseIds) });

              if (teesData) {
                const teesByCourse: Record<string, any[]> = {};
                const teeByIdMap: Record<string, { slope: number; rating: number; par_total: number; name: string }> = {};
                for (const tee of teesData) {
                  if (!teesByCourse[tee.course_id]) teesByCourse[tee.course_id] = [];
                  teesByCourse[tee.course_id].push(tee);
                  teeByIdMap[tee.id] = { slope: tee.slope, rating: Number(tee.rating), par_total: tee.par_total ?? 72, name: tee.name };
                }

                const allTeesMap: Record<string, Array<{ slope: number; rating: number; par_total: number; name: string; courseName: string }>> = {};
                const teeMap: Record<string, { slope: number; rating: number; par_total: number; name: string; courseName: string }> = {};
                for (const [courseId, tees] of Object.entries(teesByCourse)) {
                  const relevantTees = tees
                    .filter((t: any) => ['green', 'gold'].includes(t.name?.toLowerCase()))
                    .sort((a: any, b: any) => a.name.localeCompare(b.name))
                    .map((t: any) => ({ slope: t.slope, rating: Number(t.rating), par_total: t.par_total ?? 72, name: t.name, courseName: courseNameMap[courseId] || 'Unknown' }));
                  if (relevantTees.length > 0) allTeesMap[courseId] = relevantTees;
                  const greenTee = tees.find((t: any) => t.name?.toLowerCase() === 'green');
                  const defaultTee = greenTee || tees[0];
                  if (defaultTee) {
                    teeMap[courseId] = { slope: defaultTee.slope, rating: Number(defaultTee.rating), par_total: defaultTee.par_total ?? 72, name: defaultTee.name, courseName: courseNameMap[courseId] || 'Unknown' };
                  }
                }
                setAllCourseTees(allTeesMap);
                setCourseTees(teeMap);
                setTeesById(teeByIdMap);
              }
            }

            const sessionIds = daysData.flatMap((day: any) => (day.sessions || []).map((s: any) => s.id));
            if (sessionIds.length > 0) {
              const { data: matchesData } = await supabase
                .from('tournament_session_matches')
                .select('*')
                .in('tournament_session_id', sessionIds)
                .order('sequence_number');

              if (matchesData) {
                const matchesBySession: Record<string, TournamentSessionMatch[]> = {};
                for (const match of matchesData as TournamentSessionMatch[]) {
                  const sessionId = match.tournament_session_id;
                  if (!matchesBySession[sessionId]) matchesBySession[sessionId] = [];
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
                    resultsData.forEach((r) => { resultMap[r.session_match_id] = r; });
                    setMatchResults(resultMap);
                  }
                }
              }
            }

            const { data: pointsData } = await supabase
              .from('tournament_player_points')
              .select('team_id, player_id, points')
              .eq('tournament_id', id);
            if (pointsData) {
              const pointsByTeam: Record<string, number> = {};
              const pointsByPlayer: Record<string, { points: number; teamId: string | null }> = {};
              for (const row of pointsData) {
                if (row.team_id) pointsByTeam[row.team_id] = (pointsByTeam[row.team_id] || 0) + (row.points || 0);
                if (row.player_id) {
                  if (!pointsByPlayer[row.player_id]) pointsByPlayer[row.player_id] = { points: 0, teamId: row.team_id };
                  pointsByPlayer[row.player_id].points += (row.points || 0);
                }
              }
              setTeamPoints(pointsByTeam);
              setPlayerPoints(pointsByPlayer);
            }
          }
        }

        // Fetch player signup/decline status if registration is open
        if (tournamentResult.data.is_registration_open && authPlayer?.id) {
          setSignupLoading(true);
          try {
            const rpc = (fn: string, params?: Record<string, unknown>) =>
              (supabase as unknown as { rpc: (fn: string, params?: Record<string, unknown>) => Promise<{ data: any; error: unknown }> }).rpc(fn, params ?? {});

            const [signupResult, declineResult] = await Promise.all([
              rpc('get_player_tournament_signup', { p_tournament_id: id }),
              rpc('get_player_tournament_decline', { p_tournament_id: id }),
            ]);

            if (signupResult.data && typeof signupResult.data === 'object' && signupResult.data.signed_up_at) {
              setPlayerSignup(signupResult.data);
            }
            if (declineResult.data && typeof declineResult.data === 'object' && declineResult.data.declined_at) {
              setPlayerDecline(declineResult.data);
            }
          } catch (err) {
            logger('Error fetching signup/decline status:', err);
          } finally {
            setSignupLoading(false);
          }
        }
      } catch (error) {
        logger('Error fetching tournament data', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTournamentData();
  }, [id, adminService]);

  // ── derived state ──────────────────────────────────────────────────────────

  const myTeamId = useMemo(
    () => players.find((p) => p.player_id === authPlayer?.id)?.team_id ?? null,
    [players, authPlayer?.id]
  );

  const getTeamColor = useCallback(
    (team: SharedTournamentTeam | undefined, fallbackIndex = 0) => {
      if ((team as any)?.color) return (team as any).color;
      const teamIndex = team ? teams.findIndex((t) => t.id === team.id) : fallbackIndex;
      const resolvedIndex = teamIndex >= 0 ? teamIndex : fallbackIndex;
      return fallbackTeamColors[resolvedIndex % fallbackTeamColors.length];
    },
    [teams, fallbackTeamColors]
  );

  const getFormatMultiplier = useCallback((matchFormat: string): number => {
    switch (matchFormat) {
      case 'shamble': return 0.75;
      case 'best_ball':
      case 'fourball': return 0.85;
      case 'scramble': return 0.35;
      default: return 1.0;
    }
  }, []);

  const getRoundTeeTimeDisplay = useCallback((roundId: string) => {
    const assigned = roundTeamIds[roundId] || [];
    const teeTimes = roundTeamTeeTimes[roundId] || {};
    if (myTeamId) {
      if (assigned.length > 0 && !assigned.includes(myTeamId)) return '—';
      const t = teeTimes[myTeamId];
      if (!t) return 'TBD';
      const [hours, minutes] = t.split(':').map(Number);
      const period = hours >= 12 ? 'PM' : 'AM';
      return `${hours % 12 || 12}:${minutes.toString().padStart(2, '0')} ${period}`;
    }
    const entries = Object.entries(teeTimes).filter(([, v]) => Boolean(v));
    if (entries.length === 0) return 'TBD';
    const preview = entries.slice(0, 2).map(([teamId, teeTime]) => {
      const teamName = teams.find((t) => t.id === teamId)?.name || 'Team';
      const [hours, minutes] = (teeTime as string).split(':').map(Number);
      const period = hours >= 12 ? 'PM' : 'AM';
      return `${teamName}: ${hours % 12 || 12}:${minutes.toString().padStart(2, '0')} ${period}`;
    }).join(' • ');
    return entries.length > 2 ? `${preview} +${entries.length - 2} more` : preview;
  }, [myTeamId, roundTeamIds, roundTeamTeeTimes, teams]);

  const getTeamTeeTimeSummary = useCallback((teamId: string) => {
    const assigned = rounds
      .filter((r) => (roundTeamIds[r.id] || []).includes(teamId))
      .sort((a, b) => a.round_number - b.round_number);
    const withTimes = assigned
      .map((r) => {
        const t = roundTeamTeeTimes[r.id]?.[teamId];
        if (!t) return null;
        const [hours, minutes] = t.split(':').map(Number);
        const period = hours >= 12 ? 'PM' : 'AM';
        return `${r.name}: ${hours % 12 || 12}:${minutes.toString().padStart(2, '0')} ${period}`;
      })
      .filter(Boolean) as string[];
    if (withTimes.length === 0) return assigned.length > 0 ? 'TBD' : '—';
    const preview = withTimes.slice(0, 2).join(' • ');
    return withTimes.length > 2 ? `${preview} +${withTimes.length - 2} more` : preview;
  }, [rounds, roundTeamIds, roundTeamTeeTimes]);

  const sessionProjections = useMemo<SessionProjection[]>(() => {
    return schedule.flatMap((day) =>
      (day.sessions || []).map((session) => {
        const matchFormat = (session as any).match_format || 'individual';
        const multiplier = getFormatMultiplier(matchFormat);
        const courseId = (session as any).course_id || (day as any).course_id || '';
        const teeInfo = courseId ? courseTees[courseId] : undefined;
        const courseName = teeInfo?.courseName ?? (session as any).course?.name ?? (day as any).course?.name ?? 'Unknown';
        return {
          dayNumber: day.day_number,
          sessionNumber: (session as any).session_number,
          sessionName: (session as any).name || `Session ${(session as any).session_number}`,
          matchFormat,
          multiplier,
          courseId,
          courseName,
          slope: teeInfo?.slope ?? 113,
          rating: teeInfo?.rating ?? null,
          par: teeInfo?.par_total ?? 72,
        };
      })
    );
  }, [courseTees, getFormatMultiplier, schedule]);

  const playerTeeAssignments = useMemo(() => {
    const assignments: Record<string, Record<string, { slope: number; rating: number; par: number; teeName: string; teeId: string | null }>> = {};
    for (const [sessionId, matches] of Object.entries(sessionMatches)) {
      if (!assignments[sessionId]) assignments[sessionId] = {};
      for (const match of matches) {
        const metadata = match.metadata as any;
        if (!metadata) continue;
        for (const p of [...(metadata.home_players || []), ...(metadata.away_players || [])]) {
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
          }
        }
      }
    }
    return assignments;
  }, [sessionMatches, teesById]);

  const sessionIdMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const day of schedule) {
      for (const session of (day.sessions || []) as any[]) {
        map[`${day.day_number}-${session.session_number}`] = session.id;
      }
    }
    return map;
  }, [schedule]);

  // Unique, de-duplicated list of player emails for this tournament
  const emailRecipients = useMemo(() => {
    const seen = new Set<string>();
    const list: { name: string; email: string }[] = [];
    for (const tp of players) {
      const email = tp.player?.email?.trim();
      const name = tp.player?.name ?? 'Unknown player';
      if (email && !seen.has(email.toLowerCase())) {
        seen.add(email.toLowerCase());
        list.push({ name, email });
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [players]);

  const playersMissingEmail = useMemo(
    () => players
      .filter(tp => !tp.player?.email?.trim())
      .map(tp => tp.player?.name ?? 'Unknown player'),
    [players]
  );

  // ── handlers ───────────────────────────────────────────────────────────────

  const handleColorSave = async (teamId: string, color: string) => {
    const { data, error } = await supabase.rpc('update_tournament_team_color', { p_team_id: teamId, p_color: color });
    if (error || !(data as any)?.success) {
      console.error('Failed to update team color:', error || (data as any)?.error);
      return;
    }
    setTeams(prev => prev.map(t => t.id === teamId ? { ...t, color } as any : t));
  };

  // ── loading / not found ────────────────────────────────────────────────────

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
        <Typography variant="h6" color="error">Tournament not found</Typography>
        <Button component={Link} to="/tournaments" sx={{ mt: 2 }}>Back to Tournaments</Button>
      </Box>
    );
  }

  const computedStatus = tournament.status === 'completed'
    ? 'completed'
    : computeTournamentStatus(tournament.start_date, tournament.end_date);

  // ── email helpers ──────────────────────────────────────────────────────────
  const emailListText = emailRecipients.map(r => r.email).join(', ');
  const mailtoHref = `mailto:?bcc=${encodeURIComponent(emailRecipients.map(r => r.email).join(','))}&subject=${encodeURIComponent(tournament.name)}`;

  const handleCopyEmails = async () => {
    try {
      await navigator.clipboard.writeText(emailListText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy emails to clipboard', err);
    }
  };

  // ── render ─────────────────────────────────────────────────────────────────

  const headerActions = (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
      {isAdmin && (
        <Button
          variant="outlined"
          size={isMobile ? 'small' : 'medium'}
          startIcon={<EmailIcon />}
          onClick={() => setEmailDialogOpen(true)}
          disabled={emailRecipients.length === 0}
        >
          Email Players
        </Button>
      )}
      {tournament.scoring_type === 'best_ball_2' && (
        <Button
          variant="outlined"
          component={Link}
          to={`/tournaments/${tournament.id}/best-ball-leaderboard`}
          size={isMobile ? 'small' : 'medium'}
          startIcon={<LeaderboardIcon />}
        >
          Leaderboard
        </Button>
      )}
      {isAdmin && (
        <Button
          variant="outlined"
          component={Link}
          to={`/admin/tournaments/${tournament.id}`}
          size={isMobile ? 'small' : 'medium'}
        >
          Admin Hub
        </Button>
      )}
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title={tournament.name}
        subtitle={tournament.season?.name}
        customActions={headerActions}
      />

      {/* Email players dialog */}
      <Dialog open={emailDialogOpen} onClose={() => setEmailDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <EmailIcon color="primary" />
            <span>Email Players</span>
            <Chip label={`${emailRecipients.length}`} size="small" color="primary" variant="outlined" />
          </Box>
          <IconButton onClick={() => setEmailDialogOpen(false)} size="small" aria-label="Close">
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Open your email app with everyone pre-filled as <strong>BCC</strong> (keeps addresses private), or copy
            the full list to paste anywhere.
          </Typography>

          <TextField
            label="All emails"
            value={emailListText}
            fullWidth
            multiline
            minRows={2}
            maxRows={6}
            InputProps={{ readOnly: true }}
            onFocus={(e) => e.target.select()}
            sx={{ mb: 2 }}
          />

          {playersMissingEmail.length > 0 && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {playersMissingEmail.length} player{playersMissingEmail.length === 1 ? '' : 's'} have no email on file and
              were excluded: {playersMissingEmail.join(', ')}
            </Alert>
          )}

          <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Recipients</Typography>
          <List dense sx={{ maxHeight: 240, overflow: 'auto', bgcolor: 'action.hover', borderRadius: 1 }}>
            {emailRecipients.map((r) => (
              <ListItem key={r.email}>
                <ListItemText primary={r.name} secondary={r.email} />
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap', gap: 1 }}>
          <Tooltip title={copied ? 'Copied!' : 'Copy all emails to clipboard'}>
            <Button
              onClick={handleCopyEmails}
              startIcon={copied ? <CheckIcon /> : <ContentCopyIcon />}
              color={copied ? 'success' : 'primary'}
            >
              {copied ? 'Copied' : 'Copy emails'}
            </Button>
          </Tooltip>
          <Button
            variant="contained"
            startIcon={<EmailIcon />}
            component="a"
            href={mailtoHref}
            disabled={emailRecipients.length === 0}
          >
            Open in email app
          </Button>
        </DialogActions>
      </Dialog>

      {/* Info card */}
      <Paper elevation={2} sx={{ mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>
          <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, flexWrap: 'wrap', gap: { xs: 1.5, sm: 3 }, mb: 2 }}>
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
                  <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                    {ScoringTypeLabels[tournament.scoring_type]}
                  </Typography>
                </Box>
              </Box>
            )}
            {tournament.course && !isTeamCupTournament && (
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <PlaceIcon sx={{ mr: 1, color: 'primary.main', fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                <Box>
                  <Typography variant="body2" color="text.secondary">Course</Typography>
                  <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                    {tournament.course.name}
                  </Typography>
                </Box>
              </Box>
            )}
          </Box>
          {tournament.description && (
            <>
              <Divider sx={{ my: 2 }} />
              <Typography variant="body1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>
                {tournament.description}
              </Typography>
            </>
          )}
        </Box>
      </Paper>

      {/* Horse race shows the live bracket as the single view — no tabs */}
      {isHorseRace ? (
        <Paper elevation={2} sx={{ p: { xs: 1.5, sm: 2, md: 3 } }}>
          <TournamentHorseRaceBracket tournamentId={tournament.id} teams={teams} players={players} currentPlayerId={authPlayer?.id} />
        </Paper>
      ) : (
      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs
            value={tabValue}
            onChange={(_e, v) => setTabValue(v)}
            aria-label="tournament tabs"
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
          >
            <Tab label="Overview" id="tournament-tab-0" />
            <Tab label="Players" id="tournament-tab-1" />
            {teams.length > 0 && tournament.scoring_type !== 'best_ball_2' && <Tab label="Teams" id="tournament-tab-2" />}
            {isTeamCupTournament ? (
              <Tab label="Schedule" id="tournament-tab-3" />
            ) : (
              <Tab label="Rounds" id="tournament-tab-3" />
            )}
            {!isTeamCupTournament && <Tab label="Standings" id="tournament-tab-standings" />}
          </Tabs>
        </Box>

        <TabPanel value={tabValue} index={0}>
          <TournamentOverviewTab
            isTeamCupTournament={isTeamCupTournament}
            computedStatus={computedStatus}
            teams={teams}
            teamPoints={teamPoints}
            playerPoints={playerPoints}
            players={players}
            tournament={tournament}
            rounds={rounds}
            getTeamColor={getTeamColor}
            playerGroupByRound={playerGroupByRound}
            playingGroupsByRound={playingGroupsByRound}
            authPlayerId={authPlayer?.id ?? null}
            playerSignup={playerSignup}
            playerDecline={playerDecline}
            onSignup={() => navigate(`/tournament-signup?tournament=${id}`)}
            onDecline={() => navigate(`/tournament-signup?tournament=${id}`)}
            isAdmin={isAdmin}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <TournamentPlayersTab
            isTeamCupTournament={isTeamCupTournament}
            sessionProjections={sessionProjections}
            players={players}
            sessionIdMap={sessionIdMap}
            playerTeeAssignments={playerTeeAssignments}
            allCourseTees={allCourseTees}
            teams={teams}
            tournament={tournament}
          />
        </TabPanel>

        {teams.length > 0 && tournament.scoring_type !== 'best_ball_2' && (
          <TabPanel value={tabValue} index={2}>
            <TournamentTeamsTab
              teams={teams}
              teamPoints={teamPoints}
              players={players}
              tournament={tournament}
              isAdmin={isAdmin}
              getTeamColor={getTeamColor}
              getTeamTeeTimeSummary={getTeamTeeTimeSummary}
              onColorSave={handleColorSave}
            />
          </TabPanel>
        )}

        <TabPanel value={tabValue} index={teams.length > 0 && tournament.scoring_type !== 'best_ball_2' ? 3 : 2}>
          <TournamentRoundsTab
            isTeamCupTournament={isTeamCupTournament}
            schedule={schedule}
            sessionMatches={sessionMatches}
            matchResults={matchResults}
            rounds={rounds}
            tournament={tournament}
            roundTeamIds={roundTeamIds}
            playerGroupByRound={playerGroupByRound}
            authPlayerId={authPlayer?.id ?? null}
            myTeamId={myTeamId}
            teams={teams}
            players={players}
            isAdmin={isAdmin}
            onNavigate={navigate}
            getTeamColor={getTeamColor}
            getRoundTeeTimeDisplay={getRoundTeeTimeDisplay}
          />
        </TabPanel>

        {!isTeamCupTournament && (
          <TabPanel value={tabValue} index={teams.length > 0 && tournament.scoring_type !== 'best_ball_2' ? 4 : 3}>
            <TournamentOverallStandings
              tournamentId={tournament.id}
              tournamentScoringType={tournament.scoring_type}
              rounds={rounds as any}
              teams={teams as any}
            />
          </TabPanel>
        )}

      </Paper>
      )}
    </Box>
  );
};

export default TournamentDetails;
