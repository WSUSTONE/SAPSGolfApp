import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { LeaderboardService, LeaderboardPlayer, LeaderboardTeam, Season } from '@saps-golf/shared/services/leaderboardService';

import {
  Box,
  Button,
  Paper,
  Typography,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  TextField,
  Avatar,
  Chip,
  Select,
  SelectChangeEvent,
  MenuItem,
  FormControl,
  InputLabel,
  InputAdornment,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  Search as SearchIcon,
  ArrowUpward as ArrowUpwardIcon,
  ArrowDownward as ArrowDownwardIcon,
  EmojiEvents as EmojiEventsIcon,
  Person as PersonIcon,
  Groups as GroupsIcon,
} from '@mui/icons-material';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`leaderboard-tabpanel-${index}`}
      aria-labelledby={`leaderboard-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

type SortDirection = 'asc' | 'desc';
type SortField = 'rank' | 'name' | 'points' | 'handicap' | 'win_percentage';

const Leaderboard: React.FC = () => {
  const navigate = useNavigate();
  const { /* user */ } = useAuth(); // User object available if needed in the future
  const supabase = useSupabase();
  const [leaderboardService] = useState(() => new LeaderboardService(supabase));
  
  // Tab state
  const [tabValue, setTabValue] = useState(0);
  
  // Loading and error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  
  // Data states
  const [playerLeaderboard, setPlayerLeaderboard] = useState<LeaderboardPlayer[]>([]);
  const [teamLeaderboard, setTeamLeaderboard] = useState<LeaderboardTeam[]>([]);
  const [teams, setTeams] = useState<any[]>([]);
  // Keeping setters for potential future use
  const [, setSeasons] = useState<Season[]>([]);
  const [, setCurrentSeason] = useState<Season | null>(null);
  
  // Filter and sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('rank');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [teamSortField, setTeamSortField] = useState<string>('total_points');
  const [teamSortDirection, setTeamSortDirection] = useState<SortDirection>('desc');
  
  // Filtered data states
  const [filteredPlayers, setFilteredPlayers] = useState<LeaderboardPlayer[]>([]);

  // Handlers
  const handleTabChange = (_: React.ChangeEvent<{}>, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
  };

  const handleTeamFilterChange = (event: SelectChangeEvent) => {
    setSelectedTeam(event.target.value);
  };

  const handleSortChange = (field: SortField) => {
    if (sortField === field) {
      // Toggle direction if clicking the same field
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      // Set new field and default direction
      setSortField(field);
      setSortDirection(field === 'rank' ? 'asc' : 'desc');
    }
  };

  const handleTeamSortChange = (field: string) => {
    if (teamSortField === field) {
      setTeamSortDirection(teamSortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setTeamSortField(field);
      setTeamSortDirection('desc');
    }
  };

  const navigateToPlayer = (playerId: string) => {
    navigate(`/players/${playerId}`);
  };

  const handleRefreshLeaderboard = async () => {
    try {
      setRefreshing(true);
      await leaderboardService.refreshLeaderboardStats();
      await loadLeaderboardData();
    } catch (error) {
      console.error('Error refreshing leaderboard:', error);
      setError('Failed to refresh leaderboard data');
    } finally {
      setRefreshing(false);
    }
  };

  // Load initial data
  useEffect(() => {
    const init = async () => {
      try {
        setLoading(true);
        setError(null);

        // Load seasons and current season
        const allSeasons = await leaderboardService.getSeasons();
        setSeasons(allSeasons);
        
        const activeSeason = await leaderboardService.getCurrentSeason();
        setCurrentSeason(activeSeason);

        // Load all teams
        const allTeams = await leaderboardService.getAllTeams();
        setTeams(allTeams);

        await loadLeaderboardData(activeSeason?.id);
      } catch (error: any) {
        console.error('Error loading leaderboard data:', error);
        setError(error.message || 'Failed to load leaderboard data');
      } finally {
        setLoading(false);
      }
    };

    init();
  }, []);

  // Load leaderboard data
  const loadLeaderboardData = async (seasonId?: string) => {
    try {
      setError(null);

      // Load player leaderboard
      const players = await leaderboardService.getPlayerLeaderboard(seasonId);
      setPlayerLeaderboard(players);
      setFilteredPlayers(players);

      // Load team leaderboard
      const teams = await leaderboardService.getTeamLeaderboard(seasonId);
      setTeamLeaderboard(teams);

    } catch (error: any) {
      console.error('Error loading leaderboard data:', error);
      setError(error.message || 'Failed to load leaderboard data');
    }
  };

  // Filter and sort players
  useEffect(() => {
    if (!playerLeaderboard.length) return;

    let filtered = [...playerLeaderboard];

    // Apply search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(player =>
        player.name.toLowerCase().includes(query)
      );
    }

    // Apply team filter
    if (selectedTeam) {
      filtered = filtered.filter(player => player.team_id === selectedTeam);
    }

    // Apply sorting
    filtered.sort((a, b) => {
      let comparison = 0;

      switch (sortField) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'points':
          comparison = a.total_points - b.total_points;
          break;
        case 'handicap':
          comparison = a.player_handicap - b.player_handicap;
          break;
        case 'win_percentage':
          comparison = a.win_percentage - b.win_percentage;
          break;
        case 'rank':
        default:
          comparison = a.rank - b.rank;
          break;
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });

    setFilteredPlayers(filtered);
  }, [playerLeaderboard, searchQuery, selectedTeam, sortField, sortDirection]);

  // Sort teams
  const sortedTeams = [...teamLeaderboard].sort((a, b) => {
    let comparison = 0;

    switch (teamSortField) {
      case 'name':
        comparison = a.name.localeCompare(b.name);
        break;
      case 'average_points':
        comparison = a.average_points - b.average_points;
        break;
      case 'matches_played':
        comparison = a.matches_played - b.matches_played;
        break;
      case 'wins':
        comparison = a.wins - b.wins;
        break;
      case 'losses':
        comparison = a.losses - b.losses;
        break;
      case 'win_percentage':
        comparison = a.win_percentage - b.win_percentage;
        break;
      case 'total_points':
      default:
        comparison = a.total_points - b.total_points;
        break;
    }

    return teamSortDirection === 'asc' ? comparison : -comparison;
  });

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <CircularProgress />
      </Box>
    );
  }
  
  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">{error}</Typography>
      </Box>
    );
  }
  
  return (
    <Box sx={{ width: '100%' }}>
      <Paper sx={{ borderRadius: 2, overflow: 'hidden' }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs 
            value={tabValue} 
            onChange={handleTabChange} 
            aria-label="leaderboard tabs"
            variant="fullWidth"
          >
            <Tab icon={<PersonIcon />} label="Players" />
            <Tab icon={<GroupsIcon />} label="Teams" />
          </Tabs>
        </Box>
        
        {/* Player Leaderboard Tab */}
        <TabPanel value={tabValue} index={0}>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                placeholder="Search players..."
                size="small"
                value={searchQuery}
                onChange={handleSearchChange}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
              />
              
              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel id="team-filter-label">Filter by Team</InputLabel>
                <Select
                  labelId="team-filter-label"
                  value={selectedTeam}
                  label="Filter by Team"
                  onChange={handleTeamFilterChange}
                >
                  <MenuItem value="">All Teams</MenuItem>
                  {teams.map((team) => (
                    <MenuItem key={team.id} value={team.id}>{team.name}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>
            
            <Button
              variant="contained"
              color="primary"
              startIcon={<RefreshIcon />}
              onClick={handleRefreshLeaderboard}
              disabled={refreshing}
            >
              {refreshing ? 'Refreshing...' : 'Refresh Stats'}
            </Button>
          </Box>
          
          <TableContainer>
            <Table aria-label="player leaderboard table">
              <TableHead>
                <TableRow>
                  <TableCell 
                    onClick={() => handleSortChange('rank')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    Rank
                    {sortField === 'rank' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {sortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell 
                    onClick={() => handleSortChange('name')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    Player
                    {sortField === 'name' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {sortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell>Team</TableCell>
                  
                  <TableCell 
                    onClick={() => handleSortChange('points')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Points
                    {sortField === 'points' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {sortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell 
                    onClick={() => handleSortChange('handicap')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Handicap
                    {sortField === 'handicap' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {sortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell align="right">Matches</TableCell>
                  
                  <TableCell 
                    onClick={() => handleSortChange('win_percentage')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Win %
                    {sortField === 'win_percentage' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {sortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                </TableRow>
              </TableHead>
              
              <TableBody>
                {filteredPlayers.map((player) => (
                  <TableRow 
                    key={player.id}
                    onClick={() => navigateToPlayer(player.id)}
                    sx={{ 
                      cursor: 'pointer',
                      '&:hover': { backgroundColor: 'rgba(0,0,0,0.04)' } 
                    }}
                  >
                    <TableCell>
                      {player.rank <= 3 ? (
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <EmojiEventsIcon 
                            sx={{ 
                              color: player.rank === 1 ? 'gold' : player.rank === 2 ? 'silver' : '#cd7f32',
                              mr: 1 
                            }} 
                          />
                          {player.rank}
                        </Box>
                      ) : player.rank}
                    </TableCell>
                    
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Avatar sx={{ width: 32, height: 32, mr: 1 }}>
                          {player.name.charAt(0)}
                        </Avatar>
                        {player.name}
                      </Box>
                    </TableCell>
                    
                    <TableCell>
                      <Chip 
                        label={player.team_name} 
                        size="small" 
                        variant="outlined" 
                      />
                    </TableCell>
                    
                    <TableCell align="right">{player.total_points.toFixed(1)}</TableCell>
                    <TableCell align="right">{player.player_handicap.toFixed(1)}</TableCell>
                    <TableCell align="right">{player.matches_played}</TableCell>
                    <TableCell align="right">{player.win_percentage.toFixed(1)}%</TableCell>
                  </TableRow>
                ))}
                
                {filteredPlayers.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      No players found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
        
        {/* Team Leaderboard Tab */}
        <TabPanel value={tabValue} index={1}>
          <Box sx={{ mb: 2, display: 'flex', justifyContent: 'flex-end' }}>
            <Button
              variant="contained"
              color="primary"
              startIcon={<RefreshIcon />}
              onClick={handleRefreshLeaderboard}
              disabled={refreshing}
            >
              {refreshing ? 'Refreshing...' : 'Refresh Stats'}
            </Button>
          </Box>
          
          <TableContainer>
            <Table aria-label="team leaderboard table">
              <TableHead>
                <TableRow>
                  <TableCell>Rank</TableCell>
                  
                  <TableCell 
                    onClick={() => handleTeamSortChange('name')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                  >
                    Team
                    {teamSortField === 'name' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {teamSortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell 
                    onClick={() => handleTeamSortChange('total_points')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Total Points
                    {teamSortField === 'total_points' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {teamSortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell 
                    onClick={() => handleTeamSortChange('average_points')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Avg Points
                    {teamSortField === 'average_points' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {teamSortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell 
                    onClick={() => handleTeamSortChange('matches_played')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Matches
                    {teamSortField === 'matches_played' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {teamSortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell 
                    onClick={() => handleTeamSortChange('win_percentage')}
                    sx={{ cursor: 'pointer', fontWeight: 'bold' }}
                    align="right"
                  >
                    Win %
                    {teamSortField === 'win_percentage' && (
                      <Box component="span" sx={{ ml: 1 }}>
                        {teamSortDirection === 'asc' ? <ArrowUpwardIcon fontSize="small" /> : <ArrowDownwardIcon fontSize="small" />}
                      </Box>
                    )}
                  </TableCell>
                  
                  <TableCell align="right">Players</TableCell>
                </TableRow>
              </TableHead>
              
              <TableBody>
                {sortedTeams.map((team, idx) => (
                  <TableRow key={team.id}>
                    <TableCell>
                      {idx + 1}
                      {idx < 3 && (
                        <EmojiEventsIcon 
                          sx={{ 
                            ml: 1,
                            color: idx === 0 ? 'gold' : idx === 1 ? 'silver' : '#cd7f32',
                            verticalAlign: 'middle' 
                          }} 
                        />
                      )}
                    </TableCell>
                    
                    <TableCell>{team.name}</TableCell>
                    <TableCell align="right">{team.total_points.toFixed(1)}</TableCell>
                    <TableCell align="right">{team.average_points.toFixed(1)}</TableCell>
                    <TableCell align="right">{team.matches_played}</TableCell>
                    <TableCell align="right">{team.win_percentage.toFixed(1)}%</TableCell>
                    <TableCell align="right">{team.player_count}</TableCell>
                  </TableRow>
                ))}
                
                {sortedTeams.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} align="center">
                      No teams found
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default Leaderboard;
