// In MatchDetails.tsx
import React from 'react';
import { useAuth } from '../hooks/useAuth';
import { useParams, useNavigate } from 'react-router-dom';
import {
  PlayerMatchView,
  MatchStatus,
  MatchDetails,
} from '@saps-golf/shared';
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Grid,
  Card,
  CardContent,
  Divider,
  Tooltip,
  IconButton,
} from '@mui/material';
import { ArrowBack, PlayArrow, Scoreboard } from '@mui/icons-material';
import { format } from 'date-fns';
import { useMatchDetails } from '../hooks/MatchDetailsHook';
// Import the calculateNineHoleHandicap function which only requires player index and course slope
import { calculateNineHoleHandicap } from '@saps-golf/shared';

interface PlayerData {
  id?: string;
  name: string;
  hcp: number;
  grossScore: number | string;
  position: number;
  points: number;
}

interface HeadToHeadTableProps {
  playerMatches: PlayerMatchView[];
  opponentMatches: PlayerMatchView[];
  isCompleted: boolean;
  highlightPlayerId?: string;
  match: MatchDetails;
  currentUserId?: string;
  onStartMatch?: () => Promise<void>;
}

const HeadToHeadTable: React.FC<HeadToHeadTableProps> = ({
  playerMatches,
  opponentMatches,
  isCompleted,
  highlightPlayerId,
  match,
  currentUserId,
  onStartMatch,
}) => {
  const navigate = useNavigate();

  // Handle row click to navigate to scorecard
  const handleRowClick = (playerData: PlayerData, opponentData: PlayerData) => {
    if (!match?.id) return;
    
    // Determine which player to focus on (current user if they're in this match, otherwise the home player)
    const focusPlayerId = currentUserId && (playerData.id === currentUserId || opponentData.id === currentUserId) 
      ? currentUserId 
      : playerData.id;
    
    console.log('HeadToHeadTable handleRowClick - using match.id:', match.id, 'for navigation');
    console.log('HeadToHeadTable handleRowClick - full match object:', match);
    
    // Navigate to scorecard with the match ID and focus player
    navigate(`/matchDetails/${match.id}/scorecard?player=${focusPlayerId}`);
  };
  
  console.log('HeadToHeadTable playerMatches:', playerMatches);
  console.log('HeadToHeadTable opponentMatches:', opponentMatches);
  const playerPairs = playerMatches.map((playerMatch) => {
    console.log('Processing player match:', playerMatch);
    console.log('Available fields in playerMatch:', Object.keys(playerMatch));
    console.log('playerMatch.handicap value:', playerMatch.handicap);
    console.log('playerMatch.player_index value:', playerMatch.player_index);
    
    const opponentMatch = opponentMatches.find((opp) => opp.position === playerMatch.position);
    if (opponentMatch) {
      console.log('Matching opponent match:', opponentMatch);
      console.log('Available fields in opponentMatch:', Object.keys(opponentMatch));
      console.log('opponentMatch.handicap value:', opponentMatch.handicap);
      console.log('opponentMatch.player_index value:', opponentMatch.player_index);
    }

    // Calculate the proper 9-hole handicap using the player index
    // Use standard slope of 113 if no course data available
    const playerHandicap = calculateNineHoleHandicap(
      playerMatch.player_index || 0, 
      113 // Using standard slope rating as we don't have course-specific data available
    );

    const playerData: PlayerData = {
      id: playerMatch.player_id,
      name: playerMatch.player_name || 'Unknown Player',
      hcp: playerHandicap,
      grossScore: playerMatch.gross_score?.toString() ?? '-',
      position: playerMatch.position || 0,
      points: playerMatch.points ?? 0,
    };

    // Calculate proper 9-hole handicap for the opponent using the player index
    const opponentHandicap = opponentMatch ? calculateNineHoleHandicap(
      opponentMatch.player_index || 0,
      113 // Using standard slope rating as we don't have course-specific data available
    ) : 0;

    const opponentData: PlayerData = opponentMatch
      ? {
          id: opponentMatch.player_id,
          name: opponentMatch.player_name || 'Unknown Player',
          hcp: opponentHandicap,
          grossScore: opponentMatch.gross_score?.toString() ?? '-',
          position: opponentMatch.position || 0,
          points: opponentMatch.points ?? 0,
        }
      : { name: 'TBD', hcp: 0, grossScore: '-', position: playerMatch.position || 0, points: 0 };

    console.log('Created playerData:', playerData);
    console.log('Created opponentData:', opponentData);
    
    return { player: playerData, opponent: opponentData };
  });

  const sortedPairs = [...playerPairs].sort((a, b) => a.player.position - b.player.position);
  const totalHomePoints = playerMatches.reduce((sum, m) => sum + (isCompleted ? m.points ?? 0 : 0), 0);
  const totalAwayPoints = opponentMatches.reduce((sum, m) => sum + (isCompleted ? m.points ?? 0 : 0), 0);

  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          <TableRow sx={{ backgroundColor: 'rgba(0, 0, 0, 0.04)' }}>
            <TableCell>
              <Typography fontWeight="medium">Home Player</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography variant="body2">HCP</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography variant="body2">Score</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography fontWeight="medium">Points</Typography>
            </TableCell>
            <TableCell align="center">
              <Typography variant="body2" color="textSecondary">Pos</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography fontWeight="medium">Points</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography variant="body2">Score</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography variant="body2">HCP</Typography>
            </TableCell>
            <TableCell>
              <Typography fontWeight="medium">Away Player</Typography>
            </TableCell>
            <TableCell align="center">
              <Typography variant="body2">Actions</Typography>
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sortedPairs.map((pair, index) => {
            // Check if this row contains the current player
            const isCurrentPlayerRow = highlightPlayerId && (pair.player.id === highlightPlayerId || pair.opponent.id === highlightPlayerId);
            
            return (
            <Tooltip title="Click to view scorecard" arrow>
              <TableRow 
                key={index} 
                hover
                onClick={() => handleRowClick(pair.player, pair.opponent)}
                sx={{
                  cursor: 'pointer',
                  ...(isCurrentPlayerRow ? { backgroundColor: 'rgba(66, 165, 245, 0.15)' } : {}),
                  '&:hover': {
                    backgroundColor: 'rgba(0, 0, 0, 0.04)',
                  }
                }}
              >
              <TableCell>
                {pair.player.id === highlightPlayerId ? 
                  <Typography fontWeight="bold">{pair.player.name}</Typography> : 
                  pair.player.name
                }
              </TableCell>
              <TableCell align="right">{pair.player.hcp}</TableCell>
              <TableCell align="right">
                <Typography variant="body2" color={pair.player.grossScore !== '-' ? "text.primary" : "text.secondary"}>
                  {pair.player.grossScore}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography 
                  fontWeight={pair.player.points > 0 ? "bold" : "normal"}
                  color={pair.player.points > 0 ? "primary" : "text.secondary"}
                >
                  {pair.player.points}
                </Typography>
              </TableCell>
              <TableCell align="center">
                <Typography variant="body2" color="textSecondary">
                  {pair.player.position}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography 
                  fontWeight={pair.opponent.points > 0 ? "bold" : "normal"}
                  color={pair.opponent.points > 0 ? "primary" : "text.secondary"}
                >
                  {pair.opponent.points}
                </Typography>
              </TableCell>
              <TableCell align="right">
                <Typography variant="body2" color={pair.opponent.grossScore !== '-' ? "text.primary" : "text.secondary"}>
                  {pair.opponent.grossScore}
                </Typography>
              </TableCell>
              <TableCell align="right">{pair.opponent.hcp}</TableCell>
              <TableCell>
                {pair.opponent.id === highlightPlayerId ? 
                  <Typography fontWeight="bold">{pair.opponent.name}</Typography> : 
                  pair.opponent.name
                }
              </TableCell>
              <TableCell align="center">
                {!isCompleted && match.status !== MatchStatus.InProgress && (
                  <Tooltip title="Start Match" arrow>
                    <IconButton
                      size="small"
                      color="primary"
                      onClick={(e) => {
                        e.stopPropagation(); // Prevent row click
                        onStartMatch?.();
                      }}
                    >
                      <PlayArrow />
                    </IconButton>
                  </Tooltip>
                )}
                {match.status === MatchStatus.InProgress && (
                  <Typography variant="body2" color="success.main">
                    In Progress
                  </Typography>
                )}
              </TableCell>
              </TableRow>
            </Tooltip>
          );
          })}
          <TableRow sx={{ '&:last-child td, &:last-child th': { border: 0 }, backgroundColor: 'rgba(0, 0, 0, 0.04)' }}>
            <TableCell />
            <TableCell />
            <TableCell align="right">
              <Typography fontWeight="bold">Total:</Typography>
            </TableCell>
            <TableCell align="right">
              <Typography fontWeight="bold" color="primary">{totalHomePoints}</Typography>
            </TableCell>
            <TableCell />
            <TableCell align="right">
              <Typography fontWeight="bold" color="primary">{totalAwayPoints}</Typography>
            </TableCell>
            <TableCell />
            <TableCell />
            <TableCell />
            <TableCell />
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
};

