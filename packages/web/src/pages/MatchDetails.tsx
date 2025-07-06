// In MatchDetails.tsx
import React from 'react';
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
} from '@mui/material';
import { ArrowBack, PlayArrow, Scoreboard } from '@mui/icons-material';
import { format } from 'date-fns';
import { useMatchDetails } from '../hooks/MatchDetailsHook';

// Use PlayerMatchView for type safety
type PlayerMatch = PlayerMatchView;

interface PlayerData {
  id?: string;
  name: string;
  hcp: number;
  grossScore: number | string;
  position: number;
  points: number;
}

interface HeadToHeadTableProps {
  playerMatches: PlayerMatch[];
  opponentMatches: PlayerMatch[];
  isCompleted: boolean;
}

const HeadToHeadTable: React.FC<HeadToHeadTableProps> = ({
  playerMatches,
  opponentMatches,
  isCompleted,
}) => {
  const playerPairs = playerMatches.map((playerMatch) => {
    const opponentMatch = opponentMatches.find((opp) => opp.position === playerMatch.position);

    const playerData: PlayerData = {
      id: playerMatch.player_id,
      name: playerMatch.player_name || 'Unknown Player',
      hcp: playerMatch.player_index || 0,
      grossScore: isCompleted ? playerMatch.gross_score?.toString() ?? 'N/A' : '-',
      position: playerMatch.position || 0,
      points: isCompleted ? playerMatch.points ?? 0 : 0,
    };

    const opponentData: PlayerData = opponentMatch
      ? {
          id: opponentMatch.player_id,
          name: opponentMatch.player_name || 'Unknown Player',
          hcp: opponentMatch.player_index || 0,
          grossScore: isCompleted ? opponentMatch.gross_score?.toString() ?? 'N/A' : '-',
          position: opponentMatch.position || 0,
          points: isCompleted ? opponentMatch.points ?? 0 : 0,
        }
      : { name: 'TBD', hcp: 0, grossScore: '-', position: playerMatch.position || 0, points: 0 };

    return { player: playerData, opponent: opponentData };
  });

  const sortedPairs = [...playerPairs].sort((a, b) => a.player.position - b.player.position);
  const totalHomePoints = playerMatches.reduce((sum, m) => sum + (isCompleted ? m.points ?? 0 : 0), 0);
  const totalAwayPoints = opponentMatches.reduce((sum, m) => sum + (isCompleted ? m.points ?? 0 : 0), 0);

  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>Home Player</TableCell>
            <TableCell align="right">HCP</TableCell>
            {isCompleted && <TableCell align="right">Score</TableCell>}
            {isCompleted && <TableCell align="right">Points</TableCell>}
            <TableCell align="center">Pos</TableCell>
            {isCompleted && <TableCell align="right">Points</TableCell>}
            {isCompleted && <TableCell align="right">Score</TableCell>}
            <TableCell align="right">HCP</TableCell>
            <TableCell>Away Player</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {sortedPairs.map((pair, index) => (
            <TableRow key={index} hover>
              <TableCell>{pair.player.name}</TableCell>
              <TableCell align="right">{pair.player.hcp}</TableCell>
              {isCompleted && <TableCell align="right">{pair.player.grossScore}</TableCell>}
              {isCompleted && (
                <TableCell align="right">
                  <Typography fontWeight="bold">{pair.player.points}</Typography>
                </TableCell>
              )}
              <TableCell align="center">
                <Typography variant="body2" color="textSecondary">
                  {pair.player.position}
                </Typography>
              </TableCell>
              {isCompleted && (
                <TableCell align="right">
                  <Typography fontWeight="bold">{pair.opponent.points}</Typography>
                </TableCell>
              )}
              {isCompleted && <TableCell align="right">{pair.opponent.grossScore}</TableCell>}
              <TableCell align="right">{pair.opponent.hcp}</TableCell>
              <TableCell>{pair.opponent.name}</TableCell>
            </TableRow>
          ))}
          {isCompleted && (
            <TableRow sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
              <TableCell colSpan={isCompleted ? 3 : 1} align="right">
                <Typography fontWeight="bold">Total:</Typography>
              </TableCell>
              <TableCell align="right">
                <Typography fontWeight="bold">{totalHomePoints}</Typography>
              </TableCell>
              <TableCell />
              <TableCell align="right">
                <Typography fontWeight="bold">{totalAwayPoints}</Typography>
              </TableCell>
              <TableCell colSpan={isCompleted ? 3 : 1} />
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
};

const MatchHeader: React.FC<{ match: MatchDetails }> = ({ match }) => (
  <Card elevation={3} sx={{ mb: 4 }}>
    <CardContent>
      <Grid container justifyContent="space-between" alignItems="center">
        <Grid item>
          <Typography variant="h5">{match.home_team_name}</Typography>
        </Grid>
        <Grid item>
          <Typography variant="h5" color="text.secondary">vs</Typography>
        </Grid>
        <Grid item>
          <Typography variant="h5">{match.away_team_name}</Typography>
        </Grid>
      </Grid>
      <Divider sx={{ my: 2 }} />
      <Typography variant="body1" color="text.secondary" align="center">
        {format(new Date(match.date), 'EEEE, MMMM do, yyyy')} at {match.course_name}
      </Typography>
    </CardContent>
  </Card>
);

const MatchControls: React.FC<{ match: MatchDetails; onStartMatch: () => void }> = ({ match, onStartMatch }) => {
  const navigate = useNavigate();
  return (
    <Box sx={{ mb: 4, display: 'flex', justifyContent: 'center', gap: 2 }}>
      {match.status === MatchStatus.Scheduled && (
        <Button variant="contained" color="primary" startIcon={<PlayArrow />} onClick={onStartMatch}>
          Start Match
        </Button>
      )}
      {match.status === MatchStatus.InProgress && (
        <Button
          variant="contained"
          color="secondary"
          startIcon={<Scoreboard />}
          onClick={() => navigate(`/scorecard/${match.id}`)}
        >
          View Scorecard
        </Button>
      )}
    </Box>
  );
};

const MatchDetailsPage: React.FC = () => {
  const { id: matchId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { match, homePlayerMatches, awayPlayerMatches, loading, error, updateMatchStatus } = useMatchDetails(matchId);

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

      <MatchControls match={match} onStartMatch={handleStartMatch} />

      <Typography variant="h6" gutterBottom align="center">{tableTitle}</Typography>
      <HeadToHeadTable
        playerMatches={homePlayerMatches}
        opponentMatches={awayPlayerMatches}
        isCompleted={isCompleted}
      />
    </Box>
  );
};

export default MatchDetailsPage;