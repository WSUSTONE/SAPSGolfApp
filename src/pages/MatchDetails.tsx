import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  CircularProgress,
  Divider,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Card,
  CardContent,
  Avatar,
  Alert
} from '@mui/material';
import {
  ArrowBack as ArrowBackIcon,
  Person as PersonIcon
} from '@mui/icons-material';
import { format } from 'date-fns';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';

const MatchDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState<any>(null);
  const [homeTeamPlayers, setHomeTeamPlayers] = useState<any[]>([]);
  const [awayTeamPlayers, setAwayTeamPlayers] = useState<any[]>([]);
  const [playerMatches, setPlayerMatches] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchMatchDetails = async () => {
      setLoading(true);
      setError(null);
      
      try {
        if (!id) {
          throw new Error('Match ID is required');
        }
        
        // Fetch match details
        const { data: matchData, error: matchError } = await supabase
          .from('matches')
          .select(`
            *,
            home_team:home_team_id(*),
            away_team:away_team_id(*),
            season:season_id(*)
          `)
          .eq('id', id)
          .single();
        
        if (matchError) throw matchError;
        if (!matchData) throw new Error('Match not found');
        
        setMatch(matchData);
        
        // Fetch home team players
        const { data: homeTeamPlayersData, error: homeTeamError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(*)
          `)
          .eq('team_id', matchData.home_team_id)
          .order('rank');
        
        if (homeTeamError) throw homeTeamError;
        setHomeTeamPlayers(homeTeamPlayersData || []);
        
        // Fetch away team players
        const { data: awayTeamPlayersData, error: awayTeamError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(*)
          `)
          .eq('team_id', matchData.away_team_id)
          .order('rank');
        
        if (awayTeamError) throw awayTeamError;
        setAwayTeamPlayers(awayTeamPlayersData || []);
        
        // Fetch player matches if the match is completed
        if (matchData.status === 'completed') {
          const { data: playerMatchesData, error: playerMatchesError } = await supabase
            .from('player_matches')
            .select(`
              *,
              player:player_id(*),
              opponent:opponent_id(*)
            `)
            .eq('match_id', id);
          
          if (playerMatchesError) throw playerMatchesError;
          setPlayerMatches(playerMatchesData || []);
        }
      } catch (error: any) {
        console.error('Error fetching match details:', error);
        setError(error.message || 'Failed to load match details');
      } finally {
        setLoading(false);
      }
    };
    
    fetchMatchDetails();
  }, [id]);

  const getStatusChip = (status: string) => {
    switch (status) {
      case 'completed':
        return <Chip label="Completed" color="success" size="small" />;
      case 'in_progress':
        return <Chip label="In Progress" color="warning" size="small" />;
      default:
        return <Chip label="Scheduled" color="primary" size="small" />;
    }
  };

  const renderPlayerMatches = () => {
    if (!match || match.status !== 'completed' || playerMatches.length === 0) {
      return (
        <Alert severity="info">
          No match results available yet.
        </Alert>
      );
    }
    
    return (
      <TableContainer component={Paper} sx={{ mt: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Player</TableCell>
              <TableCell>Team</TableCell>
              <TableCell align="center">Gross Score</TableCell>
              <TableCell align="center">Net Score</TableCell>
              <TableCell align="center">Points</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {playerMatches.map((playerMatch) => (
              <TableRow key={playerMatch.id}>
                <TableCell>
                  {playerMatch.player?.name || 'Unknown Player'}
                </TableCell>
                <TableCell>
                  {playerMatch.player_id === homeTeamPlayers[0]?.player_id 
                    ? match.home_team.name 
                    : match.away_team.name}
                </TableCell>
                <TableCell align="center">{playerMatch.gross_score}</TableCell>
                <TableCell align="center">{playerMatch.net_score}</TableCell>
                <TableCell align="center">{playerMatch.points}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  const renderPlayerMatchups = () => {
    const matchups = [];
    const maxPlayers = Math.min(homeTeamPlayers.length, awayTeamPlayers.length);
    
    for (let i = 0; i < maxPlayers; i++) {
      const homePlayer = homeTeamPlayers[i];
      const awayPlayer = awayTeamPlayers[i];
      
      if (homePlayer && awayPlayer) {
        matchups.push(
          <Box key={`matchup-${i}`} sx={{ display: 'flex', flexDirection: 'row', gap: 2, mb: 2 }}>
            <Box sx={{ flex: 5 }}>
              <Card>
                <CardContent sx={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'primary.main', mr: 2 }}>
                    <PersonIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="body1">{homePlayer.player?.name || 'Unknown Player'}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Rank: {homePlayer.rank} | Index: {homePlayer.player?.index.toFixed(1) || 'N/A'}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Box>
            <Box sx={{ flex: 2, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
              <Typography variant="h6">vs</Typography>
            </Box>
            <Box sx={{ flex: 5 }}>
              <Card>
                <CardContent sx={{ display: 'flex', alignItems: 'center' }}>
                  <Avatar sx={{ bgcolor: 'secondary.main', mr: 2 }}>
                    <PersonIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="body1">{awayPlayer.player?.name || 'Unknown Player'}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Rank: {awayPlayer.rank} | Index: {awayPlayer.player?.index.toFixed(1) || 'N/A'}
                    </Typography>
                  </Box>
                </CardContent>
              </Card>
            </Box>
          </Box>
        );
      }
    }
    
    return matchups;
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">{error}</Alert>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/matches')}
          sx={{ mt: 2 }}
        >
          Back to Matches
        </Button>
      </Box>
    );
  }

  if (!match) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="warning">Match not found</Alert>
        <Button
          startIcon={<ArrowBackIcon />}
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
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center' }}>
        <Button
          startIcon={<ArrowBackIcon />}
          onClick={() => navigate('/matches')}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h4" component="h1">
          Match Details
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" gutterBottom>
              {match.home_team?.name || 'Home Team'} vs {match.away_team?.name || 'Away Team'}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {format(new Date(match.date), 'MMMM dd, yyyy')}
              {match.tee_time && ` at ${match.tee_time}`}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {match.course || 'Course not specified'}
            </Typography>
            <Box sx={{ mt: 1 }}>
              {getStatusChip(match.status)}
            </Box>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" gutterBottom>
              Season: {match.season?.name || 'Unknown Season'}
            </Typography>
            <Typography variant="body1" gutterBottom>
              Week: {match.week_number || 'N/A'}
            </Typography>
          </Box>
        </Box>
      </Paper>

      <Typography variant="h5" gutterBottom>
        Player Matchups
      </Typography>
      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        {renderPlayerMatchups()}
      </Paper>

      {match.status === 'completed' && (
        <>
          <Typography variant="h5" gutterBottom>
            Match Results
          </Typography>
          <Paper elevation={2} sx={{ p: 3 }}>
            {renderPlayerMatches()}
          </Paper>
        </>
      )}
    </Box>
  );
};

export default MatchDetails;
