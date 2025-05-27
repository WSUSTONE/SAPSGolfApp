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
import { MatchData } from '@saps-golf/shared';

interface MatchHistoryProps {
  matches: MatchData[];
  isLoading: boolean;
  playerId: string;
}

/**
 * MatchHistory component displays a player's past matches
 */
const MatchHistory: React.FC<MatchHistoryProps> = ({
  matches,
  isLoading,
  playerId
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
                      label={match.result.toUpperCase()}
                      color={getResultColor(match.result) as any}
                      size="small"
                      sx={{ ml: 1 }}
                    />
                  </Typography>
                }
                secondary={
                  <>
                    <Typography variant="body2" component="span">
                      {formatDate(match.date)} at {match.course}
                    </Typography>
                    <Typography variant="body2" component="div">
                      Points earned: {match.points_earned} | Score: {match.score}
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
