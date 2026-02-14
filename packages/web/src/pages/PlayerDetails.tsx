import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useServiceFactory } from '../hooks/useServiceFactory';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { Season, PlayerProfile, PlayerSeasonStats } from '@saps-golf/shared';
import { ContactInfo } from '../components/ContactInfo';
import {
  Box,
  Typography,
  CircularProgress,
  Card,
  CardContent,
  Paper,
  Avatar,
  Grid,
  Select,
  MenuItem,
  SelectChangeEvent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  Divider,
  Alert,
  Chip
} from '@mui/material';
import {
  PersonOutline as PersonIcon,
  KeyboardArrowLeft as BackIcon,
  EmojiEvents as TrophyIcon,
  SportsTennis as GolfIcon,
  Timeline as ChartIcon,
  CalendarToday as CalendarIcon
} from '@mui/icons-material';
import { format } from 'date-fns';

type MatchHistoryRow = {
  match_id: string;
  date: string;
  course_name?: string | null;
  opponent_name?: string | null;
  player_gross_score?: number | null;
  player_net_score?: number | null;
  player_points?: number | null;
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
}

const StatCard = ({ title, value, icon }: StatCardProps) => (
  <Card sx={{ height: '100%' }}>
    <CardContent sx={{ p: { xs: 1.5, sm: 2 }, '&:last-child': { pb: { xs: 1.5, sm: 2 } } }}>
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
        {icon && <Box sx={{ mr: 0.5, color: 'primary.main', fontSize: { xs: 18, sm: 24 } }}>{icon}</Box>}
        <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: { xs: '0.7rem', sm: '0.875rem' } }}>
          {title}
        </Typography>
      </Box>
      <Typography variant="h5" component="div" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
        {value}
      </Typography>
    </CardContent>
  </Card>
);

