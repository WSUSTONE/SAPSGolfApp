import React from 'react';
import { Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Avatar, Button, Chip, Divider,
} from '@mui/material';
import {
  Groups as GroupsIcon,
  PersonOutline as PersonIcon,
  EmojiEvents as TrophyIcon,
  Circle as CircleIcon,
  ScoreboardOutlined as ScorecardIcon,
  CalendarToday as CalendarIcon,
  Leaderboard as LeaderboardIcon,
  AccessTime as TeeTimeIcon,
} from '@mui/icons-material';
import {
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  TournamentRound as SharedTournamentRound,
} from '@saps-golf/core';
import { formatDate } from './utils';
import { isSessionLocked } from '../../utils/sessionLock';

interface Props {
  isTeamCupTournament: boolean;
  computedStatus: string;
  teams: SharedTournamentTeam[];
  teamPoints: Record<string, number>;
  playerPoints: Record<string, { points: number; teamId: string | null }>;
  players: SharedTournamentPlayer[];
  tournament: SharedTournament;
  rounds: SharedTournamentRound[];
  getTeamColor: (team?: SharedTournamentTeam, fallbackIndex?: number) => string;
  playerGroupByRound?: Record<string, string>;
  playingGroupsByRound?: Record<string, any[]>;
  authPlayerId?: string | null;
  playerSignup?: any;
  playerDecline?: any;
  onSignup?: () => void;
  onDecline?: () => void;
  isAdmin?: boolean; // role + admin mode — exempt from the session date lock
}

