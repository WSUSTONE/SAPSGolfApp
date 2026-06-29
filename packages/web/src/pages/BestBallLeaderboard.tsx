import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Box, Typography, Paper, Table, TableHead, TableBody, TableRow, TableCell,
  TableContainer, TableSortLabel, Chip, CircularProgress, Alert, Tabs, Tab, Divider,
  IconButton, Tooltip, useTheme, useMediaQuery, Button,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  EmojiEvents as TrophyIcon,
  Person as PersonIcon,
  ScoreboardOutlined as ScorecardIcon,
} from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';

// ── helpers ────────────────────────────────────────────────────────────────────

function scoreToPar(score: number | null, par: number | null): string {
  if (score == null || par == null) return '—';
  const diff = score - par;
  if (diff === 0) return 'E';
  return diff > 0 ? `+${diff}` : `${diff}`;
}

function scoreColor(score: number | null, par: number | null, theme: any): string {
  if (score == null || par == null) return theme.palette.text.primary;
  const diff = score - par;
  if (diff < -1) return '#9c27b0'; // eagle or better — purple
  if (diff === -1) return theme.palette.success.main;
  if (diff === 0) return theme.palette.text.primary;
  if (diff === 1) return theme.palette.error.main;
  return '#b71c1c'; // double+
}

// ── types ──────────────────────────────────────────────────────────────────────

interface BestBallTeamPlayer {
  player_id: string;
  player_name: string;
  index: number | null;
  full_course_handicap: number | null;
  course_handicap: number | null;
}

interface BestBallTeamRow {
  team_id: string;
  team_name: string;
  players: BestBallTeamPlayer[];
  holes_completed: number;
  thru: number | null;
  team_gross: number | null;
  team_net: number | null;
  total_par: number | null;
  score_to_par: number | null;
}

interface IndividualRow {
  player_id: string;
  player_name: string;
  team_name: string | null;
  index: number | null;
  course_handicap: number | null;
  holes_completed: number;
  gross_total: number | null;
  net_total: number | null;
  total_par: number | null;
  gross_to_par: number | null;
  net_to_par: number | null;
}

// ── types ──────────────────────────────────────────────────────────────────────

type TeamSortField = 'team_name' | 'thru' | 'net' | 'gross';

// ── component ─────────────────────────────────────────────────────────────────

const REFRESH_INTERVAL_MS = 30_000; // 30 second auto-refresh

