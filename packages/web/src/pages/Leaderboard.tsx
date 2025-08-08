import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { PlayerLink } from '../components/PlayerLink';
import { LeaderboardService } from '@saps-golf/shared';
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
} from '@mui/material';
import PersonIcon from '@mui/icons-material/Person';
import GroupIcon from '@mui/icons-material/Group';
import RefreshIcon from '@mui/icons-material/Refresh';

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

  // --- State Management ---
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [playerLeaderboard, setPlayerLeaderboard] = useState<PlayerLeaderboardEntry[]>([]);
  const [teamLeaderboard, setTeamLeaderboard] = useState<TeamLeaderboardEntry[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  const [currentSeason, setCurrentSeason] = useState<Season | null>(null);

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
      const [players, teamsData, allTeams, activeSeason] = await Promise.all([
        leaderboardService.getPlayerLeaderboard(seasonId),
        leaderboardService.getTeamLeaderboard(seasonId),
        leaderboardService.getAllTeams(),
        leaderboardService.getCurrentSeason(),
      ]);
      setPlayerLeaderboard(players);
      setTeamLeaderboard(teamsData);
      setTeams(allTeams);
      setCurrentSeason(activeSeason);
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
    await loadData(currentSeason?.id);
    setRefreshing(false);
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
      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)} variant="fullWidth">
          <Tab icon={<PersonIcon />} label="Players" />
          <Tab icon={<GroupIcon />} label="Teams" />
        </Tabs>
      </Paper>

      <TabPanel value={tabValue} index={0}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2, flexWrap: 'wrap', gap: 2 }}>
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