import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  CircularProgress,
  Alert,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Divider,
} from '@mui/material';
import {
  ExpandMore as ExpandMoreIcon,
  EmojiEvents as TrophyIcon,
  TrendingUp as TrendingUpIcon,
  SportsGolf as GolfIcon,
  Groups as GroupsIcon,
} from '@mui/icons-material';
import { useSupabase } from '../../contexts/SupabaseContext';

interface PlayerRecap {
  id: string;
  season_id: string;
  player_id: string;
  player_name: string;
  team_id: string | null;
  team_name: string | null;
  position: number | null;
  matches_played: number;
  wins: number;
  losses: number;
  ties: number;
  total_points: number;
  points_per_match: number | null;
  starting_index: number | null;
  ending_index: number | null;
  index_performance_ratio: number | null;
  final_rank_overall: number | null;
  final_rank_by_position: number | null;
  low_gross: number | null;
  low_net: number | null;
  avg_gross: number | null;
  avg_net: number | null;
  high_points_in_match: number | null;
  forfeits: number;
  tournament_rounds_played: number;
  tournament_avg_gross: number | null;
  tournament_low_gross: number | null;
  tournament_avg_net: number | null;
  tournament_low_net: number | null;
  tournament_best_diff: number | null;
  tournament_index: number | null;
  last20: { date: string; gross: number; net: number; points: number }[] | null;
  last_tournament_scores: { date: string | null; name: string; gross: number; net: number | null; diff: number }[] | null;
  tournament_season_scores: { date: string | null; name: string; gross: number | null; diff: number | null; mult: number }[] | null;
}

interface TeamRecap {
  id: string;
  season_id: string;
  team_id: string;
  team_name: string;
  roster: { player_id: string; player_name: string; position: number }[] | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  points_for: number;
  points_against: number;
  average_points: number | null;
  final_rank: number | null;
}

interface SeasonInfo {
  id: string;
  name: string;
  start_date: string;
}

interface PlayerCareerReviewProps {
  playerId: string;
}

