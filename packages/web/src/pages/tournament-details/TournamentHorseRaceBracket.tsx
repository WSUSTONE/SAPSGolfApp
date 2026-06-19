import React, { useEffect, useMemo, useState } from 'react';
import {
  Box,
  Typography,
  Paper,
  CircularProgress,
  Alert,
  Chip,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Stack,
} from '@mui/material';
import {
  CheckCircle as AdvancedIcon,
  Cancel as EliminatedIcon,
  HourglassEmpty as PendingIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { TournamentTeam } from '@saps-golf/core';
import {
  groupRoundsBySession,
  ordinal,
  type HRRoundLike,
  type HRRoundTeamLike,
} from '../admin/horse-race/horseRaceUtils';

interface Props {
  tournamentId: string;
  teams: TournamentTeam[];
}

interface HRScore {
  id: string;
  round_id: string;
  team_id: string;
  hole_scores: Record<string, number>;
  gross_total: number | null;
  notes: string | null;
}

interface BracketRoundTeam extends HRRoundTeamLike {
  id: string;
  advancement_notes: string | null;
  eliminated_at_round: number | null;
  // Per-hole elimination + finishing-position fields (20260618 migration).
  // Optional until generated supabase types are regenerated.
  eliminated_at_hole?: number | null;
  finishing_position?: number | null;
}

const TournamentHorseRaceBracket: React.FC<Props> = ({ tournamentId, teams }) => {
  const supabase = useSupabase();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rounds, setRounds] = useState<HRRoundLike[]>([]);
  const [roundTeams, setRoundTeams] = useState<BracketRoundTeam[]>([]);
  const [scores, setScores] = useState<HRScore[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const { data: roundsData, error: rErr } = await supabase
          .from('tournament_rounds')
          .select('id, round_number, session_number, hole_numbers, name')
          .eq('tournament_id', tournamentId)
          .order('session_number', { ascending: true, nullsFirst: false })
          .order('round_number', { ascending: true });
        if (rErr) throw rErr;
        const loadedRounds = (roundsData || []) as HRRoundLike[];
        if (cancelled) return;
        setRounds(loadedRounds);

        const roundIds = loadedRounds.map(r => r.id);
        if (roundIds.length === 0) {
          setRoundTeams([]);
          setScores([]);
          return;
        }

        const [rtRes, sRes] = await Promise.all([
          supabase
            .from('tournament_round_teams')
            .select('id, round_id, team_id, advanced, eliminated_at_round, eliminated_at_hole, finishing_position, advancement_notes')
            .in('round_id', roundIds),
          supabase
            .from('horse_race_scores')
            .select('id, round_id, team_id, hole_scores, gross_total, notes')
            .in('round_id', roundIds),
        ]);
        if (rtRes.error) throw rtRes.error;
        if (sRes.error) throw sRes.error;
        if (cancelled) return;
        setRoundTeams((rtRes.data || []) as BracketRoundTeam[]);
        setScores((sRes.data || []) as HRScore[]);
      } catch (e: unknown) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load bracket data');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [tournamentId, supabase]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const sessions = useMemo(() => groupRoundsBySession(rounds), [rounds]);

  const teamsById = useMemo(() => {
    const map = new Map<string, TournamentTeam>();
    for (const t of teams) map.set(t.id, t);
    return map;
  }, [teams]);

  const roundTeamsByRound = useMemo(() => {
    const map = new Map<string, BracketRoundTeam[]>();
    for (const rt of roundTeams) {
      const list = map.get(rt.round_id) ?? [];
      list.push(rt);
      map.set(rt.round_id, list);
    }
    return map;
  }, [roundTeams]);

  const scoresByRoundTeam = useMemo(() => {
    const map = new Map<string, HRScore>();
    for (const s of scores) map.set(`${s.round_id}.${s.team_id}`, s);
    return map;
  }, [scores]);

  // ── Render ────────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return <Alert severity="error">{error}</Alert>;
  }

  if (rounds.length === 0) {
    return (
      <Alert severity="info">
        The bracket will appear here once the admin sets up sessions and rounds.
      </Alert>
    );
  }

  const teamName = (teamId: string): string =>
    teamsById.get(teamId)?.name ?? `Team ${teamId.slice(0, 6)}`;

  const statusChip = (rt: BracketRoundTeam) => {
    // Per-hole elimination and finishing position take precedence over the
    // legacy advanced bool so the public bracket reflects per-hole horse-races
    // (admin marked "Out at H2" or "1st place") instead of just "Eliminated".
    if (rt.finishing_position != null) {
      return (
        <Chip
          size="small"
          icon={<AdvancedIcon />}
          label={ordinal(rt.finishing_position)}
          color="success"
        />
      );
    }
    if (rt.eliminated_at_hole != null) {
      return (
        <Chip
          size="small"
          icon={<EliminatedIcon />}
          label={`Out at H${rt.eliminated_at_hole}`}
        />
      );
    }
    if (rt.advanced === true) {
      return <Chip size="small" icon={<AdvancedIcon />} label="Advanced" color="success" />;
    }
    if (rt.advanced === false) {
      return <Chip size="small" icon={<EliminatedIcon />} label="Eliminated" />;
    }
    return <Chip size="small" icon={<PendingIcon />} label="Pending" variant="outlined" />;
  };

  return (
    <Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Survivors flow left → right through sessions. Tap a round to see hole-by-hole scores.
      </Typography>

      {/* Horizontal scroll of sessions for wide brackets */}
      <Box
        sx={{
          display: 'flex',
          gap: 2,
          overflowX: 'auto',
          pb: 1,
          alignItems: 'flex-start',
        }}
      >
        {sessions.map(([key, sessionRounds]) => (
          <Box
            key={String(key)}
            sx={{
              minWidth: 320,
              maxWidth: 380,
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 1.5,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="subtitle2">
                {key === 'unassigned' ? 'Unassigned' : `Session ${key}`}
              </Typography>
              <Chip
                size="small"
                label={`${sessionRounds.length} round${sessionRounds.length !== 1 ? 's' : ''}`}
              />
            </Box>

            <Stack spacing={1.5}>
              {sessionRounds.map(round => {
                const rTeams = roundTeamsByRound.get(round.id) ?? [];
                const holes = round.hole_numbers ?? [];
                return (
                  <Card key={round.id} variant="outlined">
                    <CardContent sx={{ pb: 2 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                        <Typography variant="subtitle1">
                          {round.name || `Round ${round.round_number}`}
                        </Typography>
                        {holes.length > 0 && (
                          <Typography variant="caption" color="text.secondary">
                            Holes {holes.join(', ')}
                          </Typography>
                        )}
                      </Box>

                      {rTeams.length === 0 ? (
                        <Typography variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                          no teams assigned
                        </Typography>
                      ) : (
                        <TableContainer component={Paper} variant="outlined" sx={{ boxShadow: 'none' }}>
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell sx={{ fontWeight: 700 }}>Team</TableCell>
                                {holes.map(h => (
                                  <TableCell key={h} align="center" sx={{ fontWeight: 700, fontSize: '0.7rem' }}>
                                    {h}
                                  </TableCell>
                                ))}
                                <TableCell align="center" sx={{ fontWeight: 700 }}>Total</TableCell>
                                <TableCell align="center" sx={{ fontWeight: 700 }}>Status</TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {rTeams.map(rt => {
                                const score = scoresByRoundTeam.get(`${rt.round_id}.${rt.team_id}`);
                                // Dim eliminated rows (either per-hole or legacy)
                                const isOut =
                                  rt.eliminated_at_hole != null || rt.advanced === false;
                                return (
                                  <TableRow
                                    key={rt.id}
                                    sx={{
                                      backgroundColor: isOut ? 'action.hover' : 'inherit',
                                      opacity: isOut ? 0.7 : 1,
                                    }}
                                  >
                                    <TableCell>
                                      <Typography variant="body2" fontWeight={600}>
                                        {teamName(rt.team_id)}
                                      </Typography>
                                      {rt.advancement_notes && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                          sx={{ display: 'block', fontStyle: 'italic' }}
                                        >
                                          {rt.advancement_notes}
                                        </Typography>
                                      )}
                                    </TableCell>
                                    {holes.map(h => {
                                      const v = score?.hole_scores?.[String(h)];
                                      // Holes after a team's elimination hole
                                      // are shown as a clear "—" rather than
                                      // a missing score, even if the admin
                                      // had earlier entered something there.
                                      const lockedOut =
                                        rt.eliminated_at_hole != null && h > rt.eliminated_at_hole;
                                      return (
                                        <TableCell key={h} align="center">
                                          {lockedOut ? '—' : v != null ? v : '—'}
                                        </TableCell>
                                      );
                                    })}
                                    <TableCell align="center">
                                      <Typography variant="body2" fontWeight={700}>
                                        {score?.gross_total ?? '—'}
                                      </Typography>
                                    </TableCell>
                                    <TableCell align="center">{statusChip(rt)}</TableCell>
                                  </TableRow>
                                );
                              })}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </Stack>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

export default TournamentHorseRaceBracket;
