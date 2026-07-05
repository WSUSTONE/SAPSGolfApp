import React from 'react';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Chip, Divider, Tooltip, useTheme,
} from '@mui/material';
import {
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  getMatchFormatLabel,
} from '@saps-golf/core';
import { SessionProjection } from './utils';
import { PlayerAvatar } from '../../components/PlayerAvatar';

interface PlayerTeeAssignment {
  slope: number;
  rating: number;
  par: number;
  teeName: string;
  teeId: string | null;
}

interface CourseTeesEntry {
  slope: number;
  rating: number;
  par_total: number;
  name: string;
  courseName: string;
}

interface Props {
  isTeamCupTournament: boolean;
  sessionProjections: SessionProjection[];
  players: SharedTournamentPlayer[];
  sessionIdMap: Record<string, string>;
  playerTeeAssignments: Record<string, Record<string, PlayerTeeAssignment>>;
  allCourseTees: Record<string, CourseTeesEntry[]>;
  teams: SharedTournamentTeam[];
  tournament: SharedTournament;
}

const TournamentPlayersTab: React.FC<Props> = ({
  isTeamCupTournament, sessionProjections, players, sessionIdMap,
  playerTeeAssignments, allCourseTees, teams, tournament,
}) => {
  const theme = useTheme();

  if (isTeamCupTournament && sessionProjections.length > 0 && players.length > 0) {
    return (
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
                    sx={{ fontWeight: 'bold', minWidth: 80, borderLeft: '1px solid', borderColor: 'divider' }}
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
                  <TableCell key={idx} align="center" sx={{ borderLeft: '1px solid', borderColor: 'divider' }}>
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
                    <TableCell key={idx} align="center" sx={{ borderLeft: '1px solid', borderColor: 'divider' }}>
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
                    <TableCell key={idx} align="center" sx={{ borderLeft: '1px solid', borderColor: 'divider' }}>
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
                        const sessionKey = `${session.dayNumber}-${session.sessionNumber}`;
                        const sessionId = sessionIdMap[sessionKey];
                        const playerId = player.player_id;
                        const playerTee = sessionId && playerId ? playerTeeAssignments[sessionId]?.[playerId] : null;

                        const useSlope = playerTee?.slope ?? session.slope;
                        const useRating = playerTee?.rating ?? session.rating;
                        const usePar = playerTee?.par ?? session.par;
                        const useTeeName = playerTee?.teeName ?? null;

                        let courseHcp: number | null = null;
                        let adjustedIndex: number | null = null;
                        let rawCalc: number | null = null;

                        const is18HoleFormat = ['best_ball', 'shamble', 'scramble'].includes(session.matchFormat);
                        const index18 = rawIndex != null ? Number(rawIndex) * (is18HoleFormat ? 2 : 1) : null;
                        if (index18 != null) {
                          adjustedIndex = index18 * session.multiplier;
                          if (useSlope != null && useRating != null) {
                            rawCalc = (adjustedIndex * useSlope) / 113 + (useRating - usePar);
                            courseHcp = Math.round(rawCalc);
                          } else {
                            courseHcp = Math.round(adjustedIndex);
                          }
                        }
                        const projectedHcp = index18 != null
                          ? Math.round(index18 * session.multiplier)
                          : null;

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
                              {is18HoleFormat ? `Index: ${Number(rawIndex).toFixed(1)} × 2 = ${index18?.toFixed(1)} × ${(session.multiplier * 100).toFixed(0)}% = ${adjustedIndex?.toFixed(2)}` : `Index: ${Number(rawIndex).toFixed(1)} × ${(session.multiplier * 100).toFixed(0)}% = ${adjustedIndex?.toFixed(2)}`}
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
                                  cursor: 'help',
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
    );
  }

  // Simple player list for non-Team Cup tournaments
  return (
    <Box>
      <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>Participants</Typography>
      <TableContainer sx={{ maxWidth: '100%', overflowX: 'auto' }}>
        <Table sx={{ minWidth: { xs: 300, sm: 'auto' } }}>
          <TableHead>
            <TableRow>
              <TableCell>Player</TableCell>
              <TableCell>H. Index</TableCell>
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
                        <PlayerAvatar
                          name={player.player?.name}
                          photoUrl={player.player?.profile_photo_url}
                          size={30}
                          sx={{ mr: 1 }}
                        />
                        <Typography variant="body2">{player.player?.name || 'Unknown Player'}</Typography>
                      </Box>
                    </TableCell>
                    <TableCell>
                      {player.index_override?.toFixed(1) || (player.player as any)?.index?.toFixed(1) || 'N/A'}
                    </TableCell>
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
  );
};

export default TournamentPlayersTab;
