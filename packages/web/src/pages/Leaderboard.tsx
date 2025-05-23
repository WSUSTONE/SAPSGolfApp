import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Paper,
  Tabs,
  Tab,
  Button,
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
import { supabase, query } from '../utils/enhancedSupabaseClient';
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
  const [allSeasons, setAllSeasons] = useState<any[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string | null>(null);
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
  const [isAdmin, setIsAdmin] = useState(false);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSeasonChange = (event: React.ChangeEvent<{ value: unknown }>) => {
    const seasonId = event.target.value as string;
    setSelectedSeasonId(seasonId);
    const selected = allSeasons.find(season => season.id === seasonId);
    if (selected) {
      setCurrentSeason(selected);
    }
  };

  const requestSort = (key: string) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  // Fetch all available seasons
  const fetchAllSeasons = async () => {
    try {
      setLoading(true);
      const { data: seasons, error } = await supabase
        .from('seasons')
        .select('*')
        .order('created_at', { ascending: false });
        
      if (error) throw error;
      
      const seasonsArray = seasons || [];
      setAllSeasons(seasonsArray);
      
      // Set selected season to active one or the first in the list
      const activeSeason = seasonsArray.find(season => season.is_active);
      if (activeSeason) {
        setSelectedSeasonId(activeSeason.id);
      } else if (seasonsArray.length > 0) {
        setSelectedSeasonId(seasonsArray[0].id);
      } else {
        // No seasons available
        setSelectedSeasonId(null);
        setCurrentSeason(null);
        setLoading(false); // Ensure loading is set to false when no seasons
      }
    } catch (error) {
      console.error('Error fetching seasons:', error);
      setLoading(false); // Ensure loading is set to false on error
    }
  };

  // Fetch all seasons when component mounts
  // Check if user is an admin
  useEffect(() => {
    const checkIfAdmin = async () => {
      // Just assume not admin for now to bypass the 406 error
      // If this is needed in the future, we'll need a different approach
      setIsAdmin(false);

      // Don't try to query the admins table at all
      /*
      if (user) {
        try {
          // Check if the player is in the admins table - direct query to avoid enhanced client issues
          const { data, error } = await supabase.rpc('is_user_admin', {
            user_id: user.id
          });
          
          // User is admin if true was returned
          setIsAdmin(!!data);
        } catch (error) {
          console.log('Could not determine admin status, assuming not admin');
          setIsAdmin(false);
        }
      }
      */
    };
    
    checkIfAdmin();
  }, [user]);

  useEffect(() => {
    fetchAllSeasons();
  }, []);

  // Fetch leaderboard data when selected season changes
  useEffect(() => {
    if (selectedSeasonId) {
      fetchLeaderboardData();
    }
  }, [selectedSeasonId]);

  const fetchLeaderboardData = async () => {
    if (!selectedSeasonId) {
      // If no season is selected, make sure loading is set to false
      setLoading(false);
      return;
    }
    
    try {
      setLoading(true);
      
      // Get season details
      const { data: seasonData, error: seasonError } = await supabase
        .from('seasons')
        .select('*')
        .eq('id', selectedSeasonId)
        .single();
      
      if (seasonError) throw seasonError;
      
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
          
          // First, get all matches for the current season
          const { data: seasonMatches, error: seasonMatchesError } = await supabase
            .from('matches')
            .select('id')
            .eq('season_id', seasonData.id);
          
          if (seasonMatchesError) {
            console.error('Error fetching season matches:', seasonMatchesError);
            throw seasonMatchesError;
          }
          
          // Get players who participated in these matches
          let seasonPlayerIds: string[] = [];
          
          if (seasonMatches && seasonMatches.length > 0) {
            const matchIds = seasonMatches.map(match => match.id);
            
            const { data: matchPlayers, error: matchPlayersError } = await supabase
              .from('player_matches')
              .select('player_id')
              .in('match_id', matchIds);
            
            if (matchPlayersError) {
              console.error('Error fetching match players:', matchPlayersError);
              throw matchPlayersError;
            }
            
            // Extract unique player IDs
            seasonPlayerIds = matchPlayers ? [...new Set(matchPlayers.map(p => p.player_id))] : [];
          }
          
          // Check which statistics table exists first to avoid 406 errors
          let useBaseTable = false;
          let playerStats: any[] = [];
          
          try {
            // Use the enhanced query object to prevent 406 errors
            const { count, error } = await query
              .from('player_statistics_base')
              .select('*', { count: 'exact', head: true });
              
            // If no error, table exists
            if (!error) {
              useBaseTable = true;
              // Also use the enhanced query object for this query
              const { data, error: statsError } = await query
                .from('player_statistics_base')
                .select('*')
                .order('rank', { ascending: true });
                
              if (statsError) {
                console.error('Error fetching from player_statistics_base:', statsError);
                throw statsError;
              }
              playerStats = data || [];
            }
          } catch (err) {
            console.log('player_statistics_base table not found, using player_statistics');
            useBaseTable = false;
          }
          
          // If base table doesn't exist or returned an error, use player_statistics
          if (!useBaseTable) {
            try {
              const { data, error: statsError } = await supabase
                .from('player_statistics')
                .select('*')
                .order('rank', { ascending: true });
                
              if (statsError) {
                console.error('Error fetching player statistics:', statsError);
                throw statsError;
              }
              playerStats = data || [];
            } catch (err) {
              console.error('Error fetching from both statistics tables:', err);
              throw err;
            }
          }
          
          // Add debugging to see what data we have
          console.log('All player stats:', playerStats?.length || 0, 'records');
          console.log('Season player IDs:', seasonPlayerIds?.length || 0, 'players');
          
          // If we have no player stats but have match data, let's generate statistics directly
          if (playerStats.length === 0 && seasonPlayerIds.length > 0 && matchResults.length > 0) {
            console.log('No player statistics found but match data exists. Generating statistics from match data...');
            
            // Create a map to aggregate stats by player
            const playerStatsMap = new Map();
            
            // Process all match results
            matchResults.forEach(result => {
              const playerId = result.player_id;
              
              // Initialize player stats if not already done
              if (!playerStatsMap.has(playerId)) {
                playerStatsMap.set(playerId, {
                  player_id: playerId,
                  total_points: 0,
                  matches_played: 0,
                  average_points: 0,
                  average_gross_score: 0,
                  average_net_score: 0,
                  gross_scores: [],
                  net_scores: []
                });
              }
              
              // Update player stats
              const stats = playerStatsMap.get(playerId);
              stats.total_points += (result.points || 0);
              stats.matches_played += 1;
              if (result.gross_score) stats.gross_scores.push(result.gross_score);
              if (result.net_score) stats.net_scores.push(result.net_score);
            });
            
            // Calculate averages and create final stats array
            playerStats = Array.from(playerStatsMap.values()).map(stats => {
              // Calculate averages
              const avgGross = stats.gross_scores.length > 0 
                ? stats.gross_scores.reduce((a, b) => a + b, 0) / stats.gross_scores.length 
                : 0;
              const avgNet = stats.net_scores.length > 0 
                ? stats.net_scores.reduce((a, b) => a + b, 0) / stats.net_scores.length 
                : 0;
              
              return {
                player_id: stats.player_id,
                total_points: stats.total_points,
                matches_played: stats.matches_played,
                average_points: stats.matches_played > 0 ? stats.total_points / stats.matches_played : 0,
                average_gross_score: avgGross,
                average_net_score: avgNet,
                rank: 0 // Will calculate ranks after sorting
              };
            });
            
            // Sort by total points and assign ranks
            playerStats.sort((a, b) => b.total_points - a.total_points);
            playerStats.forEach((player, index) => {
              player.rank = index + 1;
            });
            
            console.log(`Generated statistics for ${playerStats.length} players from match data`);
          }
          
          // Filter player stats, but be more lenient for debugging
          let filteredPlayerStats = playerStats || [];
          
          // Only filter by season if we actually have match data
          if (seasonPlayerIds.length > 0 && filteredPlayerStats.length > 0) {
            console.log('Filtering players by season participants');
            // Show the filtering in progress
            const beforeCount = filteredPlayerStats.length;
            filteredPlayerStats = filteredPlayerStats.filter(stat => 
              seasonPlayerIds.includes(stat.player_id)
            );
            console.log(`Filtered from ${beforeCount} to ${filteredPlayerStats.length} players`);
          } else {
            console.log('No season player IDs found or no player stats, showing all player stats');
          }
          
          // If filtering removed all players, revert to showing all for now
          if (filteredPlayerStats.length === 0 && playerStats.length > 0) {
            console.log('WARNING: Filtering removed all players. Showing all players instead.');
            filteredPlayerStats = playerStats;
          }
          
          if (filteredPlayerStats.length > 0) {
            // Get player details for the statistics
            const playerIds = filteredPlayerStats.map(stat => stat.player_id);
            
            // Fetch player details
            const { data: playersData, error: playersError } = await supabase
              .from('players')
              .select('*')
              .in('id', playerIds);
              
            if (playersError) throw playersError;
            
            // Combine player details with statistics and add team information
            const playerStatsWithDetails = filteredPlayerStats.map(stat => {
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
            
            // Re-rank players after filtering
            // This ensures ranks are sequential and reflect the current season standings
            const rankedStats = playerStatsWithDetails
              .sort((a, b) => (b.total_points || 0) - (a.total_points || 0))
              .map((stat, index) => ({
                ...stat,
                rank: index + 1  // Update rank based on the sorted order
              }));
              
            setPlayerStats(rankedStats);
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
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h4" gutterBottom>
          Leaderboard
        </Typography>
        
        <FormControl sx={{ minWidth: 200 }}>
          <InputLabel id="season-select-label">Season</InputLabel>
          <Select
            labelId="season-select-label"
            id="season-select"
            value={selectedSeasonId || ''}
            label="Season"
            onChange={handleSeasonChange as any}
            size="small"
          >
            {allSeasons.map(season => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active && '(Active)'}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Box>
      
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
          <Typography variant="body1" gutterBottom>
            {allSeasons.length > 0 ? 'No active season found' : 'No seasons available'}
          </Typography>
          {allSeasons.length === 0 && isAdmin && (
            <Button 
              variant="contained" 
              color="primary" 
              onClick={() => navigate('/admin')}
              sx={{ mt: 2 }}
            >
              Create a Season
            </Button>
          )}
        </Box>
      )}
    </Box>
  );
};

export default Leaderboard;
