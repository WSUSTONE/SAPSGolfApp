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
  marginBottom: theme.spacing(2),
  borderRadius: theme.shape.borderRadius,
  boxShadow: theme.shadows[2],
  '&:hover': {
    boxShadow: theme.shadows[4],
  },
}));

const MatchCard: React.FC<MatchCardProps> = ({ match }) => {
  const navigate = useNavigate();

  const handleClick = () => {
    // Now that we've fixed the data transformation, match.id is always the correct matches.id
    console.log('MatchCard navigation - using match ID:', match.id, 'from match object:', match);
    navigate(`/matchDetails/${match.id}`);
  };

  return (
    <StyledCard>
      <CardActionArea onClick={handleClick}>
        <CardContent>
          {/* Match Header - Course and Date/Time */}
          <Box display="flex" alignItems="center" gap={1} mb={2}>
          <GolfCourse color="primary" fontSize="small" />
              <Typography variant="subtitle2">
                {match.course_name}
              </Typography>
          </Box>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Box display="flex" alignItems="center" gap={1}>      
              <Chip 
                label={match.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9'}
                size="small"
                color={match.nine_played === NinePlayed.Front ? 'primary' : 'secondary'}
                variant="outlined"
              />
            </Box>
            <Box display="flex" alignItems="center" gap={1}>
              <Schedule color="action" fontSize="small" />
              <Typography variant="caption" color="textSecondary">
                {match.tee_time}
              </Typography>
            </Box>
          </Box>
          
          {/* Scores (only show if match is completed) */}
          {match.status === 'completed' && (
            <Box mb={2}>
              <Typography variant="body2" color="textSecondary" align="center" mb={1}>
                Final Scores
              </Typography>
              <Box display="flex" justifyContent="space-between" alignItems="center">
                {/* Player Scores */}
                <Box textAlign="left" flex={1}>
                  <Typography variant="body2" color="textSecondary" fontSize="0.75rem">
                    {match.player_name}
                  </Typography>
                  <Box display="flex" flexDirection="column" gap={0.5}>
                    <Typography variant="body2">
                      Gross: <strong>{match.player_gross_score ?? '--'}</strong>
                    </Typography>
                    <Typography variant="body2">
                      Net: <strong>{match.player_net_score ?? '--'}</strong>
                    </Typography>
                    <Typography variant="body2" color="primary">
                      Points: <strong>{match.player_points?.toFixed(1) ?? '--'}</strong>
                    </Typography>
                  </Box>
                </Box>
                
                {/* VS Divider */}
                <Box mx={2}>
                  <Typography variant="body2" color="textSecondary">
                    vs
                  </Typography>
                </Box>
                
                {/* Opponent Scores */}
                <Box textAlign="right" flex={1}>
                  <Typography variant="body2" color="textSecondary" fontSize="0.75rem">
                    {match.opponent_name}
                  </Typography>
                  <Box display="flex" flexDirection="column" gap={0.5}>
                    <Typography variant="body2">
                      Gross: <strong>{match.opponent_gross_score ?? '--'}</strong>
                    </Typography>
                    <Typography variant="body2">
                      Net: <strong>{match.opponent_net_score ?? '--'}</strong>
                    </Typography>
                    <Typography variant="body2" color="primary">
                      Points: <strong>{match.opponent_points?.toFixed(1) ?? '--'}</strong>
                    </Typography>
                  </Box>
                </Box>
              </Box>
            </Box>
          )}
          
          {/* Status Indicator */}
          <Box display="flex" justifyContent="flex-end" mt={2}>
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
        </CardContent>
      </CardActionArea>
    </StyledCard>
  );
};

export default MatchCard;