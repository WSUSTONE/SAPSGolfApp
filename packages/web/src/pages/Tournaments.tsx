import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Grid,
  Card,
  CardContent,
  CardActionArea,
  Chip,
  CircularProgress,
  Divider,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  InputAdornment,
  IconButton
} from '@mui/material';
import {
  Event as EventIcon,
  Search as SearchIcon,
  DateRange as DateIcon,
  Place as PlaceIcon,
  EmojiEvents as TrophyIcon
} from '@mui/icons-material';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import { Tournament, ScoringTypeLabels } from '../types/tournament';

const Tournaments = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [filteredTournaments, setFilteredTournaments] = useState<Tournament[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [seasonFilter, setSeasonFilter] = useState<string>('all');
  const [seasons, setSeasons] = useState<{ id: string; name: string }[]>([]);

  // Fetch tournaments data
  useEffect(() => {
    const fetchTournaments = async () => {
      setLoading(true);
      try {
        // Get all tournaments with their season and course names
        const { data, error } = await supabase
          .from('tournaments')
          .select(`
            *,
            seasons:season_id (name),
            courses:course_id (name)
          `)
          .order('start_date', { ascending: false });

        if (error) throw error;
        setTournaments(data || []);
        setFilteredTournaments(data || []);

        // Get all seasons for filtering
        const { data: seasonsData, error: seasonsError } = await supabase
          .from('seasons')
          .select('id, name')
          .order('name');
        
        if (seasonsError) throw seasonsError;
        setSeasons(seasonsData || []);
      } catch (error) {
        console.error('Error fetching tournaments:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTournaments();
  }, []);

  // Filter tournaments based on search query and filters
  useEffect(() => {
    let result = [...tournaments];
    
    // Filter by status
    if (statusFilter !== 'all') {
      result = result.filter(tournament => tournament.status === statusFilter);
    }
    
    // Filter by season
    if (seasonFilter !== 'all') {
      result = result.filter(tournament => tournament.season_id === seasonFilter);
    }
    
    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(tournament => 
        tournament.name.toLowerCase().includes(query) ||
        tournament.description?.toLowerCase().includes(query) ||
        (tournament.seasons?.name && tournament.seasons.name.toLowerCase().includes(query)) ||
        (tournament.courses?.name && tournament.courses.name.toLowerCase().includes(query))
      );
    }
    
    setFilteredTournaments(result);
  }, [tournaments, searchQuery, statusFilter, seasonFilter]);

  const handleTournamentClick = (id: string) => {
    navigate(`/tournaments/${id}`);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getStatusChipColor = (status: Tournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'info';
      case 'in_progress':
        return 'warning';
      case 'completed':
        return 'success';
      default:
        return 'default';
    }
  };

  const getStatusLabel = (status: Tournament['status']) => {
    switch (status) {
      case 'scheduled':
        return 'Scheduled';
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '80vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Typography variant="h5" component="h1" gutterBottom>
        Tournaments
      </Typography>

      <Paper elevation={2} sx={{ p: 2, mb: 3 }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={4}>
            <TextField
              fullWidth
              variant="outlined"
              placeholder="Search tournaments..."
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
          </Grid>
          <Grid item xs={6} sm={3} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel id="status-filter-label">Status</InputLabel>
              <Select
                labelId="status-filter-label"
                value={statusFilter}
                label="Status"
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <MenuItem value="all">All Statuses</MenuItem>
                <MenuItem value="scheduled">Scheduled</MenuItem>
                <MenuItem value="in_progress">In Progress</MenuItem>
                <MenuItem value="completed">Completed</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={6} sm={3} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel id="season-filter-label">Season</InputLabel>
              <Select
                labelId="season-filter-label"
                value={seasonFilter}
                label="Season"
                onChange={(e) => setSeasonFilter(e.target.value)}
              >
                <MenuItem value="all">All Seasons</MenuItem>
                {seasons.map(season => (
                  <MenuItem key={season.id} value={season.id}>{season.name}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {filteredTournaments.length > 0 ? (
        <Grid container spacing={3}>
          {filteredTournaments.map((tournament) => (
            <Grid item xs={12} sm={6} md={4} key={tournament.id}>
              <Card 
                elevation={3} 
                sx={{ 
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 6
                  }
                }}
              >
                <CardActionArea 
                  onClick={() => handleTournamentClick(tournament.id)}
                  sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
                >
                  <CardContent sx={{ flexGrow: 1, pb: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                      <Typography variant="h6" component="h2" sx={{ 
                        display: 'flex', 
                        alignItems: 'center',
                        fontSize: '1.1rem'
                      }}>
                        <EventIcon sx={{ mr: 1, color: 'primary.main' }} />
                        {tournament.name}
                      </Typography>
                      <Chip
                        label={getStatusLabel(tournament.status)}
                        color={getStatusChipColor(tournament.status) as any}
                        size="small"
                      />
                    </Box>
                    
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      {tournament.seasons?.name}
                    </Typography>
                    
                    <Divider sx={{ my: 1.5 }} />
                    
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mt: 1.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <DateIcon sx={{ mr: 1, fontSize: '1rem', color: 'text.secondary' }} />
                        <Typography variant="body2">
                          {formatDate(tournament.start_date)} - {formatDate(tournament.end_date)}
                        </Typography>
                      </Box>
                      
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <TrophyIcon sx={{ mr: 1, fontSize: '1rem', color: 'text.secondary' }} />
                        <Typography variant="body2">
                          {ScoringTypeLabels[tournament.scoring_type]}
                        </Typography>
                      </Box>
                      
                      {tournament.courses?.name && (
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <PlaceIcon sx={{ mr: 1, fontSize: '1rem', color: 'text.secondary' }} />
                          <Typography variant="body2" noWrap>
                            {tournament.courses.name}
                          </Typography>
                        </Box>
                      )}
                    </Box>
                  </CardContent>
                </CardActionArea>
              </Card>
            </Grid>
          ))}
        </Grid>
      ) : (
        <Paper elevation={2} sx={{ p: 4, textAlign: 'center' }}>
          <Typography variant="body1">
            No tournaments found matching your criteria.
          </Typography>
          {(searchQuery || statusFilter !== 'all' || seasonFilter !== 'all') && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Try adjusting your filters or search query.
            </Typography>
          )}
        </Paper>
      )}
    </Box>
  );
};

export default Tournaments;
