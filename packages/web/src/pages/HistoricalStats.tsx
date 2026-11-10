import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { PlayerLink } from '../components/PlayerLink';
import { HistoricalDataService } from '@saps-golf/core';
import { Season } from '@saps-golf/core';
import {
  Box,
  CircularProgress,
  Typography,
  Tabs,
  Tab,
  Paper,
  TextField,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Card,
  CardContent,
  Grid,
  Chip,
  Avatar,
  Divider,
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import TrophyIcon from '@mui/icons-material/EmojiEvents';
import StarIcon from '@mui/icons-material/Star';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import SportsGolfIcon from '@mui/icons-material/SportsGolf';
import MainHero from '../components/common/MainHero';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} id={`historical-tabpanel-${index}`} aria-labelledby={`historical-tab-${index}`} {...other}>
      {value === index && <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>{children}</Box>}
    </div>
  );
}

interface AwardCardProps {
  icon: React.ReactNode;
  title: string;
  winner: string | null;
  subtitle?: string;
  stat?: string;
  color?: string;
}

function AwardCard({ icon, title, winner, subtitle, stat, color = 'primary' }: AwardCardProps) {
  if (!winner) return null;
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 0.5 }}>
          {icon}
          <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.65rem' }}>
            {title}
          </Typography>
        </Box>
        <Typography variant="subtitle2" fontWeight="bold" sx={{ lineHeight: 1.2 }}>
          {winner}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
            {subtitle}
          </Typography>
        )}
        {stat && (
          <Chip label={stat} size="small" color={color as any} sx={{ mt: 0.5, height: 20, fontSize: '0.7rem' }} />
        )}
      </CardContent>
    </Card>
  );
}

const POSITION_LABELS: Record<number, string> = { 1: 'Captain', 2: 'A', 3: 'B', 4: 'C' };

