import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { PlayerLink } from '../components/PlayerLink';
import { LeaderboardService, HistoricalDataService } from '@saps-golf/shared';
import { Season, PlayerLeaderboardEntry, TeamLeaderboardEntry } from '@saps-golf/shared';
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
  TableSortLabel,
  IconButton,
  Tooltip,
  Button,
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import RefreshIcon from '@mui/icons-material/Refresh';
import HistoryIcon from '@mui/icons-material/History';

// --- Helper Components ---
interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} id={`leaderboard-tabpanel-${index}`} aria-labelledby={`leaderboard-tab-${index}`} {...other}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

// --- Type Definitions ---
type SortDirection = 'asc' | 'desc';
type PlayerSortField = keyof Pick<PlayerLeaderboardEntry, 'overall_rank' | 'player_name' | 'total_points' | 'team_position'>;
type TeamSortField = keyof Pick<TeamLeaderboardEntry, 'rank' | 'team_name' | 'total_points' | 'matches_won'>;

// --- Main Component ---
const Leaderboard: React.FC = () => {
  const navigate = useNavigate();
  const supabase = useSupabase();
  const leaderboardService = useMemo(() => new LeaderboardService(supabase), [supabase]);
  const historicalDataService = useMemo(() => new HistoricalDataService(supabase), [supabase]);

  // --- State Management ---
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [playerLeaderboard, setPlayerLeaderboard] = useState<PlayerLeaderboardEntry[]>([]);
  const [teamLeaderboard, setTeamLeaderboard] = useState<TeamLeaderboardEntry[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);
  const [allSeasons, setAllSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [selectedPosition, setSelectedPosition] = useState<string>('');
  const [playerSortField, setPlayerSortField] = useState<PlayerSortField>('overall_rank');
  const [playerSortDirection, setPlayerSortDirection] = useState<SortDirection>('asc');
  const [teamSortField, setTeamSortField] = useState<TeamSortField>('rank');
  const [teamSortDirection, setTeamSortDirection] = useState<SortDirection>('asc');

  // --- Data Fetching ---
  const loadData = async (seasonId?: string) => {
    try {
      setLoading(true);
      
      // Load all seasons for the selector
      const seasons = await historicalDataService.getSeasons();
      setAllSeasons(seasons);
      
      // Determine which season to load
      const activeSeason = await leaderboardService.getCurrentSeason();
      setCurrentSeason(activeSeason);
      
      const targetSeasonId = seasonId || selectedSeasonId || activeSeason?.id;
      
      // Check if this is a historical season (not the current active season)
      const isHistoricalSeason = targetSeasonId && targetSeasonId !== activeSeason?.id;
      
      let players: PlayerLeaderboardEntry[] = [];
      let teamsData: TeamLeaderboardEntry[] = [];
      
      if (isHistoricalSeason) {
        // Load historical data from season recap tables
        [players, teamsData] = await Promise.all([
          historicalDataService.getHistoricalPlayerLeaderboard(targetSeasonId!),
          historicalDataService.getHistoricalTeamLeaderboard(targetSeasonId!)
        ]);
      } else {
        // Load current season data from live tables
        [players, teamsData] = await Promise.all([
          leaderboardService.getPlayerLeaderboard(targetSeasonId),
          leaderboardService.getTeamLeaderboard(targetSeasonId)
        ]);
      }
      
      const allTeams = await leaderboardService.getAllTeams();
      
      setPlayerLeaderboard(players);
      setTeamLeaderboard(teamsData);
      setTeams(allTeams);
      
      // Update selected season if not already set
      if (targetSeasonId && !selectedSeasonId) {
        setSelectedSeasonId(targetSeasonId);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load leaderboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [leaderboardService]);

  const handleRefreshLeaderboard = async () => {
    setRefreshing(true);
    await leaderboardService.refreshLeaderboardStats();
    await loadData(selectedSeasonId || currentSeason?.id);
    setRefreshing(false);
  };

  const handleSeasonChange = async (seasonId: string) => {
    setSelectedSeasonId(seasonId);
    await loadData(seasonId);
  };

  // --- Memoized Sorting and Filtering ---
  const filteredAndSortedPlayers = useMemo(() => {
    let players = [...playerLeaderboard];

    if (searchQuery) {
      players = players.filter(p => p.player_name.toLowerCase().includes(searchQuery.toLowerCase()));
    }

    if (selectedTeam) {
      players = players.filter(p => p.team_id === selectedTeam);
    }

    if (selectedPosition) {
      const positionNumber = parseInt(selectedPosition);
      players = players.filter(p => p.team_position === positionNumber);
    }

    return players.sort((a, b) => {
      const valA = a[playerSortField] ?? 0;
      const valB = b[playerSortField] ?? 0;
      if (typeof valA === 'string' && typeof valB === 'string') {
        return playerSortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return playerSortDirection === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
    });
  }, [playerLeaderboard, searchQuery, selectedTeam, selectedPosition, playerSortField, playerSortDirection]);

  const sortedTeams = useMemo(() => {
    return [...teamLeaderboard].sort((a, b) => {
      const valA = a[teamSortField] ?? 0;
      const valB = b[teamSortField] ?? 0;
      if (typeof valA === 'string' && typeof valB === 'string') {
        return teamSortDirection === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      return teamSortDirection === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
    });
  }, [teamLeaderboard, teamSortField, teamSortDirection]);

  // --- Event Handlers ---
  const handlePlayerSort = (field: PlayerSortField) => {
    const isAsc = playerSortField === field && playerSortDirection === 'asc';
    setPlayerSortDirection(isAsc ? 'desc' : 'asc');
    setPlayerSortField(field);
  };

  const handleTeamSort = (field: TeamSortField) => {
    const isAsc = teamSortField === field && teamSortDirection === 'asc';
    setTeamSortDirection(isAsc ? 'desc' : 'asc');
    setTeamSortField(field);
  };

  // --- Render Logic ---
  if (loading) return <CircularProgress />;
  if (error) return <Typography color="error">{error}</Typography>;

  const playerSortableColumns: { id: PlayerSortField; label: string }[] = [
    { id: 'overall_rank', label: 'Rank' },
    { id: 'player_name', label: 'Player' },
    { id: 'total_points', label: 'Total Points' },
    { id: 'team_position', label: 'Position' },
  ];

  const teamSortableColumns: { id: TeamSortField; label: string }[] = [
    { id: 'rank', label: 'Rank' },
    { id: 'team_name', label: 'Team' },
    { id: 'total_points', label: 'Total Points' },
    { id: 'matches_won', label: 'Wins' },
  ];

  return (
    <Box sx={{ width: '100%' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h4" component="h1">
          Leaderboard
        </Typography>
        <Button
          variant="outlined"
          startIcon={<HistoryIcon />}
          onClick={() => navigate('/historical-stats')}
        >
          View Historical Stats
        </Button>
      </Box>

      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} variant="fullWidth">
          <Tab icon={<PersonIcon />} label="Players" />
          <Tab icon={<GroupIcon />} label="Teams" />
        </Tabs>
      </Paper>

      <TabPanel value={tabValue} index={0}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 2 }}>
          <FormControl variant="outlined" sx={{ minWidth: 150, flexGrow: 1 }}>
            <InputLabel>Season</InputLabel>
            <Select value={selectedSeasonId} onChange={e => handleSeasonChange(e.target.value)} label="Season">
              {allSeasons.map(season => (
                <MenuItem key={season.id} value={season.id}>
                  {season.name} {season.is_active && '(Current)'}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField label="Search Players" variant="outlined" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} sx={{ flexGrow: 1, minWidth: '200px' }} />
          <FormControl variant="outlined" sx={{ minWidth: 200, flexGrow: 1 }}>
            <InputLabel>Team</InputLabel>
            <Select value={selectedTeam} onChange={e => setSelectedTeam(e.target.value)} label="Team">
              <MenuItem value="">All</MenuItem>
              {teams.map(team => (
                <MenuItem key={team.id} value={team.id}>
                  {team.name}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl variant="outlined" sx={{ minWidth: 150, flexGrow: 1 }}>
            <InputLabel>Position</InputLabel>
            <Select value={selectedPosition} onChange={e => setSelectedPosition(e.target.value)} label="Position">
              <MenuItem value="">All</MenuItem>
              <MenuItem value="1">1</MenuItem>
              <MenuItem value="2">2</MenuItem>
              <MenuItem value="3">3</MenuItem>
              <MenuItem value="4">4</MenuItem>
              <MenuItem value="5">5</MenuItem>
              <MenuItem value="6">6</MenuItem>
            </Select>
          </FormControl>
          <Tooltip title={refreshing ? 'Refreshing leaderboard stats...' : 'Refresh leaderboard stats from matches'}>
            <IconButton onClick={handleRefreshLeaderboard} disabled={refreshing} color="primary">
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                {playerSortableColumns.map(column => (
                  <TableCell key={column.id} sortDirection={playerSortField === column.id ? playerSortDirection : false}>
                    <TableSortLabel
                      active={playerSortField === column.id}
                      direction={playerSortField === column.id ? playerSortDirection : 'asc'}
                      onClick={() => handlePlayerSort(column.id)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredAndSortedPlayers.map(player => (
                <TableRow key={player.player_id} hover>
                  <TableCell>{player.overall_rank}</TableCell>
                  <TableCell>
                    <PlayerLink 
                      playerId={player.player_id} 
                      playerName={player.player_name}
                      variant="body2"
                      color="primary"
                    />
                  </TableCell>
                  <TableCell>{player.total_points}</TableCell>
                  <TableCell>{player.team_position}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>

      <TabPanel value={tabValue} index={1}>
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                {teamSortableColumns.map(column => (
                  <TableCell key={column.id} sortDirection={teamSortField === column.id ? teamSortDirection : false}>
                    <TableSortLabel
                      active={teamSortField === column.id}
                      direction={teamSortField === column.id ? teamSortDirection : 'asc'}
                      onClick={() => handleTeamSort(column.id)}
                    >
                      {column.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {sortedTeams.map(team => (
                <TableRow key={team.team_id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/teams/${team.team_id}`)}>
                  <TableCell>{team.rank}</TableCell>
                  <TableCell>{team.team_name}</TableCell>
                  <TableCell>{team.total_points}</TableCell>
                  <TableCell>{team.matches_won}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </TabPanel>
    </Box>
  );
};

export default Leaderboard;