const PlayerCareerReview: React.FC<PlayerCareerReviewProps> = ({ playerId }) => {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recaps, setRecaps] = useState<PlayerRecap[]>([]);
  const [teamRecaps, setTeamRecaps] = useState<TeamRecap[]>([]);
  const [seasons, setSeasons] = useState<Record<string, SeasonInfo>>({});

  useEffect(() => {
    const loadData = async () => {
      if (!playerId) return;
      setLoading(true);
      setError(null);
      try {
        // Fetch all player season recaps for this player
        const { data: recapData, error: recapErr } = await supabase
          .from('player_season_recap')
          .select('*')
          .eq('player_id', playerId)
          .order('season_id', { ascending: false });

        if (recapErr) throw recapErr;
        const playerRecaps = (recapData as unknown as PlayerRecap[]) || [];
        setRecaps(playerRecaps);

        // Fetch season info for all seasons the player has recaps for
        const seasonIds = [...new Set(playerRecaps.map(r => r.season_id))];
        if (seasonIds.length > 0) {
          const { data: seasonData, error: seasonErr } = await supabase
            .from('seasons')
            .select('id, name, start_date')
            .in('id', seasonIds)
            .order('start_date', { ascending: false });
          if (seasonErr) throw seasonErr;
          const seasonMap: Record<string, SeasonInfo> = {};
          (seasonData || []).forEach((s: any) => {
            seasonMap[s.id] = { id: s.id, name: s.name, start_date: s.start_date };
          });
          setSeasons(seasonMap);

          // Fetch team recaps for teams the player was on
          const teamIds = [...new Set(playerRecaps.map(r => r.team_id).filter(Boolean))] as string[];
          if (teamIds.length > 0) {
            const { data: teamData, error: teamErr } = await supabase
              .from('team_season_recap')
              .select('*')
              .in('team_id', teamIds)
              .order('season_id', { ascending: false });
            if (teamErr) throw teamErr;
            setTeamRecaps((teamData as unknown as TeamRecap[]) || []);
          }
        }
      } catch (e: any) {
        setError(e.message || 'Failed to load career data');
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [supabase, playerId]);

  // Career totals
  const careerStats = useMemo(() => {
    if (recaps.length === 0) return null;
    const totalMatches = recaps.reduce((s, r) => s + r.matches_played, 0);
    const totalWins = recaps.reduce((s, r) => s + r.wins, 0);
    const totalLosses = recaps.reduce((s, r) => s + r.losses, 0);
    const totalTies = recaps.reduce((s, r) => s + r.ties, 0);
    const totalPoints = recaps.reduce((s, r) => s + r.total_points, 0);
    const totalForfeits = recaps.reduce((s, r) => s + r.forfeits, 0);
    const totalTournamentRounds = recaps.reduce((s, r) => s + r.tournament_rounds_played, 0);
    const bestRank = recaps.reduce((best, r) => {
      if (r.final_rank_overall == null) return best;
      if (best == null || r.final_rank_overall < best) return r.final_rank_overall;
      return best;
    }, null as number | null);
    const lowGross = recaps.reduce((best, r) => {
      if (r.low_gross == null) return best;
      if (best == null || r.low_gross < best) return r.low_gross;
      return best;
    }, null as number | null);
    const lowNet = recaps.reduce((best, r) => {
      if (r.low_net == null) return best;
      if (best == null || r.low_net < best) return r.low_net;
      return best;
    }, null as number | null);
    const winPct = totalMatches > 0 ? ((totalWins + totalTies * 0.5) / totalMatches) * 100 : 0;
    return {
      seasons: recaps.length,
      totalMatches,
      totalWins,
      totalLosses,
      totalTies,
      totalPoints,
      totalForfeits,
      totalTournamentRounds,
      bestRank,
      lowGross,
      lowNet,
      winPct: Math.round(winPct * 10) / 10,
    };
  }, [recaps]);

  // All tournament scores across seasons (from last_tournament_scores JSON)
  const allTournamentScores = useMemo(() => {
    const scores: { seasonName: string; date: string | null; name: string; gross: number; net: number | null; diff: number; mult: number }[] = [];
    recaps.forEach(r => {
      const seasonName = seasons[r.season_id]?.name || 'Unknown';
      if (r.tournament_season_scores) {
        r.tournament_season_scores.forEach(s => {
          scores.push({
            seasonName,
            date: s.date,
            name: s.name,
            gross: s.gross ?? 0,
            net: null,
            diff: s.diff ?? 0,
            mult: s.mult ?? 1,
          });
        });
      }
    });
    // Sort by date desc, nulls last
    scores.sort((a, b) => {
      if (!a.date && !b.date) return 0;
      if (!a.date) return 1;
      if (!b.date) return -1;
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    });
    return scores;
  }, [recaps, seasons]);

  // Team history: for each recap, find the matching team recap
  const teamHistory = useMemo(() => {
    return recaps
      .filter(r => r.team_id)
      .map(r => {
        const teamRecap = teamRecaps.find(
          tr => tr.team_id === r.team_id && tr.season_id === r.season_id
        );
        const seasonName = seasons[r.season_id]?.name || 'Unknown';
        return { playerRecap: r, teamRecap, seasonName };
      })
      .sort((a, b) => {
        const da = seasons[a.playerRecap.season_id]?.start_date || '';
        const db = seasons[b.playerRecap.season_id]?.start_date || '';
        return db.localeCompare(da);
      });
  }, [recaps, teamRecaps, seasons]);

  if (loading) {
    return (
      <Paper sx={{ p: 3, mb: { xs: 2, sm: 3 }, textAlign: 'center' }}>
        <CircularProgress size={32} />
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Loading career data...
        </Typography>
      </Paper>
    );
  }

  if (error) {
    return (
      <Paper sx={{ p: 3, mb: { xs: 2, sm: 3 } }}>
        <Alert severity="error">{error}</Alert>
      </Paper>
    );
  }

  if (recaps.length === 0) {
    return (
      <Paper sx={{ p: 3, mb: { xs: 2, sm: 3 } }}>
        <Alert severity="info">
          No season recap data available yet. Season summaries appear here after the season is finalized.
        </Alert>
      </Paper>
    );
  }

  return (
    <Box sx={{ mb: { xs: 2, sm: 3 } }}>
      {/* Career Summary Card */}
      {careerStats && (
        <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
            <TrophyIcon color="primary" />
            <Typography variant="subtitle1">Career Summary</Typography>
          </Box>
          <Grid container spacing={2}>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Seasons</Typography>
              <Typography variant="h6">{careerStats.seasons}</Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Total Points</Typography>
              <Typography variant="h6">{careerStats.totalPoints}</Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Match Record</Typography>
              <Typography variant="h6">
                {careerStats.totalWins}-{careerStats.totalLosses}-{careerStats.totalTies}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {careerStats.winPct}% win rate
              </Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Best Finish</Typography>
              <Typography variant="h6">
                {careerStats.bestRank ? `#${careerStats.bestRank}` : 'N/A'}
              </Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Low Gross</Typography>
              <Typography variant="h6">{careerStats.lowGross ?? 'N/A'}</Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Low Net</Typography>
              <Typography variant="h6">{careerStats.lowNet ?? 'N/A'}</Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Tournament Rounds</Typography>
              <Typography variant="h6">{careerStats.totalTournamentRounds}</Typography>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Typography variant="overline" color="text.secondary">Forfeits</Typography>
              <Typography variant="h6">{careerStats.totalForfeits}</Typography>
            </Grid>
          </Grid>
        </Paper>
      )}

      {/* Season-by-Season Table */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
          <GolfIcon color="primary" />
          <Typography variant="subtitle1">Season-by-Season</Typography>
        </Box>
        <TableContainer component={Box} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Season</TableCell>
                <TableCell>Team</TableCell>
                <TableCell align="center">Pos</TableCell>
                <TableCell align="center">Record</TableCell>
                <TableCell align="center">Pts</TableCell>
                <TableCell align="center">PPM</TableCell>
                <TableCell align="center">Rank</TableCell>
                <TableCell align="center">Idx Start</TableCell>
                <TableCell align="center">Idx End</TableCell>
                <TableCell align="center">Avg Gross</TableCell>
                <TableCell align="center">Low Net</TableCell>
                <TableCell align="center">Tourn Rd</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {recaps.map((r) => {
                const seasonName = seasons[r.season_id]?.name || 'Unknown';
                return (
                  <TableRow key={r.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight="medium">{seasonName}</Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">{r.team_name || '—'}</Typography>
                    </TableCell>
                    <TableCell align="center">{r.position || '—'}</TableCell>
                    <TableCell align="center">
                      <Typography variant="body2">
                        {r.wins}-{r.losses}-{r.ties}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <Typography variant="body2" fontWeight="bold">{r.total_points}</Typography>
                    </TableCell>
                    <TableCell align="center">
                      {r.points_per_match != null ? r.points_per_match.toFixed(2) : '—'}
                    </TableCell>
                    <TableCell align="center">
                      {r.final_rank_overall ? (
                        <Chip
                          label={`#${r.final_rank_overall}`}
                          size="small"
                          color={r.final_rank_overall <= 3 ? 'success' : 'default'}
                          sx={{ height: 20, fontSize: '0.7rem' }}
                        />
                      ) : '—'}
                    </TableCell>
                    <TableCell align="center">
                      {r.starting_index != null ? r.starting_index.toFixed(1) : '—'}
                    </TableCell>
                    <TableCell align="center">
                      {r.ending_index != null ? r.ending_index.toFixed(1) : '—'}
                    </TableCell>
                    <TableCell align="center">
                      {r.avg_gross != null ? r.avg_gross.toFixed(1) : '—'}
                    </TableCell>
                    <TableCell align="center">
                      {r.low_net ?? '—'}
                    </TableCell>
                    <TableCell align="center">{r.tournament_rounds_played}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Index Progression */}
      <Accordion sx={{ mb: { xs: 1, sm: 1.5 } }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <TrendingUpIcon color="primary" />
            <Typography variant="subtitle1">Index Progression</Typography>
          </Box>
        </AccordionSummary>
        <AccordionDetails>
          <TableContainer component={Box} sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Season</TableCell>
                  <TableCell align="center">Starting Index</TableCell>
                  <TableCell align="center">Ending Index</TableCell>
                  <TableCell align="center">Change</TableCell>
                  <TableCell align="center">Performance Ratio</TableCell>
                  <TableCell align="center">Tournament Index</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {recaps.map((r) => {
                  const seasonName = seasons[r.season_id]?.name || 'Unknown';
                  const change = r.starting_index != null && r.ending_index != null
                    ? r.ending_index - r.starting_index
                    : null;
                  return (
                    <TableRow key={r.id} hover>
                      <TableCell>{seasonName}</TableCell>
                      <TableCell align="center">
                        {r.starting_index != null ? r.starting_index.toFixed(1) : '—'}
                      </TableCell>
                      <TableCell align="center">
                        {r.ending_index != null ? r.ending_index.toFixed(1) : '—'}
                      </TableCell>
                      <TableCell align="center">
                        {change != null ? (
                          <Typography
                            variant="body2"
                            color={change < 0 ? 'success.main' : change > 0 ? 'error.main' : 'text.primary'}
                            fontWeight="bold"
                          >
                            {change > 0 ? '+' : ''}{change.toFixed(1)}
                          </Typography>
                        ) : '—'}
                      </TableCell>
                      <TableCell align="center">
                        {r.index_performance_ratio != null ? (
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, justifyContent: 'center' }}>
                            <Typography variant="body2">
                              {r.index_performance_ratio.toFixed(3)}
                            </Typography>
                            {r.index_performance_ratio > 1.0 && (
                              <TrendingUpIcon sx={{ fontSize: 14, color: 'success.main' }} />
                            )}
                          </Box>
                        ) : '—'}
                      </TableCell>
                      <TableCell align="center">
                        {r.tournament_index != null ? r.tournament_index.toFixed(1) : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </AccordionDetails>
      </Accordion>

      {/* Tournament History */}
      {allTournamentScores.length > 0 && (
        <Accordion sx={{ mb: { xs: 1, sm: 1.5 } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <TrophyIcon color="primary" />
              <Typography variant="subtitle1">Tournament History</Typography>
              <Chip label={allTournamentScores.length} size="small" sx={{ ml: 0.5 }} />
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            <TableContainer component={Box} sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Date</TableCell>
                    <TableCell>Tournament</TableCell>
                    <TableCell>Season</TableCell>
                    <TableCell align="center">Gross</TableCell>
                    <TableCell align="center">Diff (9h)</TableCell>
                    <TableCell align="center">Multiplier</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {allTournamentScores.map((s, idx) => (
                    <TableRow key={idx} hover>
                      <TableCell>
                        {s.date ? new Date(s.date).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>{s.name}</TableCell>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">{s.seasonName}</Typography>
                      </TableCell>
                      <TableCell align="center">
                        <Typography variant="body2" fontWeight="medium">{s.gross}</Typography>
                      </TableCell>
                      <TableCell align="center">
                        {s.diff != null ? s.diff.toFixed(2) : '—'}
                      </TableCell>
                      <TableCell align="center">
                        <Chip
                          label={`${s.mult}x`}
                          size="small"
                          color={s.mult > 1 ? 'warning' : 'default'}
                          sx={{ height: 18, fontSize: '0.65rem' }}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </AccordionDetails>
        </Accordion>
      )}

      {/* Team History */}
      {teamHistory.length > 0 && (
        <Accordion sx={{ mb: { xs: 1, sm: 1.5 } }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <GroupsIcon color="primary" />
              <Typography variant="subtitle1">Team History</Typography>
            </Box>
          </AccordionSummary>
          <AccordionDetails>
            {teamHistory.map((th, idx) => {
              const { playerRecap, teamRecap, seasonName } = th;
              return (
                <Box key={idx} sx={{ mb: idx < teamHistory.length - 1 ? 2 : 0 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                    <Box>
                      <Typography variant="subtitle2">{seasonName}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {playerRecap.team_name} — Position {playerRecap.position}
                      </Typography>
                    </Box>
                    {teamRecap?.final_rank && (
                      <Chip
                        label={`Team Rank: #${teamRecap.final_rank}`}
                        size="small"
                        color={teamRecap.final_rank <= 3 ? 'success' : 'default'}
                      />
                    )}
                  </Box>
                  {/* Player stats — always shown when playerRecap is available */}
                  <Grid container spacing={1} sx={{ mt: 0.5 }}>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Record</Typography>
                      <Typography variant="body2">
                        {playerRecap.wins}-{playerRecap.losses}-{playerRecap.ties}
                      </Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Points</Typography>
                      <Typography variant="body2" fontWeight="bold">{playerRecap.total_points}</Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">PPM</Typography>
                      <Typography variant="body2">
                        {playerRecap.points_per_match != null ? playerRecap.points_per_match.toFixed(2) : '—'}
                      </Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Overall Rank</Typography>
                      <Typography variant="body2">
                        {playerRecap.final_rank_overall ? `#${playerRecap.final_rank_overall}` : '—'}
                      </Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Pos Rank</Typography>
                      <Typography variant="body2">
                        {playerRecap.final_rank_by_position ? `#${playerRecap.final_rank_by_position}` : '—'}
                      </Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Avg Gross</Typography>
                      <Typography variant="body2">
                        {playerRecap.avg_gross != null ? playerRecap.avg_gross.toFixed(1) : '—'}
                      </Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Low Gross</Typography>
                      <Typography variant="body2">{playerRecap.low_gross ?? '—'}</Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Low Net</Typography>
                      <Typography variant="body2">{playerRecap.low_net ?? '—'}</Typography>
                    </Grid>
                    <Grid item xs={4} sm={2}>
                      <Typography variant="caption" color="text.secondary">Matches</Typography>
                      <Typography variant="body2">{playerRecap.matches_played}</Typography>
                    </Grid>
                  </Grid>

                  {/* Team stats — shown only when team_season_recap data is available */}
                  {teamRecap && (
                    <Box sx={{ mt: 1, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
                        Team Stats
                      </Typography>
                      <Grid container spacing={1}>
                        <Grid item xs={4} sm={2}>
                          <Typography variant="caption" color="text.secondary">Team Record</Typography>
                          <Typography variant="body2">
                            {teamRecap.matches_won}-{teamRecap.matches_played - teamRecap.matches_won}
                          </Typography>
                        </Grid>
                        <Grid item xs={4} sm={2}>
                          <Typography variant="caption" color="text.secondary">Team Points</Typography>
                          <Typography variant="body2">{teamRecap.total_points}</Typography>
                        </Grid>
                        <Grid item xs={4} sm={2}>
                          <Typography variant="caption" color="text.secondary">Pts For</Typography>
                          <Typography variant="body2">{teamRecap.points_for}</Typography>
                        </Grid>
                        <Grid item xs={4} sm={2}>
                          <Typography variant="caption" color="text.secondary">Pts Against</Typography>
                          <Typography variant="body2">{teamRecap.points_against}</Typography>
                        </Grid>
                        <Grid item xs={4} sm={2}>
                          <Typography variant="caption" color="text.secondary">Avg Pts/Match</Typography>
                          <Typography variant="body2">
                            {teamRecap.average_points != null ? teamRecap.average_points.toFixed(2) : '—'}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Box>
                  )}
                  {teamRecap?.roster && teamRecap.roster.length > 0 && (
                    <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {teamRecap.roster
                        .sort((a, b) => a.position - b.position)
                        .map((member) => (
                          <Chip
                            key={member.player_id}
                            label={`${member.player_name} (P${member.position})`}
                            size="small"
                            variant={member.player_id === playerId ? 'filled' : 'outlined'}
                            color={member.player_id === playerId ? 'primary' : 'default'}
                            sx={{ height: 22, fontSize: '0.7rem' }}
                          />
                        ))}
                    </Box>
                  )}
                  {idx < teamHistory.length - 1 && <Divider sx={{ mt: 2 }} />}
                </Box>
              );
            })}
          </AccordionDetails>
        </Accordion>
      )}
    </Box>
  );
};

export default PlayerCareerReview;
