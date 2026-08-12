import React from 'react';
import { Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, Button, Divider,
} from '@mui/material';
import { Circle as CircleIcon } from '@mui/icons-material';
import { isSessionLocked } from '../../utils/sessionLock';
import {
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  TournamentRound as SharedTournamentRound,
  TournamentDaySchedule,
  TournamentSessionMatch,
  effectiveScoringType,
} from '@saps-golf/core';
import { formatDate, getStatusLabel, getStatusChipColor } from './utils';
import SkinsPanel from '../../components/SkinsPanel';
import RandomDrawTeamsPanel from '../../components/RandomDrawTeamsPanel';

// Null becomes '—' in the schedule context (different from the global formatTeeTime)
const formatScheduleTeeTime = (time: string | null): string => {
  if (!time) return '—';
  try {
    const [hours, minutes] = time.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
  } catch {
    return time;
  }
};

interface Props {
  isTeamCupTournament: boolean;
  schedule: TournamentDaySchedule[];
  sessionMatches: Record<string, TournamentSessionMatch[]>;
  matchResults: Record<string, any>;
  rounds: SharedTournamentRound[];
  tournament: SharedTournament;
  roundTeamIds: Record<string, string[]>;
  playerGroupByRound: Record<string, string>;
  authPlayerId: string | null;
  myTeamId: string | null;
  teams: SharedTournamentTeam[];
  players: SharedTournamentPlayer[];
  isAdmin: boolean;
  onNavigate: (path: string) => void;
  getTeamColor: (team?: SharedTournamentTeam, fallbackIndex?: number) => string;
  getRoundTeeTimeDisplay: (roundId: string) => string;
}

const isScrambleTeamScoringType = (scoringType?: string) =>
  scoringType === 'scramble_2' || scoringType === 'scramble_4' || scoringType === 'scramble_6';

