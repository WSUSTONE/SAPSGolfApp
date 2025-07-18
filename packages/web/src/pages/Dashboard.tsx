// This file's content is from its optimized version, now integrated as the standard file.
import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { Typography, Box, Paper, Grid, useMediaQuery, useTheme } from '@mui/material';
import type { PlayerInfo, TeamInfo, LeaderboardStats } from '@saps-golf/shared/services/dashboardService';
import { PlayerNextMatchComponent } from '../components/PlayerNextMatch';


const Dashboard = () => {
  const { user } = useAuth();
  const serviceFactory = useServiceFactory();
  const dashboardService = useMemo(() => serviceFactory.getDashboardService(), [serviceFactory]);
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  // const [upcomingMatches, setUpcomingMatches] = useState<DashboardUpcomingMatch[]>([]); // This state was unused, nextMatch is used instead
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaderboardStats, setLeaderboardStats] = useState<LeaderboardStats | null>(null);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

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

        // Use the combined dashboard data method for more efficient loading
        const {
          player,
          teamInfo,
          leaderboardStats
        } = await dashboardService.getPlayerDashboardData({
          id: user.id
          // email: user.email // Email is no longer required by getPlayerDashboardData
        });

        console.log('Player data loaded successfully');
        setPlayerInfo(player);
        setPlayerTeamInfo(teamInfo);
        setLeaderboardStats(leaderboardStats);

      } catch (err: any) {
        console.error('Error loading dashboard data:', err);
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
        console.groupEnd();
      }
    };

    if (user?.id && user?.email) {
      loadData();
    }
  }, [user, dashboardService]);

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>Loading your dashboard...</Typography>
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography color="error">Error: {error}</Typography>
      </Box>
    );
  }

  if (!playerInfo) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography>No player profile found. Please contact an administrator.</Typography>
      </Box>
    );
  }
  return (
    <Box sx={{ p: isMobile ? 1 : 3 }}>
      <Typography variant={isMobile ? 'h5' : 'h4'} gutterBottom>Welcome, {playerInfo.name}</Typography>
      
      <Grid container spacing={isMobile ? 1 : 3}>
        {/* Profile Card - Combined Player and Team Info */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="subtitle2" color="textSecondary" gutterBottom>Player Info</Typography>
                <Typography variant="body2">Email: {playerInfo.email || 'N/A'}</Typography>
                <Typography variant="body2">Handicap: {playerInfo.index?.toFixed(1) || 'Not set'}</Typography>
                <Typography variant="body2">Years in SAPS: {playerInfo.years_active ?? 'N/A'}</Typography>
              </Grid>
              {playerTeamInfo && (
                <Grid item xs={12} sm={6}>
                  <Typography variant="subtitle2" color="textSecondary" gutterBottom>Team Info</Typography>
                  <Typography variant="body2">Team: {playerTeamInfo.team_name || 'N/A'}</Typography>
                  <Typography variant="body2">Position: {playerTeamInfo.player_position ?? 'N/A'}</Typography>
                </Grid>
              )}
            </Grid>
          </Paper>
        </Grid>
        
        {/* Leaderboard Position */} 
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>Leaderboard</Typography>
            {leaderboardStats ? (
              <>
                <Typography>Overall Position: {leaderboardStats.rank} of {leaderboardStats.total_players}</Typography>
                <Typography>Points: {leaderboardStats.points}</Typography>
                {leaderboardStats.team_rank !== undefined && (
                  <Typography>Team Standing: {leaderboardStats.team_rank}</Typography>
                )}
              </>
            ) : (
              <Typography>Leaderboard stats not available</Typography>
            )}
          </Paper>
        </Grid>
        
        {/* Next Match */}
        <Grid item xs={12}>
          <PlayerNextMatchComponent />
        </Grid>
        

      </Grid>
    </Box>
  );
};

export default Dashboard;
