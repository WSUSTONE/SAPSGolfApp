// In MatchDetails.tsx
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { MatchesService, MatchDetails, PlayerRepository, UpcomingMatch, CompletedMatch } from '@saps-golf/shared';
import {
  Box,
  Typography,
  Paper,
  Button,
  CircularProgress,
  Tabs,
  Tab,
  Divider,
  Grid,
  Card,
  CardContent,
  CardActions,
  Chip,
  Avatar,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow
} from '@mui/material';
import {
  ArrowBack,
  Person,
  Groups,
  CalendarToday,
  Schedule,
  LocationOn,
  Score,
  SportsGolf
} from '@mui/icons-material';
import { format } from 'date-fns';
import { useMatchDetails, useHeadtoHead } from '../hooks/MatchDetailsHook';


const MatchDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const supabase = useSupabase(); 
  const [activeTab, setActiveTab] = useState(0);

  // Define a type for the player pair data
  type PlayerData = {
    id?: string;
    name: string;
    hcp: number;
    grossScore: number | string;
    position: number;
    points: number;
  };

  type PlayerPair = {
    player: PlayerData;
    opponent: PlayerData;
  };

  

  // Use the custom hook to fetch match details and related data
  const { 
    data: match, 
    loading, 
    error,
    upcomingMatches = [],
    completedMatches = [],
    opponentUpcomingMatches = [],
    opponentCompletedMatches = []
  } = useMatchDetails(user?.id);

  // Head to head data using the second hook
  const {
    playerTeamUpcomingHeadtoHead = [],
    playerTeamCompletedHeadtoHead = [],
    opponentTeamUpcomingHeadtoHead = [],
    opponentTeamCompletedHeadtoHead = []
  } = useHeadtoHead(user?.id, match?.opponent_id, id);

  // Show loading state
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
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
          {error.message}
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

  // Handle case where match is not found
  if (!match) {
    return (
      <Box p={3}>
        <Typography variant="h6" gutterBottom>
          Match not found
        </Typography>
        <Button 
          variant="contained" 
          color="primary" 
          onClick={() => navigate(-1)}
          startIcon={<ArrowBack />}
        >
          Go Back
        </Button>
      </Box>
    );
  }

 // Head-to-Head Table Component
 const HeadToHeadTable = async ({ 
  playerMatches, 
  opponentMatches,
  currentUserId
}: { 
  playerMatches: Array<UpcomingMatch | CompletedMatch>, 
  opponentMatches: Array<UpcomingMatch | CompletedMatch>,
  currentUserId?: string
}) => {
  // Create pairs of players based on position
  const playerPairs: PlayerPair[] = playerMatches.map((playerMatch) => {
    const opponentMatch = opponentMatches.find(
      (oppMatch) => oppMatch.position === playerMatch.position
    );
    
    // Helper function to safely get gross score from a match
    const getGrossScore = (match: UpcomingMatch | CompletedMatch): number | string => {
      if ('gross_score' in match && typeof match.gross_score === 'number') {
        return match.gross_score;
      }
      return '-';
    };

    
    const playerData: PlayerData = {
      id: playerMatch.player_id,
      name: playerMatch.player_name || 'Unknown Player',
      hcp: playerMatch.player_hcp, 
      grossScore: getGrossScore(playerMatch),
      position: playerMatch.position || 0,
      points: 0
    };
    
    const defaultOpponentData: PlayerData = {
      id: undefined,
      name: 'TBD',
      hcp: 0,
      grossScore: '-',
      position: playerMatch.position || 0,
      points: 0
    };
    
    const opponentData: PlayerData = opponentMatch ? {
      id: opponentMatch.player_id,
      name: opponentMatch.player_name || 'TBD',
      hcp: opponentMatch.opponent_hcp, 
      grossScore: getGrossScore(opponentMatch),
      position: opponentMatch.position || playerMatch.position || 0,
      points: 0  
    } : defaultOpponentData;
    
    return {
      player: playerData,
      opponent: opponentData
    };
  });

  return (
    <Box sx={{ mt: 3 }}>
      <Typography variant="h6" gutterBottom>
        {match?.player_team_name} vs {match?.opponent_team_name}
      </Typography>
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>Player Name</TableCell>
              <TableCell align="right">HCP</TableCell>
              <TableCell align="right">Score</TableCell>
              <TableCell align="right">Pts</TableCell>
              <TableCell align="center">Pos</TableCell>
              <TableCell align="left">Score</TableCell>
              <TableCell align="left">Pts</TableCell>
              <TableCell align="left">HCP</TableCell>
              <TableCell>Opponent Name</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {playerPairs.map((pair, index) => {
              const isCurrentUser = pair.player.id === currentUserId || pair.opponent.id === currentUserId;
              return (
                <TableRow 
                  key={index}
                  sx={{
                    backgroundColor: isCurrentUser ? 'rgba(25, 118, 210, 0.08)' : 'inherit',
                    '&:hover': {
                      backgroundColor: isCurrentUser ? 'rgba(25, 118, 210, 0.12)' : 'rgba(0, 0, 0, 0.04)'
                    }
                  }}
                >
                  <TableCell>{pair.player.name}</TableCell>
                  <TableCell align="right">{pair.player.hcp}</TableCell>
                  <TableCell align="right">{pair.player.grossScore}</TableCell>
                  <TableCell align="right">{pair.player.points}</TableCell>
                  <TableCell align="center">{pair.player.position}</TableCell>
                  <TableCell align="left">{pair.opponent.points}</TableCell>
                  <TableCell align="left">{pair.opponent.grossScore}</TableCell>
                  <TableCell align="left">{pair.opponent.hcp}</TableCell>
                  <TableCell>{String(pair.opponent.name)}</TableCell>
                </TableRow>
              )})}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
};

  
  return (
    <Box>
      {/* Header with back button and match title */}
      <Box mb={3} display="flex" alignItems="center">
        <IconButton onClick={() => navigate(-1)}>
          <ArrowBack />
        </IconButton>
        <Typography variant="h4" sx={{ ml: 2 }}>
          {match.player_team_name} vs {match.opponent_team_name}
        </Typography>
        <Chip
          label={match.status.replace('_', ' ')}
          color={
            match.status === 'completed' ? 'success' :
            match.status === 'in_progress' ? 'warning' : 'default'
          }
          sx={{ ml: 2, textTransform: 'capitalize' }}
        />
      </Box>


      {/* Tabs for additional match information */}
      <Paper>
        <Tabs 
          value={activeTab} 
          onChange={(_, newValue) => setActiveTab(newValue)}
          variant="fullWidth"
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="Match Info" />
          <Tab label="Scorecard" />
        </Tabs>

        <Box p={3}>
          {activeTab === 0 && match && (
            <>
              <HeadToHeadTable 
                playerMatches={playerTeamUpcomingHeadtoHead}
                opponentMatches={opponentTeamUpcomingHeadtoHead}
                currentUserId={user?.id}
              />
              <Box mt={3}>
                <Typography variant="h6" gutterBottom>Match Information</Typography>
                <Typography paragraph>
                  This is a {match.nine_played} nine match. {match.status === 'completed' ? 
                  'The match has been completed.' : 
                  match.status === 'in_progress' ? 'The match is in progress.' : 
                  'The match is scheduled.'}
                </Typography>
                
                {/* Match details moved here */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                  <Grid item xs={12} sm={6} md={4}>
                    <Box display="flex" alignItems="center">
                      <CalendarToday sx={{ mr: 1, color: 'text.secondary' }} />
                      <Typography>
                        {new Date(match.date).toLocaleDateString()}
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={6} md={4}>
                    <Box display="flex" alignItems="center">
                      <Schedule sx={{ mr: 1, color: 'text.secondary' }} />
                      <Typography>{match.tee_time || 'Tee time TBD'}</Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} md={4}>
                    <Box display="flex" alignItems="center">
                      <LocationOn sx={{ mr: 1, color: 'text.secondary' }} />
                      <Typography>{match.course_name || 'Location TBD'}</Typography>
                    </Box>
                  </Grid>
                </Grid>
                
                {match.status === 'completed' && (
                  <Button
                    variant="contained"
                    color="primary"
                    startIcon={<Score />}
                    onClick={() => navigate(`/matches/${id}/scorecard`)}
                  >
                    View Full Scorecard
                  </Button>
                )}
              </Box>
            </>
          )}
          
          {activeTab === 1 && (
            <Box>
              <Typography variant="h6" gutterBottom>Match Scorecard</Typography>
              <Box display="flex" justifyContent="center" my={3}>
                <Button
                  variant="outlined"
                  startIcon={<SportsGolf />}
                  onClick={() => navigate(`/matches/${id}/scorecard`)}
                >
                  View Hole-by-Hole Scores
                </Button>
              </Box>
            </Box>
          )}
          
          {activeTab === 2 && match.status === 'completed' && (
            <Box>
              <Typography variant="h6" gutterBottom>Match Statistics</Typography>
              <Typography>Statistics will be available after the match is completed.</Typography>
            </Box>
          )}
        </Box>
      </Paper>
    </Box>
  );
};

export default MatchDetailsPage;