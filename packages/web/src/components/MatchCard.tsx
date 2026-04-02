// src/components/MatchCard.tsx
import React from 'react';
import { Card, CardContent, Typography, Box, CardActionArea, Chip, Divider } from '@mui/material';
import { styled } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import {
  CalendarToday,
  GolfCourse,
  Group,
  Person,
  SportsGolf,
  Email,
  Phone
} from '@mui/icons-material';
import { MatchStatus, NinePlayed, parseDateLocal, calculateStrokesGiven } from '@saps-golf/core';
import type { OpponentContact } from '../hooks/useOpponentContacts';

interface MatchCardProps {
  match: {
    id: string;
    match_id?: string;
    player_name: string;
    player_handicap?: number;
    opponent_name: string;
    opponent_handicap?: number;
    opponent_id?: string;
    opponent_team_name?: string;
    course_name: string;
    date: string;
    tee_time: string;
    status: MatchStatus;
    player_points?: number;
    opponent_points?: number;
    player_gross_score?: number;
    opponent_gross_score?: number;
    player_net_score?: number;
    opponent_net_score?: number;
    nine_played: NinePlayed;
  };
  opponentContact?: OpponentContact;
}

const formatTeeTime = (teeTime: string): string => {
  const [h, m] = teeTime.split(':');
  const hour = parseInt(h, 10);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
};

const StyledCard = styled(Card)(({ theme }) => ({
  marginBottom: theme.spacing(2),
  borderRadius: theme.shape.borderRadius,
  boxShadow: theme.shadows[2],
  height: '100%',
}));

const StyledCardContent = styled(CardContent)(({ theme }) => ({
  padding: theme.spacing(2),
  '&:last-child': {
    paddingBottom: theme.spacing(2),
  },
}));

