import React, { useState, useEffect } from 'react';
import { 
  Typography, 
  Box, 
  Paper, 
  Card, 
  CardHeader, 
  CardContent, 
  Button, 
  Divider, 
  CircularProgress,
  Stack
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../utils/supabaseClient';

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  interface PlayerData {
  id: string;
  name: string;
  index: number;
  years_active?: number;
  // Add any other fields you use from the player object
}

const [playerData, setPlayerData] = useState<PlayerData | null>(null);
  interface TeamData {
  team_id: string;
  rank: number;
  teams?: {
    name: string;
    // Add other properties as needed
  };
  // Add other properties as needed
}
const [teamData, setTeamData] = useState<TeamData | null>(null);
  interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  // add any other fields as needed
}
const [currentSeason, setCurrentSeason] = useState<Season | null>(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        if (user) {
          // Fetch player data
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email);

          if (playerError) throw playerError;
          
          // Check if player exists
          if (playerData && playerData.length > 0) {
            setPlayerData(playerData[0]);
          } else {
            // Handle case when player doesn't exist yet
            console.log('No player record found for this user');
            setPlayerData(null);
            navigate('/player-setup', { replace: true });
          }

          // Fetch current active season
          const { data: seasonData, error: seasonError } = await supabase
            .from('seasons')
            .select('*')
            .eq('is_active', true)
            .limit(1);

          if (seasonError) throw seasonError;
          
          if (seasonData && seasonData.length > 0) {
            setCurrentSeason(seasonData[0]);
          }

          // If player exists, fetch their team data
          if (playerData && playerData.length > 0) {
            const player = playerData[0];
            const { data: teamPlayerData, error: teamPlayerError } = await supabase
              .from('team_players')
              .select('*, teams(*)')
              .eq('player_id', player.id);

            if (teamPlayerError) throw teamPlayerError;
            
            if (teamPlayerData && teamPlayerData.length > 0) {
              setTeamData(teamPlayerData[0]);
            }
          }
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [user]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="80vh">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Dashboard
      </Typography>
      
      {playerData ? (
        <>
          <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
            <Stack spacing={2}>
              <Typography variant="h5">{playerData.name}</Typography>
              <Typography variant="body1">
                Current Index: {playerData.index}
              </Typography>
              {playerData.years_active && (
                <Typography variant="body2" color="text.secondary">
                  Member for {playerData.years_active} years
                </Typography>
              )}
              
              {teamData ? (
                <Box>
                  <Typography variant="h6">Current Team</Typography>
                  <Typography variant="body1">
                    {teamData.teams?.name ?? 'Unknown Team'} - Rank {teamData.rank ?? 'N/A'}
                  </Typography>
                  <Button 
                    variant="outlined" 
                    size="small" 
                    sx={{ mt: 1 }} 
                    onClick={() => navigate(`/teams/${teamData.team_id}`)}
                  >
                    View Team
                  </Button>
                </Box>
              ) : (
                <Box>
                  <Typography variant="body1" color="text.secondary">
                    You are not currently assigned to a team.
                  </Typography>
                </Box>
              )}
            </Stack>
          </Paper>

          <Stack spacing={3} direction={{ xs: 'column', md: 'row' }}>
            <Card sx={{ flex: 1 }}>
              <CardHeader title="Current Season" />
              <Divider />
              <CardContent>
                {currentSeason ? (
                  <Stack spacing={2}>
                    <Typography variant="h6">{currentSeason.name}</Typography>
                    <Typography variant="body1">
                      {new Date(currentSeason.start_date).toLocaleDateString()} - {new Date(currentSeason.end_date).toLocaleDateString()}
                    </Typography>
                    <Button 
                      variant="contained" 
                      onClick={() => navigate('/matches')}
                    >
                      View Matches
                    </Button>
                  </Stack>
                ) : (
                  <Typography variant="body1" color="text.secondary" align="center">
                    No active season found.
                  </Typography>
                )}
              </CardContent>
            </Card>
            
            <Card sx={{ flex: 1 }}>
              <CardHeader title="Quick Links" />
              <Divider />
              <CardContent>
                <Stack spacing={2}>
                  <Button variant="outlined" onClick={() => navigate('/teams')}>
                    View Teams
                  </Button>
                  <Button variant="outlined" onClick={() => navigate('/leaderboard')}>
                    View Leaderboard
                  </Button>
                  {teamData && (
                    <Button variant="outlined" onClick={() => navigate(`/teams/${teamData.team_id}`)}>
                      My Team
                    </Button>
                  )}
                  <Button variant="outlined" onClick={() => navigate('/test-data')}>
                    Test Data Generator
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Stack>
        </>
      ) : (
        <Paper elevation={2} sx={{ p: 3, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>
            Welcome to SAPS Golf App!
          </Typography>
          <Typography variant="body1" paragraph>
            It looks like you don't have a player profile yet.
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            Please contact an administrator to set up your player profile or use the Test Data Generator to create test data.
          </Typography>
          <Button 
            variant="contained" 
            color="primary" 
            onClick={() => navigate('/test-data')}
            sx={{ mt: 2 }}
          >
            Go to Test Data Generator
          </Button>
        </Paper>
      )}
    </Box>
  );
};

export default Dashboard;
