import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTheme as useMuiTheme } from '@mui/material/styles';
import { query, supabase } from '../utils/enhancedSupabaseClient';
import ScoreIcon from '@mui/icons-material/Score';
import LeaderboardIcon from '@mui/icons-material/Leaderboard';
import ArrowForwardIosIcon from '@mui/icons-material/ArrowForwardIos';
import {
  Box,
  Typography,
  Paper,
  Stack,
  Card,
  CardHeader,
  CardContent,
  Divider,
  Button,
  CircularProgress,
  useMediaQuery,
  useTheme
} from '@mui/material';

// Mock data - replace with actual API calls


interface Match {
  id: string;
  date: string;
  course: string;
  home_team: string;
  away_team: string;
}



const Dashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const muiTheme = useMuiTheme();
  const [loading, setLoading] = useState(true);
  const [upcomingMatches, setUpcomingMatches] = useState<Match[]>([]);
  interface PlayerData {
  id: string;
  name: string;
  index: number;
  rank?: number; // Overall season rank
  team_rank?: number; // Rank within team
  years_active?: number;
  total_points?: number;
  matches_played?: number;
  average_points?: number;
  average_gross_score?: number;
  average_net_score?: number;
  // Add any other fields you use from the player object
}

const [playerData, setPlayerData] = useState<PlayerData | null>(null);
  interface TeamData {
  team_id: string;
  rank: number | null;
  teams?: any; // Typing this properly as { name: string } | { id: string, name: string };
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

  const fetchUpcomingMatches = async (userId: string): Promise<Match[]> => {
    try {
      // Get player ID from user
      const { data: playerData, error: playerError } = await supabase
        .from('players')
        .select('id')
        .eq('email', user?.email)
        .single();
      
      if (playerError) throw playerError;

      // Get team IDs from player (they might be on multiple teams)
      const { data: teamPlayerData, error: teamPlayerError } = await supabase
        .from('team_players')
        .select('team_id')
        .eq('player_id', playerData.id);
        
      if (teamPlayerError) throw teamPlayerError;
      
      if (!teamPlayerData || teamPlayerData.length === 0) {
        console.log('No teams found for player');
        return [];
      }
      
      // Extract team IDs from teamPlayerData
      const playerTeamIds = teamPlayerData.map(tp => tp.team_id);
      
      // Then get upcoming matches for these teams
      const today = new Date().toISOString().split('T')[0];
      
      // Build the OR condition for multiple teams
      let teamConditions = playerTeamIds.map(teamId => 
        `home_team_id.eq.${teamId},away_team_id.eq.${teamId}`
      ).join(',');
      
      const { data: matches, error: matchesError } = await supabase
        .from('matches')
        .select(`
          id,
          home_team_id,
          away_team_id,
          date,
          course
        `)
        .or(teamConditions)
        .gte('date', today)
        .order('date', { ascending: true });
      
      if (matchesError) throw matchesError;
      
      if (matches && matches.length > 0) {
        // Collect all unique team IDs from the matches
        const teamIds = new Set<string>();
        
        matches.forEach(match => {
          teamIds.add(match.home_team_id);
          teamIds.add(match.away_team_id);
        });
        
        const { data: teams, error: teamsError } = await supabase
          .from('teams')
          .select('id, name')
          .in('id', Array.from(teamIds));
          
        if (teamsError) throw teamsError;
        
        // Map team names to the matches
        return matches.map(match => ({
          id: match.id,
          date: match.date,
          course: match.course || 'Heron Lakes',
          home_team: teams.find(t => t.id === match.home_team_id)?.name || 'Home Team',
          away_team: teams.find(t => t.id === match.away_team_id)?.name || 'Away Team'
        }));
      }
      
      return [];
    } catch (error) {
      console.error('Error fetching upcoming matches:', error);
      return [];
    }
  };

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        if (user) {
          // First, get the player data
          const { data: playerData, error: playerError } = await supabase
            .from('players')
            .select('*')
            .eq('email', user.email)
            .single();

          if (playerError) throw playerError;
          
          // Check if player exists
          if (playerData) {
            // Get the player's statistics from player_statistics
            const { data: statsData, error: statsError } = await supabase
              .from('player_statistics')
              .select('*')
              .eq('player_id', playerData.id)
              .single();

            if (statsError && statsError.code !== 'PGRST116') { // PGRST116 is 'No rows found'
              console.error('Error fetching player statistics:', statsError);
            }

            // Get the player's overall season rank
            const { data: seasonRankData, error: seasonRankError } = await supabase
              .from('player_statistics')
              .select('*')
              .order('rank', { ascending: true });

            if (seasonRankError) {
              console.error('Error fetching season rankings:', seasonRankError);
            }

            // Calculate the player's overall season rank
            const seasonRank = seasonRankData ? 
              seasonRankData.findIndex(p => p.player_id === playerData.id) + 1 : 
              null;

            // Format player data with statistics
            const formattedPlayerData = {
              ...playerData,
              rank: seasonRank, // Overall season rank
              team_rank: statsData?.rank || null, // Rank within team
              total_points: statsData?.total_points || 0,
              matches_played: statsData?.matches_played || 0,
              average_points: statsData?.average_points || 0,
              average_gross_score: statsData?.average_gross_score || 0,
              average_net_score: statsData?.average_net_score || 0
            };
            setPlayerData(formattedPlayerData);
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

          // If player exists, fetch their team data and upcoming matches
          if (playerData && playerData.id) {
            // Define type for team player data - simplified to match query response
            interface TeamPlayerData {
              team_id: string;
              rank: number;
              // Optional fields that may be included when select('*') is used internally
              id?: string;
              player_id?: string;
              created_at?: string;
              updated_at?: string;
            }
            
            // Try to get player team data using a query that selects all fields
            // This helps avoid 406 Not Acceptable errors with content negotiation
            let playerTeamData: TeamPlayerData[] = [];
            try {
              console.log('Querying team_players table with enhanced client');
              const { data, error } = await query
                .from('team_players')
                .select('team_id, rank') // This internally uses select('*') but we're explicit about what we need
                .eq('player_id', playerData.id);
              
              if (error) throw error;
              playerTeamData = data || [];
              console.log('Team player data:', playerTeamData);
            } catch (error) {
              console.error('Error fetching team player data:', error);
            }

            // If player has team data, proceed with fetching team details
            if (playerTeamData && playerTeamData.length > 0) {
              // Use the first team for now, but we could show all teams in the future
              const primaryTeamData = playerTeamData[0];
              
              // Now get the team name directly
              const { data: teamData, error: teamError } = await supabase
                .from('teams')
                .select('id, name')
                .eq('id', primaryTeamData.team_id)
                .single();
              
              if (teamError) {
                console.error('Error fetching team data:', teamError);
              } else if (teamData) {
                console.log('Team data:', teamData);
                
                // Get team details and match data for rank calculation
                // Split the query to avoid relationship ambiguity
                const { data: teamsData, error: teamsError } = await supabase
                  .from('teams')
                  .select('id, name');
                
                if (teamsError) {
                  console.error('Error fetching teams:', teamsError);
                }
                
                // Get match data separately
                const { data: matchesData, error: matchesError } = await supabase
                  .from('matches')
                  .select('id, home_team_id, away_team_id, home_team_score, away_team_score');
                
                if (matchesError) {
                  console.error('Error fetching matches:', matchesError);
                }
                
                // Create combined data structure manually
                const allTeamsMatchData = teamsData?.map(team => {
                  const teamMatches = matchesData?.filter(match => 
                    match.home_team_id === team.id || match.away_team_id === team.id
                  ) || [];
                  
                  return {
                    ...team,
                    matches: teamMatches
                  };
                }) || [];
                
                // Error handling is now done above for both queries

                let teamRank: number | null = null;
                
                if (allTeamsMatchData && allTeamsMatchData.length > 0) {
                  // Calculate points for all teams
                  const teamStats = allTeamsMatchData.map(team => {
                    const homeMatches = team.matches || [];
                    const awayMatches = team.matches || [];
                    const totalPoints = (
                      (homeMatches?.reduce((sum: number, match: any) => sum + (match.home_team_score || 0), 0) || 0) +
                      (awayMatches?.reduce((sum: number, match: any) => sum + (match.away_team_score || 0), 0) || 0)
                    );

                    return {
                      team_id: team.id,
                      name: team.name,
                      total_points: totalPoints
                    };
                  });

                  // Sort teams by total points
                  const sortedTeams = teamStats.sort((a, b) => b.total_points - a.total_points);

                  // Find current team's rank
                  teamRank = sortedTeams.findIndex(team => team.team_id === primaryTeamData.team_id);
                  // Add 1 to make it 1-based indexing, but only if we found the team
                  teamRank = teamRank >= 0 ? teamRank + 1 : 1; // Default to 1 if not found
                }
                
                // Set the team data with the correct structure
                setTeamData({
                  team_id: primaryTeamData.team_id,
                  rank: teamRank,
                  teams: {
                    name: teamData.name
                  }
                });
              }
            }
            
            // Fetch upcoming matches for this player
            const matches = await fetchUpcomingMatches(playerData.id);
            setUpcomingMatches(matches);
          }
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    const fetchData = async () => {
      await fetchDashboardData();
      setLoading(false);
    };
    fetchData();
  }, [user]);

  if (loading) {
    return (
      <Box sx={{ 
        display: 'flex', 
        justifyContent: 'center', 
        alignItems: 'center', 
        minHeight: '80vh',
        p: { xs: 1, sm: 2 }
      }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: { xs: 1, sm: 2 } }}>
      <Box sx={{ mb: { xs: 2, sm: 3 } }}>
        <Typography variant="h5" component="h1" sx={{ mb: 1, fontSize: { xs: '1.5rem', sm: '2rem' } }}>
          Dashboard
        </Typography>
        <Divider />
      </Box>
      {playerData ? (
        <>
          <Paper elevation={2} sx={{ p: 3, mb: 3 }}>
            <Stack spacing={1.5}>
              <Typography variant="h6" sx={{ fontSize: { xs: '1.1rem', sm: '1.25rem' } }}>
                {playerData.name}
              </Typography>
              <Typography variant="body2" sx={{ mb: 1.5 }}>
                Index: {playerData.index}
              </Typography>
              
              {currentSeason && (
                <Box sx={{ 
                  mb: 1.5, 
                  p: 1.5, 
                  bgcolor: muiTheme.palette.mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.03)', 
                  borderRadius: 1, 
                  borderLeft: '3px solid', 
                  borderColor: 'primary.main',
                  '& .MuiTypography-h6': {
                    fontSize: '1rem',
                    lineHeight: 1.3
                  }
                }}>
                  <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: '0.7rem', mb: 0.5 }}>
                    CURRENT SEASON
                  </Typography>
                  <Typography variant="h6" sx={{ mb: 0.5 }}>
                    {currentSeason.name}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                    {new Date(currentSeason.start_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - {new Date(currentSeason.end_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Typography>
                </Box>
              )}
              
              <Box sx={{ mt: 1, mb: 1.5 }}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: '0.7rem', mb: 0.5 }}>
                  YOUR TEAM
                </Typography>
                {teamData ? (
                  <Box 
                    onClick={() => navigate(`/teams/${teamData.team_id}`)}
                    sx={{
                      cursor: 'pointer',
                      '&:hover': {
                        textDecoration: 'underline',
                        color: 'primary.main'
                      },
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 1
                    }}
                  >
                    <Typography variant="subtitle1" component="span" sx={{ fontSize: '0.95rem' }}>
                      {teamData.teams?.name ?? 'Unknown Team'}
                    </Typography>
                    <Typography variant="caption" component="span" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                      (Rank {teamData.rank ?? 'N/A'})
                    </Typography>
                  </Box>
                ) : (
                  <Typography variant="body1" color="text.secondary">
                    You are not currently assigned to a team.
                  </Typography>
                )}
              </Box>
              
              {playerData.years_active && (
                <Typography variant="body2" color="text.secondary">
                  Member for {playerData.years_active} years
                </Typography>
              )}
            </Stack>
          </Paper>

          <Stack spacing={2}>
            <Card sx={{ width: '100%' }}>
              <CardHeader 
                title={
                  <Typography variant="subtitle1" sx={{ fontSize: '0.95rem', fontWeight: 500 }}>
                    Upcoming Match
                  </Typography>
                } 
                sx={{ py: 1.5 }}
              />
              <Divider />
              <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
                {upcomingMatches.length > 0 ? (
                  <Box 
                    component="a"
                    href={`/matches/${upcomingMatches[0].id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/matches/${upcomingMatches[0].id}`);
                    }}
                    sx={{
                      display: 'block',
                      textDecoration: 'none',
                      color: 'inherit',
                      cursor: 'pointer',
                      p: 2,
                      borderRadius: 1,
                      border: '1px solid',
                      borderColor: 'divider',
                      '&:hover': {
                        bgcolor: 'action.hover',
                        borderColor: 'primary.main',
                      },
                      transition: 'all 0.2s',
                    }}
                  >
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                      {new Date(upcomingMatches[0].date).toLocaleDateString(undefined, { 
                        weekday: 'short', 
                        month: 'short', 
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </Typography>
                    <Typography variant="h6" sx={{ fontSize: '1rem', my: 1 }}>
                      {upcomingMatches[0].course}
                    </Typography>
                    <Box sx={{ mt: 1 }}>
                      <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>
                        {upcomingMatches[0].home_team} vs {upcomingMatches[0].away_team}
                      </Typography>
                    </Box>
                  </Box>
                ) : (
                  <Box sx={{ textAlign: 'center', py: 2 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.9rem', mb: 1.5 }}>
                      No upcoming matches scheduled.
                    </Typography>
                    <Button 
                      variant="outlined"
                      size="small"
                      onClick={() => navigate('/matches')}
                      startIcon={<ScoreIcon />}
                      sx={{ 
                        fontSize: '0.8rem',
                        py: 0.75,
                        px: 2
                      }}
                    >
                      View All Matches
                    </Button>
                  </Box>
                )}
              </CardContent>
            </Card>
          </Stack>

          <Card sx={{ mt: 2 }}>
            <CardHeader 
              title={
                <Typography variant="subtitle1" sx={{ fontSize: '0.95rem', fontWeight: 500 }}>
                  Current Standings
                </Typography>
              } 
              sx={{ py: 1.5 }}
            />
            <Divider />
            <CardContent sx={{ p: 2, '&:last-child': { pb: 2 } }}>
              <Box 
                sx={{ 
                  p: 2, 
                  mb: 2, 
                  borderRadius: 1, 
                  border: '1px solid', 
                  borderColor: 'divider',
                  '&:hover': {
                    bgcolor: 'action.hover',
                    borderColor: 'primary.main',
                    cursor: 'pointer',
                  },
                  transition: 'all 0.2s',
                }}
                onClick={() => navigate('/leaderboard?tab=individual')}
              >
                <Typography variant="body1" sx={{ fontWeight: 500, mb: 1 }}>
                  Your Place
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 600, color: 'primary.main' }}>
                  {playerData?.rank ? `#${playerData.rank}` : 'N/A'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Individual Standings
                </Typography>
              </Box>

              <Box 
                sx={{ 
                  p: 2, 
                  borderRadius: 1, 
                  border: '1px solid', 
                  borderColor: 'divider',
                  '&:hover': {
                    bgcolor: 'action.hover',
                    borderColor: 'primary.main',
                    cursor: 'pointer',
                  },
                  transition: 'all 0.2s',
                }}
                onClick={() => navigate('/leaderboard?tab=teams')}
              >
                <Typography variant="body1" sx={{ fontWeight: 500, mb: 1 }}>
                  Team Place
                </Typography>
                <Typography variant="h6" sx={{ fontWeight: 600, color: 'primary.main' }}>
                  {teamData ? `#${teamData.rank !== null ? teamData.rank : 1} ${teamData.teams?.name || ''}` : 'N/A'}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Team Standings
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </>
      ) : (
        <Paper elevation={2} sx={{ p: 3, textAlign: 'center' }}>
          <Typography variant="h6" gutterBottom>
            Welcome to SAPS Golf App!
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            It looks like you don't have a player profile yet.
          </Typography>
          <Typography variant="body2" color="text.secondary" paragraph>
            Please contact an administrator to set up your player profile.
          </Typography>
        </Paper>
      )}
    </Box>
  );
};

export default Dashboard;
