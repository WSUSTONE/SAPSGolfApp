import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useSupabase } from '../contexts/SupabaseContext';
import { Season, PlayerProfile, PlayerSeasonStats, CompletedMatch } from '@saps-golf/shared';
import { ServiceFactory } from '@saps-golf/shared';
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

interface StatCardProps {
  title: string;
  value: string | number;
  icon?: React.ReactNode;
}

const StatCard = ({ title, value, icon }: StatCardProps) => (
  <Box sx={{ p: 1 }}>
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
          {icon && <Box sx={{ mr: 1, color: 'primary.main' }}>{icon}</Box>}
          <Typography variant="subtitle2" color="text.secondary">
            {title}
          </Typography>
        </Box>
        <Typography variant="h5" component="div">
          {value}
        </Typography>
      </CardContent>
    </Card>
  </Box>
);

const PlayerDetails: React.FC = () => {
  const navigate = useNavigate();
  const { playerId } = useParams<{ playerId: string }>();
  const supabase = useSupabase();
  const [playerService] = useState(() => {
    const factory = new ServiceFactory(supabase);
    return factory.getPlayerService();
  });
  
  // State
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<string | null>(null);
  const [seasonStats, setSeasonStats] = useState<PlayerSeasonStats | null>(null);
  const [currentSeasonStats, setCurrentSeasonStats] = useState<PlayerSeasonStats | null>(null);
  const [matchHistory, setMatchHistory] = useState<CompletedMatch[]>([]);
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
        console.error('Error loading player data:', error);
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
      setMatchHistory(matches);
    } catch (error) {
      console.error('Error loading season data:', error);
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
    <Box sx={{ p: { xs: 1, sm: 2 } }}>
      {/* Header with Back Button */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <Button 
          startIcon={<BackIcon />} 
          variant="outlined" 
          onClick={handleBack}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h5" component="h1">
          Player Details
        </Typography>
      </Box>

      {/* Player Profile Card */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <Avatar sx={{ width: 64, height: 64, mr: 2, bgcolor: 'primary.main' }}>
            <PersonIcon fontSize="large" />
          </Avatar>
          <Box>
            <Typography variant="h5">{profile.name}</Typography>
            <Box sx={{ mt: 1 }}>
              <ContactInfo 
                email={profile.email}
                phone={profile.phone}
                variant="body1"
                showIcons={true}
                direction="column"
                spacing={0.5}
              />
            </Box>
          </Box>
          <Box sx={{ ml: 'auto' }}>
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
      <Paper sx={{ p: 2, mb: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="subtitle1" sx={{ mr: 2 }}>Season:</Typography>
          <Select
            value={selectedSeason || ''}
            onChange={handleSeasonChange}
            size="small"
            sx={{ minWidth: 200 }}
            disabled={refreshing || seasons.length === 0}
          >
            {seasons.map((season) => (
              <MenuItem key={season.id} value={season.id}>
                {season.name} {season.is_active && '(Current)'}
              </MenuItem>
            ))}
          </Select>
          {refreshing && <CircularProgress size={20} sx={{ ml: 2 }} />}
        </Box>
      </Paper>

      {/* Season Stats */}
      {stats ? (
        <>
          <Typography variant="h6" sx={{ mb: 2 }}>Statistics</Typography>
          <Grid container spacing={2} sx={{ mb: 3 }}>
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
      <Typography variant="h6" sx={{ mb: 2 }}>Match History</Typography>
      {matchHistory.length > 0 ? (
        <TableContainer component={Paper} sx={{ mb: 3 }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Date</TableCell>
                <TableCell>Course</TableCell>
                <TableCell>Opponent</TableCell>
                <TableCell align="right">Gross</TableCell>
                <TableCell align="right">Net</TableCell>
                <TableCell align="right">Points</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {matchHistory.map((match) => (
                <TableRow key={match.match_id} hover>
                  <TableCell>
                    {format(new Date(match.date), 'MMM d, yyyy')}
                  </TableCell>
                  <TableCell>{match.course_name}</TableCell>
                  <TableCell>{match.opponent_name}</TableCell>
                  <TableCell align="right">{match.player_gross_score}</TableCell>
                  <TableCell align="right">{match.player_net_score}</TableCell>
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
