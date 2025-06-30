// In Matches.tsx
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { usePlayerMatches } from '../hooks/usePlayerMatches';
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
import { Search } from '@mui/icons-material';
import { TabPanel } from '../components/player';
import { TransformedMatch, transformMatchList } from '../components/match/matchTransformers';
import MatchCard from '../components/MatchCard';

const Matches: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate(); 
 
 
  // Tab state
  const [tabValue, setTabValue] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
 
  // Use the custom hook to fetch matches data
  const { 
    loading: isLoading, 
    error,
    upcomingMatches = [],
    completedMatches = []
  } = usePlayerMatches(user?.id);

  // Transform the matches data with proper typing
  const transformedUpcomingMatches = useMemo(() => 
    transformMatchList(upcomingMatches, user?.id || '', false) as TransformedMatch[], 
    [upcomingMatches, user?.id]
  );

  const transformedCompletedMatches = useMemo(() => 
    transformMatchList(completedMatches, user?.id || '', true) as TransformedMatch[], 
    [completedMatches, user?.id]
  );

  // Memoize the filter function to prevent recreation on every render
  const filterMatches = useCallback((matches: TransformedMatch[], query: string) => {
    if (!query.trim()) return matches;
    
    const searchQuery = query.toLowerCase();
    return matches.filter(match => 
      match.player_name?.toLowerCase().includes(searchQuery) ||
      match.opponent_name?.toLowerCase().includes(searchQuery) ||
      match.course_name?.toLowerCase().includes(searchQuery)
    );
  }, []);

  // Apply filters
  const filteredUpcomingMatches = useMemo(() => 
    filterMatches(transformedUpcomingMatches, searchQuery),
    [transformedUpcomingMatches, searchQuery, filterMatches]
  );

  const filteredCompletedMatches = useMemo(() => 
    filterMatches(transformedCompletedMatches, searchQuery),
    [transformedCompletedMatches, searchQuery, filterMatches]
  );

  // Debug logs
  // Debug logs
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      if (filteredUpcomingMatches.length > 0) {
        console.log('Filtered upcoming matches:', filteredUpcomingMatches);
      }
      if (filteredCompletedMatches.length > 0) {
        console.log('Filtered completed matches:', filteredCompletedMatches);
      }
    }
  }, [filteredUpcomingMatches, filteredCompletedMatches]);
  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value.toLowerCase());
  };

  const navigateToMatchDetails = (matchId: string) => {
    navigate(`/matchDetails/${matchId}`);
  };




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