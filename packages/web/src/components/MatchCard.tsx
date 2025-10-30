// src/components/MatchCard.tsx
import React from 'react';
import { Card, CardContent, Typography, Box, CardActionArea, Chip } from '@mui/material';
import { styled } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { Schedule, GolfCourse } from '@mui/icons-material';
import { MatchStatus, NinePlayed } from '@saps-golf/shared';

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
    console.log('MatchCard navigation - using match ID:', matchIdForNav, 'from match object:', match);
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
                {new Date(match.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} • {match.tee_time}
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
            <Box mb={1}>
              <CompactTypography variant="body2" color="textSecondary" align="center" mb={0.5}>
                Final Scores
              </CompactTypography>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                {/* Player Scores */}
                <Box textAlign="left" flex={1}>
                  <CompactCaptionTypography variant="body2" color="textSecondary" fontSize="0.75rem">
                    {match.player_name}
                  </CompactCaptionTypography>
                  <Box display="flex" flexDirection="column" gap={0.25}>
                    <ScoreTypography variant="body2">
                      Gross: <strong>{match.player_gross_score ?? '--'}</strong>
                    </ScoreTypography>
                    <ScoreTypography variant="body2">
                      Net: <strong>{match.player_net_score ?? '--'}</strong>
                    </ScoreTypography>
                    <ScoreTypography variant="body2" color="primary">
                      Points: <strong>{match.player_points?.toFixed(1) ?? '--'}</strong>
                    </ScoreTypography>
                  </Box>
                </Box>
                
                {/* VS Divider */}
                <Box mx={1}>
                  <CompactTypography variant="body2" color="textSecondary">
                    vs
                  </CompactTypography>
                </Box>
                
                {/* Opponent Scores */}
                <Box textAlign="right" flex={1}>
                  <CompactCaptionTypography variant="body2" color="textSecondary" fontSize="0.75rem">
                    {match.opponent_name}
                  </CompactCaptionTypography>
                  <Box display="flex" flexDirection="column" gap={0.25}>
                    <ScoreTypography variant="body2">
                      Gross: <strong>{match.opponent_gross_score ?? '--'}</strong>
                    </ScoreTypography>
                    <ScoreTypography variant="body2">
                      Net: <strong>{match.opponent_net_score ?? '--'}</strong>
                    </ScoreTypography>
                    <ScoreTypography variant="body2" color="primary">
                      Points: <strong>{match.opponent_points?.toFixed(1) ?? '--'}</strong>
                    </ScoreTypography>
                  </Box>
                </Box>
              </Box>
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