const TournamentRoundsTab: React.FC<Props> = ({
  isTeamCupTournament, schedule, sessionMatches, matchResults,
  rounds, tournament, roundTeamIds, playerGroupByRound, authPlayerId,
  myTeamId, teams, players, isAdmin, onNavigate, getTeamColor, getRoundTeeTimeDisplay,
}) => {
  const isScrambleTeam = isScrambleTeamScoringType(tournament.scoring_type);
  const renderSessionMatchResult = (matchId: string, homeName: string, awayName: string) => {
    const result = matchResults[matchId];
    if (!result) return null;
    const { home_team_points, away_team_points, status } = result;
    if (typeof home_team_points !== 'number' || typeof away_team_points !== 'number') return null;

    let label = `Tied ${home_team_points}-${away_team_points}`;
    if (home_team_points > away_team_points) {
      label = `${homeName || 'Home'} won ${home_team_points}-${away_team_points}`;
    } else if (away_team_points > home_team_points) {
      label = `${awayName || 'Away'} won ${away_team_points}-${home_team_points}`;
    }

    const statusPrefix = status === 'pending_confirmation' ? 'Pending confirmation • ' : '';
    return (
      <Typography
        variant="caption"
        sx={{ display: 'block', mt: 0.5, fontWeight: 600, color: status === 'pending_confirmation' ? 'warning.main' : 'success.main' }}
      >
        {statusPrefix}{label}
      </Typography>
    );
  };

  if (isTeamCupTournament) {
    return (
      <>
        <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
          Match Schedule
        </Typography>

        {schedule.length > 0 ? (
          schedule.map((day) => {
            const dayMatches = ((day as any).sessions || []).flatMap((session: any) =>
              (sessionMatches[session.id] || []).map((match: any) => ({
                ...match,
                sessionFormat: session.match_format,
                sessionPoints: session.points_per_match,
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

                        return (
                          <TableRow
                            key={match.id}
                            hover
                            onClick={() => {
                              if (isAdmin) {
                                onNavigate(`/admin/tournaments/${tournament.id}/session-match/${match.id}/scorecard`);
                              } else {
                                onNavigate(`/tournaments/${tournament.id}/session-match/${match.id}`);
                              }
                            }}
                            sx={{ cursor: 'pointer' }}
                          >
                            <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.sequence_number}</TableCell>
                            <TableCell>
                              <Typography variant="body2" sx={{ fontWeight: 'medium', fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                                {formatScheduleTeeTime((match as any).tee_time)}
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
            <Typography variant="body1">No schedule has been configured for this tournament yet.</Typography>
          </Box>
        )}
      </>
    );
  }

  // Regular rounds table (non-Team Cup)
  return (
    <>
      <Typography variant="h6" gutterBottom>Rounds</Typography>

      {rounds.length > 0 ? (
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Round</TableCell>
                <TableCell>Date</TableCell>
                {isScrambleTeam && <TableCell>Tee Time</TableCell>}
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rounds.map((round) => {
                // Honor a per-round scoring override (e.g. an individual round
                // inside a team tournament) for the score-entry routing.
                const effType = effectiveScoringType(round, tournament.scoring_type);
                const isRoundScrambleTeam = isScrambleTeamScoringType(effType);
                const isGroupType = effType === 'best_3_of_4_net' || effType === 'best_ball_2'
                  || effType === 'net' || effType === 'gross';
                return (
                <TableRow key={round.id} hover>
                  <TableCell>{round.name?.trim() || `Round ${round.round_number}`}</TableCell>
                  <TableCell>{round.date && formatDate(round.date)}</TableCell>
                  {isScrambleTeam && (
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
                    {isRoundScrambleTeam && (() => {
                      const teamId = players.find(p => p.player_id === authPlayerId)?.team_id;
                      const assigned = roundTeamIds[round.id];
                      const inThisRound = teamId && (!assigned?.length || assigned.includes(teamId));
                      return inThisRound ? (
                        <Button
                          size="small"
                          variant="contained"
                          component={Link}
                          to={`/tournaments/${tournament.id}/rounds/${round.id}/enter`}
                        >
                          {isSessionLocked(round.date, isAdmin) ? 'View Scorecard' : 'Enter Score'}
                        </Button>
                      ) : null;
                    })()}
                    {isGroupType && (() => {
                      const groupId = playerGroupByRound[round.id];
                      return groupId ? (
                        <Button
                          size="small"
                          variant="contained"
                          component={Link}
                          to={`/tournaments/${tournament.id}/rounds/${round.id}/group/${groupId}`}
                        >
                          {isSessionLocked(round.date, isAdmin) ? 'View Scorecard' : 'Enter Score'}
                        </Button>
                      ) : null;
                    })()}
                    {effType === 'best_3_of_4_net' && myTeamId && (
                      <Button
                        size="small"
                        variant="outlined"
                        component={Link}
                        to={`/tournaments/${tournament.id}/rounds/${round.id}/team/${myTeamId}/scorecard-b3o4`}
                      >
                        Team Scorecard
                      </Button>
                    )}
                    <Button
                      size="small"
                      variant="outlined"
                      component={Link}
                      to={`/tournaments/${tournament.id}/rounds/${round.id}/scores`}
                    >
                      Leaderboard
                    </Button>
                  </TableCell>
                </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Box sx={{ textAlign: 'center', py: 3 }}>
          <Typography variant="body1">No rounds have been scheduled for this tournament yet.</Typography>
        </Box>
      )}

      {rounds.map((round) => {
        const roundName = round.name?.trim() || `Round ${round.round_number}`;
        return (
          <Box key={`skins-${round.id}`} sx={{ mt: 2 }}>
            <SkinsPanel tournamentId={tournament.id} roundId={round.id} allowManage={false} roundName={roundName} />
          </Box>
        );
      })}

      {rounds.map((round) => {
        const effType = effectiveScoringType(round, tournament.scoring_type);
        if (effType !== 'net' && effType !== 'gross' && effType !== 'best_3_of_4_net') return null;
        const roundName = round.name?.trim() || `Round ${round.round_number}`;
        return (
          <Box key={`random-draw-${round.id}`} sx={{ mt: 2 }}>
            <RandomDrawTeamsPanel tournamentId={tournament.id} roundId={round.id} allowManage={false} roundName={roundName} />
          </Box>
        );
      })}
    </>
  );
};

export default TournamentRoundsTab;
