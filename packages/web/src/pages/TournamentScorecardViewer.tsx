import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Button, CircularProgress, Chip,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon, Print as PrintIcon, Refresh as RefreshIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import {
  TournamentRepository,
  calculateSessionHandicaps,
  getScramblePercentages,
  parseDateLocal,
  TEAM_SCORING_TYPES,
} from '@saps-golf/core';
import type {
  Tournament,
  TournamentRound,
  TournamentPlayer,
  TournamentTeam,
  PlayerScore,
  CourseHole,
  PlayerIndexInput,
} from '@saps-golf/core';

const TournamentScorecardViewer = () => {
  const { tournamentId, roundId } = useParams<{ tournamentId: string; roundId: string }>();
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [round, setRound] = useState<TournamentRound | null>(null);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayer[]>([]);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [teamTeeTimes, setTeamTeeTimes] = useState<Record<string, string>>({});
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [scores, setScores] = useState<PlayerScore[]>([]);

  const supabase = useSupabase();
  const tournamentRepo = useMemo(() => new TournamentRepository(supabase), [supabase]);

  const isScramble6 = tournament?.scoring_type === 'scramble_6';

  const formatTeeTime = (time: string | null | undefined) => {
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

  const displayedHoles = useMemo(() => {
    const totalHoles = round?.num_holes ?? 18;
    if (totalHoles === 9) {
      const isBack = (round?.name || '').toLowerCase().includes('back');
      return isBack ? courseHoles.slice(9, 18) : courseHoles.slice(0, 9);
    }
    return courseHoles.slice(0, totalHoles);
  }, [courseHoles, round?.num_holes, round?.name]);

  const teamGroups = useMemo(() => {
    if (!isScramble6 || !teams.length || !tournamentPlayers.length) return [];
    return teams.map(team => {
      const members = tournamentPlayers
        .filter(p => p.team_id === team.id)
        .sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
      const representative = members[0];
      const playerInputs: PlayerIndexInput[] = members.map(p => ({
        playerId: p.player_id,
        name: p.player?.name ?? 'Unknown',
        index: p.index_override ?? 0,
      }));
      const { teamHandicap } = calculateSessionHandicaps(playerInputs, {
        format: 'scramble',
        scramblePercentages: getScramblePercentages(members.length),
      });
      return { team, members, representative, teamHandicap: teamHandicap ?? 0 };
    });
  }, [isScramble6, teams, tournamentPlayers]);

  // Sort teams for leaderboard display.
  // For scramble_6 we rank by gross score (UI hides net/handicap and users expect gross ordering).
  // For other formats we keep net-first ordering with gross fallback.
  const rankedGroups = useMemo(() => {
    return [...teamGroups].sort((a, b) => {
      const sA = scores.find(s => s.player_id === a.representative?.player_id);
      const sB = scores.find(s => s.player_id === b.representative?.player_id);

      // Always place DNF or missing scores at the bottom.
      const aMissing = !sA || sA.dnf || sA.gross_score == null;
      const bMissing = !sB || sB.dnf || sB.gross_score == null;
      if (aMissing && bMissing) return 0;
      if (aMissing) return 1;
      if (bMissing) return -1;

      const rankA = isScramble6
        ? (sA.gross_score as number)
        : (sA.net_score ?? sA.gross_score ?? Number.MAX_SAFE_INTEGER);
      const rankB = isScramble6
        ? (sB.gross_score as number)
        : (sB.net_score ?? sB.gross_score ?? Number.MAX_SAFE_INTEGER);

      return rankA - rankB;
    });
  }, [teamGroups, scores, isScramble6]);

  useEffect(() => {
    const fetchData = async () => {
      if (!tournamentId || !roundId) return;
      setLoading(true);
      try {
        const [tournamentData, roundData, players, existingScores] = await Promise.all([
          tournamentRepo.getTournamentById(tournamentId),
          tournamentRepo.getTournamentRoundById(roundId),
          tournamentRepo.getTournamentPlayers(tournamentId),
          tournamentRepo.getTournamentRoundScores(roundId),
        ]);

        if (!tournamentData || !roundData) return;
        setTournament(tournamentData);
        setRound(roundData);
        setTournamentPlayers(players);
        setScores(existingScores);

        if (tournamentData.scoring_type && TEAM_SCORING_TYPES.includes(tournamentData.scoring_type)) {
          const teamsData = await tournamentRepo.getTournamentTeams(tournamentId);
          let { data: roundTeamRows, error: roundTeamRowsError } = await supabase
            .from('tournament_round_teams' as any)
            .select('team_id, tee_time')
            .eq('round_id', roundId);

          if (roundTeamRowsError) {
            const message = (roundTeamRowsError as any)?.message || '';
            if (message.includes('tee_time')) {
              const fallback = await supabase
                .from('tournament_round_teams' as any)
                .select('team_id')
                .eq('round_id', roundId);
              roundTeamRows = fallback.data;
              roundTeamRowsError = fallback.error;
            }
          }

          if (roundTeamRowsError) throw roundTeamRowsError;

          const assignedIds = (roundTeamRows ?? []).map((r: any) => r.team_id as string);
          const teeTimes: Record<string, string> = {};
          for (const row of (roundTeamRows ?? []) as any[]) {
            if (row?.tee_time) teeTimes[row.team_id] = row.tee_time;
          }
          setTeamTeeTimes(teeTimes);

          setTeams(assignedIds.length > 0
            ? teamsData.filter(t => assignedIds.includes(t.id))
            : teamsData);
        }

        if (roundData.course_id) {
          setCourseHoles(await tournamentRepo.getCourseHoles(roundData.course_id));
        }
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [tournamentId, roundId, tournamentRepo, supabase, refreshKey]);

  const totalPar = displayedHoles.reduce((s, h) => s + h.par, 0);
  const isBackNine = (round?.name || '').toLowerCase().includes('back');
  const nineLabel = isBackNine ? 'IN' : 'OUT';
  const is18Hole = displayedHoles.length === 18;
  const frontNinePar = is18Hole ? displayedHoles.slice(0, 9).reduce((s, h) => s + h.par, 0) : 0;
  const backNinePar = is18Hole ? displayedHoles.slice(9, 18).reduce((s, h) => s + h.par, 0) : 0;

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!tournament || !round) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography variant="h6" color="error">Scorecard not found</Typography>
        <Button component={Link} to="/tournaments" sx={{ mt: 2 }}>Back to Tournaments</Button>
      </Box>
    );
  }

  const cellSx = { px: { xs: 0.5, sm: 1 }, py: 0.75, textAlign: 'center' as const, borderRight: '1px solid', borderColor: 'divider' };

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Nav row */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Button startIcon={<ArrowBackIcon />} component={Link} to={`/tournaments/${tournamentId}`}>
          Back
        </Button>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button startIcon={<RefreshIcon />} onClick={() => setRefreshKey(k => k + 1)} variant="outlined" size="small" disabled={loading}>
            Refresh
          </Button>
          <Button startIcon={<PrintIcon />} onClick={() => window.print()} variant="outlined" size="small">
            Print
          </Button>
        </Box>
      </Box>

      {/* Tournament / round info */}
      <Paper elevation={2} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }}>
        <Typography variant="h5" fontWeight="bold">{tournament.name}</Typography>
        <Typography variant="subtitle1" color="text.secondary">
          {[
            round.name || `Round ${round.round_number}`,
            round.course?.name,
            round.date
              ? parseDateLocal(round.date)?.toLocaleDateString(undefined, {
                  weekday: 'long', month: 'long', day: 'numeric', year: 'numeric',
                })
              : null,
          ].filter(Boolean).join(' · ')}
        </Typography>
      </Paper>

      {displayedHoles.length === 0 ? (
        <Paper elevation={2} sx={{ p: 3, textAlign: 'center' }}>
          <Typography color="text.secondary">No hole data available for this round.</Typography>
        </Paper>
      ) : (
        <Paper elevation={2} sx={{ overflowX: 'auto' }}>
          <TableContainer>
            <Table size="small" sx={{ minWidth: 500 }}>
              <TableHead>
                {/* ── Hole numbers ── */}
                <TableRow sx={{ bgcolor: 'primary.main' }}>
                  <TableCell sx={{ ...cellSx, textAlign: 'left', minWidth: 160, color: 'primary.contrastText', fontWeight: 'bold' }}>
                    HOLE
                  </TableCell>
                  {displayedHoles.map((h, idx) => (
                    <React.Fragment key={h.hole_number}>
                      {is18Hole && idx === 9 && (
                        <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 48 }}>IN</TableCell>
                      )}
                      <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 36 }}>
                        {h.hole_number}
                      </TableCell>
                    </React.Fragment>
                  ))}
                  <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 48 }}>{is18Hole ? 'OUT' : nineLabel}</TableCell>
                  {is18Hole && (
                    <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 48 }}>TOT</TableCell>
                  )}
                  {!isScramble6 && (
                    <>
                      <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 44 }}>HCP</TableCell>
                      <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 44 }}>NET</TableCell>
                    </>
                  )}
                </TableRow>

                {/* ── Par row ── */}
                <TableRow sx={{ bgcolor: 'action.hover' }}>
                  <TableCell sx={{ ...cellSx, textAlign: 'left', fontWeight: 'bold', color: 'text.secondary' }}>PAR</TableCell>
                  {displayedHoles.map((h, idx) => (
                    <React.Fragment key={h.hole_number}>
                      {is18Hole && idx === 9 && (
                        <TableCell sx={{ ...cellSx, fontWeight: 'bold', color: 'text.secondary' }}>{frontNinePar}</TableCell>
                      )}
                      <TableCell sx={{ ...cellSx, fontWeight: 'bold', color: 'text.secondary' }}>
                        {h.par}
                      </TableCell>
                    </React.Fragment>
                  ))}
                  <TableCell sx={{ ...cellSx, fontWeight: 'bold', color: 'text.secondary' }}>{is18Hole ? backNinePar : totalPar}</TableCell>
                  {is18Hole && (
                    <TableCell sx={{ ...cellSx, fontWeight: 'bold', color: 'text.secondary' }}>{totalPar}</TableCell>
                  )}
                  {!isScramble6 && (
                    <>
                      <TableCell sx={cellSx} />
                      <TableCell sx={cellSx} />
                    </>
                  )}
                </TableRow>
              </TableHead>

              <TableBody>
                {rankedGroups.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={displayedHoles.length + 4} sx={{ textAlign: 'center', py: 4 }}>
                      <Typography color="text.secondary">No scores entered yet.</Typography>
                    </TableCell>
                  </TableRow>
                )}

                {rankedGroups.map((group, idx) => {
                  const teamScore = scores.find(s => s.player_id === group.representative?.player_id);
                  const gross = teamScore?.gross_score ?? null;
                  const net = teamScore?.net_score ?? null;
                  const holeScores: Record<number, number | null> = teamScore?.hole_scores ?? {};
                  const dnf = teamScore?.dnf ?? false;
                  const toPar = gross != null ? gross - totalPar : null;

                  const isLeader = idx === 0 && net != null;
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;

                  return (
                    <TableRow
                      key={group.team.id}
                      sx={{
                        bgcolor: isLeader ? 'success.light' : undefined,
                        '&:hover': { filter: 'brightness(0.95)' },
                      }}
                    >
                      {/* Team name */}
                      <TableCell sx={{ ...cellSx, textAlign: 'left' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                          {medal && <span>{medal}</span>}
                          <Box>
                            <Typography variant="body2" fontWeight="bold">{group.team.name}</Typography>
                            {formatTeeTime(teamTeeTimes[group.team.id]) && (
                              <Typography variant="caption" color="text.secondary" display="block">
                                Tee Time: {formatTeeTime(teamTeeTimes[group.team.id])}
                              </Typography>
                            )}
                            <Typography variant="caption" color="text.secondary" display="block" noWrap>
                              {group.members.map(m => m.player?.name ?? '?').join(', ')}
                            </Typography>
                          </Box>
                          {dnf && <Chip label="DNF" size="small" color="error" sx={{ ml: 0.5 }} />}
                        </Box>
                      </TableCell>

                      {/* Per-hole scores */}
                      {displayedHoles.map((h, idx) => {
                        const score = holeScores[h.hole_number] ?? null;
                        const diff = score != null ? score - h.par : null;
                        const outGross = is18Hole && idx === 9
                          ? displayedHoles.slice(0, 9).reduce((s, fh) => {
                              const hs = holeScores[fh.hole_number];
                              return hs != null ? s + hs : s;
                            }, 0) || null
                          : undefined;
                        return (
                          <React.Fragment key={h.hole_number}>
                            {is18Hole && idx === 9 && (
                              <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                                {dnf ? '—' : (outGross ?? '')}
                              </TableCell>
                            )}
                            <TableCell
                              sx={{
                                ...cellSx,
                                fontWeight: 'bold',
                                color:
                                  diff == null ? 'text.disabled'
                                  : diff <= -2 ? '#c0392b'
                                  : diff === -1 ? '#e74c3c'
                                  : diff === 0 ? 'text.primary'
                                  : diff === 1 ? 'text.secondary'
                                  : 'warning.dark',
                              }}
                            >
                              {score ?? (dnf ? '—' : '')}
                            </TableCell>
                          </React.Fragment>
                        );
                      })}

                      {/* IN gross (back 9) or single 9-hole total */}
                      <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                        {is18Hole ? (
                          dnf ? '—' : (
                            displayedHoles.slice(9, 18).reduce((s, h) => {
                              const hs = holeScores[h.hole_number];
                              return hs != null ? s + hs : s;
                            }, 0) || ''
                          )
                        ) : (
                          <>{dnf ? 'DNF' : (gross ?? '')}
                          {toPar != null && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`}
                            </Typography>
                          )}</>
                        )}
                      </TableCell>
                      {/* 18-hole total */}
                      {is18Hole && (
                        <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                          {dnf ? 'DNF' : (gross ?? '')}
                          {toPar != null && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`}
                            </Typography>
                          )}
                        </TableCell>
                      )}

                      {!isScramble6 && (
                        <>
                          {/* Handicap */}
                          <TableCell sx={{ ...cellSx, color: 'text.secondary' }}>{group.teamHandicap}</TableCell>

                          {/* Net */}
                          <TableCell sx={{ ...cellSx, fontWeight: 'bold', color: isLeader ? 'success.dark' : 'text.primary' }}>
                            {dnf ? 'DNF' : (net ?? '')}
                          </TableCell>
                        </>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}
    </Box>
  );
};

export default TournamentScorecardViewer;
