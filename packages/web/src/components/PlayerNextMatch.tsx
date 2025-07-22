import React, { useEffect, useState } from 'react';
import { Card, CardContent, Typography, Box, Chip, CircularProgress, Grid, Divider, Button } from '@mui/material';
import { CalendarToday, SportsGolf, Phone, Email, GolfCourse, Group, Face } from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { PlayerNextMatch } from '@saps-golf/shared/types/matchInterfaces';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';

interface OpponentContact {
  phone?: string;
  email?: string;
}

export const PlayerNextMatchComponent: React.FC = () => {
  const [nextMatch, setNextMatch] = useState<PlayerNextMatch | null>(null);
  const [opponentContact, setOpponentContact] = useState<OpponentContact | null>(null);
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
        console.warn('Fetching opponent contact info for match:', match);
        // Fetch opponent contact information if opponent exists
        if (match?.opponent_id) {
          try {
            const playerRepo = serviceFactory.getPlayerRepository();
            const opponent = await playerRepo.getPlayerById(match.opponent_id);
            if (opponent) {
              setOpponentContact({
                phone: opponent.phone || undefined,
                email: opponent.email || undefined
              });
            }
          } catch (opponentErr) {
            console.warn('Could not fetch opponent contact info:', opponentErr);
            // Don't fail the whole component if opponent info fails
          }
        }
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

  const navigateToScorecard = () => {
    if (nextMatch?.match_id) {
      navigate(`/matchDetails/${nextMatch.match_id}/scorecard?player=${user?.id}`);
    }
  };

  const handleCardClick = () => {
    navigateToMatch();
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
      return <Chip label="In Progress" color="primary" size="small" variant="outlined"/>;
    } else if (status === 'scheduled') {
      return <Chip label="Scheduled" color="warning" size="small" variant="outlined" />;
    } else if (status === 'upcoming') {
      return <Chip label="Upcoming" color="warning" size="small" variant="outlined" />;
    } else {
      return <Chip label="Unknown" color="default" size="small" />;
    }
  };

  const calculateStrokesGiven = (playerHcp: number, opponentHcp: number) => {
    // Opponent receives strokes if their handicap is higher than player's
    // Return the difference (positive means opponent receives strokes, negative means opponent gives strokes)
    return opponentHcp - playerHcp;
  };

  const getStrokesGivenColor = (strokesGiven: number) => {
    if (strokesGiven > 0) return 'error.main'; // Red for positive (giving strokes - disadvantage)
    if (strokesGiven < 0) return 'success.main'; // Green for negative (receiving strokes - advantage)
    return 'text.primary'; // Default for zero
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

  const strokesGiven = calculateStrokesGiven(nextMatch.player_handicap, nextMatch.opponent_handicap);

  return (
    <Card 
      sx={{ 
        mb: 3, 
        height: '100%', 
        cursor: 'pointer',
        '&:hover': {
          boxShadow: 4,
          transform: 'translateY(-2px)',
          transition: 'all 0.2s ease-in-out'
        }
      }}
      onClick={handleCardClick}
    >
      <CardContent>
        <Box display="flex" justifyContent="flex-start" alignItems="center" gap={1} mb={2}>
          {getStatusChip(nextMatch.status)}
          {nextMatch.status === 'in_progress' && (
            <Button 
              variant="outlined" 
              size="small"
              color="primary"
              onClick={(e) => {
                e.stopPropagation();
                navigateToScorecard();
              }}
            >
              Scorecard
            </Button>
          )}
        </Box>

        <Grid container spacing={2}>
          {/* Match Details */}
          <Grid item xs={12} md={6}>
            <Box mb={2}>
              <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <CalendarToday fontSize="small" sx={{ mr: 1 }} />
                {formatDate(nextMatch.date)}
                {nextMatch.tee_time ? ` • ${nextMatch.tee_time}` : ''}
              </Typography>
              <Typography variant="body2" color="textSecondary" component="div" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <GolfCourse fontSize="small" sx={{ mr: 1 }} />
                {nextMatch.course_name}
                {nextMatch.nine_played && (
                  <Chip 
                    label={nextMatch.nine_played === 'front' ? 'Front 9' : 'Back 9'}
                    size="small"
                    color={nextMatch.nine_played === 'front' ? 'primary' : 'secondary'}
                    variant="outlined"
                    sx={{ ml: 1 }}
                  />
                )}
              </Typography>
              
              <Divider sx={{ my: 1 }} />
              
              <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <Group fontSize="small" sx={{ mr: 1 }} />
                {nextMatch.opponent_team_name || 'Opponent Team'}
              </Typography>
              <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <Face fontSize="small" sx={{ mr: 1 }} />
                {nextMatch.opponent_name || 'TBD'}
                {nextMatch.opponent_handicap !== null ? ` (HCP: ${nextMatch.opponent_handicap})` : ''}
              </Typography>
              
              {/* Strokes Given */}
              {strokesGiven !== null && (
                <Typography 
                  variant="body2" 
                  sx={{ 
                    color: getStrokesGivenColor(strokesGiven),
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    mb: 0.5
                  }}
                >
                  <SportsGolf fontSize="small" sx={{ mr: 1 }} />
                  {strokesGiven > 0 ? `Giving ${strokesGiven}` : strokesGiven < 0 ? `Receiving ${Math.abs(strokesGiven)}` : 'Even'} strokes
                </Typography>
              )}
              
              {/* Contact Information */}
              {opponentContact?.phone && (
                <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                  <Phone fontSize="small" sx={{ mr: 1 }} />
                  {opponentContact.phone}
                </Typography>
              )}
              {opponentContact?.email && (
                <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center' }}>
                  <Email fontSize="small" sx={{ mr: 1 }} />
                  {opponentContact.email}
                </Typography>
              )}
            </Box>
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  );
};
