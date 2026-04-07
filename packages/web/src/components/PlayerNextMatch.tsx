import React, { useEffect, useState } from 'react';
import { Card, CardContent, Typography, Box, Chip, CircularProgress, Grid, Divider, Button } from '@mui/material';
import { CalendarToday, SportsGolf, GolfCourse, Group, Face } from '@mui/icons-material';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { PlayerNextMatch } from '@saps-golf/core/types/matchInterfaces';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { ContactInfo } from './ContactInfo';
import { calculateStrokesGiven, parseDateLocal } from '@saps-golf/core';

interface OpponentContact {
  phone?: string;
  email?: string;
}

export const PlayerNextMatchComponent: React.FC = () => {
  const [nextMatch, setNextMatch] = useState<PlayerNextMatch | null>(null);
  const [opponentContact, setOpponentContact] = useState<OpponentContact | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { user, player, isLinked } = useAuth();
  const serviceFactory = useServiceFactory();
  const navigate = useNavigate();
  const logger = useDebugLogger('matches', 'PlayerNextMatch');

  useEffect(() => {
    const fetchNextMatch = async () => {
      try {
        if (!user?.id || !isLinked || !player?.id) return;
        
        setLoading(true);
        // Get the matches service from the service factory
        const matchesService = serviceFactory.getMatchesService();
        const match = await matchesService.getPlayerNextMatch(player.id);
        logger('Raw next match', match);
        if (match) {
          logger('Opponent details', {
            opponentName: match.opponent_name,
            opponentTeam: match.opponent_team_name,
          });
        }
        setNextMatch(match);
        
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
            logger('Could not fetch opponent contact info', opponentErr);
            // Don't fail the whole component if opponent info fails
          }
        }
      } catch (err) {
        logger('Error fetching next match', err);
        setError('Failed to load your next match.');
      } finally {
        setLoading(false);
      }
    };

    fetchNextMatch();
  }, [user?.id, player?.id, isLinked]);

  const navigateToMatch = () => {
    if (nextMatch?.match_id) {
      navigate(`/matchDetails/${nextMatch.match_id}`);
    }
  };

  const navigateToScorecard = () => {
    if (nextMatch?.player_match_id) {
      navigate(`/matchDetails/${nextMatch.player_match_id}/scorecard`);
    }
  };

  const handleCardClick = () => {
    navigateToMatch();
  };

  const formatTeeTime = (teeTime: string): string => {
    const [h, m] = teeTime.split(':');
    const hour = parseInt(h, 10);
    return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
  };

  const formatDate = (dateString: string) => {
    try {
      const date = parseDateLocal(dateString);
      if (!date) return dateString;
      return format(date, 'EEEE, MMMM d, yyyy');
    } catch (err) {
      logger('Error formatting date', err);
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
        <CardContent sx={{ py: 1.5 }}>
          <Typography variant="body1" fontWeight="bold">No upcoming matches scheduled</Typography>
          <Typography variant="body2" color="textSecondary">Check back later for your next match.</Typography>
          <Box sx={{ mt: 1.5 }}>
            <Button
              variant="outlined"
              size="small"
              onClick={() => navigate('/weekly-tee-sheet')}
            >
              Weekly Tee Sheet
            </Button>
          </Box>
        </CardContent>
      </Card>
    );
  }

  const strokesResult = calculateStrokesGiven(nextMatch.player_handicap, nextMatch.opponent_handicap);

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
          <Button
            variant="outlined"
            size="small"
            onClick={(e) => {
              e.stopPropagation();
              const params = new URLSearchParams();
              if ((nextMatch as any).week_number != null) {
                params.set('week', String((nextMatch as any).week_number));
              }
              if ((nextMatch as any).season_id) {
                params.set('seasonId', String((nextMatch as any).season_id));
              }
              const query = params.toString();
              navigate(query ? `/weekly-tee-sheet?${query}` : '/weekly-tee-sheet');
            }}
          >
            Tee Sheet
          </Button>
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
                {nextMatch.tee_time ? ` • ${formatTeeTime(nextMatch.tee_time)}` : ''}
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
              {strokesResult && (
                <Typography 
                  variant="body2" 
                  sx={{ 
                    color: strokesResult.isAdvantage ? 'success.main' : strokesResult.value === 0 ? 'text.primary' : 'error.main',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    mb: 0.5
                  }}
                >
                  <SportsGolf fontSize="small" sx={{ mr: 1 }} />
                  {strokesResult.label}
                </Typography>
              )}
              
              {/* Contact Information */}
              {(opponentContact?.phone || opponentContact?.email) && (
                <Box sx={{ mt: 1 }}>
                  <ContactInfo 
                    email={opponentContact.email}
                    phone={opponentContact.phone}
                    variant="body2"
                    showIcons={true}
                    direction="column"
                    spacing={0.5}
                  />
                </Box>
              )}
            </Box>
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  );
};
