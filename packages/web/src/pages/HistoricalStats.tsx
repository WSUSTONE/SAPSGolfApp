import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { PlayerLink } from '../components/PlayerLink';
import { HistoricalDataService } from '@saps-golf/shared';
import { Season } from '@saps-golf/shared';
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
  Button,
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import TrophyIcon from '@mui/icons-material/EmojiEvents';
import HistoryIcon from '@mui/icons-material/History';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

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

const HistoricalStats: React.FC = () => {
  const navigate = useNavigate();
  const { seasonId } = useParams<{ seasonId?: string }>();
  const supabase = useSupabase();
  const historicalDataService = useMemo(() => new HistoricalDataService(supabase), [supabase]);

  // State Management
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>(seasonId || '');
  const [seasonSummary, setSeasonSummary] = useState<any>(null);
  const [playerRecaps, setPlayerRecaps] = useState<any[]>([]);
  const [teamRecaps, setTeamRecaps] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  // Data Fetching
  const loadData = async (targetSeasonId?: string) => {
    try {
      setLoading(true);
      setError(null);

      // Load all seasons
      const seasons = await historicalDataService.getSeasons();
      setAllSeasons(seasons);

      const seasonToLoad = targetSeasonId || selectedSeasonId || seasons[0]?.id;
      if (!seasonToLoad) {
        setError('No seasons available');
        return;
      }

      // Load season data
      const [summary, players, teams] = await Promise.all([
        historicalDataService.getSeasonSummary(seasonToLoad),
        historicalDataService.getPlayerSeasonRecaps(seasonToLoad),
        historicalDataService.getTeamSeasonRecaps(seasonToLoad)
      ]);

      setSeasonSummary(summary);
      setPlayerRecaps(players);
      setTeamRecaps(teams);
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

  // Filtered data
  const filteredPlayers = useMemo(() => {
    if (!searchQuery) return playerRecaps;
    return playerRecaps.filter(player => 
      player.player_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      player.team_name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [playerRecaps, searchQuery]);

  const filteredTeams = useMemo(() => {
    if (!searchQuery) return teamRecaps;
    return teamRecaps.filter(team => 
      team.team_name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [teamRecaps, searchQuery]);

  // Render Logic
  if (loading) return <CircularProgress />;
  if (error) return <Typography color="error">{error}</Typography>;

  const selectedSeason = allSeasons.find(s => s.id === selectedSeasonId);

  return (
    <Box sx={{ width: '100%', p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Header */}
      <Box sx={{ 
        mb: { xs: 2, sm: 3 }, 
        display: 'flex', 
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'center' }, 
        gap: { xs: 1, sm: 2 } 
      }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/leaderboard')}
          variant="outlined"
          size="small"
        >
          Back
        </Button>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <HistoryIcon sx={{ fontSize: { xs: 24, sm: 32 }, color: 'primary.main' }} />
          <Typography variant="h4" component="h1" sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}>
            Historical Statistics
          </Typography>
        </Box>
      </Box>

      {/* Season Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Grid container spacing={{ xs: 1, sm: 2 }} alignItems="center">
          <Grid item xs={12} sm={6} md={4}>
            <FormControl fullWidth variant="outlined" size="small">
              <InputLabel>Season</InputLabel>
              <Select 
                value={selectedSeasonId} 
                onChange={e => handleSeasonChange(e.target.value)} 
                label="Season"
              >
                {allSeasons.map(season => (
                  <MenuItem key={season.id} value={season.id}>
                    {season.name} {season.is_active && '(Current)'}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={8}>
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
                  {selectedSeason?.start_date} - {selectedSeason?.end_date}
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

      {/* Tabs for detailed data */}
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
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Matches</TableCell>
                <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>W-L-T</TableCell>
                <TableCell>Points</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Avg Pts</TableCell>
                <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>Avg Score</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredPlayers.map((player, index) => (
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
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{player.matches_played}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>
                    <Chip 
                      label={`${player.wins}-${player.losses}-${player.ties}`}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    <strong>{player.total_points}</strong>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{player.points_per_match?.toFixed(1)}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', lg: 'table-cell' } }}>{player.avg_gross?.toFixed(1)}</TableCell>
                </TableRow>
              ))}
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
                  <TableCell>
                    <strong>{team.team_name}</strong>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{team.roster?.length || 0}</TableCell>
                  <TableCell>
                    <strong>{team.total_points}</strong>
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{team.first_half_points}</TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{team.second_half_points}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>
    </Box>
  );
};

export default HistoricalStats;