const formatTeeTimeFull = (time: string | null | undefined): string => {
  if (!time) return 'TBD';
  try {
    const [hours, minutes] = time.split(':').map(Number);
    const period = hours >= 12 ? 'PM' : 'AM';
    const displayHours = hours % 12 || 12;
    return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`;
  } catch { return String(time); }
};

const TournamentOverviewTab: React.FC<Props> = ({
  isTeamCupTournament, computedStatus, teams, teamPoints,
  playerPoints, players, tournament, rounds, getTeamColor,
  playerGroupByRound = {},
  playingGroupsByRound = {},
  authPlayerId = null,
  playerSignup,
  playerDecline,
  onSignup,
  onDecline,
  isAdmin = false,
}) => {
  return (
    <Box>
      <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
        Tournament Overview
      </Typography>

      {/* Signup/Decline Actions */}
      {tournament.is_registration_open && authPlayerId && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          {playerSignup ? (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
              <Typography variant="body1" color="success.main">
                ✓ You're signed up for this tournament
              </Typography>
              <Button
                variant="outlined"
                color="error"
                size="small"
                onClick={onDecline}
              >
                Withdraw
              </Button>
            </Box>
          ) : playerDecline ? (
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
              <Typography variant="body1" color="text.secondary">
                You declined this tournament
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={onSignup}
              >
                Sign Up
              </Button>
            </Box>
          ) : (
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <Button
                variant="contained"
                color="primary"
                onClick={onSignup}
              >
                Sign Up
              </Button>
              <Button
                variant="outlined"
                onClick={onDecline}
              >
                Decline
              </Button>
            </Box>
          )}
        </Paper>
      )}

      {/* My Scorecard — action item, high priority for players */}
      {rounds.length > 0 && Object.keys(playerGroupByRound).length > 0 && (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="subtitle1" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
            <ScorecardIcon color="primary" fontSize="small" />
            My Scorecard
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {rounds.map(round => {
              const groupId = playerGroupByRound[round.id];
              if (!groupId) return null;
              return (
                <Button
                  key={round.id}
                  component={Link}
                  to={`/tournaments/${tournament.id}/rounds/${round.id}/group/${groupId}`}
                  variant="contained"
                  size="small"
                  startIcon={<ScorecardIcon />}
                  sx={{ alignSelf: 'flex-start' }}
                >
                  {round.name || `Round ${round.round_number}`} — {isSessionLocked(round.date, isAdmin) ? 'View Scorecard' : 'Enter Scores'}
                </Button>
              );
            })}
          </Box>
        </Paper>
      )}

      {/* Rounds summary — round dates with leaderboard links */}
      {rounds.length > 0 ? (
        <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
          <Typography variant="subtitle1" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
            <CalendarIcon color="primary" fontSize="small" />
            Rounds
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {rounds.map((round, idx) => (
              <Box key={round.id}>
                {idx > 0 && <Divider sx={{ mb: 1 }} />}
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
                  <Box>
                    <Typography variant="body2" fontWeight="bold">
                      {round.name || `Round ${round.round_number}`}
                    </Typography>
                    {round.date && (
                      <Typography variant="caption" color="text.secondary">
                        {formatDate(round.date)}
                      </Typography>
                    )}
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    <Chip
                      label={(round as any).status ?? 'scheduled'}
                      size="small"
                      color={(round as any).status === 'complete' ? 'success' : (round as any).status === 'in_progress' ? 'warning' : 'default'}
                    />
                    <Button
                      component={Link}
                      to={tournament.scoring_type === 'best_ball_2'
                        ? `/tournaments/${tournament.id}/best-ball-leaderboard`
                        : `/tournaments/${tournament.id}/rounds/${round.id}/scores`}
                      variant="outlined"
                      size="small"
                      startIcon={<LeaderboardIcon />}
                    >
                      Leaderboard
                    </Button>
                  </Box>
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>
      ) : computedStatus === 'scheduled' ? (
        <Box sx={{ textAlign: 'center', py: 3 }}>
          <Typography variant="body1">
            This tournament is scheduled to start on {formatDate(tournament.start_date)}.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Check back once the tournament begins for live scores and results.
          </Typography>
        </Box>
      ) : !isTeamCupTournament ? (
        <Box sx={{ textAlign: 'center', py: 3 }}>
          <Typography variant="body2" color="text.secondary">
            No rounds have been added to this tournament yet.
          </Typography>
        </Box>
      ) : null}

      {/* Tee Times — when/where to play */}
      {rounds.map(round => {
        const groups: any[] = playingGroupsByRound[round.id] ?? [];
        if (groups.length === 0) return null;
        const myGroupId = playerGroupByRound[round.id];
        return (
          <Paper key={`teesheet-${round.id}`} variant="outlined" sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle1" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
              <TeeTimeIcon color="primary" fontSize="small" />
              Tee Sheet — {round.name || `Round ${round.round_number}`}
            </Typography>
            {/* Grid header */}
            <Box sx={{
              display: 'grid',
              gridTemplateColumns: '80px 1fr',
              px: 1, py: 0.5,
              bgcolor: 'grey.800',
              color: 'common.white',
              borderRadius: '4px 4px 0 0',
            }}>
              <Typography variant="caption" fontWeight="bold" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>Time</Typography>
              <Typography variant="caption" fontWeight="bold" sx={{ textTransform: 'uppercase', letterSpacing: 0.5 }}>Players</Typography>
            </Box>
            {groups.map((group: any, idx: number) => {
              const isMyGroup = group.group_id === myGroupId;
              const isMyGroupByPlayer = !myGroupId && authPlayerId &&
                group.players?.some((p: any) => p.player_id === authPlayerId);
              const highlight = isMyGroup || isMyGroupByPlayer;
              return (
                <Box
                  key={group.group_id}
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: '80px 1fr',
                    px: 1,
                    py: 1,
                    bgcolor: highlight ? 'primary.50' : idx % 2 === 0 ? 'background.paper' : 'action.hover',
                    borderBottom: '1px solid',
                    borderColor: highlight ? 'primary.main' : 'divider',
                    borderLeft: highlight ? '3px solid' : '3px solid transparent',
                    borderLeftColor: highlight ? 'primary.main' : 'transparent',
                  }}
                >
                  <Box>
                    <Typography variant="body2" fontWeight={highlight ? 'bold' : 'medium'} color={group.tee_time ? 'text.primary' : 'text.disabled'}>
                      {formatTeeTimeFull(group.tee_time)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">Hole {group.starting_hole}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5, alignItems: 'center' }}>
                    {(group.players ?? []).map((p: any) => {
                      const isMe = p.player_id === authPlayerId;
                      return (
                        <Chip
                          key={p.player_id}
                          label={p.player_name}
                          size="small"
                          variant={isMe ? 'filled' : 'outlined'}
                          color={isMe ? 'primary' : 'default'}
                          sx={{ fontSize: '0.7rem' }}
                        />
                      );
                    })}
                  </Box>
                </Box>
              );
            })}
          </Paper>
        );
      })}

      {/* Team Standings — results, below action items */}
      {isTeamCupTournament && teams.length === 2 && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography
            variant="h6"
            gutterBottom
            sx={{ display: 'flex', alignItems: 'center', gap: 1, justifyContent: 'center', fontSize: { xs: '1rem', sm: '1.25rem' } }}
          >
            <TrophyIcon color="primary" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
            Team Standings
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: { xs: 2, sm: 4 }, py: { xs: 1, sm: 2 } }}>
            {[...teams].sort((a, b) => (teamPoints[b.id] || 0) - (teamPoints[a.id] || 0)).map((team, idx) => {
              const teamColor = getTeamColor(team, idx);
              return (
                <Box key={team.id} sx={{ textAlign: 'center', minWidth: { xs: 80, sm: 120 } }}>
                  <Avatar sx={{ width: { xs: 40, sm: 50 }, height: { xs: 40, sm: 50 }, mx: 'auto', mb: 1, bgcolor: teamColor }}>
                    <GroupsIcon sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }} />
                  </Avatar>
                  <Typography variant="h6" fontWeight="bold" sx={{ fontSize: { xs: '0.875rem', sm: '1.25rem' } }}>
                    {team.name}
                  </Typography>
                  <Typography variant="h3" fontWeight="bold" sx={{ color: teamColor, fontSize: { xs: '1.75rem', sm: '3rem' } }}>
                    {teamPoints[team.id]?.toFixed(1) || '0'}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Paper>
      )}

      {/* Top Scorers — results */}
      {isTeamCupTournament && Object.keys(playerPoints).length > 0 && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, mb: { xs: 2, sm: 3 } }}>
          <Typography
            variant="h6"
            gutterBottom
            sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: { xs: '1rem', sm: '1.25rem' } }}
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
                      teamColor,
                      points: data.points,
                    };
                  })
                  .sort((a, b) => b.points - a.points)
                  .map((entry, idx) => (
                    <TableRow key={entry.playerId} hover>
                      <TableCell>
                        {idx < 3 ? (
                          <Avatar sx={{ bgcolor: idx === 0 ? 'gold' : idx === 1 ? 'silver' : '#cd7f32', width: 28, height: 28, fontSize: '0.875rem' }}>
                            {idx + 1}
                          </Avatar>
                        ) : idx + 1}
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
                        <Typography variant="body2" fontWeight="bold" sx={{ fontSize: { xs: '0.8rem', sm: '0.875rem' } }}>
                          {entry.points.toFixed(1)}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}
    </Box>
  );
};

export default TournamentOverviewTab;
