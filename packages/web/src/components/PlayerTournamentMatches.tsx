import React, { useEffect, useState } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  CircularProgress,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Button,
} from '@mui/material';
import {
  EmojiEvents as TrophyIcon,
  Event as EventIcon,
  CalendarToday,
  SportsGolf,
  Group,
} from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { format } from 'date-fns';
import {
  parseDateLocal,
  getMatchFormatLabel,
  computeTournamentStatus,
  ScoringTypeLabels,
  effectiveScoringType,
} from '@saps-golf/core';
import { useNavigate } from 'react-router-dom';

interface TournamentMatch {
  id: string;
  tournament_id: string;
  tournament_name: string;
  day_date: string;
  session_name: string;
  match_format: string;
  teammates: string[];
  opponents: string[];
  course_name?: string;
  tee_time?: string;
}

interface ScorecardRound {
  roundId: string;
  roundName: string;
  teeTime?: string;
  enterUrl: string;
  label: string;
}

interface UpcomingTournament {
  id: string;
  name: string;
  start_date: string;
  scoring_type: string;
  team_id?: string;
  scorecardRounds?: ScorecardRound[];
}

export const PlayerTournamentMatches: React.FC = () => {
  const [matches, setMatches] = useState<TournamentMatch[]>([]);
  const [upcomingTournaments, setUpcomingTournaments] = useState<UpcomingTournament[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { player, isLinked, isAdmin, adminModeEnabled } = useAuth();
  const supabase = useSupabase();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchTournamentMatches = async () => {
      if (!isLinked || !player?.id) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        const { data: sessionMatches, error: matchError } = await supabase
          .from('tournament_session_matches')
          .select(`
            id,
            tournament_id,
            match_format,
            metadata,
            tee_time,
            tournaments (
              id,
              name,
              status,
              is_test
            ),
            tournament_days (
              date,
              courses (
                name
              )
            ),
            tournament_sessions (
              name
            )
          `);

        if (matchError) throw matchError;

        const playerMatches = (sessionMatches || []).filter((match: any) => {
          const metadata = match.metadata || {};
          const homePlayers = metadata.home_players || [];
          const awayPlayers = metadata.away_players || [];
          return (
            homePlayers.some((p: any) => p.player_id === player.id) ||
            awayPlayers.some((p: any) => p.player_id === player.id)
          );
        });

        const upcomingMatches = playerMatches.filter((match: any) => {
          const tournament = match.tournaments;
          if (!tournament || tournament.is_test || tournament.is_hidden) return false;
          return tournament.status === 'scheduled' || tournament.status === 'in_progress';
        });

        const transformed: TournamentMatch[] = upcomingMatches.map((match: any) => {
          const metadata = match.metadata || {};
          const homePlayers = metadata.home_players || [];
          const awayPlayers = metadata.away_players || [];
          const isHome = homePlayers.some((p: any) => p.player_id === player.id);

          const teammates = isHome
            ? homePlayers.filter((p: any) => p.player_id !== player.id).map((p: any) => p.name)
            : awayPlayers.filter((p: any) => p.player_id !== player.id).map((p: any) => p.name);

          const opponents = isHome
            ? awayPlayers.map((p: any) => p.name)
            : homePlayers.map((p: any) => p.name);

          return {
            id: match.id,
            tournament_id: match.tournament_id,
            tournament_name: match.tournaments?.name || 'Tournament',
            day_date: match.tournament_days?.date || '',
            session_name: match.tournament_sessions?.name || '',
            match_format: match.match_format || '',
            teammates,
            opponents,
            course_name: match.tournament_days?.courses?.name,
            tee_time: match.tee_time,
          };
        });

        transformed.sort(
          (a, b) => (parseDateLocal(a.day_date)?.getTime() || 0) - (parseDateLocal(b.day_date)?.getTime() || 0)
        );
        setMatches(transformed);

        const { data: playerTournamentRows, error: rosterError } = await supabase
          .from('tournament_players')
          .select(`
            tournament_id,
            team_id,
            tournaments (
              id,
              name,
              status,
              is_test,
              is_hidden,
              start_date,
              end_date,
              scoring_type
            )
          `)
          .eq('player_id', player.id)
          .eq('is_active', true);

        if (rosterError) throw rosterError;

        const tournamentMap = new Map<string, UpcomingTournament>();
        for (const row of (playerTournamentRows || []) as any[]) {
          const tournament = row.tournaments;
          if (!tournament || tournament.is_test || tournament.is_hidden) continue;

          const derivedStatus = computeTournamentStatus(tournament.start_date, tournament.end_date);
          const isVisibleUpcoming =
            tournament.status === 'scheduled' ||
            tournament.status === 'in_progress' ||
            derivedStatus === 'scheduled' ||
            derivedStatus === 'in_progress';

          if (!isVisibleUpcoming) continue;

          tournamentMap.set(tournament.id, {
            id: tournament.id,
            name: tournament.name || 'Tournament',
            start_date: tournament.start_date || '',
            scoring_type: tournament.scoring_type || 'net',
            team_id: row.team_id ?? undefined,
          });
        }

        // Fetch all rounds for upcoming tournaments and find the next one(s) with a scorecard available
        const visibleTournaments = Array.from(tournamentMap.values());
        if (visibleTournaments.length > 0) {
          const tournamentIds = visibleTournaments.map(t => t.id);

          const { data: roundRows, error: roundsError } = await supabase
            .from('tournament_rounds' as any)
            .select('id, round_number, tournament_id, date, status, scoring_type')
            .in('tournament_id', tournamentIds)
            .order('date', { ascending: true });

          if (roundsError) throw roundsError;

          const today = new Date();
          today.setHours(0, 0, 0, 0);

          const roundsByTournament = new Map<string, any[]>();
          for (const round of (roundRows ?? []) as any[]) {
            if (!roundsByTournament.has(round.tournament_id)) {
              roundsByTournament.set(round.tournament_id, []);
            }
            roundsByTournament.get(round.tournament_id)!.push(round);
          }

          const playingGroupTypes = new Set([
            'best_3_of_4_net',
            'best_ball_2',
            'net',
            'gross',
            'horse_race',
          ]);

          const scrambleTeamTypes = new Set(['scramble_2', 'scramble_4', 'scramble_6']);

          const playingGroupTournaments = visibleTournaments.filter(t =>
            playingGroupTypes.has(t.scoring_type)
            // Also include tournaments whose rounds override to a group format
            // (e.g. an individual round inside a scramble tournament).
            || (roundsByTournament.get(t.id) ?? []).some(
              r => playingGroupTypes.has(effectiveScoringType(r, t.scoring_type))
            )
          );

          // round_id -> the player's tee time for that round (group or scramble-6 team).
          const teeTimeByRoundId = new Map<string, string>();

          const playerGroupByRound: Record<string, string> = {};
          if (playingGroupTournaments.length > 0) {
            const allRoundIds = Array.from(roundsByTournament.values()).flat().map(r => r.id);
            if (allRoundIds.length > 0) {
              const { data: pgpRows } = await (supabase as any)
                .from('tournament_playing_group_players')
                .select('round_id, group_id, tournament_playing_groups(tee_time)')
                .eq('player_id', player.id)
                .in('round_id', allRoundIds);

              for (const row of (pgpRows ?? []) as any[]) {
                playerGroupByRound[row.round_id] = row.group_id;
                const tt = row.tournament_playing_groups?.tee_time;
                if (tt) teeTimeByRoundId.set(row.round_id, tt);
              }
            }
          }

          const scrambleTeamTournaments = visibleTournaments.filter(t => scrambleTeamTypes.has(t.scoring_type) && t.team_id);
          const teamIdToTournamentId = new Map<string, string>();
          for (const t of scrambleTeamTournaments) teamIdToTournamentId.set(t.team_id!, t.id);

          let teamRoundAssignments: Map<string, string[]> = new Map();
          if (scrambleTeamTournaments.length > 0) {
            const teamIds = scrambleTeamTournaments.map(t => t.team_id!);
            let { data: rtRows, error: rtRowsError } = await supabase
              .from('tournament_round_teams' as any)
              .select('round_id, team_id, tee_time')
              .in('team_id', teamIds);

            if (rtRowsError) {
              const message = (rtRowsError as any)?.message || '';
              if (message.includes('tee_time')) {
                const fallback = await supabase
                  .from('tournament_round_teams' as any)
                  .select('round_id, team_id')
                  .in('team_id', teamIds);
                rtRows = fallback.data;
                rtRowsError = fallback.error;
              }
            }

            if (rtRowsError) throw rtRowsError;

            for (const row of (rtRows ?? []) as any[]) {
              const list = teamRoundAssignments.get(row.team_id) || [];
              list.push(row.round_id);
              teamRoundAssignments.set(row.team_id, list);
              if (row.tee_time) teeTimeByRoundId.set(row.round_id, row.tee_time);
            }
          }

          for (const tournament of visibleTournaments) {
            const rounds = roundsByTournament.get(tournament.id) || [];
            if (rounds.length === 0) continue;

            const upcomingRounds = rounds.filter((r: any) => {
              const roundDate = r.date ? parseDateLocal(r.date) : null;
              return r.status !== 'complete' && (!roundDate || roundDate >= today);
            });

            const roundsToShow = upcomingRounds.length > 0 ? upcomingRounds : [rounds[rounds.length - 1]];

            const scorecardRounds: ScorecardRound[] = [];
            for (const round of roundsToShow) {
              let enterUrl: string | null = null;
              let label: string | null = null;

              // View-only until the round's date (admins in admin mode exempt).
              const rDate = round.date ? parseDateLocal(round.date) : null;
              const locked = !!rDate && !(isAdmin && adminModeEnabled) && rDate > today;
              const teeSuffix = teeTimeByRoundId.get(round.id) ? ` @ ${formatTeeTime(teeTimeByRoundId.get(round.id))}` : '';
              // Multi-day tournaments need the date on each round's button —
              // "Round 1" alone doesn't say which day it falls on.
              const dateSuffix = rDate ? ` · ${format(rDate, 'MMM d')}` : '';

              // Honor a per-round scoring override so an individual round inside a
              // team tournament routes to the right scorecard.
              const effType = effectiveScoringType(round, tournament.scoring_type);

              if (scrambleTeamTypes.has(effType) && tournament.team_id) {
                const assigned = teamRoundAssignments.get(tournament.team_id) || [];
                if (assigned.length === 0 || assigned.includes(round.id)) {
                  enterUrl = `/tournaments/${tournament.id}/rounds/${round.id}/enter`;
                  label = roundsToShow.length === 1
                    ? `${locked ? 'View Scorecard' : 'Enter Score'}${dateSuffix}${teeSuffix}`
                    : `${locked ? 'View' : 'Enter'} – Round ${round.round_number}${dateSuffix}${teeSuffix}`;
                }
              } else if (playingGroupTypes.has(effType)) {
                const groupId = playerGroupByRound[round.id];
                if (groupId) {
                  enterUrl = `/tournaments/${tournament.id}/rounds/${round.id}/group/${groupId}`;
                  label = roundsToShow.length === 1
                    ? `${locked ? 'View Scorecard' : 'Enter Score'}${dateSuffix}${teeSuffix}`
                    : `${locked ? 'View' : 'Enter'} – Round ${round.round_number}${dateSuffix}${teeSuffix}`;
                } else if (effType === 'best_3_of_4_net' && tournament.team_id) {
                  enterUrl = `/tournaments/${tournament.id}/rounds/${round.id}/team/${tournament.team_id}/scorecard-b3o4`;
                  label = roundsToShow.length === 1
                    ? `${locked ? 'View Team Card' : 'Enter Team Score'}${dateSuffix}${teeSuffix}`
                    : `${locked ? 'View Team' : 'Enter Team'} – Round ${round.round_number}${dateSuffix}${teeSuffix}`;
                }
              }

              if (enterUrl && label) {
                scorecardRounds.push({
                  roundId: round.id,
                  roundName: `Round ${round.round_number}`,
                  teeTime: teeTimeByRoundId.get(round.id),
                  enterUrl,
                  label,
                });
              }
            }

            if (scorecardRounds.length > 0) {
              tournament.scorecardRounds = scorecardRounds;
            }
          }
        }

        const upcomingFromRoster = Array.from(tournamentMap.values()).sort(
          (a, b) => (parseDateLocal(a.start_date)?.getTime() || 0) - (parseDateLocal(b.start_date)?.getTime() || 0)
        );

        setUpcomingTournaments(upcomingFromRoster);
      } catch (err: any) {
        console.error('Error fetching tournament matches:', err);
        setError('Failed to load tournament matches');
      } finally {
        setLoading(false);
      }
    };

    fetchTournamentMatches();
  }, [player?.id, isLinked, supabase]);

  const formatDate = (dateString: string) => {
    try {
      if (!dateString) return 'TBD';
      const date = parseDateLocal(dateString);
      if (!date) return 'TBD';
      return format(date, 'EEE, MMM d');
    } catch {
      return dateString;
    }
  };

  const formatTeeTime = (time: string | undefined) => {
    if (!time) return null;
    try {
      const [hours, minutes] = time.split(':').map(Number);
      const period = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours % 12 || 12;
      return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
    } catch {
      return time;
    }
  };

  const handleMatchClick = (match: TournamentMatch) => {
    if (isAdmin && adminModeEnabled) {
      navigate(`/admin/tournaments/${match.tournament_id}/session-match/${match.id}/scorecard`);
    } else {
      navigate(`/tournaments/${match.tournament_id}/session-match/${match.id}`);
    }
  };

  const handleTournamentClick = (tournamentId: string) => {
    navigate(`/tournaments/${tournamentId}`);
  };

  const tournamentsWithoutScheduledMatches = upcomingTournaments.filter(
    (tournament) => !matches.some((match) => match.tournament_id === tournament.id)
  );

  if (loading) {
    return (
      <Card sx={{ height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 100 }}>
        <CircularProgress size={24} />
      </Card>
    );
  }

  if (error) {
    return (
      <Card sx={{ height: '100%' }}>
        <CardContent sx={{ py: 1.5 }}>
          <Typography variant="body2" color="error">{error}</Typography>
        </CardContent>
      </Card>
    );
  }

  if (matches.length === 0 && tournamentsWithoutScheduledMatches.length === 0) {
    return null;
  }

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ py: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <TrophyIcon color="primary" />
          <Typography variant="h6">Upcoming Tournaments</Typography>
        </Box>

        {matches.length > 0 && (
          <>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
              Scheduled Matches
            </Typography>
            <List dense disablePadding>
              {matches.map((match, index) => (
                <React.Fragment key={match.id}>
                  {index > 0 && <Divider />}
                  <ListItem
                    sx={{
                      px: 0,
                      cursor: 'pointer',
                      '&:hover': { bgcolor: 'action.hover' },
                      borderRadius: 1,
                    }}
                    onClick={() => handleMatchClick(match)}
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      <SportsGolf fontSize="small" color="action" />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="body2" fontWeight="bold">
                            {match.tournament_name}
                          </Typography>
                          <Chip
                            label={getMatchFormatLabel(match.match_format)}
                            size="small"
                            variant="outlined"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Box>
                      }
                      secondary={
                        <Box component="span" sx={{ display: 'block' }}>
                          <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <CalendarToday sx={{ fontSize: 12 }} />
                            {formatDate(match.day_date)}
                            {formatTeeTime(match.tee_time) && ` @ ${formatTeeTime(match.tee_time)}`}
                            {match.session_name && ` • ${match.session_name}`}
                            {match.course_name && ` • ${match.course_name}`}
                          </Typography>
                          <Typography variant="caption" component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mt: 0.25 }}>
                            <Group sx={{ fontSize: 12 }} />
                            vs {match.opponents.join(' & ') || 'TBD'}
                            {match.teammates.length > 0 && (
                              <span style={{ color: '#666' }}> (with {match.teammates.join(' & ')})</span>
                            )}
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItem>
                </React.Fragment>
              ))}
            </List>
          </>
        )}

        {tournamentsWithoutScheduledMatches.length > 0 && (
          <>
            {matches.length > 0 && <Divider sx={{ my: 1 }} />}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
              Team Tournaments
            </Typography>
            <List dense disablePadding>
              {tournamentsWithoutScheduledMatches.map((tournament, index) => (
                <React.Fragment key={tournament.id}>
                  {index > 0 && <Divider />}
                  <ListItem
                    sx={{ px: 0, borderRadius: 1 }}
                    onClick={() => handleTournamentClick(tournament.id)}
                  >
                    <ListItemIcon sx={{ minWidth: 36 }}>
                      <EventIcon fontSize="small" color="action" />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                          <Typography variant="body2" fontWeight="bold" sx={{ cursor: 'pointer' }}>
                            {tournament.name}
                          </Typography>
                          <Chip
                            label={ScoringTypeLabels[tournament.scoring_type as keyof typeof ScoringTypeLabels] || tournament.scoring_type}
                            size="small"
                            variant="outlined"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Box>
                      }
                      secondary={
                        <span>
                          <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <CalendarToday sx={{ fontSize: 12 }} />
                            Starts {formatDate(tournament.start_date)}
                          </Typography>
                          {tournament.scorecardRounds && tournament.scorecardRounds.length > 0 && (
                            <span style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }} onClick={e => e.stopPropagation()}>
                              {tournament.scorecardRounds.map(r => (
                                <Button
                                  key={r.roundId}
                                  size="small"
                                  variant="contained"
                                  sx={{ py: 0, height: 24, fontSize: '0.7rem' }}
                                  onClick={() => navigate(r.enterUrl)}
                                >
                                  {r.label}
                                </Button>
                              ))}
                            </span>
                          )}
                        </span>
                      }
                    />
                  </ListItem>
                </React.Fragment>
              ))}
            </List>
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default PlayerTournamentMatches;
