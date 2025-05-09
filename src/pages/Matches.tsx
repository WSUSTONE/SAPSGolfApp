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
              
              // Get the team details
              const { data: teamData, error: teamError } = await supabase
                .from('teams')
                .select('*')
                .eq('id', teamPlayerData.team_id)
                .single();
              
              if (teamError) {
                console.error('Error fetching team details:', teamError);
              } else if (teamData) {
                console.log('Team details:', teamData);
                setPlayerTeam(teamData);
                
                const today = new Date();
                
                // Fetch upcoming matches using the team ID with team names
                const { data: upcomingData, error: upcomingError } = await supabase
                  .from('matches')
                  .select(`
                    *,
                    home_team:home_team_id(id, name),
                    away_team:away_team_id(id, name)
                  `)
                  .or(`home_team_id.eq.${teamData.id},away_team_id.eq.${teamData.id}`)
                  .gte('date', today.toISOString().split('T')[0])
                  .order('date', { ascending: true });

                if (upcomingError) {
                  console.error('Error fetching upcoming matches:', upcomingError);
                  throw upcomingError;
                }
                console.log('Upcoming matches:', upcomingData);
                setUpcomingMatches(upcomingData || []);
                
                // Fetch completed matches (past matches) using the team ID with team names
                const { data: completedData, error: completedError } = await supabase
                  .from('matches')
                  .select(`
                    *,
                    home_team:home_team_id(id, name),
                    away_team:away_team_id(id, name)
                  `)
                  .or(`home_team_id.eq.${teamData.id},away_team_id.eq.${teamData.id}`)
                  .lt('date', today.toISOString().split('T')[0])
                  .order('date', { ascending: false });

                if (completedError) {
                  console.error('Error fetching completed matches:', completedError);
                  throw completedError;
                }
                console.log('Completed matches:', completedData);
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
                            {isHomeTeam ? 'You' : (match.home_team?.name || `Team ${match.home_team_id.substring(0, 8)}`)} vs {isHomeTeam ? (match.away_team?.name || `Team ${match.away_team_id.substring(0, 8)}`) : 'You'}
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
                            {isHomeTeam ? 'You' : (match.home_team?.name || `Team ${match.home_team_id.substring(0, 8)}`)} vs {isHomeTeam ? (match.away_team?.name || `Team ${match.away_team_id.substring(0, 8)}`) : 'You'}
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
                              Score: {playerScore || 0} - {opponentScore || 0}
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
