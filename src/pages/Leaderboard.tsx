import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Avatar,
  Chip,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton
} from '@mui/material';
import {
  Search as SearchIcon,
  EmojiEvents as EmojiEventsIcon,
  Person as PersonIcon,
  ArrowUpward as ArrowUpwardIcon,
  ArrowDownward as ArrowDownwardIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';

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
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

const Leaderboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [playerStats, setPlayerStats] = useState<any[]>([]);
  const [teamStats, setTeamStats] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentSeason, setCurrentSeason] = useState<any>(null);
  const [sortConfig, setSortConfig] = useState<{
    key: string;
    direction: 'ascending' | 'descending';
  }>({
    key: 'totalPoints',
    direction: 'descending'
  });

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const requestSort = (key: string) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  useEffect(() => {
    const fetchLeaderboardData = async () => {
      setLoading(true);
      try {
        // Fetch current active season
        const { data: seasonData, error: seasonError } = await supabase
          .from('seasons')
          .select('*')
          .eq('is_active', true)
          .single();

        if (seasonError && seasonError.code !== 'PGRST116') throw seasonError;
        setCurrentSeason(seasonData);

        if (seasonData) {
          // Fetch player stats for the current season
          const { data: playerStatsData, error: playerStatsError } = await supabase
            .from('player_stats')
            .select(`
              *,
              players(*)
            `)
            .eq('season_id', seasonData.id);

          if (playerStatsError) throw playerStatsError;
          setPlayerStats(playerStatsData || []);

          // Fetch team stats for the current season
          const { data: teamsData, error: teamsError } = await supabase
            .from('teams')
            .select(`
              *,
              team_members(*, players(*))
            `)
            .eq('season_id', seasonData.id);

          if (teamsError) throw teamsError;
          setTeamStats(teamsData || []);
        }
      } catch (error) {
        console.error('Error fetching leaderboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchLeaderboardData();
  }, []);

  const filterData = (data: any[], type: 'player' | 'team') => {
    if (!searchQuery) return data;
    
    if (type === 'player') {
      return data.filter(item => 
        item.players.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    } else {
      return data.filter(item => 
        item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.team_members.some((member: any) => 
          member.players?.name.toLowerCase().includes(searchQuery.toLowerCase())
        )
      );
    }
  };

  const sortedPlayerStats = React.useMemo(() => {
    let sortableItems = [...filterData(playerStats, 'player')];
    if (sortConfig.key) {
      sortableItems.sort((a, b) => {
        let aValue, bValue;
        
        switch (sortConfig.key) {
          case 'name':
            aValue = a.players.name;
            bValue = b.players.name;
            break;
          case 'totalPoints':
            aValue = a.total_points || 0;
            bValue = b.total_points || 0;
            break;
          case 'matchesPlayed':
            aValue = a.matches_played || 0;
            bValue = b.matches_played || 0;
            break;
          case 'avgGross':
            aValue = a.average_gross_score || 0;
            bValue = b.average_gross_score || 0;
            break;
          case 'avgNet':
            aValue = a.average_net_score || 0;
            bValue = b.average_net_score || 0;
            break;
          default:
            aValue = a[sortConfig.key];
            bValue = b[sortConfig.key];
        }
        
        if (aValue < bValue) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aValue > bValue) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableItems;
  }, [playerStats, sortConfig, searchQuery]);

  const sortedTeamStats = React.useMemo(() => {
    let sortableItems = [...filterData(teamStats, 'team')];
    sortableItems.sort((a, b) => {
      const aPoints = a.total_points || 0;
      const bPoints = b.total_points || 0;
      return bPoints - aPoints; // Always sort teams by points descending
    });
    return sortableItems;
  }, [teamStats, searchQuery]);

  const SortIndicator = ({ column }: { column: string }) => {
    if (sortConfig.key !== column) return null;
    
    return sortConfig.direction === 'ascending' ? (
      <ArrowUpwardIcon fontSize="small" />
    ) : (
      <ArrowDownwardIcon fontSize="small" />
    );
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Leaderboard
      </Typography>
      
      {currentSeason ? (
        <>
          <Typography variant="subtitle1" color="text.secondary" gutterBottom>
            Season: {currentSeason.name}
          </Typography>
          
          <Paper elevation={2}>
            <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
              <Tabs value={tabValue} onChange={handleTabChange} aria-label="leaderboard tabs">
                <Tab label="Individual" id="leaderboard-tab-0" aria-controls="leaderboard-tabpanel-0" />
                <Tab label="Teams" id="leaderboard-tab-1" aria-controls="leaderboard-tabpanel-1" />
              </Tabs>
            </Box>

            <Box sx={{ p: 2 }}>
              <TextField
                fullWidth
                variant="outlined"
                placeholder={tabValue === 0 ? "Search players..." : "Search teams..."}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
                size="small"
              />
            </Box>

            <TabPanel value={tabValue} index={0}>
              {sortedPlayerStats.length > 0 ? (
                <TableContainer>
                  <Table aria-label="player leaderboard table">
                    <TableHead>
                      <TableRow>
                        <TableCell>Rank</TableCell>
                        <TableCell 
                          onClick={() => requestSort('name')}
                          sx={{ cursor: 'pointer' }}
                        >
                          Player <SortIndicator column="name" />
                        </TableCell>
                        <TableCell 
                          onClick={() => requestSort('totalPoints')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Points <SortIndicator column="totalPoints" />
                        </TableCell>
                        <TableCell 
                          onClick={() => requestSort('matchesPlayed')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Matches <SortIndicator column="matchesPlayed" />
                        </TableCell>
                        <TableCell 
                          onClick={() => requestSort('avgGross')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Avg Gross <SortIndicator column="avgGross" />
                        </TableCell>
                        <TableCell 
                          onClick={() => requestSort('avgNet')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Avg Net <SortIndicator column="avgNet" />
                        </TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedPlayerStats.map((player, index) => (
                        <TableRow 
                          key={player.id}
                          hover
                          onClick={() => navigate(`/players/${player.player_id}`)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell>
                            {index < 3 ? (
                              <Avatar sx={{ 
                                bgcolor: index === 0 ? 'gold' : index === 1 ? 'silver' : '#cd7f32',
                                width: 30,
                                height: 30
                              }}>
                                {index + 1}
                              </Avatar>
                            ) : (
                              index + 1
                            )}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              <Avatar sx={{ mr: 1, width: 30, height: 30 }}>
                                <PersonIcon />
                              </Avatar>
                              {player.players.name}
                              {player.player_id === user?.id && (
                                <Chip 
                                  label="You" 
                                  color="primary" 
                                  size="small" 
                                  sx={{ ml: 1 }} 
                                />
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">{player.total_points || 0}</TableCell>
                          <TableCell align="right">{player.matches_played || 0}</TableCell>
                          <TableCell align="right">{player.average_gross_score?.toFixed(1) || 'N/A'}</TableCell>
                          <TableCell align="right">{player.average_net_score?.toFixed(1) || 'N/A'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Box textAlign="center" p={3}>
                  <Typography variant="body1">
                    No player statistics available
                  </Typography>
                </Box>
              )}
            </TabPanel>

            <TabPanel value={tabValue} index={1}>
              {sortedTeamStats.length > 0 ? (
                <TableContainer>
                  <Table aria-label="team leaderboard table">
                    <TableHead>
                      <TableRow>
                        <TableCell>Rank</TableCell>
                        <TableCell>Team</TableCell>
                        <TableCell align="right">Points</TableCell>
                        <TableCell align="right">Team Rank</TableCell>
                        <TableCell align="right">Players</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedTeamStats.map((team, index) => (
                        <TableRow 
                          key={team.id}
                          hover
                          onClick={() => navigate(`/teams/${team.id}`)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell>
                            {index < 3 ? (
                              <Avatar sx={{ 
                                bgcolor: index === 0 ? 'gold' : index === 1 ? 'silver' : '#cd7f32',
                                width: 30,
                                height: 30
                              }}>
                                {index + 1}
                              </Avatar>
                            ) : (
                              index + 1
                            )}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              <Avatar sx={{ mr: 1 }}>
                                <EmojiEventsIcon />
                              </Avatar>
                              {team.name}
                              {team.team_members.some((member: any) => member.player_id === user?.id) && (
                                <Chip 
                                  label="Your Team" 
                                  color="primary" 
                                  size="small" 
                                  sx={{ ml: 1 }} 
                                />
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">{team.total_points || 0}</TableCell>
                          <TableCell align="right">{team.rank}</TableCell>
                          <TableCell align="right">{team.team_members.length}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ) : (
                <Box textAlign="center" p={3}>
                  <Typography variant="body1">
                    No team statistics available
                  </Typography>
                </Box>
              )}
            </TabPanel>
          </Paper>
        </>
      ) : (
        <Paper elevation={2} sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>
            No Active Season
          </Typography>
          <Typography variant="body1" paragraph>
            There is currently no active season. Leaderboards are available during active seasons.
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Please contact an administrator for more information.
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default Leaderboard;
