import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Typography,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Chip,
  Button,
  CircularProgress
} from '@mui/material';
import { MatchDetails } from '@saps-golf/shared';

interface MatchHistoryProps {
  matches: MatchDetails[];
  isLoading: boolean;
}

/**
 * MatchHistory component displays a player's past matches
 */
const MatchHistory: React.FC<MatchHistoryProps> = ({
  matches,
  isLoading 
}) => {
  const navigate = useNavigate();

  const getResultColor = (result: 'win' | 'loss' | 'tie') => {
    switch (result) {
      case 'win':
        return 'success';
      case 'loss':
        return 'error';
      case 'tie':
        return 'warning';
      default:
        return 'default';
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  if (isLoading) {
    return (
      <Card sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
        <CircularProgress />
      </Card>
    );
  }

  if (matches.length === 0) {
    return (
      <Card>
        <CardContent>
          <Typography variant="body1" align="center" color="text.secondary">
            No match history available
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent>
        <List>
          {matches.map((match) => (
            <ListItem
              key={match.id}
              divider
              secondaryAction={
                <Button 
                  size="small" 
                  variant="outlined"
                  onClick={() => navigate(`/matches/${match.id}`)}
                >
                  View Details
                </Button>
              }
            >
              <ListItemText
                primary={
                  <Typography variant="body1">
                    vs. {match.opponent_name}
                    <Chip
                      label={match.player_points > match.opponent_points ? 'Win' : match.player_points === match.opponent_points ? 'Tie' : 'Loss'}
                      color={getResultColor(match.player_points > match.opponent_points ? 'win' : match.player_points === match.opponent_points ? 'tie' : 'loss')}
                      size="small"
                      sx={{ ml: 1 }}
                    />
                  </Typography>
                }
                secondary={
                  <>
                    <Typography variant="body2" component="span">
                      {formatDate(match.tee_time)} at {match.course_name}
                    </Typography>
                    <Typography variant="body2" component="div">
                      Points earned: {match.player_points} | Score: {match.player_net_score}
                    </Typography>
                  </>
                }
              />
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
};

export default MatchHistory;
