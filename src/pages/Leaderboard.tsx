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
  IconButton,
  FormControl,
  Select,
  MenuItem,
  InputLabel,
  Divider
} from '@mui/material';
import {
  Search as SearchIcon,
  EmojiEvents as EmojiEventsIcon,
  Person as PersonIcon,
  ArrowUpward as ArrowUpwardIcon,
  ArrowDownward as ArrowDownwardIcon,
  Groups as GroupsIcon,
  Sort as SortIcon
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
  
  // New sorting view option state
  const [viewOption, setViewOption] = useState<'individual' | 'team' | 'teamRank'>('individual');
  const [teams, setTeams] = useState<any[]>([]);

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

        // Fetch all teams
        const { data: allTeams, error: teamsError } = await supabase
          .from('teams')
          .select('*');
          
        if (teamsError) throw teamsError;
        
        // Get all team_players to map players to teams
        const { data: teamPlayersData, error: teamPlayersError } = await supabase
          .from('team_players')
          .select('*');
          
        if (teamPlayersError) throw teamPlayersError;
        
        // Store teams for later use in filtering and sorting
        setTeams(allTeams || []);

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
          
          // Fetch player statistics from the player_statistics table
          const { data: playerStats, error: playerStatsError } = await supabase
            .from('player_statistics')
            .select('*')
            .order('rank', { ascending: true });
            
          if (playerStatsError) {
            console.error('Error fetching player statistics:', playerStatsError);
            throw playerStatsError;
          }
          
          if (playerStats && playerStats.length > 0) {
            // Get player details for the statistics
            const playerIds = playerStats.map(stat => stat.player_id);
            
            // Fetch player details
            const { data: playersData, error: playersError } = await supabase
              .from('players')
              .select('*')
              .in('id', playerIds);
              
            if (playersError) throw playersError;
            
            // Combine player details with statistics and add team information
            const playerStatsWithDetails = playerStats.map(stat => {
              const player = playersData?.find(p => p.id === stat.player_id);
              
              // Find team information for this player
              const teamPlayerEntry = teamPlayersData?.find(tp => tp.player_id === stat.player_id);
              const team = teamPlayerEntry ? allTeams?.find(t => t.id === teamPlayerEntry.team_id) : null;
              
              return {
                ...stat,
                player,
                team: team || null,
                teamRank: teamPlayerEntry?.rank || 0
              };
            });
            
            setPlayerStats(playerStatsWithDetails);
          } else {
            setPlayerStats([]);
          }

          // Fetch team standings from the team_standings table
          const { data: teamStandings, error: teamStandingsError } = await supabase
            .from('team_standings')
            .select('*')
            .eq('season_id', seasonData.id)
            .order('rank', { ascending: true });
            
          if (teamStandingsError) {
            console.error('Error fetching team standings:', teamStandingsError);
            throw teamStandingsError;
          }
          
          if (teamStandings && teamStandings.length > 0) {
            // Get team details for the standings
            const teamIds = teamStandings.map(standing => standing.team_id);
            
            // Get team details
            const { data: teamsData, error: teamsError } = await supabase
              .from('teams')
              .select('*')
              .in('id', teamIds);
              
            if (teamsError) throw teamsError;
            
            // Get team players for the team details view
            const { data: teamPlayersData, error: teamPlayersError } = await supabase
              .from('team_players')
              .select('*')
              .in('team_id', teamIds);
              
            if (teamPlayersError) throw teamPlayersError;
            
            // Get player details for the team players
            const playerIds = teamPlayersData?.map(tp => tp.player_id) || [];
            const { data: playersData, error: playersError } = await supabase
              .from('players')
              .select('*')
              .in('id', playerIds);
              
            if (playersError) throw playersError;
            
            // Combine the data
            const teamsWithStats = teamStandings.map(standing => {
              const team = teamsData?.find(t => t.id === standing.team_id) || {};
              const teamPlayers = teamPlayersData?.filter(tp => tp.team_id === standing.team_id) || [];
              const players = teamPlayers.map(tp => 
                playersData?.find(p => p.id === tp.player_id)
              ).filter(Boolean);
              
              return {
                ...team,
                ...standing,
                players: players,
                average_points: standing.matches_played > 0 
                  ? standing.total_points / standing.matches_played 
                  : 0
              };
            });
            
            setTeamStats(teamsWithStats);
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
      case 'team':
        return player.team?.name || '';
      case 'teamRank':
        return player.teamRank || 0;
      default:
        return 0;
    }
  };
  
  // Handler for view option changes
  const handleViewOptionChange = (event: React.ChangeEvent<{ value: unknown }>) => {
    const newViewOption = event.target.value as 'individual' | 'team' | 'teamRank';
    setViewOption(newViewOption);
    
    // Update sort config based on the view option
    if (newViewOption === 'team') {
      setSortConfig({
        key: 'team',
        direction: 'ascending'
      });
    } else if (newViewOption === 'teamRank') {
      setSortConfig({
        key: 'teamRank',
        direction: 'ascending'
      });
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
        
        // Secondary sort by points when primary sort is team or teamRank
        if (sortConfig.key === 'team' || sortConfig.key === 'teamRank') {
          return (b.total_points || 0) - (a.total_points || 0);
        }
        
        return 0;
      });
    }
    
    // Add dividers for team view or teamRank view if selected
    if (viewOption === 'team' && sortConfig.key === 'team') {
      // Group players by team and add dividers
      const result: any[] = [];
      let currentTeam = null;
      
      sortableItems.forEach(player => {
        if (player.team?.name !== currentTeam) {
          currentTeam = player.team?.name;
          if (currentTeam) {
            result.push({
              isDivider: true,
              team: player.team,
              label: player.team?.name || 'No Team'
            });
          }
        }
        result.push(player);
      });
      
      return result;
    } else if (viewOption === 'teamRank' && sortConfig.key === 'teamRank') {
      // Group players by team rank and add dividers
      const result: any[] = [];
      let currentRank = null;
      
      sortableItems.forEach(player => {
        if (player.teamRank !== currentRank) {
          currentRank = player.teamRank;
          result.push({
            isDivider: true,
            rank: currentRank,
            label: `Team Rank ${currentRank || 'Unknown'}`
          });
        }
        result.push(player);
      });
      
      return result;
    }
    
    return sortableItems;
  }, [playerStats, sortConfig, searchQuery, viewOption]);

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
              <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 2, mb: 2 }}>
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
                
                {tabValue === 0 && (
                  <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 200 } }}>
                    <InputLabel id="view-option-label">View By</InputLabel>
                    <Select
                      labelId="view-option-label"
                      value={viewOption}
                      label="View By"
                      onChange={handleViewOptionChange as any}
                      startAdornment={
                        <InputAdornment position="start">
                          {viewOption === 'individual' ? <PersonIcon /> : 
                           viewOption === 'team' ? <GroupsIcon /> : <SortIcon />}
                        </InputAdornment>
                      }
                    >
                      <MenuItem value="individual">Individual</MenuItem>
                      <MenuItem value="team">By Team</MenuItem>
                      <MenuItem value="teamRank">By Team Rank</MenuItem>
                    </Select>
                  </FormControl>
                )}
              </Box>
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
                      {sortedPlayerStats.map((item, index) => {
                        // Handle divider rows for team or rank grouping
                        if (item.isDivider) {
                          return (
                            <TableRow 
                              key={`divider-${index}`}
                              sx={{ 
                                backgroundColor: theme => theme.palette.action.hover,
                                '& td': { fontWeight: 'bold' }
                              }}
                            >
                              <TableCell colSpan={6} sx={{ py: 1 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                  {viewOption === 'team' && (
                                    <>
                                      <EmojiEventsIcon sx={{ mr: 1 }} color="primary" />
                                      <Typography variant="subtitle1">
                                        {item.label}
                                      </Typography>
                                    </>
                                  )}
                                  {viewOption === 'teamRank' && (
                                    <>
                                      <SortIcon sx={{ mr: 1 }} color="primary" />
                                      <Typography variant="subtitle1">
                                        {item.label}
                                      </Typography>
                                    </>
                                  )}
                                </Box>
                              </TableCell>
                            </TableRow>
                          );
                        }
                        
                        // Regular player rows
                        const player = item;
                        const actualIndex = sortedPlayerStats.filter(p => !p.isDivider).indexOf(player);
                        
                        return (
                          <TableRow 
                            key={player.id || `player-${index}`}
                            hover
                            onClick={() => {
                              console.log('Navigating to player:', { player_id: player.player_id });
                              navigate(`/players/${player.player_id}`);
                            }}
                            sx={{ cursor: 'pointer' }}
                          >
                            <TableCell key={`rank-${player.id || index}`}>
                              {actualIndex < 3 ? (
                                <Avatar sx={{ 
                                  bgcolor: actualIndex === 0 ? 'gold' : actualIndex === 1 ? 'silver' : '#cd7f32',
                                  width: 30,
                                  height: 30
                                }}>
                                  {actualIndex + 1}
                                </Avatar>
                              ) : (
                                actualIndex + 1
                              )}
                            </TableCell>
                            <TableCell key={`name-${player.id || index}`}>
                              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                <Avatar sx={{ mr: 1, width: 30, height: 30 }}>
                                  <PersonIcon />
                                </Avatar>
                                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                                  <Box sx={{ display: 'flex', alignItems: 'center' }}>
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
                                  {viewOption === 'individual' && player.team && (
                                    <Typography variant="caption" color="text.secondary">
                                      Team: {player.team.name} (Rank: {player.teamRank})
                                    </Typography>
                                  )}
                                </Box>
                              </Box>
                            </TableCell>
                            <TableCell key={`points-${player.id || index}`} align="right">{player.total_points || 0}</TableCell>
                            <TableCell key={`matches-${player.id || index}`} align="right">{player.matches_played || 0}</TableCell>
                            <TableCell key={`gross-${player.id || index}`} align="right">{player.average_gross_score?.toFixed(1) || 'N/A'}</TableCell>
                            <TableCell key={`net-${player.id || index}`} align="right">{player.average_net_score?.toFixed(1) || 'N/A'}</TableCell>
                          </TableRow>
                        );
                      })}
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
