import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Typography,
  Card,
  CardContent,
  List,
  ListItem,
  ListItemText,
  Button,
  CircularProgress
} from '@mui/material';
import { MatchData } from '@saps-golf/shared';

interface UpcomingMatch extends Pick<MatchData, 'id' | 'date' | 'course' | 'opponent_name'> {
  tee_time: string;
}

interface UpcomingMatchesProps {
  matches: UpcomingMatch[];
  isLoading: boolean;
  playerId?: string; // Made optional since it's not used
}

/**
 * UpcomingMatches component displays a player's scheduled matches
 */
const UpcomingMatches: React.FC<UpcomingMatchesProps> = ({
  matches,
  isLoading,
  playerId
}) => {
  const navigate = useNavigate();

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
            No upcoming matches scheduled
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
                  </Typography>
                }
                secondary={
                  <>
                    <Typography variant="body2" component="span">
                      {formatDate(match.date)} at {match.course}
                    </Typography>
                    <Typography variant="body2" component="div">
                      Tee Time: {match.tee_time}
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

export default UpcomingMatches;
