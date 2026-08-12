import { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, Button, CircularProgress,
  TextField, Chip, Alert, Snackbar,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon, Save as SaveIcon, Leaderboard as LeaderboardIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import { useAuth } from '../contexts/AuthContext';
import MainHero from '../components/common/MainHero';
import { useComboTeeSources } from '../hooks/useComboTeeSources';
import { ComboHoleDot } from '../components/ComboHoleDot';
import {
  TournamentRepository,
  calculateSessionHandicaps,
  getScramblePercentages,
  parseDateLocal,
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

const TeamScorecard = () => {
  // teamId in the URL means admin is viewing a specific team; without it we auto-detect from the logged-in player
  const { tournamentId, roundId, teamId: teamIdParam } = useParams<{ tournamentId: string; roundId: string; teamId?: string }>();
  const { player: authPlayer } = useAuth();
  const supabase = useSupabase();
  const tournamentRepo = useMemo(() => new TournamentRepository(supabase), [supabase]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'error' }>({
    open: false, message: '', severity: 'success',
  });

  const [tournament, setTournament] = useState<Tournament | null>(null);
  const [round, setRound] = useState<TournamentRound | null>(null);
  const [notInRound, setNotInRound] = useState(false);
  const [teamTeeTime, setTeamTeeTime] = useState<string | null>(null);
  const [myTeam, setMyTeam] = useState<TournamentTeam | null>(null);
  const [members, setMembers] = useState<TournamentPlayer[]>([]);
  // The scramble team plays one card; use the lead member's tee for combo dots.
  const teamTeeId = (members[0] as any)?.tee_id ?? null;
  const combo = useComboTeeSources(useMemo(() => [teamTeeId], [teamTeeId]));
  const [courseHoles, setCourseHoles] = useState<CourseHole[]>([]);
  const [score, setScore] = useState<PlayerScore | null>(null);
  const [holeInputs, setHoleInputs] = useState<Record<number, string>>({});
  const [scramblePercentages, setScramblePercentages] = useState<number[] | null>(null);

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

  // Which 9 holes to display
  const displayedHoles = useMemo(() => {
    const total = round?.num_holes ?? 18;
    if (total === 9) {
      const isBack = (round?.name || '').toLowerCase().includes('back');
      return isBack ? courseHoles.slice(9, 18) : courseHoles.slice(0, 9);
    }
    return courseHoles.slice(0, total);
  }, [courseHoles, round]);

  // Team handicap
  const teamHandicap = useMemo(() => {
    if (!members.length) return 0;
    const sorted = [...members].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
    // SAPS indexes are 9-hole; double to 18-hole for scramble calculation.
    const inputs: PlayerIndexInput[] = sorted.map(p => ({
      playerId: p.player_id,
      name: p.player?.name ?? 'Unknown',
      index: (p.index_override ?? 0) * 2,
    }));
    const { teamHandicap: hcp } = calculateSessionHandicaps(inputs, {
      format: 'scramble',
      scramblePercentages: scramblePercentages ?? getScramblePercentages(sorted.length),
    });
    return hcp ?? 0;
  }, [members, scramblePercentages]);

  const representative = useMemo(() => {
    return [...members].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99))[0] ?? null;
  }, [members]);

  useEffect(() => {
    // Admin path uses teamIdParam; player path needs authPlayer
    if (!tournamentId || !roundId) return;
    if (!teamIdParam && !authPlayer?.id) return;
    const load = async () => {
      setLoading(true);
      try {
        const [tournamentData, roundData, allPlayers] = await Promise.all([
          tournamentRepo.getTournamentById(tournamentId),
          tournamentRepo.getTournamentRoundById(roundId),
          tournamentRepo.getTournamentPlayers(tournamentId),
        ]);
        if (!tournamentData || !roundData) return;
        setTournament(tournamentData);
        setRound(roundData);

        if (tournamentData.scoring_type === 'scramble_2' || tournamentData.scoring_type === 'scramble_4' || tournamentData.scoring_type === 'scramble_6') {
          const { data: configRow } = await supabase
            .from('tournament_individual_configs' as any)
            .select('scramble_percentages')
            .eq('tournament_id', tournamentId)
            .maybeSingle();
          setScramblePercentages((configRow as any)?.scramble_percentages ?? null);
        }

        // Resolve which team to show: explicit param (admin) or auto-detect (player)
        const resolvedTeamId = teamIdParam ?? allPlayers.find(p => p.player_id === authPlayer?.id)?.team_id;
        if (!resolvedTeamId) {
          setLoading(false);
          return;
        }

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

        if (roundTeamRowsError) {
          throw roundTeamRowsError;
        }

        const assignedIds: string[] = (roundTeamRows ?? []).map((r: any) => r.team_id);
        const matchedRow = (roundTeamRows ?? []).find((r: any) => r.team_id === resolvedTeamId);
        setTeamTeeTime((matchedRow as any)?.tee_time ?? null);

        // For player view: verify this team is assigned to this round
        if (!teamIdParam) {
          // If there are assignments and this team isn't one of them, show "not in this round"
          if (assignedIds.length > 0 && !assignedIds.includes(resolvedTeamId)) {
            setNotInRound(true);
            setLoading(false);
            return;
          }
        }

        const teamsData = await tournamentRepo.getTournamentTeams(tournamentId);
        const team = teamsData.find(t => t.id === resolvedTeamId) ?? null;
        setMyTeam(team);

        const teamMembers = allPlayers
          .filter(p => p.team_id === resolvedTeamId)
          .sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
        setMembers(teamMembers);

        if (roundData.course_id) {
          setCourseHoles(await tournamentRepo.getCourseHoles(roundData.course_id));
        }

        // Load existing score for the representative (lowest handicap player)
        const rep = teamMembers[0];
        if (rep) {
          const existingScores = await tournamentRepo.getTournamentRoundScores(roundId);
          const existing = existingScores.find(s => s.player_id === rep.player_id);
          if (existing) {
            setScore(existing);
            const inputs: Record<number, string> = {};
            for (const [hole, val] of Object.entries(existing.hole_scores ?? {})) {
              inputs[Number(hole)] = String(val);
            }
            setHoleInputs(inputs);
          } else {
            setScore({
              tournament_id: tournamentId,
              round_id: roundId,
              player_id: rep.player_id,
              team_id: resolvedTeamId,
              gross_score: null,
              net_score: null,
              hole_scores: {},
              dnf: false,
            });
          }
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [tournamentId, roundId, teamIdParam, authPlayer?.id, tournamentRepo]);

  const handleHoleChange = (holeNumber: number, value: string) => {
    setHoleInputs(prev => ({ ...prev, [holeNumber]: value }));
  };

  const gross = useMemo(() => {
    const vals = displayedHoles.map(h => parseInt(holeInputs[h.hole_number] ?? '', 10)).filter(v => !isNaN(v));
    return vals.length === displayedHoles.length ? vals.reduce((s, v) => s + v, 0) : null;
  }, [holeInputs, displayedHoles]);

  const net = gross != null ? gross - teamHandicap : null;

  const handleSave = async () => {
    if (!score || !representative || !myTeam || !tournamentId || !roundId) return;
    setSaving(true);
    try {
      const hole_scores: Record<number, number> = {};
      for (const h of displayedHoles) {
        const v = parseInt(holeInputs[h.hole_number] ?? '', 10);
        if (!isNaN(v)) hole_scores[h.hole_number] = v;
      }

      const { data, error } = await supabase.rpc('upsert_team_score' as any, {
        p_tournament_id: tournamentId,
        p_round_id:      roundId,
        p_player_id:     representative.player_id,
        p_team_id:       myTeam.id,
        p_gross_score:   gross,
        p_net_score:     net,
        p_hole_scores:   hole_scores,
        p_dnf:           score.dnf ?? false,
        p_score_id:      score.id ?? null,
      });

      if (error || !data?.success) {
        setSnackbar({ open: true, message: data?.message ?? 'Failed to save score.', severity: 'error' });
      } else {
        setScore(prev => prev ? { ...prev, id: data.id, hole_scores, gross_score: gross, net_score: net } : prev);
        setSnackbar({ open: true, message: 'Score saved!', severity: 'success' });
      }
    } finally {
      setSaving(false);
    }
  };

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
        <Typography color="error">Round not found.</Typography>
        <Button component={Link} to="/tournaments" sx={{ mt: 2 }}>Back to Tournaments</Button>
      </Box>
    );
  }

  if (notInRound) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Button startIcon={<ArrowBackIcon />} component={Link} to={`/tournaments/${tournamentId}`} sx={{ mb: 2 }}>Back</Button>
        <Typography variant="h6">Your team is not assigned to this round.</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Go back and select the round your team is playing.
        </Typography>
      </Box>
    );
  }

  if (!myTeam) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Button startIcon={<ArrowBackIcon />} component={Link} to={`/tournaments/${tournamentId}`} sx={{ mb: 2 }}>Back</Button>
        <Typography variant="h6">You are not assigned to a team in this tournament.</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Contact your administrator to be added to a team.
        </Typography>
      </Box>
    );
  }

  if (displayedHoles.length === 0) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Button startIcon={<ArrowBackIcon />} component={Link} to={`/tournaments/${tournamentId}`} sx={{ mb: 2 }}>Back</Button>
        <Typography variant="h6">No hole data available for this round.</Typography>
        <Typography variant="body2" color="text.secondary">Course hole information has not been configured.</Typography>
      </Box>
    );
  }

  const isBack = (round.name || '').toLowerCase().includes('back');
  const totalPar = displayedHoles.reduce((s, h) => s + h.par, 0);
  const cellSx = { px: { xs: 0.5, sm: 1 }, py: 0.75, textAlign: 'center' as const };

  const leaderboardUrl = `/tournaments/${tournamentId}/rounds/${roundId}/scores`;
  const saveButton = (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      <Button
        variant="outlined"
        size="small"
        startIcon={<LeaderboardIcon />}
        component={Link}
        to={leaderboardUrl}
      >
        Leaderboard
      </Button>
      <Button
        variant="contained"
        startIcon={<SaveIcon />}
        onClick={handleSave}
        disabled={saving || !representative}
      >
        {saving ? 'Saving…' : 'Save Score'}
      </Button>
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 }, maxWidth: 900, mx: 'auto' }}>
      <MainHero
        title={myTeam.name}
        subtitle={`${tournament.name} · ${round.name || `Round ${round.round_number}`}`}
        showBackButton
        backHref={`/tournaments/${tournamentId}`}
        customActions={saveButton}
      />

      {/* Header info */}
      <Paper elevation={2} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2 }}>
        <Typography variant="body2" color="text.secondary">
          {tournament.name} · {round.name || `Round ${round.round_number}`}
          {round.date ? ` · ${parseDateLocal(round.date)?.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}` : ''}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          {round.course?.name}
        </Typography>
        {tournament.scoring_type === 'scramble_6' && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            Tee Time: {formatTeeTime(teamTeeTime)}
          </Typography>
        )}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
          {members.map(m => (
            <Chip
              key={m.player_id}
              label={tournament?.scoring_type === 'scramble_6' ? (m.player?.name ?? '?') : `${m.player?.name ?? '?'} (${m.index_override ?? '—'})`}
              size="small"
              variant="outlined"
            />
          ))}
        </Box>
        {tournament?.scoring_type !== 'scramble_6' && (
          <Typography variant="body2" sx={{ mt: 1, fontWeight: 'bold' }}>
            Team Handicap: {teamHandicap}
          </Typography>
        )}
      </Paper>

      {/* Scorecard entry */}
      <Paper elevation={2} sx={{ overflowX: 'auto', mb: 2 }}>
        <TableContainer>
          <Table size="small" sx={{ minWidth: 400 }}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'primary.main' }}>
                <TableCell sx={{ ...cellSx, textAlign: 'left', color: 'primary.contrastText', fontWeight: 'bold', minWidth: 60 }}>
                  HOLE
                </TableCell>
                {displayedHoles.map(h => (
                  <TableCell key={h.hole_number} sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 44 }}>
                    {h.hole_number}
                  </TableCell>
                ))}
                <TableCell sx={{ ...cellSx, color: 'primary.contrastText', fontWeight: 'bold', minWidth: 48 }}>
                  {isBack ? 'IN' : 'OUT'}
                </TableCell>
              </TableRow>

              <TableRow sx={{ bgcolor: 'action.hover' }}>
                <TableCell sx={{ ...cellSx, textAlign: 'left', fontWeight: 'bold', color: 'text.secondary' }}>PAR</TableCell>
                {displayedHoles.map(h => (
                  <TableCell key={h.hole_number} sx={{ ...cellSx, fontWeight: 'bold', color: 'text.secondary' }}>
                    {h.par}
                  </TableCell>
                ))}
                <TableCell sx={{ ...cellSx, fontWeight: 'bold', color: 'text.secondary' }}>{totalPar}</TableCell>
              </TableRow>
            </TableHead>

            <TableBody>
              <TableRow>
                <TableCell sx={{ ...cellSx, textAlign: 'left', fontWeight: 'bold' }}>SCORE</TableCell>
                {displayedHoles.map(h => {
                  const val = holeInputs[h.hole_number] ?? '';
                  const num = parseInt(val, 10);
                  const diff = !isNaN(num) ? num - h.par : null;
                  return (
                    <TableCell key={h.hole_number} sx={{ ...cellSx, p: '2px', position: 'relative' }}>
                      {combo.isCombo(teamTeeId) && (
                        <Box sx={{ position: 'absolute', top: 1, left: 2, zIndex: 1 }}>
                          <ComboHoleDot info={combo.holeInfo(teamTeeId, h.hole_number)} size={6} />
                        </Box>
                      )}
                      <TextField
                        value={val}
                        onChange={e => handleHoleChange(h.hole_number, e.target.value)}
                        inputProps={{
                          inputMode: 'numeric',
                          pattern: '[0-9]*',
                          style: {
                            textAlign: 'center',
                            padding: '6px 2px',
                            fontWeight: 'bold',
                            color:
                              diff == null ? undefined
                              : diff < 0 ? '#d32f2f'
                              : diff === 0 ? '#1976d2'
                              : '#000000',
                          },
                        }}
                        sx={{ width: 44 }}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                  );
                })}
                <TableCell sx={{ ...cellSx, fontWeight: 'bold', fontSize: '1rem' }}>
                  {gross ?? '—'}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Totals summary */}
      <Paper elevation={2} sx={{ p: 2 }}>
        <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
          <Box>
            <Typography variant="caption" color="text.secondary">Gross</Typography>
            <Typography variant="h6" fontWeight="bold">{gross ?? '—'}</Typography>
          </Box>
          {tournament?.scoring_type !== 'scramble_6' && (
            <>
              <Box>
                <Typography variant="caption" color="text.secondary">Team Handicap</Typography>
                <Typography variant="h6" fontWeight="bold">{teamHandicap}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">Net</Typography>
                <Typography variant="h6" fontWeight="bold" color={net != null ? 'success.main' : undefined}>
                  {net ?? '—'}
                </Typography>
              </Box>
            </>
          )}
          {gross != null && (
            <Box>
              <Typography variant="caption" color="text.secondary">To Par</Typography>
              <Typography variant="h6" fontWeight="bold" color={gross - totalPar < 0 ? 'error.main' : gross - totalPar === 0 ? 'text.primary' : 'text.secondary'}>
                {gross - totalPar === 0 ? 'E' : gross - totalPar > 0 ? `+${gross - totalPar}` : `${gross - totalPar}`}
              </Typography>
            </Box>
          )}
        </Box>
      </Paper>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar(s => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar(s => ({ ...s, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default TeamScorecard;
