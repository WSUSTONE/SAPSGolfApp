import { useState, useEffect } from 'react';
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
  Button
} from '@mui/material';
import {
  Event as EventIcon,
  Search as SearchIcon,
  DateRange as DateIcon,
  Place as PlaceIcon,
  EmojiEvents as TrophyIcon,
  AppRegistration as SignupIcon
} from '@mui/icons-material';
import { AdminService } from '@saps-golf/core/services/adminService';
import { Tournament, ScoringTypeLabels, computeTournamentStatus, parseDateLocal } from '@saps-golf/core';
import { useSupabase } from '../contexts/SupabaseContext';
import MainHero from '../components/common/MainHero';

const Tournaments = () => {
  const supabase = useSupabase();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [filteredTournaments, setFilteredTournaments] = useState<Tournament[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    const fetchTournaments = async () => {
      try {
        setLoading(true);
        const adminService = new AdminService(supabase);
        const result = await adminService.getTournaments();

        if (result.success && result.data) {
          // Explicitly cast to the imported Tournament type
          // Filter out test tournaments for non-admin users
          const tournamentsData = (result.data as Tournament[]).filter(t => !t.is_test);
          setTournaments(tournamentsData);
          setFilteredTournaments(tournamentsData);
        } else {
          throw result.error || new Error('Failed to fetch tournaments.');
        }
      } catch (error) {
        console.error('Error fetching tournaments:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTournaments();
  }, []);

  // Filter tournaments based on search query and status
  useEffect(() => {
    let result = [...tournaments];
    
    // Filter by status
    if (statusFilter !== 'all') {
      result = result.filter(tournament => {
        const s = tournament.status === 'completed'
          ? 'completed'
          : computeTournamentStatus(tournament.start_date, tournament.end_date);
        return s === statusFilter;
      });
    }
    
    // Filter by search query
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(tournament => 
        tournament.name.toLowerCase().includes(query) ||
        (tournament.description && tournament.description.toLowerCase().includes(query))
      );
    }
    
    setFilteredTournaments(result);
  }, [tournaments, statusFilter, searchQuery]);

  const handleTournamentClick = (id: string) => {
    navigate(`/tournaments/${id}`);
  };

  const formatDate = (dateString: string) => {
    const date = parseDateLocal(dateString);
    if (!date) return dateString;
    return date.toLocaleDateString(undefined, {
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
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      <MainHero
        title="Tournaments"
        subtitle={`${filteredTournaments.length} ${filteredTournaments.length === 1 ? 'tournament' : 'tournaments'} available`}
        customActions={
          <Button
            variant="contained"
            color="secondary"
            startIcon={<SignupIcon />}
            onClick={() => navigate('/tournament-signup')}
            sx={{ textTransform: 'none' }}
          >
            Tournament Signup
          </Button>
        }
      />

      <Paper elevation={2} sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Grid container spacing={{ xs: 1, sm: 2 }} alignItems="center">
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
                <MenuItem value="all">All</MenuItem>
                <MenuItem value="scheduled">Scheduled</MenuItem>
                <MenuItem value="in_progress">In Progress</MenuItem>
                <MenuItem value="completed">Completed</MenuItem>
              </Select>
            </FormControl>
          </Grid>
        </Grid>
      </Paper>

      {filteredTournaments.length > 0 ? (
        <Grid container spacing={{ xs: 1.5, sm: 2 }}>
          {filteredTournaments.map((tournament) => (
            <Grid item xs={12} sm={6} md={4} key={tournament.id}>
              {(() => {
                // DB status wins when explicitly set to completed; otherwise derive from dates
                const computedStatus = tournament.status === 'completed'
                  ? 'completed'
                  : computeTournamentStatus(tournament.start_date, tournament.end_date);
                return (
              <Card
                elevation={3}
                sx={{
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'transform 0.2s, box-shadow 0.2s',
                  '&:hover': {
                    transform: 'translateY(-4px)',
                    boxShadow: 6,
                  },
                }}
              >
                <CardActionArea
                  onClick={() => handleTournamentClick(tournament.id)}
                  sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
                >
                  <CardContent sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', gap: { xs: 1, sm: 1.5 }, p: { xs: 1.5, sm: 2 } }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', minWidth: 0, flex: 1 }}>
                        <EventIcon sx={{ mr: 0.5, color: 'primary.main', fontSize: { xs: 20, sm: 24 } }} />
                        <Typography
                          variant="h6"
                          component="h2"
                          sx={{ fontSize: { xs: '0.9rem', sm: '1.1rem' }, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                        >
                          {tournament.name}
                        </Typography>
                      </Box>
                      <Chip
                        label={getStatusLabel(computedStatus)}
                        color={getStatusChipColor(computedStatus) as any}
                        size="small"
                        sx={{ alignSelf: 'flex-start' }}
                      />
                    </Box>

                    <Box>
                      <Typography variant="caption" color="text.secondary">
                        Season
                      </Typography>
                      <Typography variant="body2">{tournament.season?.name || 'Not assigned'}</Typography>
                    </Box>

                    <Divider />

                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <DateIcon sx={{ mr: 0.5, fontSize: { xs: '0.875rem', sm: '1rem' }, color: 'text.secondary' }} />
                        <Typography variant="body2" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                          {formatDate(tournament.start_date)} – {formatDate(tournament.end_date)}
                        </Typography>
                      </Box>

                      {(tournament as any).is_registration_open && (tournament as any).registration_deadline && (
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <SignupIcon sx={{ mr: 0.5, fontSize: { xs: '0.875rem', sm: '1rem' }, color: 'success.main' }} />
                          <Typography variant="body2" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' }, color: 'success.main' }}>
                            Signup by {formatDate((tournament as any).registration_deadline)}
                          </Typography>
                        </Box>
                      )}

                      {(tournament as any).format_subtype !== 'team_cup_play' && (
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <TrophyIcon sx={{ mr: 0.5, fontSize: { xs: '0.875rem', sm: '1rem' }, color: 'text.secondary' }} />
                          <Typography variant="body2" sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                            {tournament.scoring_type
                              ? ScoringTypeLabels[tournament.scoring_type as keyof typeof ScoringTypeLabels]
                              : 'Unknown format'}
                          </Typography>
                        </Box>
                      )}

                      {tournament.course && (tournament as any).format_subtype !== 'team_cup_play' && (
                        <Box sx={{ display: 'flex', alignItems: 'center' }}>
                          <PlaceIcon sx={{ mr: 0.5, fontSize: { xs: '0.875rem', sm: '1rem' }, color: 'text.secondary' }} />
                          <Typography variant="body2" noWrap sx={{ fontSize: { xs: '0.75rem', sm: '0.875rem' } }}>
                            {tournament.course.name}
                          </Typography>
                        </Box>
                      )}
                    </Box>

                    {tournament.description && (
                      <>
                        <Divider />
                        <Box sx={{ fontSize: { xs: '0.75rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                          {tournament.description.split('\n').map((line, i) => {
                            const isBullet = /^[-*•]\s+/.test(line);
                            const text = isBullet ? line.replace(/^[-*•]\s+/, '') : line;
                            return isBullet ? (
                              <Box key={i} sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5 }}>
                                <Typography component="span" sx={{ fontSize: 'inherit', lineHeight: 1.5, flexShrink: 0 }}>•</Typography>
                                <Typography component="span" sx={{ fontSize: 'inherit', lineHeight: 1.5 }}>{text}</Typography>
                              </Box>
                            ) : (
                              <Typography key={i} component="p" sx={{ fontSize: 'inherit', lineHeight: 1.5, m: 0 }}>{text || '\u00A0'}</Typography>
                            );
                          })}
                        </Box>
                      </>
                    )}
                  </CardContent>
                </CardActionArea>
              </Card>
                );
              })()}
            </Grid>
          ))}
        </Grid>
      ) : (
        <Paper elevation={2} sx={{ p: { xs: 2, sm: 4 }, textAlign: 'center' }}>
          <Typography variant="body1">
            No tournaments found matching your criteria.
          </Typography>
          {(searchQuery || statusFilter !== 'all') && (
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
