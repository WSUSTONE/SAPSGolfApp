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
                
                // Fetch upcoming matches - only for the player's team
                const { data: teamUpcomingData, error: upcomingError } = await supabase
                  .from('matches')
                  .select(`
                    *,
                    home_team:home_team_id(id, name),
                    away_team:away_team_id(id, name)
                  `)
                  .or(`home_team_id.eq.${teamData.id},away_team_id.eq.${teamData.id}`)
                  .neq('status', 'completed')
                  .order('date', { ascending: true });
                  
                if (upcomingError) {
                  console.error('Error fetching upcoming matches:', upcomingError);
                  throw upcomingError;
                }
                
                // Now filter to only show matches where this player is playing
                // Get the player's rank in their team
                const playerTeamMember = teamData.team_players.find((tp: any) => tp.player_id === playerData.id);
                const playerRank = playerTeamMember?.rank;
                
                console.log('Player rank:', playerRank);
                
                // Get the player's team ID to determine if they're home or away
                const isHomeTeam = (match: any) => match.home_team_id === teamData.id;
                
                // Process upcoming matches to include opponent information
                const upcomingMatchesWithOpponents = await Promise.all(teamUpcomingData?.map(async (match) => {
                  // If we don't know the player's rank, just return the match as is
                  if (!playerRank) return match;
                  
                  // Get the match date and calculate the week number
                  const matchDate = new Date(match.date);
                  const startOfYear = new Date(matchDate.getFullYear(), 0, 1);
                  const weekNumber = Math.ceil((((matchDate.getTime() - startOfYear.getTime()) / 86400000) + startOfYear.getDay() + 1) / 7);
                  
                  // Determine if this player plays in this match based on their rank and the week number
                  // Week 1 & 2: Ranks 1-3 play Front 9, Ranks 4-6 play Back 9
                  // Week 3 & 4: Ranks 1-3 play Back 9, Ranks 4-6 play Front 9
                  const weekModulo = weekNumber % 4;
                  const isWeek1or2 = weekModulo === 1 || weekModulo === 2;
                  const isLowerRank = playerRank <= 3;
                  
                  // In weeks 1-2, ranks 1-3 play front 9, ranks 4-6 play back 9
                  // In weeks 3-4, ranks 1-3 play back 9, ranks 4-6 play front 9
                  const playsFront9 = (isWeek1or2 && isLowerRank) || (!isWeek1or2 && !isLowerRank);
                  
                  // Determine the opponent team ID
                  const playerIsHomeTeam = isHomeTeam(match);
                  const opponentTeamId = playerIsHomeTeam ? match.away_team_id : match.home_team_id;
                  
                  // Fetch the opponent team's players
                  const { data: opponentTeamData, error: opponentTeamError } = await supabase
                    .from('team_players')
                    .select(`
                      *,
                      player:player_id(*)
                    `)
                    .eq('team_id', opponentTeamId)
                    .eq('rank', playerRank); // Find opponent with same rank
                  
                  if (opponentTeamError) {
                    console.error('Error fetching opponent team data:', opponentTeamError);
                    return match;
                  }
                  
                  // Find the opponent with the same rank
                  const opponent = opponentTeamData && opponentTeamData.length > 0 ? opponentTeamData[0] : null;
                  
                  // Add opponent information to the match
                  return {
                    ...match,
                    opponent_name: opponent?.player?.name || 'TBD',
                    opponent_id: opponent?.player_id,
                    nine_played: playsFront9 ? 'front' : 'back'
                  };
                }) || []);
                
                console.log('Upcoming matches with opponents:', upcomingMatchesWithOpponents);
                
                // Set the upcoming matches with opponent data
                const upcomingData = upcomingMatchesWithOpponents;

                if (upcomingError) {
                  console.error('Error fetching upcoming matches:', upcomingError);
                  throw upcomingError;
                }
                
                console.log('Upcoming matches:', upcomingData);
                setUpcomingMatches(upcomingData || []);
                
                // First, fetch player_matches to find matches where this player participated
                const { data: playerMatchesData, error: playerMatchesError } = await supabase
                  .from('player_matches')
                  .select('match_id, opponent_id, points, gross_score, net_score, opponent_gross_score, opponent_net_score, opponent_points')
                  .eq('player_id', playerData.id);
                  
                if (playerMatchesError) {
                  console.error('Error fetching player matches:', playerMatchesError);
                } else {
                  console.log('Player matches:', playerMatchesData);
                  
                  // Get the match IDs where this player participated
                  const playerMatchIds = playerMatchesData?.map(pm => pm.match_id) || [];
                  
                  // Fetch only completed matches where this player participated
                  const { data: completedData, error: completedError } = await supabase
                    .from('matches')
                    .select(`
                      *,
                      home_team:home_team_id(id, name),
                      away_team:away_team_id(id, name)
                    `)
                    .in('id', playerMatchIds)
                    .eq('status', 'completed')
                    .order('date', { ascending: false });

                  if (completedError) {
                    console.error('Error fetching completed matches:', completedError);
                  } else {
                    console.log('Completed matches where player participated:', completedData);
                    
                    // Fetch opponent details for each completed match
                    const matchesWithPlayerData = await Promise.all(completedData?.map(async match => {
                      // Find this player's match data
                      const playerMatch = playerMatchesData?.find(pm => pm.match_id === match.id);
                      
                      if (playerMatch) {
                        // Fetch the opponent's details
                        const { data: opponentData, error: opponentError } = await supabase
                          .from('players')
                          .select('id, name')
                          .eq('id', playerMatch.opponent_id)
                          .single();
                          
                        if (opponentError) {
                          console.error('Error fetching opponent data:', opponentError);
                        }
                        
                        // Return match data with player-specific information
                        return {
                          ...match,
                          player_score: playerMatch.points || 0,
                          opponent_score: playerMatch.opponent_points || 0,
                          player_gross: playerMatch.gross_score || 0,
                          opponent_gross: playerMatch.opponent_gross_score || 0,
                          player_net: playerMatch.net_score || 0,
                          opponent_net: playerMatch.opponent_net_score || 0,
                          opponent_name: opponentData?.name || 'Opponent',
                          opponent_id: playerMatch.opponent_id
                        };
                      }
                      
                      return match;
                    }) || []);
                    
                    setCompletedMatches(matchesWithPlayerData);
                  }
                }
              }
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

  // Filter matches based on search query
  const filteredUpcomingMatches = upcomingMatches.filter(match => {
    if (!searchQuery) return true;
    return (
      match.home_team?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.away_team?.name?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  const filteredCompletedMatches = completedMatches.filter(match => {
    if (!searchQuery) return true;
    return (
      match.home_team?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.away_team?.name?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  return (
    <Box sx={{ width: '100%' }}>
      <Typography variant="h4" gutterBottom>
        Matches
      </Typography>
      
      <TextField
        fullWidth
        margin="normal"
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
          )
        }}
      />
      
      <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Tabs value={tabValue} onChange={handleTabChange} aria-label="match tabs">
          <Tab label="Upcoming" id="matches-tab-0" aria-controls="matches-tabpanel-0" />
          <Tab label="Completed" id="matches-tab-1" aria-controls="matches-tabpanel-1" />
        </Tabs>
      </Box>
      
      <TabPanel value={tabValue} index={0}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress />
          </Box>
        ) : filteredUpcomingMatches.length > 0 ? (
          <List>
            {filteredUpcomingMatches.map((match) => (
              <Paper key={match.id} elevation={2} sx={{ mb: 2 }}>
                <ListItem 
                  component="div"
                  sx={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/matches/${match.id}`)}
                >
                  <Box sx={{ p: 1 }}>
                    <Typography variant="h6">
                      {playerData?.name || 'You'} vs {match.opponent_name || 'Opponent'}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 'bold', mt: 1 }}>
                      {match.home_team?.name} vs {match.away_team?.name}
                    </Typography>
                    <Typography variant="body2">
                      {format(new Date(match.date), 'MMMM d, yyyy')} at {match.time || 'TBD'}
                    </Typography>
                    <Typography variant="body2">
                      {match.course || 'Course TBD'}
                    </Typography>
                  </Box>
                </ListItem>
              </Paper>
            ))}
          </List>
        ) : (
          <Typography variant="body1" sx={{ p: 2 }}>
            No upcoming matches found.
          </Typography>
        )}
      </TabPanel>
      
      <TabPanel value={tabValue} index={1}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
            <CircularProgress />
          </Box>
        ) : filteredCompletedMatches.length > 0 ? (
          <List>
            {filteredCompletedMatches.map((match) => (
              <Paper key={match.id} elevation={2} sx={{ mb: 2 }}>
                <ListItem 
                  component="div"
                  sx={{ cursor: 'pointer' }}
                  onClick={() => navigate(`/matches/${match.id}`)}
                >
                  <Box sx={{ p: 1 }}>
                    <Typography variant="h6">
                      {playerData?.name || 'You'} vs {match.opponent_name || 'Opponent'}
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 'bold', mt: 1 }}>
                      {match.home_team?.name} vs {match.away_team?.name}
                    </Typography>
                    <Typography variant="body2">
                      {format(new Date(match.date), 'MMMM d, yyyy')}
                    </Typography>
                    <Typography variant="body2">
                      {match.course || 'Course information not available'}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 1 }}>
                      <strong>Team Result:</strong> {match.home_team?.name} {match.home_team_score || 0} - {match.away_team_score || 0} {match.away_team?.name}
                    </Typography>
                    <Typography variant="body2">
                      <strong>Your Match:</strong> {playerData?.name || 'You'} {match.player_score || 0} - {match.opponent_score || 0} {match.opponent_name || 'Opponent'}
                    </Typography>
                  </Box>
                </ListItem>
              </Paper>
            ))}
          </List>
        ) : (
          <Typography variant="body1" sx={{ p: 2 }}>
            No completed matches found.
          </Typography>
        )}
      </TabPanel>
    </Box>
  );
};

export default Matches;
