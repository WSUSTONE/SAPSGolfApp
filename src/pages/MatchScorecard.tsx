import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Typography,
  Box,
  Paper,
  Button,
  CircularProgress,
  Alert,
  Tabs,
  Tab
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { supabase } from '../utils/supabaseClient';
import { useAuth } from '../contexts/AuthContext';
import HoleByHole from '../components/match/HoleByHole';
import Scorecard from '../components/match/Scorecard';
import { Hole, PlayerMatch, Score } from '../types/scoreTypes';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;

  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`match-scorecard-tabpanel-${index}`}
      aria-labelledby={`match-scorecard-tab-${index}`}
      {...other}
    >
      {value === index && (
        <Box sx={{ p: 3 }}>
          {children}
        </Box>
      )}
    </div>
  );
}

const MatchScorecard: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [match, setMatch] = useState<any>(null);
  const [players, setPlayers] = useState<PlayerMatch[]>([]);
  const [holes, setHoles] = useState<Hole[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tabValue, setTabValue] = useState(0);

  useEffect(() => {
    const fetchMatchData = async () => {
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
            home_team:home_team_id(id, name),
            away_team:away_team_id(id, name),
            season:season_id(id, name)
          `)
          .eq('id', id)
          .single();
        
        if (matchError) throw matchError;
        if (!matchData) throw new Error('Match not found');
        
        setMatch(matchData);
        
        // Fetch players from both teams
        const { data: homeTeamPlayersData, error: homeTeamPlayersError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(id, name, index)
          `)
          .eq('team_id', matchData.home_team_id)
          .order('rank');
        
        if (homeTeamPlayersError) throw homeTeamPlayersError;
        
        const { data: awayTeamPlayersData, error: awayTeamPlayersError } = await supabase
          .from('team_players')
          .select(`
            *,
            player:player_id(id, name, index)
          `)
          .eq('team_id', matchData.away_team_id)
          .order('rank');
        
        if (awayTeamPlayersError) throw awayTeamPlayersError;
        
        // Format players for the scorecard
        const formattedHomePlayers = homeTeamPlayersData.map(tp => ({
          player_id: tp.player_id,
          name: tp.player?.name || 'Unknown Player',
          index: tp.player?.index || 0,
          handicap: calculateHandicap(tp.player?.index || 0, matchData.course_slope || 113),
          rank: tp.rank,
          team_id: matchData.home_team_id,
          team_name: matchData.home_team?.name || 'Home Team'
        }));
        
        const formattedAwayPlayers = awayTeamPlayersData.map(tp => ({
          player_id: tp.player_id,
          name: tp.player?.name || 'Unknown Player',
          index: tp.player?.index || 0,
          handicap: calculateHandicap(tp.player?.index || 0, matchData.course_slope || 113),
          rank: tp.rank,
          team_id: matchData.away_team_id,
          team_name: matchData.away_team?.name || 'Away Team'
        }));
        
        // Get the players for the current user's match
        const playerMatches: PlayerMatch[] = [];
        
        // Find the current user's player ID
        const { data: userData, error: userError } = await supabase
          .from('players')
          .select('id')
          .eq('email', user?.email)
          .single();
        
        if (userError && userError.code !== 'PGRST116') {
          console.error('Error fetching user data:', userError);
        }
        
        const currentPlayerId = userData?.id;
        
        // Find which team the current user is on
        let userTeamId = null;
        let userRank = null;
        
        for (const player of formattedHomePlayers) {
          if (player.player_id === currentPlayerId) {
            userTeamId = player.team_id;
            userRank = player.rank;
            break;
          }
        }
        
        if (!userTeamId) {
          for (const player of formattedAwayPlayers) {
            if (player.player_id === currentPlayerId) {
              userTeamId = player.team_id;
              userRank = player.rank;
              break;
            }
          }
        }
        
        // If user is on one of the teams, get their matchup
        if (userTeamId && userRank) {
          const isHomeTeam = userTeamId === matchData.home_team_id;
          const userPlayer = isHomeTeam 
            ? formattedHomePlayers.find(p => p.rank === userRank)
            : formattedAwayPlayers.find(p => p.rank === userRank);
          
          const opponentPlayer = isHomeTeam
            ? formattedAwayPlayers.find(p => p.rank === userRank)
            : formattedHomePlayers.find(p => p.rank === userRank);
          
          if (userPlayer && opponentPlayer) {
            playerMatches.push(userPlayer, opponentPlayer);
          }
        } else {
          // If user is not on either team (admin view), show all players
          // For simplicity, just show the first matchup
          if (formattedHomePlayers.length > 0 && formattedAwayPlayers.length > 0) {
            playerMatches.push(formattedHomePlayers[0], formattedAwayPlayers[0]);
          }
        }
        
        setPlayers(playerMatches);
        
        // Create holes based on course data
        // For now, we'll create a default 9-hole course
        // In a real app, you would fetch this from a courses table
        const courseHoles: Hole[] = [];
        
        // Determine if we're playing front or back 9
        const isBack9 = matchData.is_back_nine || false;
        const startHole = isBack9 ? 10 : 1;
        
        for (let i = 0; i < 9; i++) {
          const holeNumber = startHole + i;
          courseHoles.push({
            number: holeNumber,
            par: 4, // Default par, would come from course data
            yardage: 400, // Default yardage, would come from course data
            strokeIndex: ((holeNumber - 1) % 18) + 1 // Simple stroke index calculation
          });
        }
        
        setHoles(courseHoles);
        
        // Fetch scores from match_scores table
        try {
          const { data: scoresData, error: scoresError } = await supabase
            .from('match_scores')
            .select('*')
            .eq('match_id', id);
          
          if (scoresError && scoresError.code !== '42P01' && scoresError.code !== '404' && (scoresError as any).status !== 404) {
            console.error('Error fetching scores:', scoresError);
          }
          
          setScores(scoresData || []);
        } catch (error) {
          console.error('Error fetching scores:', error);
          // Continue with empty scores array
          setScores([]);
        }
      } catch (error: any) {
        console.error('Error fetching match data:', error);
        setError(error.message || 'Failed to load match data');
      } finally {
        setLoading(false);
      }
    };
    
    fetchMatchData();
  }, [id, user]);

  const calculateHandicap = (index: number, slope: number) => {
    // Calculate 9-hole course handicap
    // Formula: (Index × (Slope Rating ÷ 113)) ÷ 2
    return Math.round((index * (slope / 113)) / 2);
  };

  const handleTabChange = (event: React.SyntheticEvent, newValue: number) => {
    setTabValue(newValue);
  };

  const handleScoresChange = (updatedScores: Score[]) => {
    setScores(updatedScores);
  };

  const handleNavigateToScorecard = () => {
    setTabValue(0);
  };

  const handleNavigateToHoleByHole = () => {
    setTabValue(1);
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
          onClick={() => navigate(`/matches/${id}`)}
          sx={{ mr: 2 }}
        >
          Back
        </Button>
        <Typography variant="h4" component="h1">
          Match Scorecard
        </Typography>
      </Box>

      <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3 }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h5" gutterBottom>
              {match.home_team?.name || 'Home Team'} vs {match.away_team?.name || 'Away Team'}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {new Date(match.date).toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })}
              {match.tee_time && ` at ${match.tee_time}`}
            </Typography>
            <Typography variant="body1" gutterBottom>
              {match.course || 'Course not specified'}
            </Typography>
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h6" gutterBottom>
              Players:
            </Typography>
            {players.map((player, index) => (
              <Typography key={player.player_id} variant="body1" gutterBottom>
                {player.name} (Handicap: {player.handicap})
              </Typography>
            ))}
          </Box>
        </Box>
      </Paper>

      <Paper elevation={2}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider' }}>
          <Tabs value={tabValue} onChange={handleTabChange} aria-label="match scorecard tabs">
            <Tab label="Scorecard" id="match-scorecard-tab-0" aria-controls="match-scorecard-tabpanel-0" />
            <Tab label="Hole by Hole" id="match-scorecard-tab-1" aria-controls="match-scorecard-tabpanel-1" />
          </Tabs>
        </Box>

        <TabPanel value={tabValue} index={0}>
          <Scorecard
            matchId={id || ''}
            players={players}
            holes={holes}
            scores={scores}
            onScoresChange={handleScoresChange}
          />
        </TabPanel>

        <TabPanel value={tabValue} index={1}>
          <HoleByHole
            matchId={id || ''}
            players={players}
            holes={holes}
            scores={scores}
            onScoresChange={handleScoresChange}
            onNavigateToScorecard={handleNavigateToScorecard}
          />
        </TabPanel>
      </Paper>
    </Box>
  );
};

export default MatchScorecard;
