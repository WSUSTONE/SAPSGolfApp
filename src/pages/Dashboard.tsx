import React, { useState, useEffect } from 'react';
import { 
  Typography, 
  Box, 
  Paper, 
  Grid, 
  Card, 
  CardContent, 
  CardHeader,
  Divider,
  List,
  ListItem,
  ListItemText,
  Chip,
  Button,
  CircularProgress
} from '@mui/material';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../utils/supabaseClient';
import { format } from 'date-fns';

const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [playerData, setPlayerData] = useState<any>(null);
  const [upcomingMatches, setUpcomingMatches] = useState<any[]>([]);
  const [recentMatches, setRecentMatches] = useState<any[]>([]);
  const [teamData, setTeamData] = useState<any>(null);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        if (user) {
          // Fetch player data
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email)
            .single();

          if (playerError) throw playerError;
          setPlayerData(playerData);

          if (playerData) {
            // Fetch team data
            const { data: teamMemberData, error: teamMemberError } = await supabase
              .from('team_members')
              .select('*, teams(*)')
              .eq('player_id', playerData.id)
              .order('created_at', { ascending: false })
              .limit(1);

            if (teamMemberError) throw teamMemberError;
            if (teamMemberData && teamMemberData.length > 0) {
              setTeamData(teamMemberData[0]);
            }

            // Fetch upcoming matches
            const today = new Date();
            const { data: upcomingMatchesData, error: upcomingMatchesError } = await supabase
              .from('matches')
              .select('*, courses(*), player1:players!player1_id(*), player2:players!player2_id(*)')
              .or(`player1_id.eq.${playerData.id},player2_id.eq.${playerData.id}`)
              .gte('date', today.toISOString().split('T')[0])
              .order('date', { ascending: true })
              .limit(5);

            if (upcomingMatchesError) throw upcomingMatchesError;
            setUpcomingMatches(upcomingMatchesData || []);

            // Fetch recent matches
            const { data: recentMatchesData, error: recentMatchesError } = await supabase
              .from('matches')
              .select('*, courses(*), player1:players!player1_id(*), player2:players!player2_id(*)')
              .or(`player1_id.eq.${playerData.id},player2_id.eq.${playerData.id}`)
              .lt('date', today.toISOString().split('T')[0])
              .order('date', { ascending: false })
              .limit(5);

            if (recentMatchesError) throw recentMatchesError;
            setRecentMatches(recentMatchesData || []);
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
            <Grid container spacing={2}>
              <Grid item xs={12} md={6}>
                <Typography variant="h5">{playerData.name}</Typography>
                <Typography variant="body1" color="text.secondary">
                  Current Index: {playerData.index}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Member for {playerData.years_active} years
                </Typography>
              </Grid>
              
              <Grid item xs={12} md={6}>
                {teamData ? (
                  <Box>
                    <Typography variant="h6">Current Team</Typography>
                    <Typography variant="body1">
                      {teamData.teams.name} - Rank {teamData.rank}
                    </Typography>
                    <Button 
                      variant="outlined" 
                      size="small" 
                      sx={{ mt: 1 }}
                      onClick={() => navigate('/teams')}
                    >
                      View Team
                    </Button>
                  </Box>
                ) : (
                  <Typography variant="body1">Not currently assigned to a team</Typography>
                )}
              </Grid>
            </Grid>
          </Paper>

          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Upcoming Matches" />
                <Divider />
                <CardContent>
                  {upcomingMatches.length > 0 ? (
                    <List>
                      {upcomingMatches.map((match) => (
                        <React.Fragment key={match.id}>
                          <ListItem>
                            <ListItemText
                              primary={
                                <>
                                  <Typography variant="body1">
                                    {match.player1.name} vs {match.player2.name}
                                  </Typography>
                                  <Typography variant="body2" color="text.secondary">
                                    {match.courses.name} - {format(new Date(match.date), 'MMM dd, yyyy')}
                                  </Typography>
                                </>
                              }
                              secondary={
                                <Button 
                                  variant="outlined" 
                                  size="small" 
                                  sx={{ mt: 1 }}
                                  onClick={() => navigate(`/matches/${match.id}`)}
                                >
                                  View Match
                                </Button>
                              }
                            />
                            {match.is_completed ? (
                              <Chip label="Completed" color="success" size="small" />
                            ) : (
                              <Chip label="Upcoming" color="primary" size="small" />
                            )}
                          </ListItem>
                          <Divider />
                        </React.Fragment>
                      ))}
                    </List>
                  ) : (
                    <Typography variant="body1">No upcoming matches</Typography>
                  )}
                  
                  <Box display="flex" justifyContent="center" mt={2}>
                    <Button 
                      variant="contained" 
                      onClick={() => navigate('/matches')}
                    >
                      View All Matches
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
            
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Recent Results" />
                <Divider />
                <CardContent>
                  {recentMatches.length > 0 ? (
                    <List>
                      {recentMatches.map((match) => {
                        const isPlayer1 = match.player1_id === playerData.id;
                        const playerPoints = isPlayer1 ? match.player1_points : match.player2_points;
                        const opponentPoints = isPlayer1 ? match.player2_points : match.player1_points;
                        const result = playerPoints > opponentPoints ? 'Win' : playerPoints < opponentPoints ? 'Loss' : 'Tie';
                        const resultColor = result === 'Win' ? 'success' : result === 'Loss' ? 'error' : 'warning';
                        
                        return (
                          <React.Fragment key={match.id}>
                            <ListItem>
                              <ListItemText
                                primary={
                                  <>
                                    <Typography variant="body1">
                                      {match.player1.name} vs {match.player2.name}
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary">
                                      {match.courses.name} - {format(new Date(match.date), 'MMM dd, yyyy')}
                                    </Typography>
                                    <Typography variant="body2">
                                      Score: {playerPoints} - {opponentPoints}
                                    </Typography>
                                  </>
                                }
                                secondary={
                                  <Button 
                                    variant="outlined" 
                                    size="small" 
                                    sx={{ mt: 1 }}
                                    onClick={() => navigate(`/matches/${match.id}`)}
                                  >
                                    View Details
                                  </Button>
                                }
                              />
                              <Chip label={result} color={resultColor as any} size="small" />
                            </ListItem>
                            <Divider />
                          </React.Fragment>
                        );
                      })}
                    </List>
                  ) : (
                    <Typography variant="body1">No recent matches</Typography>
                  )}
                  
                  <Box display="flex" justifyContent="center" mt={2}>
                    <Button 
                      variant="contained" 
                      onClick={() => navigate('/leaderboard')}
                    >
                      View Leaderboard
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </>
      ) : (
        <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6">Welcome to SAPS Golf App</Typography>
          <Typography variant="body1" paragraph>
            It looks like your player profile hasn't been set up yet.
          </Typography>
          <Typography variant="body2" paragraph>
            Please contact an administrator to complete your profile setup.
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default Dashboard;
