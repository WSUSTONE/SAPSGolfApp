// In MatchDetails.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { UpcomingMatch, CompletedMatch } from '@saps-golf/shared';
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
  TableRow
} from '@mui/material';
import { ArrowBack } from '@mui/icons-material';
import { format } from 'date-fns';
import { useHeadtoHead } from '../hooks/MatchDetailsHook';

// Define types outside the component
interface PlayerData {
  id?: string;
  name: string;
  hcp: number;
  grossScore: number | string;
  position: number;
  points: number;
}

// PlayerPair type removed as it's not used in the component

interface HeadToHeadTableProps {
  playerMatches: (UpcomingMatch | CompletedMatch)[];
  opponentMatches: (UpcomingMatch | CompletedMatch)[];
  homeTeamName?: string;
  awayTeamName?: string;
  matchDate?: string;
}

// Head-to-Head Table Component
const HeadToHeadTable: React.FC<HeadToHeadTableProps> = ({
  playerMatches,
  opponentMatches,
  homeTeamName = 'Home Team',
  awayTeamName = 'Away Team',
  matchDate
}) => {
  // Helper function to safely get gross score
  const getGrossScore = (m: UpcomingMatch | CompletedMatch): string => {
    if ('player_gross_score' in m && m.player_gross_score !== null) {
      return m.player_gross_score.toString();
    }
    return 'N/A';
  };

  // Create pairs of players based on position
  const playerPairs = playerMatches.map((playerMatch) => {
    const opponentMatch = opponentMatches.find(
      (oppMatch) => oppMatch.position === playerMatch.position
    );

    // Create player data
    const playerData: PlayerData = {
      id: playerMatch.player_id,
      name: playerMatch.player_name || 'Unknown Player',
      hcp: playerMatch.player_hcp || 0,
      grossScore: getGrossScore(playerMatch),
      position: playerMatch.position || 0,
      points: (playerMatch as any).points_earned || 0
    };

    // Create opponent data
    const opponentData: PlayerData = opponentMatch ? {
      id: opponentMatch.player_id,
      name: opponentMatch.player_name || 'Unknown Player',
      hcp: opponentMatch.player_hcp || 0,
      grossScore: getGrossScore(opponentMatch),
      position: opponentMatch.position || 0,
      points: (opponentMatch as any).points_earned || 0
    } : {
      name: 'TBD',
      hcp: 0,
      grossScore: 'N/A',
      position: playerMatch.position || 0,
      points: 0
    };

    return { player: playerData, opponent: opponentData };
  });

  // Sort pairs by position
  const sortedPairs = [...playerPairs].sort((a, b) => (a.player.position || 0) - (b.player.position || 0));

  return (
    <Box>
      <Box mb={2}>
        <Typography variant="h6" align="center" gutterBottom>
          {homeTeamName} vs {awayTeamName}
        </Typography>
        <Typography variant="body2" color="textSecondary" align="center" gutterBottom>
          {matchDate ? format(new Date(matchDate), 'PPPP') : 'Date not specified'}
        </Typography>
      </Box>
      
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Home Player</TableCell>
              <TableCell align="right">HCP</TableCell>
              <TableCell align="right">Score</TableCell>
              <TableCell align="right">Points</TableCell>
              <TableCell align="center">Pos</TableCell>
              <TableCell align="right">Points</TableCell>
              <TableCell align="right">Score</TableCell>
              <TableCell align="right">HCP</TableCell>
              <TableCell>Away Player</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {sortedPairs.map((pair, index) => (
              <TableRow key={index} hover>
                {/* Home Player */}
                <TableCell>{pair.player.name}</TableCell>
                <TableCell align="right">{pair.player.hcp}</TableCell>
                <TableCell align="right">{pair.player.grossScore}</TableCell>
                <TableCell align="right">
                  <Typography fontWeight="bold">{pair.player.points}</Typography>
                </TableCell>
                
                {/* Position */}
                <TableCell align="center">
                  <Typography variant="body2" color="textSecondary">
                    {pair.player.position || index + 1}
                  </Typography>
                </TableCell>
                
                {/* Away Player */}
                <TableCell align="right">
                  <Typography fontWeight="bold">{pair.opponent.points}</Typography>
                </TableCell>
                <TableCell align="right">{pair.opponent.grossScore}</TableCell>
                <TableCell align="right">{pair.opponent.hcp}</TableCell>
                <TableCell>{pair.opponent.name}</TableCell>
              </TableRow>
            ))}
            
            {/* Totals Row */}
            <TableRow sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
              <TableCell colSpan={3} align="right">
                <Typography fontWeight="bold">Total:</Typography>
              </TableCell>
              <TableCell align="right">
                <Typography fontWeight="bold">
                  {playerMatches.reduce((sum, m) => sum + ((m as any).points_earned || 0), 0)}
                </Typography>
              </TableCell>
              <TableCell />
              <TableCell align="right">
                <Typography fontWeight="bold">
                  {opponentMatches.reduce((sum, m) => sum + ((m as any).points_earned || 0), 0)}
                </Typography>
              </TableCell>
              <TableCell colSpan={3} />
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

const MatchDetailsPage: React.FC = () => {
  const { id: matchId = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [shouldRender, setShouldRender] = useState(false);

  // Head to head data using the hook
  const {
    playerTeamUpcomingHeadtoHead,
    playerTeamCompletedHeadtoHead,
    opponentTeamUpcomingHeadtoHead,
    opponentTeamCompletedHeadtoHead,
    matchDetails,
    loading,
    error
  } = useHeadtoHead(matchId);

  useEffect(() => {
    if (!matchId) {
      navigate('/matches');
      setShouldRender(false);
    } else {
      setShouldRender(true);
    }
  }, [matchId, navigate]);

  if (!shouldRender) {
    return null;
  }

  console.log('Player Team Upcoming HeadtoHead:', playerTeamUpcomingHeadtoHead);
  console.log('Player Team Completed HeadtoHead:', playerTeamCompletedHeadtoHead);
  console.log('Opponent Team Upcoming HeadtoHead:', opponentTeamUpcomingHeadtoHead);
  console.log('Opponent Team Completed HeadtoHead:', opponentTeamCompletedHeadtoHead);

  // Show loading state
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
        <Typography variant="body1" sx={{ ml: 2 }}>Loading match details...</Typography>
      </Box>
    );
  }

  // Show error state
  if (error) {
    return (
      <Box p={3}>
        <Typography color="error" gutterBottom>
          Error loading match details
        </Typography>
        <Typography variant="body2" color="textSecondary">
          {error?.message}
        </Typography>
        <Button 
          variant="contained" 
          color="primary" 
          onClick={() => navigate(-1)}
          startIcon={<ArrowBack />}
          sx={{ mt: 2 }}
        >
          Go Back
        </Button>
      </Box>
    );
  }

  return (
    <Box p={3}>
      <Box mb={4}>
        <Button 
          startIcon={<ArrowBack />} 
          onClick={() => navigate(-1)}
          sx={{ mb: 2 }}
        >
          Back to Matches
        </Button>
      </Box>

      <Paper elevation={3} sx={{ mb: 4 }}>
        <Box p={3}>
          <Typography variant="h6" gutterBottom>Matchup</Typography>
          <HeadToHeadTable 
            playerMatches={[...playerTeamUpcomingHeadtoHead, ...playerTeamCompletedHeadtoHead]}
            opponentMatches={[...opponentTeamUpcomingHeadtoHead, ...opponentTeamCompletedHeadtoHead]}
            homeTeamName={matchDetails?.team_name}
            awayTeamName={matchDetails?.opponent_team_name}
            matchDate={matchDetails?.date}
          />
        </Box>
      </Paper>
    </Box>
  );
};

export default MatchDetailsPage;