const BestBallLeaderboard: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  const [tab, setTab] = useState(0);
  const [teamSort, setTeamSort] = useState<{ field: TeamSortField; dir: 'asc' | 'desc' }>({
    field: 'net',
    dir: 'asc',
  });
  const [teams, setTeams] = useState<BestBallTeamRow[]>([]);
  const [individuals, setIndividuals] = useState<IndividualRow[]>([]);
  const [tournamentName, setTournamentName] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchLeaderboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const { data, error: err } = await (supabase as any).rpc('get_best_ball_leaderboard', {
        p_tournament_id: id,
        p_round_id: null,
      });
      if (err) throw err;
      if (!data?.success) throw new Error(data?.error || 'Failed to load leaderboard');
      setTeams(data.teams ?? []);
      setIndividuals(data.individuals ?? []);
      setLastUpdated(new Date());
    } catch (e: any) {
      setError(e.message || 'Failed to load leaderboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, supabase]);

  const fetchTournamentName = useCallback(async () => {
    const { data } = await supabase
      .from('tournaments')
      .select('name')
      .eq('id', id!)
      .single();
    if (data?.name) setTournamentName(data.name);
  }, [id, supabase]);

  useEffect(() => {
    fetchTournamentName();
    fetchLeaderboard();
    intervalRef.current = setInterval(() => fetchLeaderboard(), REFRESH_INTERVAL_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [fetchLeaderboard, fetchTournamentName]);

  const handleTeamSort = (field: TeamSortField) => {
    setTeamSort(prev => ({
      field,
      dir: prev.field === field && prev.dir === 'asc' ? 'desc' : 'asc',
    }));
  };

  const sortedTeams = useMemo(() => {
    const { field, dir } = teamSort;
    const d = dir === 'asc' ? 1 : -1;
    return [...teams].sort((a, b) => {
      // Teams that haven't started always sink to the bottom when sorting by score
      if (field === 'net' || field === 'gross') {
        if (a.holes_completed === 0 && b.holes_completed > 0) return 1;
        if (b.holes_completed === 0 && a.holes_completed > 0) return -1;
      }
      switch (field) {
        case 'team_name':
          return a.team_name.localeCompare(b.team_name) * d;
        case 'thru': {
          const diff = (a.holes_completed - b.holes_completed) * d;
          if (diff !== 0) return diff;
          // tiebreak: net-to-par ascending
          return (a.score_to_par ?? 99) - (b.score_to_par ?? 99);
        }
        case 'net': {
          const aN = a.score_to_par ?? 999;
          const bN = b.score_to_par ?? 999;
          if (aN !== bN) return (aN - bN) * d;
          // tiebreak: gross
          return ((a.team_gross ?? 999) - (b.team_gross ?? 999)) * d;
        }
        case 'gross': {
          const aG = a.team_gross ?? 999;
          const bG = b.team_gross ?? 999;
          if (aG !== bG) return (aG - bG) * d;
          // tiebreak: net-to-par
          return ((a.score_to_par ?? 999) - (b.score_to_par ?? 999)) * d;
        }
        default:
          return 0;
      }
    });
  }, [teams, teamSort]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  const subtitle = lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : '';
  const refreshButton = (
    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
      <Button
        variant="outlined"
        size="small"
        startIcon={<ScorecardIcon />}
        onClick={() => navigate(-1)}
      >
        Back to Scorecard
      </Button>
      <Tooltip title="Refresh scores">
        <IconButton onClick={() => fetchLeaderboard(true)} disabled={refreshing} size="small">
          {refreshing ? <CircularProgress size={18} /> : <RefreshIcon />}
        </IconButton>
      </Tooltip>
    </Box>
  );

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 }, maxWidth: 900, mx: 'auto' }}>
      <MainHero
        title={`${tournamentName || 'Best Ball'} Leaderboard`}
        subtitle={subtitle}
        showBackButton
        backHref={`/tournaments/${id}`}
        customActions={refreshButton}
      />

      <Chip
        label="Auto-refreshes every 30s"
        size="small"
        variant="outlined"
        color="success"
        sx={{ mb: 2, fontSize: '0.7rem' }}
      />

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
            <Tab label="Team Standings" icon={<TrophyIcon fontSize="small" />} iconPosition="start" />
            <Tab label="Individual" icon={<PersonIcon fontSize="small" />} iconPosition="start" />
          </Tabs>
        </Box>

        {/* ── Team standings tab ─────────────────────────────────────────── */}
        {tab === 0 && (
          <Box sx={{ p: { xs: 1, sm: 2 } }}>
            {teams.length === 0 ? (
              <Alert severity="info">No teams or scores yet. Add players to teams under Roster &amp; Teams first.</Alert>
            ) : (
              <TableContainer>
                <Table size={isMobile ? 'small' : 'medium'}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 700, width: 40 }}>Pos</TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>
                        <TableSortLabel
                          active={teamSort.field === 'team_name'}
                          direction={teamSort.field === 'team_name' ? teamSort.dir : 'asc'}
                          onClick={() => handleTeamSort('team_name')}
                        >
                          Team
                        </TableSortLabel>
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>Players</TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>
                        <TableSortLabel
                          active={teamSort.field === 'thru'}
                          direction={teamSort.field === 'thru' ? teamSort.dir : 'asc'}
                          onClick={() => handleTeamSort('thru')}
                        >
                          Thru
                        </TableSortLabel>
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>
                        <TableSortLabel
                          active={teamSort.field === 'net'}
                          direction={teamSort.field === 'net' ? teamSort.dir : 'asc'}
                          onClick={() => handleTeamSort('net')}
                        >
                          Net
                        </TableSortLabel>
                      </TableCell>
                      <TableCell align="center" sx={{ fontWeight: 700 }}>
                        <TableSortLabel
                          active={teamSort.field === 'gross'}
                          direction={teamSort.field === 'gross' ? teamSort.dir : 'asc'}
                          onClick={() => handleTeamSort('gross')}
                        >
                          Gross
                        </TableSortLabel>
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {sortedTeams.map((team, idx) => {
                      const prevTeam = idx > 0 ? sortedTeams[idx - 1] : null;
                      // Tied only makes sense when sorting by net (the default leaderboard order)
                      const tied =
                        teamSort.field === 'net' &&
                        prevTeam != null &&
                        prevTeam.score_to_par === team.score_to_par &&
                        prevTeam.holes_completed === team.holes_completed &&
                        team.holes_completed > 0;
                      // Find the first position in a tied block
                      let pos = idx + 1;
                      if (tied) {
                        let i = idx - 1;
                        while (
                          i >= 0 &&
                          sortedTeams[i].score_to_par === team.score_to_par &&
                          sortedTeams[i].holes_completed === team.holes_completed
                        ) i--;
                        pos = i + 2;
                      }
                      return (
                        <TableRow
                          key={team.team_id}
                          sx={{ '&:hover': { bgcolor: 'action.hover' } }}
                        >
                          <TableCell>
                            <Typography variant="body2" fontWeight={700} color={pos <= 3 ? 'primary' : 'text.primary'}>
                              {tied ? 'T' : ''}{pos}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip label={team.team_name} size="small" color="primary" variant="outlined" />
                          </TableCell>
                          <TableCell>
                            {team.players.map((p, i) => (
                              <Box key={p.player_id}>
                                <Typography variant="body2" fontWeight={i === 0 ? 600 : 400}>
                                  {p.player_name}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  {p.index != null ? `${p.index.toFixed(1)} idx` : ''}
                                  {p.full_course_handicap != null ? ` · ${p.full_course_handicap} cHCP` : ''}
                                  {p.course_handicap != null ? ` · ${p.course_handicap} playing (85%)` : ''}
                                </Typography>
                              </Box>
                            ))}
                          </TableCell>
                          <TableCell align="center">
                            <Typography variant="body2">
                              {team.holes_completed > 0
                                ? (team.thru === 18 ? 'F' : `${team.thru}`)
                                : '—'}
                            </Typography>
                          </TableCell>
                          <TableCell align="center">
                            <Typography
                              variant="body1"
                              fontWeight={700}
                              color={scoreColor(team.team_net, team.total_par, theme)}
                            >
                              {team.holes_completed > 0
                                ? scoreToPar(team.team_net, team.total_par)
                                : '—'}
                            </Typography>
                            {team.holes_completed > 0 && (
                              <Typography variant="caption" color="text.secondary">
                                {team.team_net}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="center">
                            <Typography variant="body2">
                              {team.holes_completed > 0 ? team.team_gross : '—'}
                            </Typography>
                            {team.holes_completed > 0 && (
                              <Typography variant="caption" color="text.secondary">
                                {scoreToPar(team.team_gross, team.total_par)}
                              </Typography>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}

        {/* ── Individual tab ─────────────────────────────────────────────── */}
        {tab === 1 && (
          <Box sx={{ p: { xs: 1, sm: 2 } }}>
            <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
              Individual scores for low gross / low net pot winners. Sorted by net score.
            </Typography>
            <Divider sx={{ mb: 1 }} />
            {individuals.length === 0 ? (
              <Alert severity="info">No scores entered yet.</Alert>
            ) : (
              <>
                {/* Low Net */}
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                  🏅 Low Net
                </Typography>
                <TableContainer sx={{ mb: 3 }}>
                  <Table size={isMobile ? 'small' : 'medium'}>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700 }}>Pos</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Player</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>HCP</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>Thru</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>Net</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>+/−</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {[...individuals]
                        .sort((a, b) => {
                          if (b.holes_completed !== a.holes_completed) return b.holes_completed - a.holes_completed;
                          return (a.net_to_par ?? 99) - (b.net_to_par ?? 99);
                        })
                        .map((ind, idx) => (
                          <TableRow key={`net-${ind.player_id}`} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={700} color={idx < 3 ? 'primary' : 'text.primary'}>
                                {idx + 1}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2">{ind.player_name}</Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2">{ind.course_handicap ?? '—'}</Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2">
                                {ind.holes_completed > 0 ? ind.holes_completed : '—'}
                              </Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2" fontWeight={600}>
                                {ind.holes_completed > 0 ? ind.net_total : '—'}
                              </Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography
                                variant="body2"
                                fontWeight={700}
                                color={scoreColor(ind.net_total, ind.total_par, theme)}
                              >
                                {ind.holes_completed > 0 ? scoreToPar(ind.net_total, ind.total_par) : '—'}
                              </Typography>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </TableContainer>

                {/* Low Gross */}
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 1 }}>
                  🏆 Low Gross
                </Typography>
                <TableContainer>
                  <Table size={isMobile ? 'small' : 'medium'}>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 700 }}>Pos</TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>Player</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>Index</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>Thru</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>Gross</TableCell>
                        <TableCell align="center" sx={{ fontWeight: 700 }}>+/−</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {[...individuals]
                        .sort((a, b) => {
                          if (b.holes_completed !== a.holes_completed) return b.holes_completed - a.holes_completed;
                          return (a.gross_to_par ?? 99) - (b.gross_to_par ?? 99);
                        })
                        .map((ind, idx) => (
                          <TableRow key={`gross-${ind.player_id}`} sx={{ '&:hover': { bgcolor: 'action.hover' } }}>
                            <TableCell>
                              <Typography variant="body2" fontWeight={700} color={idx < 3 ? 'primary' : 'text.primary'}>
                                {idx + 1}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2">{ind.player_name}</Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2">{ind.index?.toFixed(1) ?? '—'}</Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2">
                                {ind.holes_completed > 0 ? ind.holes_completed : '—'}
                              </Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography variant="body2" fontWeight={600}>
                                {ind.holes_completed > 0 ? ind.gross_total : '—'}
                              </Typography>
                            </TableCell>
                            <TableCell align="center">
                              <Typography
                                variant="body2"
                                fontWeight={700}
                                color={scoreColor(ind.gross_total, ind.total_par, theme)}
                              >
                                {ind.holes_completed > 0 ? scoreToPar(ind.gross_total, ind.total_par) : '—'}
                              </Typography>
                            </TableCell>
                          </TableRow>
                        ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </>
            )}
          </Box>
        )}
      </Paper>
    </Box>
  );
};

export default BestBallLeaderboard;
