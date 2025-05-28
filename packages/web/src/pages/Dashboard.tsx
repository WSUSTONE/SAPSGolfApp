import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { DashboardService } from '@saps-golf/shared/services/dashboardService';
import { useSupabase } from '../contexts/SupabaseContext';
import { Typography, Box } from '@mui/material';
import { Paper, Grid, Chip } from '@mui/material';
import type { PlayerInfo, UpcomingMatch, RecentRound, LeaderboardStats } from '@saps-golf/shared/services/dashboardService';

interface TeamInfo {
  team_id: string;
  team_name: string;
  player_rank: number;
  season_id?: string;
  season_name?: string;
}

const Dashboard = () => {
  const { user } = useAuth();
  const supabase = useSupabase();
  const [dashboardService] = useState(() => new DashboardService(supabase));
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
  const [recentRounds, setRecentRounds] = useState<RecentRound[]>([]);
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [courses, setCourses] = useState<Record<string, string>>({});
  const [opponents, setOpponents] = useState<Record<string, string>>({});
  const [leaderboardStats, setLeaderboardStats] = useState<LeaderboardStats | null>(null);
  const [nextMatch, setNextMatch] = useState<{
    date: string;
    course: string;
    teeTime: string;
    opponentId: string;
  } | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        console.group('Dashboard Data Loading');
        setLoading(true);
        setError(null);

        if (!user?.id || !user?.email) {
          console.error('Missing user ID or email');
          setError('Please sign in to view your dashboard');
          return;
        }
        
        console.log(`Loading data for user: ${user.email}`);

        // Fetch player info first, as it's required for other calls
        const player = await dashboardService.getPlayerInfo({
          id: user.id,
          email: user.email
        });
        console.log('Player info loaded:', player ? 'success' : 'failed');
        setPlayerInfo(player);

        if (!player) {
          console.error('Player profile not found');
          setError('Player profile not found - please contact support');
          return;
        }

        // Fetch all data in parallel for better performance
        const [teamInfo, nextMatch, rounds, leaderboardData] = await Promise.all([
          dashboardService.getPlayerTeamInfo(player.id),
          dashboardService.getNextUpcomingMatch(player.id),
          dashboardService.getRecentRounds(player.id),
          dashboardService.getPlayerLeaderboardStats(player.id)
        ]);

        console.log('Team info loaded:', teamInfo ? 'success' : 'not found');
        console.log('Next match loaded:', nextMatch ? 'found' : 'no upcoming matches');
        console.log('Recent rounds loaded:', rounds.length);
        console.log('Leaderboard stats loaded:', leaderboardData ? 'success' : 'not found');

        setPlayerTeamInfo(teamInfo);
        setUpcomingMatches(nextMatch ? [nextMatch] : []);
        setRecentRounds(rounds);
        setLeaderboardStats(leaderboardData);

        if (nextMatch) {
          const matchDate = new Date(nextMatch.date).toLocaleDateString();
          setNextMatch({
            date: matchDate,
            course: nextMatch.course || '',
            teeTime: nextMatch.tee_time || '',
            opponentId: nextMatch.opponent_id || ''
          });
        } else {
          setNextMatch(null);
        }

      } catch (error) {
        console.error('Failed to load dashboard data:', error);
        setError('We\'re having temporary technical issues - please try again later');
      } finally {
        setLoading(false);
        console.groupEnd();
      }
    };

    loadData();
  }, [user, dashboardService]);

  useEffect(() => {
    const fetchCourseAndOpponentData = async () => {
      if (upcomingMatches.length > 0) {
        console.group('Fetching course and opponent data');
        // Get unique course IDs
        const courseIds = [...new Set(upcomingMatches.map(m => m.course).filter(Boolean))];
        
        // Get unique opponent IDs
        const opponentIds = upcomingMatches
          .map(m => m.opponent_id)
          .filter(id => id !== undefined);
        
        // Only fetch course data if we have course IDs
        if (courseIds.length > 0) {
          console.log(`Fetching data for ${courseIds.length} courses`);
          const { data: courseData, error: courseError } = await supabase
            .from('courses')
            .select('id, name')
            .in('id', courseIds);
          
          if (courseError) {
            console.error('Error fetching course data:', courseError);
          }
          
          if (courseData) {
            setCourses(Object.fromEntries(
              courseData.map(c => [c.id, c.name])
            ));
            console.log(`Loaded ${courseData.length} courses`);
          }
        }
        
        // Only fetch opponent data if we have opponent IDs
        if (opponentIds.length > 0) {
          console.log(`Fetching data for ${opponentIds.length} opponents`);
          const { data: opponentData, error: opponentError } = await supabase
            .from('players')
            .select('id, name')
            .in('id', opponentIds);
          
          if (opponentError) {
            console.error('Error fetching opponent data:', opponentError);
          }
          
          if (opponentData) {
            setOpponents(Object.fromEntries(
              opponentData.map(p => [p.id, p.name])
            ));
            console.log(`Loaded ${opponentData.length} opponents`);
          }
        }
        
        console.groupEnd();
      }
    };
    
    fetchCourseAndOpponentData();
  }, [upcomingMatches]);

  if (loading) return <div>Loading dashboard...</div>;
  if (error) return <div>Error: {error}</div>;
  if (!playerInfo) return <div>No player data found</div>;

  return (
    <Box sx={{ p: { xs: 1, sm: 2 }, maxWidth: '900px', mx: 'auto' }}>
      {/* Player Profile Section */}
      <Box sx={{ mb: 2 }}>
        {playerInfo && (
          <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: '8px' }}>
            <Typography variant="h5" sx={{ fontSize: { xs: '1.3rem', sm: '1.5rem' }, mb: 1 }}>
              Welcome back, {playerInfo.name.split(' ')[0]}!
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              <Chip icon={<span role="img" aria-label="golf">⛳</span>} 
                label={`Handicap: ${playerInfo.index ?? 0}`} 
                size="small" 
                variant="outlined" />
              <Chip 
                label={`${playerInfo.years_active ?? 0} years active`} 
                size="small" 
                variant="outlined" />
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1, fontSize: '0.8rem' }}>
              SAPS Member since {new Date().getFullYear() - (playerInfo.years_active ?? 0)}
            </Typography>
          </Paper>
        )}
      </Box>

      {/* Team Info Section */}
      {playerTeamInfo ? (
        <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, mb: 1 }}>
            Team Information
          </Typography>
          <Grid container spacing={1}>
            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: '0.75rem' }}>Team</Typography>
              <Typography variant="body1" sx={{ fontSize: { xs: '0.9rem', sm: '1rem' } }}>{playerTeamInfo.team_name}</Typography>
            </Grid>
            {playerTeamInfo.season_name && (
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: '0.75rem' }}>Season</Typography>
                <Typography variant="body1" sx={{ fontSize: { xs: '0.9rem', sm: '1rem' } }}>{playerTeamInfo.season_name}</Typography>
              </Grid>
            )}
            {playerTeamInfo.player_rank && (
              <Grid item xs={6}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ fontSize: '0.75rem' }}>Player Rank</Typography>
                <Typography variant="body1" sx={{ fontSize: { xs: '0.9rem', sm: '1rem' } }}>#{playerTeamInfo.player_rank}</Typography>
              </Grid>
            )}
          </Grid>
        </Paper>
      ) : (
        <Paper elevation={1} sx={{ p: 1.5, mb: 2, bgcolor: 'background.paper', borderRadius: '8px' }}>
          <Typography variant="body2" color="text.secondary" align="center">
            Not currently assigned to a team
          </Typography>
        </Paper>
      )}

      {/* Recent Rounds Section */}
      {recentRounds && recentRounds.length > 0 && (
        <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, mb: 1 }}>
            Recent Rounds
          </Typography>
          <Box sx={{ maxHeight: { xs: '200px', sm: '250px' }, overflowY: 'auto' }}>
            {recentRounds.map((round) => (
              <Box key={round.id} sx={{ 
                p: 1, 
                mb: 1, 
                borderRadius: '4px', 
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider'
              }}>
                <Typography variant="subtitle2" sx={{ fontSize: { xs: '0.8rem', sm: '0.9rem' } }}>
                  {round.date} - {round.course}
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.5 }}>
                  <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                    Score: {round.gross_score} (Net: {round.net_score})
                  </Typography>
                  <Chip 
                    label={`${round.points} pts`} 
                    size="small" 
                    color="primary" 
                    sx={{ height: '20px', '& .MuiChip-label': { px: 1, fontSize: '0.65rem' } }} 
                  />
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>
      )}

      {/* Leaderboard Stats Section */}
      {leaderboardStats && (
        <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, mb: 1 }}>
            Leaderboard Position
          </Typography>
          <Grid container spacing={1}>
            <Grid item xs={6} sm={3}>
              <Box sx={{ textAlign: 'center', p: { xs: 0.5, sm: 1 }, bgcolor: 'background.paper', borderRadius: '4px' }}>
                <Typography variant="subtitle2" sx={{ fontSize: { xs: '0.7rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                  Overall Rank
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', mt: 0.5 }}>
                  <Chip 
                    label={`#${leaderboardStats.rank}`} 
                    color="primary" 
                    sx={{ 
                      fontSize: { xs: '0.9rem', sm: '1.1rem' }, 
                      fontWeight: 'bold', 
                      height: { xs: '24px', sm: '32px' },
                      '& .MuiChip-label': { px: { xs: 1, sm: 1.5 } }
                    }} 
                  />
                  <Typography variant="body2" sx={{ ml: 0.5, fontSize: { xs: '0.7rem', sm: '0.8rem' } }}>
                    of {leaderboardStats.total_players}
                  </Typography>
                </Box>
              </Box>
            </Grid>
            <Grid item xs={6} sm={3}>
              <Box sx={{ textAlign: 'center', p: { xs: 0.5, sm: 1 }, bgcolor: 'background.paper', borderRadius: '4px' }}>
                <Typography variant="subtitle2" sx={{ fontSize: { xs: '0.7rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                  Points
                </Typography>
                <Typography sx={{ 
                  fontSize: { xs: '1.5rem', sm: '2rem' }, 
                  fontWeight: 'bold',
                  color: 'primary.main',
                  lineHeight: 1.2
                }}>
                  {leaderboardStats.points}
                </Typography>
              </Box>
            </Grid>
            {leaderboardStats.position_in_team && (
              <Grid item xs={6} sm={3}>
                <Box sx={{ textAlign: 'center', p: { xs: 0.5, sm: 1 }, bgcolor: 'background.paper', borderRadius: '4px' }}>
                  <Typography variant="subtitle2" sx={{ fontSize: { xs: '0.7rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                    Team Position
                  </Typography>
                  <Typography sx={{ 
                    fontSize: { xs: '1.5rem', sm: '2rem' }, 
                    fontWeight: 'bold',
                    color: 'secondary.main',
                    lineHeight: 1.2
                  }}>
                    #{leaderboardStats.position_in_team}
                  </Typography>
                </Box>
              </Grid>
            )}
            <Grid item xs={6} sm={3}>
              <Box sx={{ textAlign: 'center', p: { xs: 0.5, sm: 1 }, bgcolor: 'background.paper', borderRadius: '4px' }}>
                <Typography variant="subtitle2" sx={{ fontSize: { xs: '0.7rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                  Handicap
                </Typography>
                <Typography sx={{ 
                  fontSize: { xs: '1.5rem', sm: '2rem' }, 
                  fontWeight: 'bold',
                  lineHeight: 1.2
                }}>
                  {leaderboardStats.handicap?.toFixed(1) || 'N/A'}
                </Typography>
              </Box>
            </Grid>
          </Grid>
        </Paper>
      )}
      
      {nextMatch ? (
        <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, mb: 1 }}>
            Next Match
          </Typography>
          <Box sx={{ 
            display: 'flex', 
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'flex-start', sm: 'center' },
            justifyContent: { sm: 'space-between' },
            bgcolor: 'background.paper',
            p: 1.5,
            borderRadius: '4px',
            border: '1px solid',
            borderColor: 'divider'
          }}>
            <Box>
              <Typography variant="body1" sx={{ fontSize: { xs: '0.9rem', sm: '1rem' }, fontWeight: 'medium' }}>
                {nextMatch.date} at {nextMatch.course}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ fontSize: { xs: '0.8rem', sm: '0.9rem' }, mt: 0.5 }}>
                Tee Time: {nextMatch.teeTime || 'TBD'}
              </Typography>
            </Box>
            <Chip
              label={`vs ${opponents[nextMatch.opponentId] || 'Unknown Player'}`}
              variant="outlined"
              color="secondary"
              size="small"
              sx={{ mt: { xs: 1, sm: 0 }, fontSize: { xs: '0.75rem', sm: '0.8rem' } }}
            />
          </Box>
        </Paper>
      ) : (
        <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, mb: 1 }}>
            Upcoming Matches
          </Typography>
          <Box sx={{ 
            display: 'flex', 
            flexDirection: 'column', 
            alignItems: 'center', 
            py: 1.5,
            px: 1,
            borderRadius: '4px',
            bgcolor: 'background.paper',
            border: '1px solid',
            borderColor: 'divider'
          }}>
            <Typography variant="body1" sx={{ fontSize: { xs: '0.9rem', sm: '1rem' }, mb: 0.5 }}>
              No upcoming matches scheduled
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Check back later for updates
            </Typography>
          </Box>
        </Paper>
      )}

      {upcomingMatches.length > 0 && (
        <Paper elevation={3} sx={{ p: { xs: 1.5, sm: 2 }, mb: 2, borderRadius: '8px' }}>
          <Typography variant="h6" sx={{ fontSize: { xs: '1rem', sm: '1.25rem' }, mb: 1 }}>
            Upcoming Matches
          </Typography>
          <Box sx={{ maxHeight: { xs: '200px', sm: '250px' }, overflowY: 'auto' }}>
            {upcomingMatches.map((match) => (
              <Box key={match.id} sx={{ 
                p: 1, 
                mb: 1, 
                borderRadius: '4px', 
                bgcolor: 'background.paper',
                border: '1px solid',
                borderColor: 'divider'
              }}>
                <Typography variant="subtitle2" sx={{ fontSize: { xs: '0.8rem', sm: '0.9rem' } }}>
                  {match.date} - {match.course}
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 0.5 }}>
                  <Typography variant="body2" sx={{ fontSize: { xs: '0.7rem', sm: '0.8rem' }, color: 'text.secondary' }}>
                    Tee Time: {match.tee_time || 'TBD'}
                  </Typography>
                  <Chip
                    label={`vs ${match.opponent_id ? 'Player ' + match.opponent_id : 'Unknown'}`}
                    variant="outlined"
                    size="small"
                    sx={{ fontSize: '0.7rem' }}
                  />
                </Box>
              </Box>
            ))}
          </Box>
        </Paper>
      )}
    </Box>
  );
}

export default Dashboard;
