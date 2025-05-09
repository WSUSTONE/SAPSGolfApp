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
  const [currentSeason, setCurrentSeason] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState('');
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
      try {
        // Get current active season
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('*')
          .eq('is_active', true)
          .single();
        
        if (seasonsError && seasonsError.code !== 'PGRST116') throw seasonsError;
        
        const seasonData = seasonsData || {
          id: 'default',
          name: 'Current Season',
          is_active: true
        };
        
        setCurrentSeason(seasonData);

        if (seasonData) {
          // Fetch matches for the current season
          const { data: matchesData, error: matchesError } = await supabase
            .from('matches')
            .select('id, season_id, date, status')
            .eq('season_id', seasonData.id)
            .eq('status', 'completed');
            
          if (matchesError) throw matchesError;
          
          // Fetch all match results for these matches
          // Define the MatchResult interface to match our database schema
          interface MatchResult {
            id?: string;
            match_id: string;
            player_id: string;
            gross_score: number;
            net_score: number;
            points: number;
            created_at?: string;
            updated_at?: string;
          }
          
          let matchResults: MatchResult[] = [];
          if (matchesData && matchesData.length > 0) {
            const matchIds = matchesData.map(match => match.id);
            
            // Fetch from player_matches table
            const { data: playerMatchesData, error: playerMatchesError } = await supabase
              .from('player_matches')
              .select('*')
              .in('match_id', matchIds);
              
            if (playerMatchesError) {
              console.error('Error fetching player_matches:', playerMatchesError);
            } else {
              matchResults = playerMatchesData || [];
            }
          }
          
          // Get all players who have match results
          const playerIds = [...new Set(matchResults.map(result => result.player_id))];
          
          // Fetch player details
          const { data: playersData, error: playersError } = await supabase
            .from('players')
            .select('*');
            
          if (playersError) throw playersError;
          
          // Calculate statistics for each player
          const playerStats = playerIds.map(playerId => {
            const playerResults = matchResults.filter(result => result.player_id === playerId);
            const player = playersData?.find(p => p.id === playerId);
            
            // Calculate averages and totals
            const totalMatches = playerResults.length;
            const totalGrossScore = playerResults.reduce((sum, result) => sum + result.gross_score, 0);
            const totalNetScore = playerResults.reduce((sum, result) => sum + result.net_score, 0);
            const totalPoints = playerResults.reduce((sum, result) => sum + result.points, 0);
            
            const averageGrossScore = totalMatches > 0 ? totalGrossScore / totalMatches : 0;
            const averageNetScore = totalMatches > 0 ? totalNetScore / totalMatches : 0;
            const averagePoints = totalMatches > 0 ? totalPoints / totalMatches : 0;
            
            return {
              player_id: playerId,
              player,
              matches_played: totalMatches,
              total_points: totalPoints,
              average_points: averagePoints,
              average_gross_score: averageGrossScore,
              average_net_score: averageNetScore,
              season_id: seasonData.id
            };
          });
          
          setPlayerStats(playerStats || []);

          // Fetch team stats for the current season
          const { data: teamsData, error: teamsError } = await supabase
            .from('teams')
            .select('*')
            .eq('season_id', seasonData.id);

          if (teamsError) throw teamsError;
          
          // Fetch team players separately
          if (teamsData && teamsData.length > 0) {
            const teamIds = teamsData.map(team => team.id);
            
            // Get team players
            const { data: teamPlayersData, error: teamPlayersError } = await supabase
              .from('team_players')
              .select('*')
              .in('team_id', teamIds);
              
            if (teamPlayersError) throw teamPlayersError;
            
            // Get player IDs
            const playerIds = teamPlayersData?.map(tp => tp.player_id) || [];
            
            // Fetch player details
            const { data: playersData, error: playersError } = await supabase
              .from('players')
              .select('*')
              .in('id', playerIds);
              
            if (playersError) throw playersError;
            
            // Fetch matches for these teams
            const { data: matchesData, error: matchesError } = await supabase
              .from('matches')
              .select('id, home_team_id, away_team_id, date, status')
              .eq('season_id', seasonData.id)
              .eq('status', 'completed')
              .or(`home_team_id.in.(${teamIds.join(',')}),away_team_id.in.(${teamIds.join(',')})`);
              
            if (matchesError) throw matchesError;
            
            // Fetch match results for these matches
          let matchResults: MatchResult[] = [];
          if (matchesData && matchesData.length > 0) {
            const matchIds = matchesData.map(match => match.id);
            
            // Fetch from player_matches table
            const { data: playerMatchesData, error: playerMatchesError } = await supabase
              .from('player_matches')
              .select('*')
              .in('match_id', matchIds);
              
            if (playerMatchesError) {
              console.error('Error fetching player_matches:', playerMatchesError);
            } else {
              matchResults = playerMatchesData || [];
            }
          }
            
            // Combine the data
            const teamsWithPlayers = teamsData.map(team => {
              const teamPlayers = teamPlayersData?.filter(tp => tp.team_id === team.id) || [];
              const players = teamPlayers.map(tp => {
                return playersData?.find(p => p.id === tp.player_id);
              }).filter(Boolean);
              
              // Calculate team statistics from match results
              const teamMatches = matchesData?.filter(match => 
                match.home_team_id === team.id || match.away_team_id === team.id
              ) || [];
              
              const teamMatchIds = teamMatches.map(match => match.id);
              const teamPlayerIds = teamPlayers.map(tp => tp.player_id);
              
              // Get match results for this team's players
              const teamResults = matchResults.filter(result => 
                teamMatchIds.includes(result.match_id) && teamPlayerIds.includes(result.player_id)
              );
              
              // Calculate team totals
              const totalPoints = teamResults.reduce((sum, result) => sum + result.points, 0);
              const totalMatches = teamMatches.length;
              
              return {
                ...team,
                players: players,
                total_points: totalPoints,
                matches_played: totalMatches,
                average_points: totalMatches > 0 ? totalPoints / totalMatches : 0
              };
            });
            
            setTeamStats(teamsWithPlayers);
          } else {
            setTeamStats([]);
          }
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
        item.player?.name?.toLowerCase().includes(searchQuery.toLowerCase())
      );
    } else {
      return data.filter(item => 
        item.name.toLowerCase().includes(searchQuery.toLowerCase())
      );
    }
  };

  const getSortValue = (player: any, key: string) => {
    switch (key) {
      case 'name':
        return player.player?.name || '';
      case 'totalPoints':
        return player.total_points || 0;
      case 'matchesPlayed':
        return player.matches_played || 0;
      case 'avgGross':
        return player.average_gross_score || 0;
      case 'avgNet':
        return player.average_net_score || 0;
      default:
        return 0;
    }
  };

  const sortedPlayerStats = React.useMemo(() => {
    let sortableItems = [...filterData(playerStats, 'player')];
    if (sortConfig.key) {
      sortableItems.sort((a, b) => {
        const aValue = getSortValue(a, sortConfig.key);
        const bValue = getSortValue(b, sortConfig.key);
        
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
                      <TableRow key="player-header-row">
                        <TableCell key="rank-header">Rank</TableCell>
                        <TableCell 
                          key="player-header"
                          onClick={() => requestSort('name')}
                          sx={{ cursor: 'pointer' }}
                        >
                          Player <SortIndicator column="name" />
                        </TableCell>
                        <TableCell 
                          key="points-header"
                          onClick={() => requestSort('totalPoints')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Points <SortIndicator column="totalPoints" />
                        </TableCell>
                        <TableCell 
                          key="matches-header"
                          onClick={() => requestSort('matchesPlayed')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Matches <SortIndicator column="matchesPlayed" />
                        </TableCell>
                        <TableCell 
                          key="avg-gross-header"
                          onClick={() => requestSort('avgGross')}
                          sx={{ cursor: 'pointer' }}
                          align="right"
                        >
                          Avg Gross <SortIndicator column="avgGross" />
                        </TableCell>
                        <TableCell 
                          key="avg-net-header"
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
                          key={player.id || `player-${index}`}
                          hover
                          onClick={() => navigate(`/players/${player.player_id}`)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell key={`rank-${player.id || index}`}>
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
                          <TableCell key={`name-${player.id || index}`}>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              <Avatar sx={{ mr: 1, width: 30, height: 30 }}>
                                <PersonIcon />
                              </Avatar>
                              {player.player?.name || `Player ${player.player_id?.substring(0, 8)}`}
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
                          <TableCell key={`points-${player.id || index}`} align="right">{player.total_points || 0}</TableCell>
                          <TableCell key={`matches-${player.id || index}`} align="right">{player.matches_played || 0}</TableCell>
                          <TableCell key={`gross-${player.id || index}`} align="right">{player.average_gross_score?.toFixed(1) || 'N/A'}</TableCell>
                          <TableCell key={`net-${player.id || index}`} align="right">{player.average_net_score?.toFixed(1) || 'N/A'}</TableCell>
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
                      <TableRow key="team-header-row">
                        <TableCell key="team-rank-header">Rank</TableCell>
                        <TableCell key="team-name-header">Team</TableCell>
                        <TableCell key="team-points-header" align="right">Points</TableCell>
                        <TableCell key="team-rank-value-header" align="right">Team Rank</TableCell>
                        <TableCell key="team-players-header" align="right">Players</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {sortedTeamStats.map((team, index) => (
                        <TableRow 
                          key={team.id || `team-${index}`}
                          hover
                          onClick={() => navigate(`/teams/${team.id}`)}
                          sx={{ cursor: 'pointer' }}
                        >
                          <TableCell key={`team-rank-${team.id || index}`}>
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
                          <TableCell key={`team-name-${team.id || index}`}>
                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                              <Avatar sx={{ mr: 1 }}>
                                <EmojiEventsIcon />
                              </Avatar>
                              {team.name}
                              {team.players && team.players.some((player: any) => player?.id === user?.id) && (
                                <Chip 
                                  label="Your Team" 
                                  color="primary" 
                                  size="small" 
                                  sx={{ ml: 1 }} 
                                />
                              )}
                            </Box>
                          </TableCell>
                          <TableCell key={`team-points-${team.id || index}`} align="right">{team.total_points || 0}</TableCell>
                          <TableCell key={`team-rank-value-${team.id || index}`} align="right">{team.rank}</TableCell>
                          <TableCell key={`team-players-${team.id || index}`} align="right">{team.players?.length || 0}</TableCell>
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
        <Box textAlign="center" p={3}>
          <Typography variant="body1">
            No active season found
          </Typography>
        </Box>
      )}
    </Box>
  );
};

export default Leaderboard;
