import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { MatchesService, UpcomingMatch, CompletedMatch } from '@saps-golf/shared/services/matchServices';
import { PlayerRepository } from '@saps-golf/shared/services/playerRepository';
import {
  Box,
  Typography,
  Paper,
  Tabs,
  Tab,
  CircularProgress,
  TextField,
  InputAdornment,
  IconButton,
  Card,
  CardContent,
  CardActions,
  Button,
  Divider,
  Avatar,
  Grid,
  Chip,
  Stack
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterList as FilterListIcon,
  SportsTennis as SportsIcon,
  CalendarMonth as CalendarIcon,
  Schedule as TimeIcon,
  LocationOn as LocationIcon,
  Score as ScoreIcon,
  Person as PersonIcon
} from '@mui/icons-material';
import { format } from 'date-fns';
import MatchWeather from '../components/MatchWeather';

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

const MatchDetails: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const [playerRepository] = useState(() => new PlayerRepository(supabase));
  const [matchesService] = useState(() => new MatchesService(supabase, playerRepository));
  
  // Tab state
  const [tabValue, setTabValue] = useState(0);
  
  // Loading and error states
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Data states
  const [player, setPlayer] = useState<any>(null);
  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
  const [completedMatches, setCompletedMatches] = useState<CompletedMatch[]>([]);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  
  useEffect(() => {
    const fetchMatchesData = async () => {
      setLoading(true);
      try {
        if (user && user.email) {
          const { player, upcomingMatches, completedMatches } = 
            await matchesService.getPlayerMatchesData(user.id);
          
          if (!player) {
            setError('Player not found. Please contact an administrator.');
          } else {
            setPlayer(player);
            // Note: team data is fetched but not currently used in this component
            setUpcomingMatches(upcomingMatches);
            setCompletedMatches(completedMatches);
            setError(null);
          }
        }
      } catch (error) {
        console.error('Error fetching matches data:', error);
        setError('Failed to load matches. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    fetchMatchesData();
  }, [user, matchesService]);

  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value.toLowerCase());
  };

  // Filter upcoming matches based on search query
  const filteredUpcomingMatches = upcomingMatches.filter(match => {
    if (!searchQuery) return true;
    return (
      match.home_team_name?.toLowerCase().includes(searchQuery) ||
      match.away_team_name?.toLowerCase().includes(searchQuery) ||
      match.opponent_name?.toLowerCase().includes(searchQuery) ||
      match.course_name?.toLowerCase().includes(searchQuery)
    );
  });

  // Filter completed matches based on search query
  const filteredCompletedMatches = completedMatches.filter(match => {
    if (!searchQuery) return true;
    return (
      match.home_team_name?.toLowerCase().includes(searchQuery) ||
      match.away_team_name?.toLowerCase().includes(searchQuery) ||
      match.opponent_name?.toLowerCase().includes(searchQuery) ||
      match.course_name?.toLowerCase().includes(searchQuery)
    );
  });

  const navigateToMatchDetails = (matchId: string) => {
    navigate(`/matches/${matchId}`);
  };

  // Format date for display
  const formatMatchDate = (dateString: string | undefined) => {
    if (!dateString) return 'TBD';
    try {
      return format(new Date(dateString), 'EEE, MMM d, yyyy');
    } catch {
      return dateString;
    }
  };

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
      <Typography variant="h4" gutterBottom>
        Matches
      </Typography>
      
      <TextField
        fullWidth
        margin="normal"
        placeholder="Search matches..."
        value={searchQuery}
        onChange={handleSearchChange}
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
      
      <Paper sx={{ borderRadius: 2, overflow: 'hidden', mt: 2 }}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="match tabs" variant="fullWidth">
            <Tab label="Upcoming" />
            <Tab label="Completed" />
          </Tabs>
        </Box>
        
        {/* Upcoming Matches Tab */}
        <TabPanel value={tabValue} index={0}>
          {filteredUpcomingMatches.length > 0 ? (
            <Grid container spacing={3}>
              {filteredUpcomingMatches.map((match) => (
                <Grid item xs={12} md={6} lg={4} key={match.id}>
                  <Card 
                    sx={{ 
                      height: '100%', 
                      display: 'flex', 
                      flexDirection: 'column',
                      transition: 'transform 0.2s',
                      '&:hover': {
                        transform: 'translateY(-4px)',
                        boxShadow: 4
                      }
                    }}
                  >
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Typography variant="subtitle1" fontWeight="bold">
                          {match.home_team_name} vs {match.away_team_name}
                        </Typography>
                        <Chip 
                          size="small" 
                          label={`${match.nine_played === 'front' ? 'Front' : 'Back'} 9`} 
                          color={match.nine_played === 'front' ? 'primary' : 'secondary'}
                        />
                      </Box>
                      
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                        <PersonIcon fontSize="small" sx={{ mr: 1 }} />
                        <Typography variant="body1">
                          You vs {match.opponent_name || 'TBD'}
                        </Typography>
                      </Box>

                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                        <CalendarIcon fontSize="small" sx={{ mr: 1 }} />
                        <Typography variant="body2">
                          {formatMatchDate(match.date)}
                        </Typography>
                      </Box>
                      
                      <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                        <TimeIcon fontSize="small" sx={{ mr: 1 }} />
                        <Typography variant="body2">
                          {match.tee_time || 'TBD'}
                        </Typography>
                      </Box>
                      
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <LocationIcon fontSize="small" sx={{ mr: 1 }} />
                        <Typography variant="body2">
                          {match.course_name}
                        </Typography>
                      </Box>
                      
                      {/* Weather forecast widget */}
                      <Box sx={{ mt: 2 }}>
                        <MatchWeather 
                          location="Portland" 
                          date={match.date || ''} 
                          time={match.tee_time || '15:00'} 
                        />
                      </Box>
                    </CardContent>
                    
                    <Divider />
                    
                    <CardActions>
                      <Button 
                        fullWidth 
                        onClick={() => navigateToMatchDetails(match.match_id)}
                        startIcon={<SportsIcon />}
                      >
                        View Match Details
                      </Button>
                    </CardActions>
                  </Card>
                </Grid>
              ))}
            </Grid>
          ) : (
            <Typography variant="body1" sx={{ py: 4, textAlign: 'center' }}>
              No upcoming matches found.
            </Typography>
          )}
        </TabPanel>
        
        {/* Completed Matches Tab */}
        <TabPanel value={tabValue} index={1}>
          {filteredCompletedMatches.length > 0 ? (
            <Grid container spacing={3}>
              {filteredCompletedMatches.map((match) => (
                <Grid item xs={12} md={6} lg={4} key={match.id}>
                  <Card 
                    sx={{ 
                      height: '100%', 
                      display: 'flex', 
                      flexDirection: 'column',
                      transition: 'transform 0.2s',
                      '&:hover': {
                        transform: 'translateY(-4px)',
                        boxShadow: 4
                      }
                    }}
                  >
                    <CardContent sx={{ flexGrow: 1 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Typography variant="subtitle1" fontWeight="bold">
                          {match.home_team_name} vs {match.away_team_name}
                        </Typography>
                        <Chip 
                          size="small" 
                          label={`${match.nine_played === 'front' ? 'Front' : 'Back'} 9`} 
                          color={match.nine_played === 'front' ? 'primary' : 'secondary'}
                        />
                      </Box>

                      {/* Match result summary */}
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <Avatar sx={{ width: 32, height: 32, mr: 1, bgcolor: 'primary.main' }}>
                            {player?.name.charAt(0)}
                          </Avatar>
                          <Box>
                            <Typography variant="body2" noWrap>
                              You
                            </Typography>
                            <Typography variant="body2" fontWeight="bold">
                              {match.player_points} pts
                            </Typography>
                          </Box>
                        </Box>
                        
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <ScoreIcon sx={{ mx: 1 }} />
                          <Typography variant="body1" fontWeight="bold">
                            {match.player_points > match.opponent_points ? 'WIN' : 
                             match.player_points < match.opponent_points ? 'LOSS' : 'TIE'}
                          </Typography>
                        </Box>
                        
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <Box sx={{ textAlign: 'right', mr: 1 }}>
                            <Typography variant="body2" noWrap>
                              {match.opponent_name}
                            </Typography>
                            <Typography variant="body2" fontWeight="bold">
                              {match.opponent_points} pts
                            </Typography>
                          </Box>
                          <Avatar sx={{ width: 32, height: 32, bgcolor: 'secondary.main' }}>
                            {match.opponent_name?.charAt(0)}
                          </Avatar>
                        </Box>
                      </Box>
                      
                      <Divider sx={{ my: 1 }} />
                      
                      <Stack spacing={1} sx={{ mt: 2 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Typography variant="body2">
                            Gross Score:
                          </Typography>
                          <Typography variant="body2" fontWeight="bold">
                            {match.player_gross_score} / {match.opponent_gross_score}
                          </Typography>
                        </Box>
                        
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                          <Typography variant="body2">
                            Net Score:
                          </Typography>
                          <Typography variant="body2" fontWeight="bold">
                            {match.player_net_score} / {match.opponent_net_score}
                          </Typography>
                        </Box>
                        
                        <Box sx={{ display: 'flex', alignItems: 'center', mt: 1 }}>
                          <CalendarIcon fontSize="small" sx={{ mr: 1 }} />
                          <Typography variant="body2">
                            {formatMatchDate(match.date)}
                          </Typography>
                        </Box>
                        
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <LocationIcon fontSize="small" sx={{ mr: 1 }} />
                          <Typography variant="body2">
                            {match.course_name}
                          </Typography>
                        </Box>
                      </Stack>
                    </CardContent>
                    
                    <Divider />
                    
                    <CardActions>
                      <Button 
                        fullWidth 
                        onClick={() => navigateToMatchDetails(match.match_id)}
                        startIcon={<SportsIcon />}
                      >
                        View Match Details
                      </Button>
                    </CardActions>
                  </Card>
                </Grid>
              ))}
            </Grid>
          ) : (
            <Typography variant="body1" sx={{ py: 4, textAlign: 'center' }}>
              No completed matches found.
            </Typography>
          )}
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default MatchDetails;