const MatchHeader: React.FC<{ match: MatchDetails }> = ({ match }) => {
  const isMatchLive = match.status === MatchStatus.InProgress;
  const matchDate = new Date(match.date);
  
  return (
    <Card elevation={3} sx={{ mb: 2 }}>
      <CardContent sx={{ pb: 2 }}>
        {/* Team names with vs */}
        <Grid container justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
          <Grid item xs={5}>
            <Typography variant="h5" align="right" fontWeight="bold">{match.home_team_name}</Typography>
          </Grid>
          <Grid item xs={2}>
            <Box display="flex" justifyContent="center" alignItems="center">
              <Typography variant="h5" color="text.secondary" fontWeight="bold">vs</Typography>
            </Box>
          </Grid>
          <Grid item xs={5}>
            <Typography variant="h5" align="left" fontWeight="bold">{match.away_team_name}</Typography>
          </Grid>
        </Grid>
        
        {/* Status indicator */}
        <Box display="flex" justifyContent="center" sx={{ mb: 1 }}>
          <Typography 
            variant="subtitle2" 
            sx={{ 
              bgcolor: isMatchLive ? 'success.main' : 'primary.main',
              color: 'white',
              py: 0.5,
              px: 2,
              borderRadius: 1,
              display: 'inline-block'
            }}
          >
            {match.status.toUpperCase().replace('_', ' ')}
          </Typography>
        </Box>
        
        <Divider sx={{ my: 1.5 }} />
        
        {/* Date and location */}
        <Box>
          <Typography variant="body1" color="text.secondary" align="center" gutterBottom>
            {format(matchDate, 'EEEE, MMMM do, yyyy')} 
          </Typography>
          <Typography variant="body1" fontWeight="medium" align="center">
            {match.course_name}
          </Typography>
        </Box>
      </CardContent>
    </Card>
  );
}