const PlayerDetails: React.FC = () => {
  const navigate = useNavigate();
  const { playerId } = useParams<{ playerId: string }>();
  const serviceFactory = useServiceFactory();
  const log = useDebugLogger('core', 'PlayerDetails');
  const playerService = useMemo(() => serviceFactory.getPlayerService(), [serviceFactory]);
  
  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string | null>(null);
  const [seasonStats, setSeasonStats] = useState<PlayerSeasonStats | null>(null);
  const [currentSeasonStats, setCurrentSeasonStats] = useState<PlayerSeasonStats | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchHistoryRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Load player data
  useEffect(() => {
    const loadPlayerData = async () => {
      if (!playerId) {
        setError('Player ID is required');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // Fetch player data using available PlayerRepository methods
        // Note: PlayerRepository is returned by getPlayerService() until PlayerService is implemented
        const [playerProfile, playerSeasons] = await Promise.all([
          playerService.getPlayerById(playerId),
          [] // TODO: Add seasons fetching when method is available
        ]);
        
        setProfile(playerProfile);
        setSeasons(playerSeasons);
        setSelectedSeason(null);
        setSeasonStats(null);
        setCurrentSeasonStats(null);
        setMatchHistory([]);
      } catch (error: any) {
        log('Error loading player data:', error);
        setError(error.message || 'Failed to load player data');
      } finally {
        setLoading(false);
      }
    };

    loadPlayerData();
  }, [playerId, playerService]);

  // Handle season selection change
  const handleSeasonChange = async (event: SelectChangeEvent) => {
    const newSeasonId = event.target.value;
    setSelectedSeason(newSeasonId);
    
    if (!playerId || !newSeasonId) return;
    
    try {
      setRefreshing(true);
      
      // Fetch season-specific data
      const [stats, matches] = await Promise.all([
        playerService.getPlayerSeasonStats(playerId, newSeasonId),
        playerService.getPlayerMatchHistory(playerId)
      ]);
      
      setSeasonStats(stats);
      setMatchHistory(matches as unknown as MatchHistoryRow[]);
    } catch (error) {
      log('Error loading season data:', error);
    } finally {
      setRefreshing(false);
    }
  };

  // Navigate to match details
  const handleViewMatch = (matchId: string) => {
    navigate(`/matches/${matchId}`);
  };

  // Handle back navigation
  const handleBack = () => {
    navigate(-1);
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '200px' }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error || !profile) {
    return (
      <Box sx={{ p: 2 }}>
        <Alert severity="error">
          {error || 'Player not found'}
        </Alert>
        <Box sx={{ mt: 2 }}>
          <Button 
            startIcon={<BackIcon />} 
            variant="outlined" 
            onClick={handleBack}
          >
            Go Back
          </Button>
        </Box>
      </Box>
    );
  }

  const stats = seasonStats || currentSeasonStats;

  return (
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
      {/* Header with Back Button */}
      <Box sx={{ 
        display: 'flex', 
        flexDirection: { xs: 'column', sm: 'row' },
        alignItems: { xs: 'flex-start', sm: 'center' }, 
        gap: { xs: 1, sm: 2 },
        mb: { xs: 2, sm: 3 } 
      }}>
        <Button 
          startIcon={<BackIcon />} 
          variant="outlined" 
          onClick={handleBack}
          size="small"
        >
          Back
        </Button>
        <Typography variant="h5" component="h1" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>
          Player Details
        </Typography>
      </Box>

      {/* Player Profile Card */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, alignItems: { xs: 'flex-start', sm: 'center' }, mb: 2, gap: { xs: 1, sm: 0 } }}>
          <Box sx={{ display: 'flex', alignItems: 'center', width: { xs: '100%', sm: 'auto' } }}>
            <Avatar sx={{ width: { xs: 48, sm: 64 }, height: { xs: 48, sm: 64 }, mr: 2, bgcolor: 'primary.main' }}>
              <PersonIcon sx={{ fontSize: { xs: 28, sm: 36 } }} />
            </Avatar>
            <Box sx={{ flex: 1 }}>
              <Typography variant="h5" sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' } }}>{profile.name}</Typography>
              <Box sx={{ mt: 0.5 }}>
                <ContactInfo 
                  email={profile.email}
                  phone={profile.phone}
                  variant="body2"
                  showIcons={true}
                  direction="column"
                  spacing={0.25}
                />
              </Box>
            </Box>
            <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
              <Chip 
                label={profile.is_active ? 'Active' : 'Inactive'} 
                color={profile.is_active ? 'success' : 'default'} 
                size="small"
              />
            </Box>
          </Box>
          <Box sx={{ ml: 'auto', display: { xs: 'none', sm: 'block' } }}>
            <Chip 
              label={profile.is_active ? 'Active' : 'Inactive'} 
              color={profile.is_active ? 'success' : 'default'} 
              size="small"
            />
          </Box>
        </Box>
        
        <Divider sx={{ my: 2 }} />
        
        <Grid container spacing={2}>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Index</Typography>
            <Typography variant="body1">{profile.index?.toFixed(1) || 'N/A'}</Typography>
          </Grid>
          <Grid item xs={12} sm={6}>
            <Typography variant="subtitle2" color="text.secondary">Years Active</Typography>
            <Typography variant="body1">{profile.years_active || 'N/A'}</Typography>
          </Grid>
          {profile.date_of_birth && (
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">Date of Birth</Typography>
              <Typography variant="body1">
                {format(new Date(profile.date_of_birth), 'MMMM d, yyyy')}
              </Typography>
            </Grid>
          )}
        </Grid>
      </Paper>

      {/* Season Selector */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, mb: { xs: 2, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="subtitle1" sx={{ fontSize: { xs: '0.875rem', sm: '1rem' } }}>Season:</Typography>
          <Select
            value={selectedSeason || ''}
            onChange={handleSeasonChange}
            size="small"
            sx={{ minWidth: { xs: 150, sm: 200 } }}
            disabled={refreshing || seasons.length === 0}
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active && '(Active)'}
              </MenuItem>
            ))}
          </Select>
          {refreshing && <CircularProgress size={20} sx={{ ml: 1 }} />}
        </Box>
      </Paper>

      {/* Season Stats */}
      {stats ? (
        <>
          <Typography variant="h6" sx={{ mb: { xs: 1, sm: 2 }, fontSize: { xs: '1rem', sm: '1.25rem' } }}>Statistics</Typography>
          <Grid container spacing={{ xs: 1, sm: 2 }} sx={{ mb: { xs: 2, sm: 3 } }}>
            <Grid item xs={6} sm={3}>
              <StatCard title="Total Points" value={stats.total_points.toFixed(1)} icon={<TrophyIcon />} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard title="Matches Played" value={stats.matches_played} icon={<CalendarIcon />} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard title="Avg Points/Match" value={stats.average_points.toFixed(2)} icon={<ChartIcon />} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <StatCard title="Rank" value={`#${stats.position}`} icon={<TrophyIcon />} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <StatCard title="Avg Gross Score" value={stats.average_gross_score.toFixed(1)} icon={<GolfIcon />} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <StatCard title="Avg Net Score" value={stats.average_net_score.toFixed(1)} icon={<GolfIcon />} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <StatCard 
                title="Low Net Score" 
                value={stats.low_net_score?.toFixed(1) || 'N/A'} 
                icon={<GolfIcon />} 
              />
            </Grid>
          </Grid>
        </>
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          No statistics available for the selected season
        </Alert>
      )}

      {/* Match History */}
      <Typography variant="h6" sx={{ mb: { xs: 1, sm: 2 }, fontSize: { xs: '1rem', sm: '1.25rem' } }}>Match History</Typography>
      {matchHistory.length > 0 ? (
        <TableContainer component={Paper} sx={{ mb: { xs: 2, sm: 3 }, overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>Course</TableCell>
                <TableCell>Opponent</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Gross</TableCell>
                <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>Net</TableCell>
                <TableCell align="right">Pts</TableCell>
                <TableCell align="right"></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {matchHistory.map((match) => (
                <TableRow key={match.match_id} hover>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {format(new Date(match.date), 'MMM d')}
                  </TableCell>
                  <TableCell sx={{ display: { xs: 'none', md: 'table-cell' } }}>{match.course_name}</TableCell>
                  <TableCell>{match.opponent_name}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.player_gross_score}</TableCell>
                  <TableCell align="right" sx={{ display: { xs: 'none', sm: 'table-cell' } }}>{match.player_net_score}</TableCell>
                  <TableCell align="right">{match.player_points}</TableCell>
                  <TableCell align="right">
                    <Button 
                      size="small" 
                      onClick={() => handleViewMatch(match.match_id)}
                      variant="text"
                    >
                      View
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      ) : (
        <Alert severity="info" sx={{ mb: 3 }}>
          No match history available for the selected season
        </Alert>
      )}
    </Box>
  );
};

export default PlayerDetails;
