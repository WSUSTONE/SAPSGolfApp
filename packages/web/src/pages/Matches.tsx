import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { MatchStatus, Season, ServiceFactory, parseDateLocal } from '@saps-golf/core';
import { usePlayerMatches } from '../hooks/usePlayerMatches';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { 
  Box,
  CircularProgress,
  Tabs,
  Tab,
  Grid,
  TextField,
  InputAdornment,
  Typography,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import { Search } from '@mui/icons-material';
import { TabPanel } from '../components/player';
import { TransformedMatch, transformMatchList } from '../components/match/matchTransformers';
import MatchCard from '../components/MatchCard';
import { useOpponentContacts } from '../hooks/useOpponentContacts';

export default function Matches() {
  const { player } = useAuth();
  const supabase = useSupabase();
  const logMatches = useDebugLogger('matches', 'MatchesPage');
  
  // Tab state
  const [tabValue, setTabValue] = useState(0);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  
  // Season state
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState<string>('');
  const [seasonsLoading, setSeasonsLoading] = useState(true);
 
  // Load seasons on mount
  useEffect(() => {
    const loadSeasons = async () => {
      try {
        logMatches('Loading seasons...');
        const serviceFactory = new ServiceFactory(supabase);
        const historicalDataService = serviceFactory.getHistoricalDataService();
        const allSeasons = await historicalDataService.getSeasons();
        logMatches('Loaded seasons', allSeasons);
        const activeSeasons = (allSeasons || []).filter((s: Season) => s.is_active);
        setSeasons(activeSeasons);
        
        // Default to newest active season
        const defaultSeason = activeSeasons[0];
        logMatches('Default active season detected', defaultSeason);
        if (defaultSeason) setSelectedSeasonId(defaultSeason.id);
      } catch (err) {
        logMatches('Error loading seasons', err);
      } finally {
        setSeasonsLoading(false);
      }
    };
    
    loadSeasons();
  }, [supabase]);

  // Use the custom hook to fetch matches data
  const { 
    loading: isLoading, 
    error,
    matches = []
  } = usePlayerMatches(player?.id, selectedSeasonId);

  // Filter matches into upcoming and completed lists
  const upcomingMatches = useMemo(() => {
    const filtered = matches.filter(m => m.status === MatchStatus.Scheduled || m.status === MatchStatus.InProgress || m.status === MatchStatus.Upcoming);
    // Sort by date ascending (closest first)
    return filtered.sort((a, b) => a.date.localeCompare(b.date));
  }, [matches]);

  const completedMatches = useMemo(() => {
    const filtered = matches.filter(m => m.status === MatchStatus.Completed);
    // Sort by date descending (most recent first)
    return filtered.sort((a, b) => b.date.localeCompare(a.date));
  }, [matches]);

  // Transform the matches data with proper typing
  const transformedUpcomingMatches = useMemo(() => 
    transformMatchList(upcomingMatches), 
    [upcomingMatches]
  );

  const transformedCompletedMatches = useMemo(() => 
    transformMatchList(completedMatches), 
    [completedMatches]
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

  // Batch-fetch opponent contact info (single query for all opponents)
  const allOpponentIds = useMemo(() =>
    [...transformedUpcomingMatches, ...transformedCompletedMatches]
      .map(m => m.opponent_id)
      .filter((id): id is string => Boolean(id)),
    [transformedUpcomingMatches, transformedCompletedMatches]
  );
  const opponentContacts = useOpponentContacts(allOpponentIds);

  // Debug logs
  useEffect(() => {
    if (filteredUpcomingMatches.length > 0) {
      logMatches('Filtered upcoming matches', filteredUpcomingMatches);
    }
    if (filteredCompletedMatches.length > 0) {
      logMatches('Filtered completed matches', filteredCompletedMatches);
    }
  }, [filteredUpcomingMatches, filteredCompletedMatches, logMatches]);
  
  const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(event.target.value);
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
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <Box mb={{ xs: 2, sm: 3 }}>
        <Typography 
          variant="h4" 
          gutterBottom
          sx={{ fontSize: { xs: '1.5rem', sm: '2rem', md: '2.125rem' } }}
        >
          My Matches
        </Typography>
        
        {/* Season Selector */}
        <FormControl fullWidth sx={{ mb: 2 }}>
          <InputLabel>Season</InputLabel>
          <Select
            value={selectedSeasonId}
            label="Season"
            onChange={(e) => setSelectedSeasonId(e.target.value)}
            disabled={seasonsLoading}
            size="small"
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        
        {/* Search Field */}
        <TextField
          fullWidth
          variant="outlined"
          placeholder="Search matches by team or course..."
          value={searchQuery}
          onChange={handleSearchChange}
          sx={{ mb: { xs: 2, sm: 3 } }}
          size="small"
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <Search />
              </InputAdornment>
            ),
          }}
        />

        <Tabs 
          value={tabValue} 
          onChange={handleTabChange} 
          sx={{ mb: 2 }}
          variant="fullWidth"
        >
          <Tab label={`Upcoming (${filteredUpcomingMatches.length})`} sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }} />
          <Tab label={`Completed (${filteredCompletedMatches.length})`} sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }} />
        </Tabs>

        <TabPanel value={tabValue} index={0}>
          {filteredUpcomingMatches.length > 0 ? (
            <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }}>
              {filteredUpcomingMatches.map((match: TransformedMatch) => (
                <Grid item xs={12} sm={6} lg={4} key={match.id}>
                  <MatchCard match={match} opponentContact={match.opponent_id ? opponentContacts[match.opponent_id] : undefined} />
                </Grid>
              ))}
            </Grid>
          ) : (
            <Typography variant="body2" color="text.secondary">No upcoming matches found</Typography>
          )}
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          {filteredCompletedMatches.length > 0 ? (
            <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }}>
              {filteredCompletedMatches.map((match: TransformedMatch) => (
                <Grid item xs={12} sm={6} lg={4} key={match.id}>
                  <MatchCard match={match} opponentContact={match.opponent_id ? opponentContacts[match.opponent_id] : undefined} />
                </Grid>
              ))}
            </Grid>
          ) : (
            <Typography variant="body2" color="text.secondary">No completed matches found</Typography>
          )}
        </TabPanel>
      </Box>
    </Box>
  );
}