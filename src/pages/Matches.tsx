import React, { useState, useEffect } from 'react';
import {
  Typography,
  Box,
  Tabs,
  Tab,
  Paper,
  List,
  ListItem,
  ListItemText,
  Divider,
  Chip,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterList as FilterListIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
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
      id={`matches-tabpanel-${index}`}
      aria-labelledby={`matches-tab-${index}`}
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

const Matches = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tabValue, setTabValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [upcomingMatches, setUpcomingMatches] = useState<any[]>([]);
  const [completedMatches, setCompletedMatches] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [playerData, setPlayerData] = useState<any>(null);
  const [playerTeam, setPlayerTeam] = useState<any>(null);

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  useEffect(() => {
    const fetchMatches = async () => {
      setLoading(true);
      try {
        if (user) {
          // Fetch player data first
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email)
            .single();

          if (playerError) throw playerError;
          setPlayerData(playerData);

          if (playerData) {
            // First, get the player's team
            const { data: teamPlayerData, error: teamPlayerError } = await supabase
              .from('team_players')
              .select('team_id')
              .eq('player_id', playerData.id)
              .single();

            if (teamPlayerError && teamPlayerError.code !== 'PGRST116') {
              console.error('Error fetching player team:', teamPlayerError);
            } else if (teamPlayerData) {
              console.log('Found player team:', teamPlayerData);
              
              // Fetch team details for the player including team_players
              const { data: teamData, error: teamError } = await supabase
                .from('teams')
                .select(`
                  *,
                  team_players (*, player:player_id(*))
                `)
                .eq('id', teamPlayerData.team_id)
                .single();
              
              if (teamError) {
                console.error('Error fetching team details:', teamError);
              } else if (teamData) {
                console.log('Team details:', teamData);
                setPlayerTeam(teamData);
                
                // Fetch upcoming matches using the team ID with team names
                // Instead of filtering by date, filter by status to get all non-completed matches
                const { data: upcomingData, error: upcomingError } = await supabase
                  .from('matches')
                  .select(`
                    *,
                    home_team:home_team_id(id, name),
                    away_team:away_team_id(id, name)
                  `)
                  .or(`home_team_id.eq.${teamData.id},away_team_id.eq.${teamData.id}`)
                  .neq('status', 'completed') // Show all matches that aren't completed
                  .order('date', { ascending: true }); // Still order by date

                if (upcomingError) {
                  console.error('Error fetching upcoming matches:', upcomingError);
                  throw upcomingError;
                }
                
                // If we have upcoming matches, fetch opponent information
                if (upcomingData && upcomingData.length > 0) {
                  // Get the player's rank from the team data
                  const playerTeamMember = teamData.team_players.find((tp: any) => tp.player_id === playerData.id);
                  const playerRank = playerTeamMember?.rank;
                  
                  if (playerRank) {
                    // For each match, find the opponent with the same rank
                    const matchesWithOpponents = await Promise.all(upcomingData.map(async (match) => {
                      const isHomeTeam = match.home_team_id === teamData.id;
                      const opponentTeamId = isHomeTeam ? match.away_team_id : match.home_team_id;
                      
                      // Fetch the opponent team's players
                      const { data: opponentTeamData, error: opponentTeamError } = await supabase
                        .from('team_players')
                        .select(`
                          *,
                          player:player_id(*)
                        `)
                        .eq('team_id', opponentTeamId)
                        .eq('rank', playerRank);
                      
                      if (opponentTeamError) {
                        console.error('Error fetching opponent team data:', opponentTeamError);
                        return match;
                      }
                      
                      // Find the opponent with the same rank
                      const opponent = opponentTeamData && opponentTeamData.length > 0 ? opponentTeamData[0] : null;
                      
                      return {
                        ...match,
                        opponent_name: opponent?.player?.name || 'TBD',
                        opponent_id: opponent?.player_id
                      };
                    }));
                    
                    console.log('Upcoming matches with opponents:', matchesWithOpponents);
                    setUpcomingMatches(matchesWithOpponents);
                    return;
                  }
                }
                
                console.log('Upcoming matches (without opponents):', upcomingData);
                setUpcomingMatches(upcomingData || []);
                
                // Fetch completed matches (past matches) using the team ID with team names
                console.log('Fetching completed matches for team:', teamData.id);
                
                // First, check if there are any completed matches at all
                const { data: allCompletedData, error: allCompletedError } = await supabase
                  .from('matches')
                  .select('id, status')
                  .eq('status', 'completed');
                  
                console.log('All completed matches in the system:', allCompletedData);
                
                // Now fetch the team's completed matches
                const { data: completedData, error: completedError } = await supabase
                  .from('matches')
                  .select(`
                    *,
                    home_team:home_team_id(id, name),
                    away_team:away_team_id(id, name)
                  `)
                  .or(`home_team_id.eq.${teamData.id},away_team_id.eq.${teamData.id}`)
                  .eq('status', 'completed')
                  .order('date', { ascending: false });

                console.log('Completed matches for team:', completedData);
                
                if (completedError) {
                  console.error('Error fetching completed matches:', completedError);
                  throw completedError;
                }
                
                // Fetch player_matches data for completed matches to get player vs player info
                if (completedData && completedData.length > 0) {
                  const matchIds = completedData.map(match => match.id);
                  
                  // First, try to fetch player_matches data for the current user
                  const { data: playerMatchesData, error: playerMatchesError } = await supabase
                    .from('player_matches')
                    .select(`
                      *,
                      player:player_id(id, name),
                      opponent:opponent_id(id, name)
                    `)
                    .eq('player_id', playerData.id)
                    .in('match_id', matchIds);
                    
                  // If we don't find any matches for the current user, fetch all player_matches for these matches
                  if (!playerMatchesData || playerMatchesData.length === 0) {
                    console.log('No player matches found for current user, fetching all player matches for these matches');
                    
                    // Fetch all player_matches for these matches
                    const { data: allMatchesData, error: allMatchesError } = await supabase
                      .from('player_matches')
                      .select(`
                        *,
                        player:player_id(id, name),
                        opponent:opponent_id(id, name)
                      `)
                      .in('match_id', matchIds);
                      
                    if (allMatchesError) {
                      console.error('Error fetching all player matches:', allMatchesError);
                    } else if (allMatchesData && allMatchesData.length > 0) {
                      // Group by match_id
                      const matchesWithPlayerData = completedData.map(match => {
                        // Get all player matches for this match
                        const matchPlayerMatches = allMatchesData.filter(pm => pm.match_id === match.id);
                        
                        if (matchPlayerMatches.length > 0) {
                          // Use the first player match for display purposes
                          const firstPlayerMatch = matchPlayerMatches[0];
                          
                          // Calculate team scores
                          const homeTeamPlayerMatches = matchPlayerMatches.filter(pm => {
                            // Find team players from the home team
                            const homeTeamPlayers = teamData?.team_players
                              ? teamData.team_players.map((tp: any) => tp.player_id)
                              : [];
                            return homeTeamPlayers.includes(pm.player_id);
                          });
                          
                          const awayTeamPlayerMatches = matchPlayerMatches.filter(pm => {
                            // Find team players from the away team
                            const homeTeamPlayers = teamData?.team_players
                              ? teamData.team_players.map((tp: any) => tp.player_id)
                              : [];
                            return !homeTeamPlayers.includes(pm.player_id);
                          });
                          
                          const homeTeamScore = homeTeamPlayerMatches.reduce((sum, pm) => sum + (pm.points || 0), 0);
                          const awayTeamScore = awayTeamPlayerMatches.reduce((sum, pm) => sum + (pm.points || 0), 0);
                          
                          return {
                            ...match,
                            home_team_score: homeTeamScore,
                            away_team_score: awayTeamScore,
                            // Add player-specific data from the first player match
                            player_score: firstPlayerMatch.points || 0,
                            opponent_score: 12 - (firstPlayerMatch.points || 0),
                            player_gross: firstPlayerMatch.gross_score,
                            opponent_gross: firstPlayerMatch.opponent_gross_score,
                            player_net: firstPlayerMatch.net_score,
                            opponent_net: firstPlayerMatch.opponent_net_score,
                            opponent_name: firstPlayerMatch.opponent?.name || 'Opponent',
                            player_name: firstPlayerMatch.player?.name || 'Player'
                          };
                        }
                        
                        return match;
                      });
                      
                      console.log('Completed matches with all player data:', matchesWithPlayerData);
                      setCompletedMatches(matchesWithPlayerData);
                      return;
                    }
                  }
                
                  if (playerMatchesError) {
                    console.error('Error fetching player_matches:', playerMatchesError);
                  } else if (playerMatchesData && playerMatchesData.length > 0) {
                    // Combine match data with player match data
                    const matchesWithPlayerData = completedData.map(match => {
                      // Find the player's match result for this match
                      const playerMatch = playerMatchesData.find(pm => pm.match_id === match.id);
                      
                      if (playerMatch) {
                        // Calculate team scores for display
                        const isHomeTeam = match.home_team_id === teamData?.id;
                        
                        // Calculate player scores
                        const playerScore = playerMatch.points || 0;
                        
                        // Calculate opponent score - if not available, use 12 - player_score
                        // In match play, total points available is typically 12 (9 holes = 9 points, plus 3 for overall)
                        const opponentScore = playerMatch.opponent_points !== null && playerMatch.opponent_points !== undefined
                          ? playerMatch.opponent_points
                          : 12 - playerScore;
                        
                        // Calculate team scores (for reference)
                        let homeTeamScore = 0;
                        let awayTeamScore = 0;
                        
                        if (isHomeTeam) {
                          homeTeamScore = playerScore;
                          awayTeamScore = opponentScore;
                        } else {
                          awayTeamScore = playerScore;
                          homeTeamScore = opponentScore;
                        }
                        
                        return {
                          ...match,
                          home_team_score: homeTeamScore,
                          away_team_score: awayTeamScore,
                          // Add player-specific data
                          player_score: playerScore,
                          opponent_score: opponentScore,
                          player_gross: playerMatch.gross_score,
                          opponent_gross: playerMatch.opponent_gross_score,
                          player_net: playerMatch.net_score,
                          opponent_net: playerMatch.opponent_net_score,
                          opponent_name: playerMatch.opponent?.name || 'Unknown Opponent',
                          player_name: playerMatch.player?.name || 'You'
                        };
                      }
                      
                      return match;
                    });
                    
                    console.log('Completed matches with player data:', matchesWithPlayerData);
                    setCompletedMatches(matchesWithPlayerData);
                    return;
                  }
                  
                  // If we couldn't get player matches, try to calculate team scores
                  const { data: allPlayerMatchesData, error: allPlayerMatchesError } = await supabase
                    .from('player_matches')
                    .select('*')
                    .in('match_id', matchIds);
                  
                  if (allPlayerMatchesError) {
                    console.error('Error fetching all player_matches:', allPlayerMatchesError);
                  } else if (allPlayerMatchesData) {
                    // Calculate team scores for each match
                    const matchesWithScores = completedData.map(match => {
                      // Get all player matches for this match
                      const matchResults = allPlayerMatchesData.filter(pm => pm.match_id === match.id);
                      
                      // Get team players from the team data if available
                      const teamPlayerIds = teamData?.team_players ? 
                        teamData.team_players.map((tp: any) => tp.player_id) : 
                        [];
                      
                      // Calculate home team score
                      let homeTeamScore = 0;
                      let awayTeamScore = 0;
                      
                      // If this is the player's team
                      if (match.home_team_id === teamData?.id) {
                        // Sum points for all players on this team
                        homeTeamScore = matchResults
                          .filter(result => teamPlayerIds.includes(result.player_id))
                          .reduce((sum, result) => sum + (result.points || 0), 0);
                        
                        // Sum all other points for the away team
                        awayTeamScore = matchResults
                          .filter(result => !teamPlayerIds.includes(result.player_id))
                          .reduce((sum, result) => sum + (result.points || 0), 0);
                      } else if (match.away_team_id === teamData?.id) {
                        // Sum points for all players on this team
                        awayTeamScore = matchResults
                          .filter(result => teamPlayerIds.includes(result.player_id))
                          .reduce((sum, result) => sum + (result.points || 0), 0);
                        
                        // Sum all other points for the home team
                        homeTeamScore = matchResults
                          .filter(result => !teamPlayerIds.includes(result.player_id))
                          .reduce((sum, result) => sum + (result.points || 0), 0);
                      } else {
                        // If neither team is the player's team, just split the results evenly
                        // This is a fallback and shouldn't normally happen
                        const totalPoints = matchResults.reduce((sum, result) => sum + (result.points || 0), 0);
                        homeTeamScore = totalPoints / 2;
                        awayTeamScore = totalPoints / 2;
                      }
                      
                      return {
                        ...match,
                        home_team_score: homeTeamScore,
                        away_team_score: awayTeamScore
                      };
                    });
                    
                    console.log('Completed matches with team scores:', matchesWithScores);
                    setCompletedMatches(matchesWithScores);
                    return;
                  }
                }
                
                // If we couldn't calculate scores, just use the original data
                console.log('Completed matches (without scores):', completedData);
                setCompletedMatches(completedData || []);
              }
            } else {
              console.log('Player is not assigned to any team');
            }
          }
        }
      } catch (error) {
        console.error('Error fetching matches:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchMatches();
  }, [user]);

  const filterMatches = (matches: any[]) => {
    if (!searchQuery) return matches;
    
    return matches.filter(match => 
      // Only filter by date since we don't have nested objects anymore
      format(new Date(match.date), 'MMM dd, yyyy').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (match.course && match.course.toLowerCase().includes(searchQuery.toLowerCase()))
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
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Matches</Typography>
      </Box>

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="match tabs">
            <Tab label="Upcoming" id="matches-tab-0" aria-controls="matches-tabpanel-0" />
            <Tab label="Completed" id="matches-tab-1" aria-controls="matches-tabpanel-1" />
          </Tabs>
        </Box>

        <Box sx={{ p: 2 }}>
          <TextField
            fullWidth
            variant="outlined"
            placeholder="Search matches..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton>
                    <FilterListIcon />
                  </IconButton>
                </InputAdornment>
              ),
            }}
            size="small"
          />
        </Box>

        <TabPanel value={tabValue} index={0}>
          {filterMatches(upcomingMatches).length > 0 ? (
            <List>
              {filterMatches(upcomingMatches).map((match) => {
                const isHomeTeam = match.home_team_id === playerTeam?.id;
                
                return (
                  <React.Fragment key={match.id}>
                    <ListItem 
                      onClick={() => navigate(`/matches/${match.id}`)}
                      sx={{ 
                        cursor: 'pointer',
                        '&:hover': { 
                          backgroundColor: 'rgba(0, 0, 0, 0.04)' 
                        } 
                      }}
                    >
                      <ListItemText
                        primary={
                          <Typography variant="body1">
                            You vs {match.opponent_name || 'TBD'}
                          </Typography>
                        }
                        secondary={
                          <>
                            <Typography variant="body2" color="text.secondary">
                              {format(new Date(match.date), 'MMM dd, yyyy')}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {match.course || 'Course not specified'}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {isHomeTeam ? match.home_team?.name : match.away_team?.name} vs {isHomeTeam ? match.away_team?.name : match.home_team?.name}
                            </Typography>
                          </>
                        }
                      />
                      <Chip 
                        label="Upcoming" 
                        color="primary" 
                        size="small" 
                        sx={{ ml: 1 }} 
                      />
                    </ListItem>
                    <Divider />
                  </React.Fragment>
                );
              })}
            </List>
          ) : (
            <Box p={3} textAlign="center">
              <Typography variant="body1">No upcoming matches found</Typography>
            </Box>
          )}
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          {filterMatches(completedMatches).length > 0 ? (
            <List>
              {filterMatches(completedMatches).map((match) => {
                const isHomeTeam = match.home_team_id === playerTeam?.id;
                // Use home_team_score and away_team_score
                const playerScore = isHomeTeam ? match.home_team_score : match.away_team_score;
                const opponentScore = isHomeTeam ? match.away_team_score : match.home_team_score;
                const isWinner = playerScore > opponentScore;
                
                return (
                  <React.Fragment key={match.id}>
                    <ListItem 
                      onClick={() => navigate(`/matches/${match.id}`)}
                      sx={{ 
                        cursor: 'pointer',
                        '&:hover': { 
                          backgroundColor: 'rgba(0, 0, 0, 0.04)' 
                        } 
                      }}
                    >
                      <ListItemText
                        primary={
                          <Typography variant="body1">
                            You vs {match.opponent_name || 'Opponent'}
                          </Typography>
                        }
                        secondary={
                          <>
                            <Typography variant="body2" color="text.secondary">
                              {format(new Date(match.date), 'MMM dd, yyyy')}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {match.course || 'Course not specified'}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              {isHomeTeam ? match.home_team?.name : match.away_team?.name} vs {isHomeTeam ? match.away_team?.name : match.home_team?.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Score: {match.player_score || 0} - {match.opponent_score || 0}
                            </Typography>
                          </>
                        }
                      />
                      <Chip 
                        label={isWinner ? "Won" : (playerScore === opponentScore ? "Tied" : "Lost")} 
                        color={isWinner ? "success" : (playerScore === opponentScore ? "primary" : "error")} 
                        size="small" 
                        sx={{ ml: 1 }} 
                      />
                    </ListItem>
                    <Divider />
                  </React.Fragment>
                );
              })}
            </List>
          ) : (
            <Box p={3} textAlign="center">
              <Typography variant="body1">No completed matches found</Typography>
            </Box>
          )}
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default Matches;