const MatchCard: React.FC<MatchCardProps> = ({ match, opponentContact }) => {
  const navigate = useNavigate();

  const handleClick = () => {
    const matchIdForNav = match.match_id || match.id;
    navigate(`/matchDetails/${matchIdForNav}`);
  };

  const getStatusChip = () => {
    const statusConfig: Record<string, { label: string; color: 'success' | 'primary' | 'warning' | 'default' }> = {
      completed: { label: 'Completed', color: 'success' },
      in_progress: { label: 'In Progress', color: 'primary' },
      scheduled: { label: 'Scheduled', color: 'warning' },
      upcoming: { label: 'Upcoming', color: 'warning' },
    };
    const config = statusConfig[match.status] || { label: 'Unknown', color: 'default' };
    return <Chip label={config.label} color={config.color} size="small" variant="outlined" />;
  };

  const strokesResult = (match.player_handicap !== undefined && match.opponent_handicap !== undefined) 
    ? calculateStrokesGiven(match.player_handicap, match.opponent_handicap)
    : null;

  const formatDate = (dateString: string) => {
    try {
      const date = parseDateLocal(dateString);
      if (!date) return dateString;
      return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    } catch (err) {
      return dateString;
    }
  };

  return (
    <StyledCard>
      <CardActionArea onClick={handleClick} sx={{ width: '100%' }}>
        <StyledCardContent>
          {/* Status Chip */}
          <Box display="flex" justifyContent="flex-start" mb={2}>
            {getStatusChip()}
          </Box>

          {/* Date & Course */}
          <Box mb={2}>
            <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'flex-start', mb: 1 }}>
              <CalendarToday fontSize="small" sx={{ mr: 1, mt: 0.3 }} />
              <span>{formatDate(match.date)}{match.tee_time ? ` • ${formatTeeTime(match.tee_time)}` : ''}</span>
            </Typography>
            <Typography variant="body2" color="textSecondary" component="div" sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <GolfCourse fontSize="small" sx={{ mr: 1 }} />
              {match.course_name}
              {match.nine_played && (
                <Chip 
                  label={match.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9'}
                  size="small"
                  color={match.nine_played === NinePlayed.Front ? 'primary' : 'secondary'}
                  variant="outlined"
                  sx={{ ml: 1, height: 20, fontSize: '0.7rem' }}
                />
              )}
            </Typography>
          </Box>

          <Divider sx={{ my: 1.5 }} />

          {/* Opponent Info */}
          <Box mb={2}>
            {match.opponent_team_name && (
              <Typography variant="body2" color="textSecondary" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                <Group fontSize="small" sx={{ mr: 1 }} />
                vs {match.opponent_team_name}
              </Typography>
            )}
            <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
              <Person fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />
              {match.opponent_name}
              {match.opponent_handicap !== undefined && (
                <span style={{ color: 'text.secondary' }}> (HCP: {match.opponent_handicap})</span>
              )}
            </Typography>
            {strokesResult && (
              <Typography 
                variant="body2" 
                sx={{ 
                  color: strokesResult.isAdvantage ? 'success.main' : strokesResult.value === 0 ? 'text.primary' : 'error.main',
                  fontWeight: 'bold',
                  display: 'flex',
                  alignItems: 'center'
                }}
              >
                <SportsGolf fontSize="small" sx={{ mr: 1 }} />
                {strokesResult.label}
              </Typography>
            )}
          </Box>

          {/* Contact Info */}
          {(opponentContact?.phone || opponentContact?.email) && (
            <Box sx={{ mt: 1.5 }}>
              <Divider sx={{ mb: 1.5 }} />
              {opponentContact.email && (
                <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', mb: 0.5 }}>
                  <Email fontSize="small" sx={{ mr: 1, color: 'primary.main' }} />
                  <Box component="a" href={`mailto:${opponentContact.email}`} onClick={(e) => e.stopPropagation()} sx={{ color: 'primary.main', textDecoration: 'none' }}>
                    {opponentContact.email}
                  </Box>
                </Typography>
              )}
              {opponentContact.phone && (
                <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center' }}>
                  <Phone fontSize="small" sx={{ mr: 1, color: 'primary.main' }} />
                  <Box component="a" href={`tel:${opponentContact.phone}`} onClick={(e) => e.stopPropagation()} sx={{ color: 'primary.main', textDecoration: 'none' }}>
                    {opponentContact.phone}
                  </Box>
                </Typography>
              )}
            </Box>
          )}
          
          {/* Scores */}
          {match.status === 'completed' && (
            <>
              <Divider sx={{ my: 1.5 }} />
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
                <Box display="grid" gridTemplateColumns="1fr auto 1fr" sx={{ bgcolor: 'action.hover', px: 2, py: 0.75 }}>
                  <Typography variant="caption" color="textSecondary" fontWeight="bold">
                    {match.player_name}
                  </Typography>
                  <Typography variant="caption" color="textSecondary" sx={{ textAlign: 'center', px: 1 }}>
                    Final
                  </Typography>
                  <Typography variant="caption" color="textSecondary" fontWeight="bold" sx={{ textAlign: 'right' }}>
                    {match.opponent_name}
                  </Typography>
                </Box>
                {[
                  { label: 'Gross', p: match.player_gross_score, o: match.opponent_gross_score },
                  { label: 'Net',   p: match.player_net_score,   o: match.opponent_net_score },
                  { label: 'Pts', p: match.player_points?.toFixed(1), o: match.opponent_points?.toFixed(1), color: 'primary.main', bold: true },
                ].map(({ label, p, o, color, bold }) => (
                  <Box key={label} display="grid" gridTemplateColumns="1fr auto 1fr"
                    sx={{ px: 2, py: 0.5, borderTop: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="body2" sx={{ color, fontWeight: bold ? 700 : 400 }}>
                      {p ?? '--'}
                    </Typography>
                    <Typography variant="body2" color="textSecondary" sx={{ textAlign: 'center', px: 1, fontSize: '0.75rem' }}>
                      {label}
                    </Typography>
                    <Typography variant="body2" sx={{ color, fontWeight: bold ? 700 : 400, textAlign: 'right' }}>
                      {o ?? '--'}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </>
          )}
        </StyledCardContent>
      </CardActionArea>
    </StyledCard>
  );
};

export default MatchCard;