const HistoricalStats: React.FC = () => {
  const { seasonId } = useParams<{ seasonId?: string }>();
  const supabase = useSupabase();
  const historicalDataService = useMemo(() => new HistoricalDataService(supabase), [supabase]);

  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(seasonId || '');
  const [seasonSummary, setSeasonSummary] = useState<any>(null);
  const [playerRecaps, setPlayerRecaps] = useState<any[]>([]);
  const [teamRecaps, setTeamRecaps] = useState<any[]>([]);
  const [playoffBracket, setPlayoffBracket] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const loadData = async (targetSeasonId?: string) => {
    try {
      setLoading(true);
      setError(null);

      const seasons = await historicalDataService.getSeasons();
      setAllSeasons(seasons);

      const seasonToLoad = targetSeasonId || selectedSeasonId || seasons[0]?.id;
      if (!seasonToLoad) {
        setError('No seasons available');
        return;
      }

      const [summary, players, teams, bracketResult] = await Promise.all([
        historicalDataService.getSeasonSummary(seasonToLoad),
        historicalDataService.getPlayerSeasonRecaps(seasonToLoad),
        historicalDataService.getTeamSeasonRecaps(seasonToLoad),
        (supabase as any).rpc('get_playoff_bracket', { p_season_id: seasonToLoad }),
      ]);

      setSeasonSummary(summary);
      setPlayerRecaps(players);
      setTeamRecaps(teams);
      setPlayoffBracket(bracketResult?.data?.exists ? bracketResult.data : null);
      setSelectedSeasonId(seasonToLoad);
    } catch (err: any) {
      setError(err.message || 'Failed to load historical data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSeasonChange = (newSeasonId: string) => {
    setSelectedSeasonId(newSeasonId);
    loadData(newSeasonId);
  };

  const filteredPlayers = useMemo(() => {
    if (!searchQuery) return playerRecaps;
    return playerRecaps.filter(player =>
      player.player_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      player.team_name?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [playerRecaps, searchQuery]);

  const filteredTeams = useMemo(() => {
    if (!searchQuery) return teamRecaps;
    return teamRecaps.filter(team =>
      team.team_name?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [teamRecaps, searchQuery]);

  // Team champion from the playoff final match result
  const seasonChampion = useMemo(() => {
    const final = playoffBracket?.championship?.final;
    if (!final?.winner_team_id) return null;
    const name = final.winner_team_id === final.home_team_id ? final.home_team_name : final.away_team_name;
    const runnerUp = final.winner_team_id === final.home_team_id ? final.away_team_name : final.home_team_name;
    const winnerScore = final.winner_team_id === final.home_team_id ? final.home_score : final.away_score;
    const loserScore  = final.winner_team_id === final.home_team_id ? final.away_score : final.home_score;
    return { name, runnerUp, winnerScore, loserScore };
  }, [playoffBracket]);

  // Awards derived from player recap data
  const awards = useMemo(() => {
    if (playerRecaps.length === 0) return null;

    // Exclude 0-or-negative gross scores — a 0 means a hole was never entered (bad data),
    // and low_net for the same player would inherit that bogus value.
    const withGross = playerRecaps.filter(p => p.low_gross != null && p.low_gross > 0);
    const withNet = playerRecaps.filter(p => p.low_net != null && p.low_gross != null && p.low_gross > 0);
    const withIndex = playerRecaps.filter(p => p.starting_index != null && p.ending_index != null);
    const withTournGross = playerRecaps.filter(p => p.tournament_low_gross != null && p.tournament_rounds_played > 0);
    const withTournNet = playerRecaps.filter(p => p.tournament_low_net != null && p.tournament_rounds_played > 0);
    const withTournIdx = playerRecaps.filter(p => p.tournament_index != null && p.tournament_rounds_played > 0);
    const withIPR = playerRecaps.filter(p => p.index_performance_ratio != null);

    const lowGrossWinner = withGross.reduce((best: any, p: any) => (!best || p.low_gross < best.low_gross) ? p : best, null);
    const lowNetWinner = withNet.reduce((best: any, p: any) => (!best || p.low_net < best.low_net) ? p : best, null);
    const mostImproved = withIndex.reduce((best: any, p: any) => {
      const change = p.ending_index - p.starting_index;
      const bestChange = best ? best.ending_index - best.starting_index : 0;
      return (!best || change < bestChange) ? p : best;
    }, null);
    const tournLowGross = withTournGross.reduce((best: any, p: any) => (!best || p.tournament_low_gross < best.tournament_low_gross) ? p : best, null);
    const tournLowNet = withTournNet.reduce((best: any, p: any) => (!best || p.tournament_low_net < best.tournament_low_net) ? p : best, null);
    const bestTournIdx = withTournIdx.reduce((best: any, p: any) => (!best || p.tournament_index < best.tournament_index) ? p : best, null);
    const bestIPR = withIPR.reduce((best: any, p: any) => (!best || p.index_performance_ratio > best.index_performance_ratio) ? p : best, null);

    // Position winners (rank 1 by position)
    const positionWinners: Record<number, any> = {};
    for (const pos of [1, 2, 3, 4]) {
      const posPlayers = playerRecaps.filter(p => p.position === pos && p.final_rank_by_position != null);
      positionWinners[pos] = posPlayers.find(p => p.final_rank_by_position === 1) ||
        posPlayers.sort((a: any, b: any) => b.total_points - a.total_points)[0] || null;
    }

    return { lowGrossWinner, lowNetWinner, mostImproved, tournLowGross, tournLowNet, bestTournIdx, bestIPR, positionWinners };
  }, [playerRecaps]);

  const selectedSeason = allSeasons.find(s => s.id === selectedSeasonId);

  if (loading) return <CircularProgress />;
  if (error) return <Typography color="error">{error}</Typography>;

  return (
    <Box sx={{ width: '100%', p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Historical Statistics"
        subtitle={selectedSeason?.name || 'Select a season'}
        showBackButton
        backHref="/leaderboard"
      />

      {/* Season Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Grid container spacing={{ xs: 1, sm: 2 }} alignItems="center">
          <Grid item xs={12} sm={5} md={4}>
            <FormControl fullWidth variant="outlined" size="small">
              <InputLabel>Season</InputLabel>
              <Select
                value={selectedSeasonId}
                onChange={e => handleSeasonChange(e.target.value)}
                label="Season"
              >
                {allSeasons.map(season => (
                  <MenuItem key={season.id} value={season.id}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      {season.name}
                      {season.is_active && <Chip label="Active" size="small" color="success" sx={{ height: 16, fontSize: '0.65rem' }} />}
                      {(season as any).finalized_at && <Chip label="Finalized" size="small" color="primary" sx={{ height: 16, fontSize: '0.65rem' }} />}
                    </Box>
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          {selectedSeason && (selectedSeason as any).finalized_at && (
            <Grid item xs="auto">
              <Chip
                icon={<TrophyIcon sx={{ fontSize: 14 }} />}
                label={`Finalized ${new Date((selectedSeason as any).finalized_at).toLocaleDateString()}`}
                color="primary"
                size="small"
                variant="outlined"
              />
            </Grid>
          )}
          <Grid item xs={12} sm={6} md={5}>
            <TextField
              fullWidth
              size="small"
              label="Search Players or Teams"
              variant="outlined"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* Season Summary Cards */}
      {seasonSummary && (
        <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }} sx={{ mb: { xs: 2, sm: 3 } }}>
          <Grid item xs={6} sm={6} md={3}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Typography color="textSecondary" gutterBottom sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                  Season
                </Typography>
                <Typography variant="h6" sx={{ fontSize: { xs: '0.9rem', sm: '1.25rem' } }}>
                  {selectedSeason?.name}
                </Typography>
                <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
                  {selectedSeason?.start_date} – {selectedSeason?.end_date}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} sm={6} md={3}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Typography color="textSecondary" gutterBottom sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                  Players
                </Typography>
                <Typography variant="h4" sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
                  {seasonSummary.player_count}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} sm={6} md={3}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Typography color="textSecondary" gutterBottom sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                  Teams
                </Typography>
                <Typography variant="h4" sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
                  {seasonSummary.team_count}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={6} sm={6} md={3}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Typography color="textSecondary" gutterBottom sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                  Matches
                </Typography>
                <Typography variant="h4" sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
                  {seasonSummary.total_matches}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Champions Section */}
      {seasonSummary?.top_player && seasonSummary?.top_team && (
        <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }} sx={{ mb: { xs: 2, sm: 3 } }}>
          <Grid item xs={12} sm={6}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: { xs: 1, sm: 2 } }}>
                  <TrophyIcon sx={{ mr: 1, color: 'gold', fontSize: { xs: 20, sm: 24 } }} />
                  <Typography variant="h6" sx={{ fontSize: { xs: '0.9rem', sm: '1.25rem' } }}>Season Champion</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 } }}>
                  <Avatar sx={{ bgcolor: 'primary.main', width: { xs: 32, sm: 40 }, height: { xs: 32, sm: 40 } }}>
                    <PersonIcon sx={{ fontSize: { xs: 18, sm: 24 } }} />
                  </Avatar>
                  <Box>
                    <Typography variant="h6" sx={{ fontSize: { xs: '0.9rem', sm: '1.25rem' } }}>
                      {seasonSummary.top_player.player_name}
                    </Typography>
                    <Typography color="textSecondary" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                      {seasonSummary.top_player.team_name}
                    </Typography>
                    <Chip
                      label={`${seasonSummary.top_player.total_points} pts`}
                      color="primary"
                      size="small"
                    />
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Card>
              <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: { xs: 1, sm: 2 } }}>
                  <TrophyIcon sx={{ mr: 1, color: 'gold', fontSize: { xs: 20, sm: 24 } }} />
                  <Typography variant="h6" sx={{ fontSize: { xs: '0.9rem', sm: '1.25rem' } }}>Team Champion</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 } }}>
                  <Avatar sx={{ bgcolor: 'secondary.main', width: { xs: 32, sm: 40 }, height: { xs: 32, sm: 40 } }}>
                    <GroupIcon sx={{ fontSize: { xs: 18, sm: 24 } }} />
                  </Avatar>
                  <Box>
                    <Typography variant="h6" sx={{ fontSize: { xs: '0.9rem', sm: '1.25rem' } }}>
                      {seasonSummary.top_team.team_name}
                    </Typography>
                    <Typography color="textSecondary" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                      {seasonSummary.top_team.roster?.length || 0} players
                    </Typography>
                    <Chip
                      label={`${seasonSummary.top_team.total_points} pts`}
                      color="secondary"
                      size="small"
                    />
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Tabs */}
      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Tabs
          value={tabValue}
          onChange={(_, v) => setTabValue(v)}
          variant="scrollable"
          scrollButtons="auto"
          allowScrollButtonsMobile
        >
          <Tab icon={<PersonIcon />} label={`Players (${filteredPlayers.length})`} />
          <Tab icon={<GroupIcon />} label={`Teams (${filteredTeams.length})`} />
          <Tab icon={<StarIcon />} label="Awards" />
        </Tabs>
      </Paper>

      {/* Player Stats Tab */}
      <TabPanel value={tabValue} index={0}>
        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Rank</TableCell>
                <TableCell>Player</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Team</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Pos</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>W-L-T</TableCell>
                <TableCell>Points</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Avg Gross</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Low Gross</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Low Net</TableCell>
                <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>T.Low Gross</TableCell>
                <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>T.Low Net</TableCell>
                <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>T.Rounds</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Idx Δ</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredPlayers.map((player, index) => {
                const idxChange = player.starting_index != null && player.ending_index != null
                  ? player.ending_index - player.starting_index
                  : null;
                return (
                  <TableRow key={player.id} hover>
                    <TableCell>{player.final_rank_overall || (index + 1)}</TableCell>
                    <TableCell>
                      <PlayerLink
                        playerId={player.player_id}
                        playerName={player.player_name}
                        variant="body2"
                        color="primary"
                      />
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{player.team_name}</TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                      {POSITION_LABELS[player.position] || player.position || '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                      <Chip
                        label={`${player.wins}-${player.losses}-${player.ties}`}
                        size="small"
                        variant="outlined"
                      />
                    </TableCell>
                    <TableCell><strong>{player.total_points}</strong></TableCell>
                    <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>
                      {player.avg_gross?.toFixed(1) ?? '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>
                      {player.low_gross ?? '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>
                      {player.low_net ?? '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>
                      {player.tournament_low_gross ?? '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>
                      {player.tournament_low_net ?? '—'}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', xl: 'table-cell' } }}>
                      {player.tournament_rounds_played ?? 0}
                    </TableCell>
                    <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>
                      {idxChange != null ? (
                        <Typography
                          variant="body2"
                          color={idxChange < 0 ? 'success.main' : idxChange > 0 ? 'error.main' : 'text.primary'}
                          fontWeight="bold"
                        >
                          {idxChange > 0 ? '+' : ''}{idxChange.toFixed(1)}
                        </Typography>
                      ) : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>

      {/* Team Stats Tab */}
      <TabPanel value={tabValue} index={1}>
        <TableContainer component={Paper} sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Rank</TableCell>
                <TableCell>Team</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Players</TableCell>
                <TableCell>Points</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>1st Half</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>2nd Half</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredTeams.map((team, index) => (
                <TableRow key={team.id} hover>
                  <TableCell>{team.final_rank || (index + 1)}</TableCell>
                  <TableCell><strong>{team.team_name}</strong></TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{team.roster?.length || 0}</TableCell>
                  <TableCell><strong>{team.total_points}</strong></TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{team.first_half_points}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{team.second_half_points}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>

      {/* Awards Tab */}
      <TabPanel value={tabValue} index={2}>
        {!awards ? (
          <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
            No recap data available. Run season finalization to generate awards.
          </Typography>
        ) : (
          <Box>
            {/* Season Champion */}
            {seasonChampion && (
              <>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.7rem' }}>
                  Season Champion
                </Typography>
                <Grid container spacing={{ xs: 1, sm: 1.5 }} sx={{ mb: 3 }}>
                  <Grid item xs={12} sm={6}>
                    <Card sx={{ height: '100%', border: '2px solid', borderColor: 'warning.main' }}>
                      <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 0.5 }}>
                          <TrophyIcon sx={{ fontSize: 16, color: 'gold' }} />
                          <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.65rem' }}>
                            Playoff Champion
                          </Typography>
                        </Box>
                        <Typography variant="h6" fontWeight="bold">
                          {seasonChampion.name}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          def. {seasonChampion.runnerUp} in the Championship
                        </Typography>
                        <Box sx={{ mt: 0.5 }}>
                          <Chip
                            label={`${seasonChampion.winnerScore} – ${seasonChampion.loserScore}`}
                            size="small"
                            color="warning"
                            sx={{ height: 20, fontSize: '0.7rem' }}
                          />
                        </Box>
                      </CardContent>
                    </Card>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <Card sx={{ height: '100%' }}>
                      <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1, gap: 0.5 }}>
                          <TrophyIcon sx={{ fontSize: 14, color: 'silver' }} />
                          <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.65rem' }}>
                            Runner-Up
                          </Typography>
                        </Box>
                        <Typography variant="subtitle2" fontWeight="bold">
                          {seasonChampion.runnerUp}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                </Grid>
                <Divider sx={{ my: 2 }} />
              </>
            )}

            {/* Position Champions */}
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.7rem' }}>
              Position Champions
            </Typography>
            <Grid container spacing={{ xs: 1, sm: 1.5 }} sx={{ mb: 3 }}>
              {[1, 2, 3, 4].map(pos => {
                const winner = awards.positionWinners[pos];
                return (
                  <Grid item xs={6} sm={3} key={pos}>
                    <AwardCard
                      icon={<TrophyIcon sx={{ fontSize: 14, color: pos === 1 ? 'gold' : pos === 2 ? 'silver' : pos <= 4 ? '#cd7f32' : 'text.secondary' }} />}
                      title={`${POSITION_LABELS[pos] || `Pos ${pos}`} Champion`}
                      winner={winner?.player_name || null}
                      subtitle={winner?.team_name}
                      stat={winner ? `${winner.total_points} pts` : undefined}
                      color="primary"
                    />
                  </Grid>
                );
              })}
            </Grid>

            <Divider sx={{ my: 2 }} />

            {/* Scoring Awards */}
            <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.7rem' }}>
              Scoring Awards
            </Typography>
            <Grid container spacing={{ xs: 1, sm: 1.5 }} sx={{ mb: 3 }}>
              <Grid item xs={6} sm={3}>
                <AwardCard
                  icon={<SportsGolfIcon sx={{ fontSize: 14, color: 'success.main' }} />}
                  title="Low Gross (Season)"
                  winner={awards.lowGrossWinner?.player_name || null}
                  subtitle={awards.lowGrossWinner?.team_name}
                  stat={awards.lowGrossWinner ? `${awards.lowGrossWinner.low_gross}` : undefined}
                  color="success"
                />
              </Grid>
              <Grid item xs={6} sm={3}>
                <AwardCard
                  icon={<SportsGolfIcon sx={{ fontSize: 14, color: 'info.main' }} />}
                  title="Low Net (Season)"
                  winner={awards.lowNetWinner?.player_name || null}
                  subtitle={awards.lowNetWinner?.team_name}
                  stat={awards.lowNetWinner ? `${awards.lowNetWinner.low_net}` : undefined}
                  color="info"
                />
              </Grid>
              <Grid item xs={6} sm={3}>
                <AwardCard
                  icon={<TrendingDownIcon sx={{ fontSize: 14, color: 'success.main' }} />}
                  title="Most Improved"
                  winner={awards.mostImproved?.player_name || null}
                  subtitle={awards.mostImproved?.team_name}
                  stat={awards.mostImproved && awards.mostImproved.starting_index != null
                    ? `${(awards.mostImproved.ending_index - awards.mostImproved.starting_index).toFixed(1)} idx`
                    : undefined}
                  color="success"
                />
              </Grid>
              <Grid item xs={6} sm={3}>
                <AwardCard
                  icon={<StarIcon sx={{ fontSize: 14, color: 'warning.main' }} />}
                  title="Best Performance Ratio"
                  winner={awards.bestIPR?.player_name || null}
                  subtitle={awards.bestIPR?.team_name}
                  stat={awards.bestIPR?.index_performance_ratio != null
                    ? `${awards.bestIPR.index_performance_ratio.toFixed(3)}`
                    : undefined}
                  color="warning"
                />
              </Grid>
            </Grid>

            {/* Tournament Awards */}
            {(awards.tournLowGross || awards.tournLowNet || awards.bestTournIdx) && (
              <>
                <Divider sx={{ my: 2 }} />
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1.5, textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.7rem' }}>
                  Tournament Awards
                </Typography>
                <Grid container spacing={{ xs: 1, sm: 1.5 }}>
                  <Grid item xs={6} sm={4}>
                    <AwardCard
                      icon={<TrophyIcon sx={{ fontSize: 14, color: 'success.main' }} />}
                      title="Tournament Low Gross"
                      winner={awards.tournLowGross?.player_name || null}
                      subtitle={awards.tournLowGross?.team_name}
                      stat={awards.tournLowGross ? `${awards.tournLowGross.tournament_low_gross}` : undefined}
                      color="success"
                    />
                  </Grid>
                  <Grid item xs={6} sm={4}>
                    <AwardCard
                      icon={<TrophyIcon sx={{ fontSize: 14, color: 'info.main' }} />}
                      title="Tournament Low Net"
                      winner={awards.tournLowNet?.player_name || null}
                      subtitle={awards.tournLowNet?.team_name}
                      stat={awards.tournLowNet ? `${awards.tournLowNet.tournament_low_net}` : undefined}
                      color="info"
                    />
                  </Grid>
                  <Grid item xs={6} sm={4}>
                    <AwardCard
                      icon={<SportsGolfIcon sx={{ fontSize: 14, color: 'primary.main' }} />}
                      title="Best Tournament Index"
                      winner={awards.bestTournIdx?.player_name || null}
                      subtitle={awards.bestTournIdx?.team_name}
                      stat={awards.bestTournIdx?.tournament_index != null
                        ? `${awards.bestTournIdx.tournament_index.toFixed(1)}`
                        : undefined}
                      color="primary"
                    />
                  </Grid>
                </Grid>
              </>
            )}
          </Box>
        )}
      </TabPanel>
    </Box>
  );
};

export default HistoricalStats;