const MatchControls: React.FC<{ match: MatchDetails; onStartMatch: () => void }> = ({ match, onStartMatch }) => {
  const navigate = useNavigate();
  
  // Only show controls for scheduled or in-progress matches
  const showControls = match.status === MatchStatus.Scheduled || match.status === MatchStatus.InProgress;
  
  if (!showControls) return null;
  
  return (
    <Card elevation={1} sx={{ mb: 4 }}>
      <CardContent sx={{ display: 'flex', justifyContent: 'center', gap: 2, py: 2 }}>
        {match.status === MatchStatus.Scheduled && (
          <Button 
            variant="contained" 
            color="primary" 
            startIcon={<PlayArrow />} 
            onClick={onStartMatch}
            size="large"
          >
            Start Match
          </Button>
        )}
        {match.status === MatchStatus.InProgress && (
          <Button
            variant="contained"
            color="secondary"
            startIcon={<Scoreboard />}
            onClick={() => navigate(`/matchDetails/${match.id}/scorecard`)}
            size="large"
          >
            View Scorecard
          </Button>
        )}
      </CardContent>
    </Card>
  );
};

const MatchDetailsPage: React.FC = () => {
  const { id: matchId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { match, homePlayerMatches, awayPlayerMatches, loading, error, updateMatchStatus } = useMatchDetails(matchId);
  const { player } = useAuth(); // Get the current logged-in player

  const handleStartMatch = async () => {
    await updateMatchStatus(MatchStatus.InProgress);
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
        <Typography variant="body1" sx={{ ml: 2 }}>Loading match details...</Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box p={3}>
        <Typography color="error">Error: {error.message}</Typography>
        <Button startIcon={<ArrowBack />} onClick={() => navigate(-1)} sx={{ mt: 2 }}>
          Go Back
        </Button>
      </Box>
    );
  }

  if (!match) {
    return null;
  }

  const isCompleted = match.status === MatchStatus.Completed;
  const tableTitle = isCompleted ? 'Match Results' : 'Player Matchups';

  return (
    <Box p={3}>
      <Button startIcon={<ArrowBack />} onClick={() => navigate(-1)} sx={{ mb: 2 }}>
        Back to Matches
      </Button>

      <MatchHeader match={match} />
      
      {/* Player Matchups Table moved directly below match header */}
      <Box sx={{ mt: 2, mb: 4 }}>
        <Card variant="outlined" sx={{ mb: 1, backgroundColor: 'primary.light', py: 0.5 }}>
          <Typography 
            variant="subtitle1" 
            fontWeight="medium" 
            align="center" 
            color="primary.contrastText"
          >
            {tableTitle}
          </Typography>
        </Card>
        <HeadToHeadTable
          playerMatches={homePlayerMatches}
          opponentMatches={awayPlayerMatches}
          isCompleted={isCompleted}
          highlightPlayerId={player?.id}
          match={match}
          currentUserId={player?.id}
          onStartMatch={handleStartMatch}
        />
      </Box>

      <MatchControls match={match} onStartMatch={handleStartMatch} />
    </Box>
  );
};

export default MatchDetailsPage;