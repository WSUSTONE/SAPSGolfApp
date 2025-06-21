// In Matches.tsx
import { useMatchDetails } from '../hooks/MatchDetailsHook';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { 
  Box,
  CircularProgress,
  Tabs,
  Tab,
  Grid,
  TextField,
  InputAdornment,
  Typography,
} from '@mui/material';
import MatchCard from '../components/MatchCard';
import { Search } from '@mui/icons-material';
import { useSupabase } from '../contexts/SupabaseContext';
import { useCallback, useMemo, useState } from 'react';
import { PlayerRepository } from '@saps-golf/shared';
import { MatchesService } from '@saps-golf/shared';
import { TabPanel } from '../components/player';
import { TransformedMatch, transformMatchList } from '../components/match/matchTransformers';

const Matches: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const supabase = useSupabase();
  const [playerRepository] = useState(() => new PlayerRepository(supabase));
  const [matchesService] = useState(() => new MatchesService(supabase, playerRepository));
  
  // Tab state
  const [tabValue, setTabValue] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
 
  // Use the custom hook to fetch matches data
  const { 
    data: matchesData, 
    loading: isLoading, 
    error,
    upcomingMatches = [],
    completedMatches = []
  } = useMatchDetails(user?.id);


  // Transform the matches data
const transformedUpcomingMatches = useMemo(() => 
  transformMatchList(upcomingMatches, user?.id || '', false), 
  [upcomingMatches, user?.id]
);

const transformedCompletedMatches = useMemo(() => 
  transformMatchList(completedMatches, user?.id || '', true), 
  [completedMatches, user?.id]
);

  console.log('Matches data:', matchesData);
  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value.toLowerCase());
  };

  const navigateToMatchDetails = (matchId: string) => {
    navigate(`/matches/${matchId}`);
  };


// Update your filter functions to work with the transformed data
const filterMatches = useCallback((matches: TransformedMatch[], searchQuery: string) => {
  if (!searchQuery.trim()) return matches;
  
  const query = searchQuery.toLowerCase();
  return matches.filter(match => 
    match.player_name.toLowerCase().includes(query) ||
    match.opponent_name.toLowerCase().includes(query) ||
    match.course_name.toLowerCase().includes(query)
  );
}, []);

const filteredUpcomingMatches = filterMatches(transformedUpcomingMatches, searchQuery);
const filteredCompletedMatches = filterMatches(transformedCompletedMatches, searchQuery);

  // Filtered matches
  console.log('Filtered upcoming matches:', filteredUpcomingMatches);
  console.log('Filtered completed matches:', filteredCompletedMatches);
  // Show loading state
  if (isLoading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  // Show error state
  if (error) {
    return (
      <Box p={3}>
        <Typography color="error" gutterBottom>
          Error loading matches
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {error.message}
        </Typography>
      </Box>
    );
  }


  return (
    <Box>
      <Box mb={3}>
        <Typography variant="h4" gutterBottom>My Matches</Typography>
        
        {/* Search Field */}
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Search matches by team or course..."
          value={searchQuery}
          onChange={handleSearchChange}
          sx={{ mb: 3 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Search />
              </InputAdornment>
            ),
          }}
        />

        <Tabs value={tabValue} onChange={handleTabChange} sx={{ mb: 2 }}>
          <Tab label={`Upcoming (${filteredUpcomingMatches.length})`} />
          <Tab label={`Completed (${filteredCompletedMatches.length})`} />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          {filteredUpcomingMatches.length > 0 ? (
            <Grid container spacing={3}>
              {filteredUpcomingMatches.map((match: TransformedMatch) => (
              <Grid item xs={12} key={match.id}>
                <MatchCard 
                  match={match}
                  onClick={() => navigateToMatchDetails(match.id)} 
                />
              </Grid>
            ))}
            </Grid>
          ) : (
            <Typography>No upcoming matches found</Typography>
          )}
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          {filteredCompletedMatches.length > 0 ? (
            <Grid container spacing={3}>
              {filteredCompletedMatches.map((match: TransformedMatch) => (
              <Grid item xs={12} key={match.id}>
                <MatchCard 
                  match={match}
                  onClick={() => navigateToMatchDetails(match.id)} 
                />
              </Grid>
            ))}
            </Grid>
          ) : (
            <Typography>No completed matches found</Typography>
          )}
        </TabPanel>
      </Box>
    </Box>
  );
};

export default Matches;