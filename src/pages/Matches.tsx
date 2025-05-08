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
  Button,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton
} from '@mui/material';
import {
  Search as SearchIcon,
  Add as AddIcon,
  FilterList as FilterListIcon
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { Match } from '../types/match';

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
            const today = new Date();
            
            // Fetch upcoming matches
            const { data: upcomingData, error: upcomingError } = await supabase
              .from('matches')
              .select(`
                *,
                courses(*),
                player1:players!player1_id(*),
                player2:players!player2_id(*),
                team_match:team_matches(*)
              `)
              .or(`player1_id.eq.${playerData.id},player2_id.eq.${playerData.id}`)
              .gte('date', today.toISOString().split('T')[0])
              .order('date', { ascending: true });

            if (upcomingError) throw upcomingError;
            setUpcomingMatches(upcomingData || []);
            
            // Fetch completed matches
            const { data: completedData, error: completedError } = await supabase
              .from('matches')
              .select(`
                *,
                courses(*),
                player1:players!player1_id(*),
                player2:players!player2_id(*),
                team_match:team_matches(*)
              `)
              .or(`player1_id.eq.${playerData.id},player2_id.eq.${playerData.id}`)
              .lt('date', today.toISOString().split('T')[0])
              .eq('is_completed', true)
              .order('date', { ascending: false });

            if (completedError) throw completedError;
            setCompletedMatches(completedData || []);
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
      match.player1.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.player2.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      match.courses.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      format(new Date(match.date), 'MMM dd, yyyy').toLowerCase().includes(searchQuery.toLowerCase())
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
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => navigate('/matches/new')}
        >
          New Match
        </Button>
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
                const isPlayer1 = match.player1_id === playerData?.id;
                const opponent = isPlayer1 ? match.player2 : match.player1;
                
                return (
                  <React.Fragment key={match.id}>
                    <ListItem 
                      button 
                      onClick={() => navigate(`/matches/${match.id}`)}
                      sx={{ 
                        '&:hover': { 
                          backgroundColor: 'rgba(0, 0, 0, 0.04)' 
                        } 
                      }}
                    >
                      <ListItemText
                        primary={
                          <Box display="flex" justifyContent="space-between">
                            <Typography variant="body1">
                              {isPlayer1 ? 'You' : match.player1.name} vs {isPlayer1 ? match.player2.name : 'You'}
                            </Typography>
                            <Typography variant="body2">
                              {format(new Date(match.date), 'MMM dd, yyyy')}
                            </Typography>
                          </Box>
                        }
                        secondary={
                          <>
                            <Typography variant="body2" color="text.secondary">
                              {match.courses.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                              Team Match: {match.team_match[0]?.id ? `Team ${match.team_match[0]?.team1_id} vs Team ${match.team_match[0]?.team2_id}` : 'Individual Match'}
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
                const isPlayer1 = match.player1_id === playerData?.id;
                const playerPoints = isPlayer1 ? match.player1_points : match.player2_points;
                const opponentPoints = isPlayer1 ? match.player2_points : match.player1_points;
                const result = playerPoints > opponentPoints ? 'Win' : playerPoints < opponentPoints ? 'Loss' : 'Tie';
                const resultColor = result === 'Win' ? 'success' : result === 'Loss' ? 'error' : 'warning';
                
                return (
                  <React.Fragment key={match.id}>
                    <ListItem 
                      button 
                      onClick={() => navigate(`/matches/${match.id}`)}
                      sx={{ 
                        '&:hover': { 
                          backgroundColor: 'rgba(0, 0, 0, 0.04)' 
                        } 
                      }}
                    >
                      <ListItemText
                        primary={
                          <Box display="flex" justifyContent="space-between">
                            <Typography variant="body1">
                              {isPlayer1 ? 'You' : match.player1.name} vs {isPlayer1 ? match.player2.name : 'You'}
                            </Typography>
                            <Typography variant="body2">
                              {format(new Date(match.date), 'MMM dd, yyyy')}
                            </Typography>
                          </Box>
                        }
                        secondary={
                          <>
                            <Typography variant="body2" color="text.secondary">
                              {match.courses.name}
                            </Typography>
                            <Typography variant="body2">
                              Score: {playerPoints} - {opponentPoints}
                            </Typography>
                          </>
                        }
                      />
                      <Chip 
                        label={result} 
                        color={resultColor as any} 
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
