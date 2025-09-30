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
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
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
    <Box sx={{ width: '100%' }}>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/leaderboard')}
          variant="outlined"
        >
          Back to Leaderboard
        </Button>
        <HistoryIcon sx={{ fontSize: 32, color: 'primary.main' }} />
        <Typography variant="h4" component="h1">
          Historical Statistics
        </Typography>
      </Box>

      {/* Season Selector */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} md={4}>
            <FormControl fullWidth variant="outlined">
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
          <Grid item xs={12} md={8}>
            <TextField 
              fullWidth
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
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Season
                </Typography>
                <Typography variant="h6">
                  {selectedSeason?.name}
                </Typography>
                <Typography variant="body2">
                  {selectedSeason?.start_date} - {selectedSeason?.end_date}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Players
                </Typography>
                <Typography variant="h4">
                  {seasonSummary.player_count}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Teams
                </Typography>
                <Typography variant="h4">
                  {seasonSummary.team_count}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={3}>
            <Card>
              <CardContent>
                <Typography color="textSecondary" gutterBottom>
                  Total Matches
                </Typography>
                <Typography variant="h4">
                  {seasonSummary.total_matches}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}

      {/* Champions Section */}
      {seasonSummary?.top_player && seasonSummary?.top_team && (
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <TrophyIcon sx={{ mr: 1, color: 'gold' }} />
                  <Typography variant="h6">Season Champion</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Avatar sx={{ bgcolor: 'primary.main' }}>
                    <PersonIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="h6">
                      {seasonSummary.top_player.player_name}
                    </Typography>
                    <Typography color="textSecondary">
                      {seasonSummary.top_player.team_name}
                    </Typography>
                    <Chip 
                      label={`${seasonSummary.top_player.total_points} points`}
                      color="primary"
                      size="small"
                    />
                  </Box>
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={6}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                  <TrophyIcon sx={{ mr: 1, color: 'gold' }} />
                  <Typography variant="h6">Team Champion</Typography>
                </Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                  <Avatar sx={{ bgcolor: 'secondary.main' }}>
                    <GroupIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="h6">
                      {seasonSummary.top_team.team_name}
                    </Typography>
                    <Typography color="textSecondary">
                      {seasonSummary.top_team.roster?.length || 0} players
                    </Typography>
                    <Chip 
                      label={`${seasonSummary.top_team.total_points} points`}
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
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} variant="fullWidth">
          <Tab icon={<PersonIcon />} label={`Players (${filteredPlayers.length})`} />
          <Tab icon={<GroupIcon />} label={`Teams (${filteredTeams.length})`} />
        </Tabs>
      </Paper>

      {/* Player Stats Tab */}
      <TabPanel value={tabValue} index={0}>
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Rank</TableCell>
                <TableCell>Player</TableCell>
                <TableCell>Team</TableCell>
                <TableCell>Matches</TableCell>
                <TableCell>W-L-T</TableCell>
                <TableCell>Total Points</TableCell>
                <TableCell>Avg Points</TableCell>
                <TableCell>Avg Score</TableCell>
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
                  <TableCell>{player.team_name}</TableCell>
                  <TableCell>{player.matches_played}</TableCell>
                  <TableCell>
                    <Chip 
                      label={`${player.wins}-${player.losses}-${player.ties}`}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    <strong>{player.total_points}</strong>
                  </TableCell>
                  <TableCell>{player.points_per_match?.toFixed(1)}</TableCell>
                  <TableCell>{player.avg_gross?.toFixed(1)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>

      {/* Team Stats Tab */}
      <TabPanel value={tabValue} index={1}>
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Rank</TableCell>
                <TableCell>Team</TableCell>
                <TableCell>Players</TableCell>
                <TableCell>Total Points</TableCell>
                <TableCell>1st Half</TableCell>
                <TableCell>2nd Half</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredTeams.map((team, index) => (
                <TableRow key={team.id} hover>
                  <TableCell>{team.final_rank || (index + 1)}</TableCell>
                  <TableCell>
                    <strong>{team.team_name}</strong>
                  </TableCell>
                  <TableCell>{team.roster?.length || 0}</TableCell>
                  <TableCell>
                    <strong>{team.total_points}</strong>
                  </TableCell>
                  <TableCell>{team.first_half_points}</TableCell>
                  <TableCell>{team.second_half_points}</TableCell>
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
