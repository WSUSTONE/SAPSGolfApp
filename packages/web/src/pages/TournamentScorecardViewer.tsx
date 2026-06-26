import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Button, CircularProgress, Chip,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import { ArrowBack as ArrowBackIcon, Print as PrintIcon, Refresh as RefreshIcon, ScoreboardOutlined as ScorecardIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';
import {
  TournamentRepository,
  calculateSessionHandicaps,
  getScramblePercentages,
  parseDateLocal,
  computeStrokesOnHole,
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
import GrossScore from '../components/GrossScore';
import PlayerLink from '../components/PlayerLink';

const TournamentScorecardViewer = () => {
  const { tournamentId, roundId } = useParams<{ tournamentId: string; roundId: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [round, setRound] = useState<TournamentRound | null>(null);
  const [tournamentPlayers, setTournamentPlayers] = useState<TournamentPlayer[]>([]);
  const [teams, setTeams] = useState<TournamentTeam[]>([]);
  const [teamTeeTimes, setTeamTeeTimes] = useState<Record<string, string>>({});
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [courseTees, setCourseTees] = useState<any[]>([]);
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
      // SAPS indexes are 9-hole; double to 18-hole for scramble calculation.
      const playerInputs: PlayerIndexInput[] = members.map(p => ({
        playerId: p.player_id,
        name: p.player?.name ?? 'Unknown',
        index: (p.index_override ?? 0) * 2,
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

  // ── 2-person best ball (best_ball_2) ──────────────────────────────────────────
  const isBestBall2 = tournament?.scoring_type === 'best_ball_2';

  // Per-player tee lookup (slope/rating/par_total) for course-handicap math.
  const teesById = useMemo(() => {
    const m: Record<string, { slope: number; rating: number; par_total: number }> = {};
    courseTees.forEach((t: any) => {
      m[t.id] = { slope: t.slope, rating: t.rating, par_total: t.par_total };
    });
    return m;
  }, [courseTees]);

  // Fallback tee (lowest slope) for any player without an assigned tee.
  const fallbackTee = useMemo(() => {
    if (!courseTees.length) return null;
    return [...courseTees].sort((a: any, b: any) => (a.slope ?? 113) - (b.slope ?? 113))[0];
  }, [courseTees]);

  // USGA course handicap with the 85% four-ball (best-ball) allowance.
  // SAPS indexes are 9-hole; double to 18-hole before calculating.
  const bestBallCourseHandicap = useCallback((tp: TournamentPlayer): number => {
    const idx = (tp.index_override ?? tp.player?.index ?? 0) * 2;
    const tee = (tp.tee_id ? teesById[tp.tee_id] : undefined) ?? (fallbackTee
      ? { slope: fallbackTee.slope, rating: fallbackTee.rating, par_total: fallbackTee.par_total }
      : undefined);
    const slope = tee?.slope ?? 113;
    const rating = tee?.rating ?? 72;
    const par = tee?.par_total ?? 72;
    const full = Math.round((idx * slope) / 113 + (rating - par));
    return Math.round(full * 0.85);
  }, [teesById, fallbackTee]);

  // Per-team rows: the best NET of the two partners on each hole.
  // Ghost players (ghost_for_team_id set) contribute their score to both teams.
  const bestBallGroups = useMemo(() => {
    if (!isBestBall2 || !teams.length || !tournamentPlayers.length) return [];
    const scoreByPlayer = new Map(scores.map(s => [s.player_id, s]));
    return teams.map(team => {
      const primaryMembers = tournamentPlayers
        .filter(p => p.team_id === team.id)
        .sort((a, b) => (a.index_override ?? a.player?.index ?? 99) - (b.index_override ?? b.player?.index ?? 99));
      // Ghost players whose secondary team is this team
      const ghostMembers = (tournamentPlayers as any[])
        .filter((p: any) => p.ghost_for_team_id === team.id && p.team_id !== team.id) as TournamentPlayer[];
      const allContributors = [...primaryMembers, ...ghostMembers];
      const allHandicaps = allContributors.map(m => bestBallCourseHandicap(m));
      const holeNet: Record<number, number | null> = {};
      let thru = 0;
      let playedNet = 0;
      let playedPar = 0;
      for (const h of displayedHoles) {
        let best: number | null = null;
        allContributors.forEach((m, mi) => {
          const sc = scoreByPlayer.get(m.player_id);
          const gross = sc?.hole_scores?.[h.hole_number];
          if (gross == null) return;
          const net = gross - computeStrokesOnHole(allHandicaps[mi], h.stroke_index);
          best = best == null ? net : Math.min(best, net);
        });
        holeNet[h.hole_number] = best;
        if (best != null) { thru += 1; playedNet += best; playedPar += h.par; }
      }
      return {
        team,
        members: primaryMembers,
        ghostMembers,
        memberHandicaps: allHandicaps,
        holeNet,
        thru,
        netTotal: thru > 0 ? playedNet : null,
        scoreToPar: thru > 0 ? playedNet - playedPar : null,
      };
    });
  }, [isBestBall2, teams, tournamentPlayers, scores, displayedHoles, bestBallCourseHandicap]);

  const rankedBestBall = useMemo(() => {
    return [...bestBallGroups].sort((a, b) => {
      if (a.thru === 0 && b.thru === 0) return 0;
      if (a.thru === 0) return 1;
      if (b.thru === 0) return -1;
      return (a.scoreToPar ?? 0) - (b.scoreToPar ?? 0);
    });
  }, [bestBallGroups]);

  const anyBestBallScores = useMemo(() => bestBallGroups.some(g => g.thru > 0), [bestBallGroups]);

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

        // Per-player tee slope/rating/par are needed to compute best-ball net.
        if (roundData.course_id && tournamentData.scoring_type === 'best_ball_2') {
          const { data: teesData } = await (supabase as any)
            .rpc('get_course_tees', { p_course_id: roundData.course_id });
          setCourseTees(Array.isArray(teesData) ? teesData : []);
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

  const headerActions = (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      <Button startIcon={<RefreshIcon />} onClick={() => setRefreshKey(k => k + 1)} variant="outlined" size="small" disabled={loading}>
        Refresh
      </Button>
      <Button startIcon={<PrintIcon />} onClick={() => window.print()} variant="outlined" size="small">
        Print
      </Button>
      <Button startIcon={<ScorecardIcon />} onClick={() => navigate(-1)} variant="outlined" size="small">
        Back to Scorecard
      </Button>
    </Box>
  );

  const subtitle = [round.name || `Round ${round.round_number}`, round.course?.name, round.date].filter(Boolean).join(' · ');

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title={tournament.name}
        subtitle={subtitle}
        showBackButton
        backHref={`/tournaments/${tournamentId}`}
        customActions={headerActions}
      />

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
                      <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 44 }}>{isBestBall2 ? '+/−' : 'NET'}</TableCell>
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
                {((isBestBall2 && !anyBestBallScores) || (!isBestBall2 && rankedGroups.length === 0)) && (
                  <TableRow>
                    <TableCell colSpan={displayedHoles.length + 4} sx={{ textAlign: 'center', py: 4 }}>
                      <Typography color="text.secondary">No scores entered yet.</Typography>
                    </TableCell>
                  </TableRow>
                )}

                {/* ── 2-person best ball: per-hole best NET per team ── */}
                {isBestBall2 && anyBestBallScores && rankedBestBall.map((group, idx) => {
                  const isLeader = idx === 0 && group.netTotal != null;
                  const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null;
                  const frontNet = displayedHoles.slice(0, 9).reduce((s, h) => {
                    const v = group.holeNet[h.hole_number];
                    return v != null ? s + v : s;
                  }, 0);
                  const backNet = displayedHoles.slice(9, 18).reduce((s, h) => {
                    const v = group.holeNet[h.hole_number];
                    return v != null ? s + v : s;
                  }, 0);
                  const toPar = group.scoreToPar;
                  const toParLabel = toPar == null ? '' : toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`;

                  return (
                    <TableRow
                      key={group.team.id}
                      sx={{
                        bgcolor: isLeader ? theme => alpha(theme.palette.success.main, 0.18) : undefined,
                        '&:hover': { filter: 'brightness(0.97)' },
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
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.25 }}>
                              {group.members.map((m, i) => (
                                <React.Fragment key={m.player_id ?? i}>
                                  {i > 0 && <Typography variant="caption" color="text.secondary">{' & '}</Typography>}
                                  <PlayerLink
                                    playerId={m.player_id}
                                    playerName={m.player?.name ?? '?'}
                                    variant="caption"
                                    color="text.secondary"
                                  />
                                </React.Fragment>
                              ))}
                              <Typography variant="caption" color="text.secondary">{' · Best Net'}</Typography>
                            </Box>
                            {group.thru > 0 && group.thru < displayedHoles.length && (
                              <Typography variant="caption" color="text.secondary" display="block">
                                Thru {group.thru}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                      </TableCell>

                      {/* Per-hole best net */}
                      {displayedHoles.map((h, hIdx) => {
                        const net = group.holeNet[h.hole_number] ?? null;
                        return (
                          <React.Fragment key={h.hole_number}>
                            {is18Hole && hIdx === 9 && (
                              <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>{frontNet || ''}</TableCell>
                            )}
                            <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                              {net != null
                                ? <GrossScore score={net} par={h.par} />
                                : ''}
                            </TableCell>
                          </React.Fragment>
                        );
                      })}

                      {/* Back-nine net (18-hole) or single 9-hole net total */}
                      <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                        {is18Hole ? (backNet || '') : (
                          <>{group.netTotal ?? ''}
                          {toPar != null && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {toParLabel}
                            </Typography>
                          )}</>
                        )}
                      </TableCell>
                      {/* 18-hole net total */}
                      {is18Hole && (
                        <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                          {group.netTotal ?? ''}
                          {toPar != null && (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {toParLabel}
                            </Typography>
                          )}
                        </TableCell>
                      )}

                      {/* Team course handicaps (85% allowance) */}
                      <TableCell sx={{ ...cellSx, color: 'text.secondary' }}>
                        {group.memberHandicaps.join(' / ')}
                      </TableCell>
                      {/* Score to par */}
                      <TableCell
                        sx={{
                          ...cellSx,
                          fontWeight: 'bold',
                          color: isLeader ? 'success.dark'
                            : toPar != null && toPar < 0 ? 'success.main'
                            : 'text.primary',
                        }}
                      >
                        {toParLabel || '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}

                {!isBestBall2 && rankedGroups.map((group, idx) => {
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
                        bgcolor: isLeader ? theme => alpha(theme.palette.success.main, 0.18) : undefined,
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
                            <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.25 }}>
                              {group.members.map((m, i) => (
                                <React.Fragment key={m.player_id ?? i}>
                                  {i > 0 && <Typography variant="caption" color="text.secondary">{', '}</Typography>}
                                  <PlayerLink
                                    playerId={m.player_id}
                                    playerName={m.player?.name ?? '?'}
                                    variant="caption"
                                    color="text.secondary"
                                  />
                                </React.Fragment>
                              ))}
                            </Box>
                          </Box>
                          {dnf && <Chip label="DNF" size="small" color="error" sx={{ ml: 0.5 }} />}
                        </Box>
                      </TableCell>

                      {/* Per-hole scores */}
                      {displayedHoles.map((h, idx) => {
                        const score = holeScores[h.hole_number] ?? null;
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
                            <TableCell sx={{ ...cellSx, fontWeight: 'bold' }}>
                              {score != null
                                ? <GrossScore score={score} par={h.par} />
                                : (dnf ? '—' : '')}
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
