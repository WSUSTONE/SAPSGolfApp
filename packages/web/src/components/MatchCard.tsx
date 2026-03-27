// src/components/MatchCard.tsx
import React from 'react';
import { Card, CardContent, Typography, Box, CardActionArea, Chip } from '@mui/material';
import { styled } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { Schedule, GolfCourse } from '@mui/icons-material';
import { MatchStatus, NinePlayed, parseDateLocal } from '@saps-golf/core';

interface MatchCardProps {
  match: {
    id: string;
    match_id?: string; // Added match_id property
    player_name: string;
    opponent_name: string;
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
}

const formatTeeTime = (teeTime: string): string => {
  const [h, m] = teeTime.split(':');
  const hour = parseInt(h, 10);
  return `${hour % 12 || 12}:${m} ${hour >= 12 ? 'PM' : 'AM'}`;
};

const StyledCard = styled(Card)(({ theme }) => ({
  marginBottom: theme.spacing(1.5),
  borderRadius: theme.shape.borderRadius,
  boxShadow: theme.shadows[2],
  '&:hover': {
    boxShadow: theme.shadows[4],
  },
}));

const StyledCardContent = styled(CardContent)(({ theme }) => ({
  padding: theme.spacing(1.5),
  '&:last-child': {
    paddingBottom: theme.spacing(1.5),
  },
  [theme.breakpoints.down('sm')]: {
    padding: theme.spacing(1),
    '&:last-child': {
      paddingBottom: theme.spacing(1),
    },
  },
}));

const CompactTypography = styled(Typography)(({ theme }) => ({
  [theme.breakpoints.down('sm')]: {
    fontSize: '0.875rem',
  },
}));

const CompactCaptionTypography = styled(Typography)(({ theme }) => ({
  [theme.breakpoints.down('sm')]: {
    fontSize: '0.75rem',
  },
}));

const ScoreTypography = styled(Typography)(({ theme }) => ({
  [theme.breakpoints.down('sm')]: {
    fontSize: '0.8rem',
    marginBottom: 0,
  },
}));

const MatchCard: React.FC<MatchCardProps> = ({ match }) => {
  const navigate = useNavigate();

  const handleClick = () => {
    // Use match_id for navigation (the actual matches.id), not the player_match.id
    const matchIdForNav = match.match_id || match.id;
    navigate(`/matchDetails/${matchIdForNav}`);
  };

  return (
    <StyledCard>
      <CardActionArea onClick={handleClick}>
        <StyledCardContent>
          {/* Match Header - Course and Date/Time */}
          <Box display="flex" alignItems="center" gap={0.5} mb={1}>
            <GolfCourse color="primary" fontSize="small" />
            <CompactTypography variant="subtitle2">
              {match.course_name}
            </CompactTypography>
          </Box>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5}>
            <Box display="flex" alignItems="center" gap={0.5}>      
              <Chip 
                label={match.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9'}
                size="small"
                color={match.nine_played === NinePlayed.Front ? 'primary' : 'secondary'}
                variant="outlined"
              />
            </Box>
            <Box display="flex" alignItems="center" gap={0.5}>
              <Schedule color="action" fontSize="small" />
              <CompactCaptionTypography variant="caption" color="textSecondary">
                {parseDateLocal(match.date)?.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • {formatTeeTime(match.tee_time)}
              </CompactCaptionTypography>
            </Box>
          </Box>
          
          {/* Player vs Opponent (always show) */}
          <Box mb={1} textAlign="center">
            <CompactTypography variant="body2">
              <strong>{match.player_name}</strong> vs <strong>{match.opponent_name}</strong>
            </CompactTypography>
            {match.opponent_team_name && (
              <CompactCaptionTypography variant="caption" color="textSecondary">
                {match.opponent_team_name}
              </CompactCaptionTypography>
            )}
          </Box>
          
          {/* Scores (only show if match is completed) */}
          {match.status === 'completed' && (
            <Box mb={1} sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
              {/* Score table header */}
              <Box display="grid" gridTemplateColumns="1fr auto 1fr" sx={{ bgcolor: 'action.hover', px: 1.5, py: 0.5 }}>
                <CompactCaptionTypography variant="caption" color="textSecondary" fontWeight="bold">
                  {match.player_name}
                </CompactCaptionTypography>
                <CompactCaptionTypography variant="caption" color="textSecondary" sx={{ textAlign: 'center', px: 1 }}>
                  Final Scores
                </CompactCaptionTypography>
                <CompactCaptionTypography variant="caption" color="textSecondary" fontWeight="bold" sx={{ textAlign: 'right' }}>
                  {match.opponent_name}
                </CompactCaptionTypography>
              </Box>
              {/* Score rows */}
              {[
                { label: 'Gross', p: match.player_gross_score, o: match.opponent_gross_score, color: undefined },
                { label: 'Net',   p: match.player_net_score,   o: match.opponent_net_score,   color: undefined },
                { label: 'Points', p: match.player_points?.toFixed(1), o: match.opponent_points?.toFixed(1), color: 'primary.main' },
              ].map(({ label, p, o, color }) => (
                <Box key={label} display="grid" gridTemplateColumns="1fr auto 1fr"
                  sx={{ px: 1.5, py: 0.4, borderTop: '1px solid', borderColor: 'divider' }}>
                  <ScoreTypography variant="body2" sx={{ color, fontWeight: label === 'Points' ? 700 : 400 }}>
                    {p ?? '--'}
                  </ScoreTypography>
                  <ScoreTypography variant="body2" color="textSecondary" sx={{ textAlign: 'center', px: 1, fontSize: '0.7rem' }}>
                    {label}
                  </ScoreTypography>
                  <ScoreTypography variant="body2" sx={{ color, fontWeight: label === 'Points' ? 700 : 400, textAlign: 'right' }}>
                    {o ?? '--'}
                  </ScoreTypography>
                </Box>
              ))}
            </Box>
          )}
          
          {/* Status Indicator */}
          <Box display="flex" justifyContent="flex-end" mt={1}>
            <Chip 
              label={
                match.status === 'completed' ? 'Completed' : 
                match.status === 'in_progress' ? 'In Progress' :
                match.status === 'scheduled' ? 'Scheduled' :
                match.status === 'upcoming' ? 'Upcoming' :
                'Unknown'
              }
              size="small"
              color={
                match.status === 'completed' ? 'success' : 
                match.status === 'in_progress' ? 'primary' : 
                match.status === 'scheduled' ? 'warning' : 
                match.status === 'upcoming' ? 'warning' : 
                'default'
              }
              variant="outlined"
            />
          </Box>
        </StyledCardContent>
      </CardActionArea>
    </StyledCard>
  );
};

export default MatchCard;