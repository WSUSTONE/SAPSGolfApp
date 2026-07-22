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
  EmojiEvents as TrophyIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';
import { TournamentTeam } from '@saps-golf/core';
import {
  groupRoundsBySession,
  ordinal,
  type HRRoundLike,
  type HRRoundTeamLike,
} from '../admin/horse-race/horseRaceUtils';

interface PlayerRef {
  player_id?: string;
  team_id?: string;
  player?: { name: string } | null;
}

interface Props {
  tournamentId: string;
  teams: TournamentTeam[];
  players?: PlayerRef[];
  currentPlayerId?: string;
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

const TournamentHorseRaceBracket: React.FC<Props> = ({ tournamentId, teams, players = [], currentPlayerId }) => {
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

  const myTeamId = useMemo(() => {
    if (!currentPlayerId) return null;
    return players.find(p => p.player_id === currentPlayerId)?.team_id ?? null;
  }, [currentPlayerId, players]);

  // Most recent round-team entry for the current player's team
  const myTeamSummary = useMemo(() => {
    if (!myTeamId) return null;
    const team = teamsById.get(myTeamId);
    if (!team) return null;

    const roundsById = new Map(rounds.map(r => [r.id, r]));
    const myEntries = roundTeams
      .filter(rt => rt.team_id === myTeamId)
      .sort((a, b) => {
        const sA = roundsById.get(a.round_id)?.session_number ?? 0;
        const sB = roundsById.get(b.round_id)?.session_number ?? 0;
        return sB - sA;
      });

    if (!myEntries.length) return { team, statusText: 'Pending', color: 'default' as const, session: null, gross: null };

    const latest = myEntries[0];
    const round = roundsById.get(latest.round_id);
    const score = scores.find(s => s.round_id === latest.round_id && s.team_id === myTeamId);

    let statusText: string;
    let color: 'success' | 'default' | 'error';
    if (latest.finishing_position != null) {
      statusText = ordinal(latest.finishing_position);
      color = 'success';
    } else if (latest.eliminated_at_hole != null) {
      statusText = `Out at H${latest.eliminated_at_hole}`;
      color = 'default';
    } else if (latest.advanced === true) {
      statusText = 'Advanced';
      color = 'success';
    } else if (latest.advanced === false) {
      statusText = 'Eliminated';
      color = 'default';
    } else {
      statusText = 'In Progress';
      color = 'default';
    }

    return { team, statusText, color, session: round?.session_number ?? null, gross: score?.gross_total ?? null };
  }, [myTeamId, teamsById, rounds, roundTeams, scores]);

  const playersByTeam = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const p of players) {
      if (!p.team_id) continue;
      const name = p.player?.name ?? null;
      if (!name) continue;
      const list = map.get(p.team_id) ?? [];
      list.push(name);
      map.set(p.team_id, list);
    }
    return map;
  }, [players]);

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
        The bracket will appear here once the admin sets up rounds.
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

  // Derive standings from any teams with a finishing_position set
  const standings = roundTeams
    .filter(rt => rt.finishing_position != null)
    .reduce<{ teamId: string; position: number }[]>((acc, rt) => {
      if (!acc.some(s => s.teamId === rt.team_id)) {
        acc.push({ teamId: rt.team_id, position: rt.finishing_position! });
      }
      return acc;
    }, [])
    .sort((a, b) => a.position - b.position);

  // Only show sessions that have a numeric key (hide unassigned from players)
  const visibleSessions = sessions.filter(([key]) => key !== 'unassigned');

  return (
    <Box>
      {/* My Team summary */}
      {myTeamSummary && (
        <Paper
          variant="outlined"
          sx={{
            mb: 2,
            p: 2,
            borderLeft: 4,
            borderLeftColor: 'primary.main',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <TrophyIcon color="primary" />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={700} noWrap>
              My Team: {myTeamSummary.team.name}
            </Typography>
            {myTeamId && playersByTeam.get(myTeamId) && (
              <Typography variant="body2" color="text.secondary">
                {playersByTeam.get(myTeamId)!.join(' & ')}
              </Typography>
            )}
            {myTeamSummary.session != null && (
              <Typography variant="caption" color="text.secondary">
                Wave {myTeamSummary.session}
              </Typography>
            )}
          </Box>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
            {myTeamSummary.gross != null && (
              <Chip size="small" label={`Score: ${myTeamSummary.gross}`} variant="outlined" />
            )}
            <Chip
              size="small"
              label={myTeamSummary.statusText}
              color={myTeamSummary.color}
              icon={myTeamSummary.color === 'success' ? <AdvancedIcon /> : undefined}
            />
          </Stack>
        </Paper>
      )}

      {standings.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Final Standings
          </Typography>
          <Stack spacing={0.5}>
            {standings.map(({ teamId, position }) => (
              <Box
                key={teamId}
                sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}
              >
                <Chip
                  size="small"
                  label={ordinal(position)}
                  color={position === 1 ? 'success' : 'default'}
                  icon={<AdvancedIcon />}
                />
                {teamsById.get(teamId)?.photo_url && (
                  <Box
                    component="img"
                    src={teamsById.get(teamId)!.photo_url!}
                    alt=""
                    sx={{ width: 24, height: 24, borderRadius: 0.5, objectFit: 'cover' }}
                  />
                )}
                <Typography variant="body2" fontWeight={600}>
                  {teamName(teamId)}
                </Typography>
              </Box>
            ))}
          </Stack>
        </Box>
      )}

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Teams compete round by round — winners advance to the next wave.
      </Typography>

      {/* Horizontal scroll of waves */}
      <Box
        sx={{
          display: 'flex',
          gap: 2,
          overflowX: 'auto',
          pb: 1,
          alignItems: 'flex-start',
        }}
      >
        {visibleSessions.map(([key, sessionRounds]) => (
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
                {`Wave ${key}`}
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
                                const isOut =
                                  rt.eliminated_at_hole != null || rt.advanced === false;
                                const isMe = rt.team_id === myTeamId;
                                return (
                                  <TableRow
                                    key={rt.id}
                                    sx={{
                                      backgroundColor: isMe
                                        ? 'primary.50'
                                        : isOut
                                        ? 'action.hover'
                                        : 'inherit',
                                      opacity: isOut ? 0.7 : 1,
                                      borderLeft: isMe ? '3px solid' : 'none',
                                      borderLeftColor: 'primary.main',
                                    }}
                                  >
                                    <TableCell>
                                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        {teamsById.get(rt.team_id)?.photo_url && (
                                          <Box
                                            component="img"
                                            src={teamsById.get(rt.team_id)!.photo_url!}
                                            alt=""
                                            sx={{ width: 28, height: 28, borderRadius: 0.5, objectFit: 'cover', flexShrink: 0 }}
                                          />
                                        )}
                                        <Typography variant="body2" fontWeight={isMe ? 800 : 600} color={isMe ? 'primary.main' : 'inherit'}>
                                          {teamName(rt.team_id)}
                                        </Typography>
                                      </Box>
                                      {playersByTeam.get(rt.team_id)?.map(name => (
                                        <Typography
                                          key={name}
                                          variant="caption"
                                          color={isMe ? 'primary.main' : 'text.secondary'}
                                          sx={{ display: 'block' }}
                                        >
                                          {name}
                                        </Typography>
                                      ))}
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
