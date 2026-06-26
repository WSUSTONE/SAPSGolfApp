import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, CircularProgress, Button, Chip, Tooltip,
} from '@mui/material';
import { ArrowBack as ArrowBackIcon, Leaderboard as LeaderboardIcon } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';

// ── types ─────────────────────────────────────────────────────────────────────

interface PlayerRow {
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  gross_score: number | null;
  net_score: number | null;
  hole_nets: Record<string, number> | null; // hole number (string) -> net score
  status: 'submitted' | 'in_play';
}

interface ScorecardData {
  team_id: string;
  round_id: string;
  players: PlayerRow[];
  hole_totals: Record<string, number | null>; // hole -> team score (best 3 of 4)
  throw_outs: Record<string, string | null>;  // hole -> player_id thrown out
}

// ── component ─────────────────────────────────────────────────────────────────

const TeamScorecardB3O4: React.FC = () => {
  const { tournamentId, roundId, teamId } = useParams<{
    tournamentId: string; roundId: string; teamId: string;
  }>();
  const { supabase } = useSupabase();

  const [loading, setLoading] = useState(true);
  const [tournamentName, setTournamentName] = useState('');
  const [roundName, setRoundName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [scorecard, setScorecard] = useState<ScorecardData | null>(null);
  const [holeCount, setHoleCount] = useState(18);
  const [pars, setPars] = useState<Record<number, number>>({});

  const loadData = useCallback(async () => {
    if (!tournamentId || !roundId || !teamId) return;
    setLoading(true);
    try {
      const [tRes, rRes, teamRes] = await Promise.all([
        (supabase as any).from('tournaments').select('name, hole_count').eq('id', tournamentId).single(),
        (supabase as any).from('tournament_rounds').select('name, round_number, course_id').eq('id', roundId).single(),
        (supabase as any).from('tournament_teams').select('name').eq('id', teamId).single(),
      ]);

      const t = tRes.data;
      const r = rRes.data;
      const tm = teamRes.data;
      if (t) { setTournamentName(t.name); setHoleCount(t.hole_count ?? 18); }
      if (r) setRoundName(r.name ?? `Round ${r.round_number}`);
      if (tm) setTeamName(tm.name);

      // Fetch par data for the course
      const courseId = r?.course_id ?? t?.course_id;
      if (courseId) {
        const { data: holes } = await (supabase as any)
          .from('course_data')
          .select('hole_number, par')
          .eq('course_id', courseId)
          .order('hole_number');
        if (holes) {
          const parMap: Record<number, number> = {};
          (holes as any[]).forEach(h => { parMap[h.hole_number] = h.par; });
          setPars(parMap);
        }
      }

      const { data: sc } = await (supabase as any).rpc('get_team_scorecard_b3o4', {
        p_team_id: teamId,
        p_round_id: roundId,
      });
      setScorecard(sc ?? null);
    } catch (err) {
      console.error('Error loading team scorecard:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, roundId, teamId, supabase]);

  useEffect(() => { loadData(); }, [loadData]);

  const holes = useMemo(() => Array.from({ length: holeCount }, (_, i) => i + 1), [holeCount]);

  const parTotal = useMemo(
    () => holes.reduce((s, h) => s + (pars[h] ?? 0), 0),
    [holes, pars]
  );

  const teamTotal = useMemo(() => {
    if (!scorecard) return null;
    const vals = Object.values(scorecard.hole_totals).filter((v): v is number => v !== null);
    return vals.length > 0 ? vals.reduce((s, v) => s + v, 0) : null;
  }, [scorecard]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!scorecard) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="text.secondary">No scorecard data available yet.</Typography>
        <Button component={Link} to={`/tournaments/${tournamentId}`} sx={{ mt: 2 }}>
          Back to Tournament
        </Button>
      </Box>
    );
  }

  const leaderboardUrl = `/tournaments/${tournamentId}/rounds/${roundId}/scores`;

  return (
    <Box sx={{ p: { xs: 1, sm: 3 } }}>
      <MainHero
        title={`${teamName} — Team Scorecard`}
        subtitle={`${tournamentName} · ${roundName}`}
        showBackButton
        backHref={`/tournaments/${tournamentId}`}
        customActions={(
          <Button
            variant="outlined"
            size="small"
            startIcon={<LeaderboardIcon />}
            component={Link}
            to={leaderboardUrl}
          >
            Leaderboard
          </Button>
        )}
      />

      <Paper elevation={2}>
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: holeCount * 44 + 260 }}>
            <TableHead>
              <TableRow sx={{ bgcolor: 'grey.100' }}>
                <TableCell sx={{ minWidth: 150, position: 'sticky', left: 0, bgcolor: 'grey.100', zIndex: 1, fontWeight: 'bold' }}>
                  Player
                </TableCell>
                {holes.map(h => (
                  <TableCell key={h} align="center" sx={{ minWidth: 40, px: 0.25, fontWeight: 'bold' }}>
                    {h}
                  </TableCell>
                ))}
                <TableCell align="center" sx={{ minWidth: 52, fontWeight: 'bold' }}>Net</TableCell>
                <TableCell align="center" sx={{ minWidth: 52, fontWeight: 'bold' }}>Gross</TableCell>
              </TableRow>
              {/* Par row */}
              {parTotal > 0 && (
                <TableRow sx={{ bgcolor: 'grey.50' }}>
                  <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'grey.50', zIndex: 1, fontSize: '0.7rem', color: 'text.secondary' }}>
                    Par
                  </TableCell>
                  {holes.map(h => (
                    <TableCell key={h} align="center" sx={{ px: 0.25, fontSize: '0.7rem', color: 'text.secondary' }}>
                      {pars[h] ?? '—'}
                    </TableCell>
                  ))}
                  <TableCell align="center" sx={{ fontSize: '0.7rem', color: 'text.secondary' }}>{parTotal}</TableCell>
                  <TableCell />
                </TableRow>
              )}
            </TableHead>
            <TableBody>
              {scorecard.players.map((p, pIdx) => (
                <TableRow
                  key={p.player_id}
                  sx={{ bgcolor: pIdx % 2 === 0 ? 'transparent' : 'grey.50', opacity: p.status === 'in_play' ? 0.6 : 1 }}
                >
                  <TableCell sx={{ position: 'sticky', left: 0, bgcolor: pIdx % 2 === 0 ? 'background.paper' : 'grey.50', zIndex: 1 }}>
                    <Typography variant="body2" fontWeight="medium" noWrap>{p.player_name}</Typography>
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {p.team_name ?? ''}
                      {p.status === 'in_play' && (
                        <Chip label="In play" size="small" sx={{ ml: 0.5, height: 16, fontSize: '0.6rem' }} />
                      )}
                    </Typography>
                  </TableCell>
                  {holes.map(h => {
                    const net = p.hole_nets?.[String(h)] ?? null;
                    const isThrowOut = scorecard.throw_outs[String(h)] === p.player_id;
                    const par = pars[h];
                    const toPar = net !== null && par ? net - par : null;
                    return (
                      <TableCell
                        key={h}
                        align="center"
                        sx={{
                          px: 0.25,
                          py: 0.5,
                          bgcolor: isThrowOut ? 'grey.200' : undefined,
                          color: isThrowOut ? 'text.disabled' : undefined,
                          textDecoration: isThrowOut ? 'line-through' : undefined,
                        }}
                      >
                        {p.status === 'in_play' ? (
                          <Typography variant="caption" color="text.disabled">—</Typography>
                        ) : net !== null ? (
                          <Tooltip title={isThrowOut ? 'Thrown out' : toPar !== null ? `${toPar >= 0 ? '+' : ''}${toPar}` : ''} placement="top">
                            <Typography
                              variant="body2"
                              sx={{
                                display: 'inline-block',
                                width: 24,
                                height: 24,
                                lineHeight: '24px',
                                textAlign: 'center',
                                borderRadius: toPar !== null && toPar < -1 ? '50%' : toPar !== null && toPar < 0 ? '50%' : undefined,
                                border: toPar !== null && toPar > 1 ? '2px double currentColor' : toPar !== null && toPar > 0 ? '1px solid currentColor' : undefined,
                                color: toPar !== null && toPar < 0 ? 'success.main' : toPar !== null && toPar > 0 ? 'error.main' : 'text.primary',
                                fontWeight: toPar === 0 ? 'normal' : undefined,
                                bgcolor: toPar !== null && toPar < -1 ? 'success.light' : undefined,
                              }}
                            >
                              {net}
                            </Typography>
                          </Tooltip>
                        ) : '—'}
                      </TableCell>
                    );
                  })}
                  <TableCell align="center">
                    <Typography variant="body2" fontWeight="bold" color={p.status === 'in_play' ? 'text.disabled' : 'primary'}>
                      {p.status === 'in_play' ? '—' : (p.net_score ?? '—')}
                    </Typography>
                  </TableCell>
                  <TableCell align="center">
                    <Typography variant="body2" color="text.secondary">
                      {p.status === 'in_play' ? '—' : (p.gross_score ?? '—')}
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}

              {/* Team total row */}
              <TableRow sx={{ bgcolor: 'primary.50', borderTop: '2px solid', borderColor: 'primary.main' }}>
                <TableCell sx={{ position: 'sticky', left: 0, bgcolor: 'primary.50', zIndex: 1, fontWeight: 'bold' }}>
                  Team Total (Best 3)
                </TableCell>
                {holes.map(h => {
                  const val = scorecard.hole_totals[String(h)];
                  const par = pars[h];
                  const toPar = val !== null && val !== undefined && par ? val - par : null;
                  return (
                    <TableCell
                      key={h}
                      align="center"
                      sx={{ px: 0.25, fontWeight: 'bold' }}
                    >
                      {val !== null && val !== undefined ? (
                        <Typography
                          variant="body2"
                          fontWeight="bold"
                          color={toPar !== null && toPar < 0 ? 'success.main' : toPar !== null && toPar > 0 ? 'error.main' : 'text.primary'}
                        >
                          {val}
                        </Typography>
                      ) : (
                        <Typography variant="caption" color="text.disabled">—</Typography>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell align="center">
                  <Typography variant="body1" fontWeight="bold" color="primary">
                    {teamTotal ?? '—'}
                  </Typography>
                </TableCell>
                <TableCell />
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Box sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          Strikethrough cells are the thrown-out score for that hole (highest net; higher handicap player if tied).
        </Typography>
      </Box>
    </Box>
  );
};

export default TeamScorecardB3O4;
