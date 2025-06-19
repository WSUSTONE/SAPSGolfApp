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
  IconButton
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


const MatchDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const supabase = useSupabase(); 
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
  const [completedMatches, setCompletedMatches] = useState<CompletedMatch[]>([]);
  const [playerTeamUpcomingHeadtoHead, setPlayerTeamUpcomingHeadtoHead] = useState<UpcomingMatch[]>([]);
  const [opponentTeamUpcomingHeadtoHead, setOpponentTeamUpcomingHeadtoHead] = useState<UpcomingMatch[]>([]);
  const [playerTeamCompletedHeadtoHead, setPlayerTeamCompletedHeadtoHead] = useState<CompletedMatch[]>([]);
  const [opponentTeamCompletedHeadtoHead, setOpponentTeamCompletedHeadtoHead] = useState<CompletedMatch[]>([]);
  const [activeTab, setActiveTab] = useState(0);

  const matchService = new MatchesService(supabase, new PlayerRepository(supabase));

  useEffect(() => {
    const fetchMatchDetails = async () => {
      if (!id || !user?.id) return;
      
      try {
        setLoading(true);
        const matchDetails = await matchService.getMatchDetails(id, user.id);

        console.log(matchDetails);
        if (!matchDetails) {
          throw new Error('Match not found');
        }
        const playerTeamUpcomingHeadtoHead = await matchService.getHeadToHeadMatchesUpcoming(matchDetails.id);
        const playerTeamCompletedHeadtoHead = await matchService.getHeadToHeadMatchesCompleted(matchDetails.id);
        const opponentTeamUpcomingHeadtoHead = await matchService.getHeadToHeadMatchesUpcoming(matchDetails.id);
        const opponentTeamCompletedHeadtoHead = await matchService.getHeadToHeadMatchesCompleted(matchDetails.id);
        setMatch(matchDetails);
        setUpcomingMatches(playerTeamUpcomingHeadtoHead);
        setCompletedMatches(playerTeamCompletedHeadtoHead);



        //TODO: BREAK out the players into a player vs player format for easy viewing below
        const playerUpcomingTeamPlayers = playerTeamUpcomingHeadtoHead.filter(match => match.team_id === matchDetails.player_team_id);
        const opponentUpcomingTeamPlayers = opponentTeamUpcomingHeadtoHead.filter(match => match.opponent_id === matchDetails.opponent_team_id);
 
        const playerCompletedTeamPlayers = playerTeamCompletedHeadtoHead.filter(match => match.team_id === matchDetails.player_team_id);
        const opponentCompletedTeamPlayers = opponentTeamCompletedHeadtoHead.filter(match => match.opponent_id === matchDetails.opponent_team_id);

        //todo sort the players by position
        playerUpcomingTeamPlayers.sort((a, b) => a.position - b.position);
        opponentUpcomingTeamPlayers.sort((a, b) => a.position - b.position);
        
        playerCompletedTeamPlayers.sort((a, b) => a.position - b.position);
        opponentCompletedTeamPlayers.sort((a, b) => a.position - b.position);
        
        setPlayerTeamUpcomingHeadtoHead(playerUpcomingTeamPlayers);
        setPlayerTeamCompletedHeadtoHead(playerCompletedTeamPlayers);
        setOpponentTeamUpcomingHeadtoHead(opponentUpcomingTeamPlayers);
        setOpponentTeamCompletedHeadtoHead(opponentCompletedTeamPlayers);
        console.log(playerUpcomingTeamPlayers);
        console.log(opponentUpcomingTeamPlayers);
        console.log(playerCompletedTeamPlayers);
        console.log(opponentCompletedTeamPlayers);
        
      } catch (err) {
        console.error('Error fetching match details:', err);
        setError(err instanceof Error ? err.message : 'Failed to load match details');
      } finally {
        setLoading(false);
      }
    };

    fetchMatchDetails();
  }, [id, user?.id]);
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  //now that we ahve the player details lets get all of the team vs team info
  if (error || !match) {
    return (
      <Box p={3}>
        <Typography color="error">{error || 'Match not found'}</Typography>
        <Button 
          startIcon={<ArrowBack />} 
          onClick={() => navigate('/matches')}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error || !match) {
    return (
      <Box p={3}>
        <Typography color="error">{error || 'Match not found'}</Typography>
        <Button 
          startIcon={<ArrowBack />} 
          onClick={() => navigate('/matches')}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }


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

      {/* Match details upcoming */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Grid container spacing={3}>
          {/* Home Team */}
          <Grid item xs={12} md={6}>
            <Box display="flex" alignItems="center" mb={2}>
              <Groups color="primary" sx={{ mr: 1 }} />
              <Typography variant="h6">
                {match.player_team_name}: {match.player_team_score || 0}
              </Typography>
            </Box>
            {playerTeamUpcomingHeadtoHead.map((player) => (
              <Box key={player.player_name} display="flex" alignItems="center" mb={2} ml={2}>
                <Avatar sx={{ width: 32, height: 32, mr: 1.5 }}>
                  <Person />
                </Avatar>
                <Box>
                  <Typography>{player.player_name}</Typography>
                  <Box display="flex" alignItems="center" mt={0.5}>
                    <Chip 
                      label={`Position ${player.position || 0}`}
                      size="small"
                      variant="outlined"
                      sx={{ mr: 1 }}
                    />
                  </Box>
                </Box>
              </Box>
            ))}
          </Grid>

          {/* Away Team */}
          <Grid item xs={12} md={6}>
            <Box display="flex" alignItems="center" mb={2}>
              <Groups color="secondary" sx={{ mr: 1 }} />
              <Typography variant="h6">
                {match.opponent_team_name}: {match.opponent_team_score || 0}
              </Typography>
            </Box>
            {opponentTeamUpcomingHeadtoHead.map((player) => (
              <Box key={player.player_name} display="flex" alignItems="center" mb={2} ml={2}>
                <Avatar sx={{ width: 32, height: 32, mr: 1.5 }}>
                  <Person />
                </Avatar>
                <Box>
                  <Typography>{player.player_name}</Typography>
                  <Box display="flex" alignItems="center" mt={0.5}>
                    <Chip 
                      label={`Position ${player.position || 0}`}
                      size="small"
                      variant="outlined"
                      sx={{ mr: 1 }}
                    />
                  </Box>
                </Box>
              </Box>
            ))}
          </Grid>
        </Grid>

        {/* Match info */}
        <Divider sx={{ my: 3 }} />
        <Grid container spacing={2}>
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
      </Paper>

      {/* Tabs for additional match information */}
      <Paper>
        <Tabs 
          value={activeTab} 
          onChange={(_, newValue) => setActiveTab(newValue)}
          variant="fullWidth"
          sx={{ borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="Overview" />
          <Tab label="Scorecard" disabled={match.status !== 'completed'} />
          <Tab label="Statistics" disabled={match.status !== 'completed'} />
        </Tabs>

        <Box p={3}>
          {activeTab === 0 && (
            <Box>
              <Typography variant="h6" gutterBottom>Match Information</Typography>
              <Typography paragraph>
                This is a {match.nine_played} nine match. {match.status === 'completed' ? 
                'The match has been completed.' : 
                match.status === 'in_progress' ? 'The match is in progress.' : 
                'The match is scheduled.'}
              </Typography>
              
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
          )}
          
          {activeTab === 1 && match.status === 'completed' && (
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