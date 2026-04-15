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

interface UpcomingTournament {
  id: string;
  name: string;
  start_date: string;
  scoring_type: string;
  team_id?: string;
  scorecardRounds?: { roundId: string; roundName: string; teeTime?: string }[];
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

        // For scramble_6 tournaments, fetch which rounds the player's team is assigned to
        const scramble6 = Array.from(tournamentMap.values()).filter(
          t => t.scoring_type === 'scramble_6' && t.team_id
        );
        if (scramble6.length > 0) {
          const teamIds = scramble6.map(t => t.team_id!);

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

          const assignedRoundIds = (rtRows ?? []).map((r: any) => r.round_id as string);
          const teeTimeByRoundId = new Map<string, string>();
          for (const row of (rtRows ?? []) as any[]) {
            if (row?.tee_time) teeTimeByRoundId.set(row.round_id, row.tee_time as string);
          }

          const { data: roundRows } = await supabase
            .from('tournament_rounds' as any)
            .select('id, round_number, tournament_id')
            .in('tournament_id', scramble6.map(t => t.id));

          for (const round of (roundRows ?? []) as any[]) {
            if (assignedRoundIds.length > 0 && !assignedRoundIds.includes(round.id)) continue;
            const t = tournamentMap.get(round.tournament_id);
            if (!t) continue;
            if (!t.scorecardRounds) t.scorecardRounds = [];
            t.scorecardRounds.push({
              roundId: round.id,
              roundName: `Round ${round.round_number}`,
              teeTime: teeTimeByRoundId.get(round.id),
            });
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
                                  onClick={() => navigate(`/tournaments/${tournament.id}/rounds/${r.roundId}/enter`)}
                                >
                                  {tournament.scorecardRounds!.length === 1
                                    ? `Enter Score${formatTeeTime(r.teeTime) ? ` @ ${formatTeeTime(r.teeTime)}` : ''}`
                                    : `Enter – ${r.roundName}${formatTeeTime(r.teeTime) ? ` @ ${formatTeeTime(r.teeTime)}` : ''}`}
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
