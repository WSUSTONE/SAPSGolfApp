import React, { useEffect, useState } from 'react';
import { Card, CardContent, Typography, Box, Chip, CircularProgress, Button, Grid } from '@mui/material';
import { CalendarToday, Person, Flag, Waves } from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { PlayerNextMatch } from '@saps-golf/shared/types/matchInterfaces';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';

export const PlayerNextMatchComponent: React.FC = () => {
  const [nextMatch, setNextMatch] = useState<PlayerNextMatch | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user } = useAuth();
  const serviceFactory = useServiceFactory();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchNextMatch = async () => {
      try {
        if (!user?.id) return;
        
        setLoading(true);
        // Get the matches service from the service factory
        const matchesService = serviceFactory.getMatchesService();
        const match = await matchesService.getPlayerNextMatch(user.id);
        setNextMatch(match);
      } catch (err) {
        console.error('Error fetching next match:', err);
        setError('Failed to load your next match.');
      } finally {
        setLoading(false);
      }
    };

    fetchNextMatch();
  }, [user?.id, serviceFactory]);

  const navigateToMatch = () => {
    if (nextMatch?.match_id) {
      navigate(`/matchDetails/${nextMatch.match_id}`);
    }
  };

  const formatDate = (dateString: string) => {
    try {
      const date = new Date(dateString);
      return format(date, 'EEEE, MMMM d, yyyy');
    } catch (err) {
      return dateString;
    }
  };

  const getStatusChip = (status: string) => {
    if (status === 'in_progress') {
      return <Chip label="IN PROGRESS" color="error" size="small" sx={{ fontWeight: 'bold' }} />;
    }
    return <Chip label="UPCOMING" color="primary" size="small" sx={{ fontWeight: 'bold' }} />;
  };

  if (loading) {
    return (
      <Card sx={{ mb: 3, height: '100%', display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <CircularProgress />
      </Card>
    );
  }

  if (error) {
    return (
      <Card sx={{ mb: 3, height: '100%' }}>
        <CardContent>
          <Typography variant="h6" color="error">{error}</Typography>
        </CardContent>
      </Card>
    );
  }

  if (!nextMatch) {
    return (
      <Card sx={{ mb: 3, height: '100%' }}>
        <CardContent>
          <Typography variant="h6">No upcoming matches scheduled</Typography>
          <Typography variant="body2" color="textSecondary">Check back later for your next match.</Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card sx={{ mb: 3, height: '100%' }}>
      <CardContent>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h5" component="div">Your Next Match</Typography>
          {getStatusChip(nextMatch.status)}
        </Box>

        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Box mb={2}>
              <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <CalendarToday fontSize="small" sx={{ mr: 1 }} />
                {formatDate(nextMatch.date)}
              </Typography>
              <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <Flag fontSize="small" sx={{ mr: 1 }} />
                {nextMatch.course_name}
              </Typography>
              <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <Waves fontSize="small" sx={{ mr: 1 }} />
                {nextMatch.nine_played || 'Not specified'} Nine
                {nextMatch.tee_time ? ` • ${nextMatch.tee_time}` : ''}
              </Typography>
            </Box>
          </Grid>

          <Grid item xs={12} md={6}>
            <Box mb={2} sx={{ borderLeft: { md: '1px solid #e0e0e0' }, pl: { md: 2 } }}>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                  {nextMatch.team_name || 'Your Team'}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Person fontSize="small" sx={{ mr: 1 }} />
                <Typography variant="body2">
                  You ({nextMatch.player_handicap !== null ? `HCP: ${nextMatch.player_handicap}` : 'No HCP'})
                </Typography>
              </Box>
              <Typography variant="body1" sx={{ mt: 1 }}>vs</Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', mt: 0.5 }}>
                <Typography variant="body1" sx={{ fontWeight: 'bold' }}>
                  {nextMatch.opponent_team_name || 'Opponent Team'}
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Person fontSize="small" sx={{ mr: 1 }} />
                <Typography variant="body2">
                  {nextMatch.opponent_name || 'TBD'}
                  {nextMatch.opponent_handicap !== null ? ` (HCP: ${nextMatch.opponent_handicap})` : ''}
                </Typography>
              </Box>
            </Box>
          </Grid>
        </Grid>

        <Box display="flex" justifyContent="flex-end" mt={2}>
          <Button 
            variant="contained" 
            color="primary" 
            onClick={navigateToMatch}
          >
            {nextMatch.status === 'in_progress' ? 'Continue Match' : 'View Match Details'}
          </Button>
        </Box>
      </CardContent>
    </Card>
  );
};
