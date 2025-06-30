// This file's content is from its optimized version, now integrated as the standard file.
import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { Typography, Box, Paper, Grid, Chip, useMediaQuery, useTheme } from '@mui/material';
import type { PlayerInfo, TeamInfo, LeaderboardStats } from '@saps-golf/shared/services/dashboardService';
import { NinePlayed, CompletedMatch } from '@saps-golf/shared';

const Dashboard = () => {
  const { user } = useAuth();
  const serviceFactory = useServiceFactory();
  const dashboardService = useMemo(() => serviceFactory.getDashboardService(), [serviceFactory]);
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  // const [upcomingMatches, setUpcomingMatches] = useState<DashboardUpcomingMatch[]>([]); // This state was unused, nextMatch is used instead
  const [completedMatches, setCompletedMatches] = useState<CompletedMatch[]>([]);
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaderboardStats, setLeaderboardStats] = useState<LeaderboardStats | null>(null);

  const [nextMatch, setNextMatch] = useState<{
    date: string;
    course: string;
    teeTime: string;
    opponent_team_name?: string;
    opponent_player_name?: string;
    nine_played: NinePlayed;
  } | null>(null);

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
          leaderboardStats,
          completedMatches,
          upcomingMatch
        } = await dashboardService.getPlayerDashboardData({
          id: user.id
          // email: user.email // Email is no longer required by getPlayerDashboardData
        });

        console.log('Player data loaded successfully');
        setPlayerInfo(player);
        setPlayerTeamInfo(teamInfo);
        setLeaderboardStats(leaderboardStats);
        setCompletedMatches(completedMatches);
        // setUpcomingMatches(upcomingMatch ? [upcomingMatch] : []); // This state was unused

        if (upcomingMatch) {
          const matchDate = new Date(upcomingMatch.date).toLocaleDateString();
          setNextMatch({
            date: matchDate,
            course: upcomingMatch.course || '',
            teeTime: upcomingMatch.tee_time || '',
            opponent_team_name: upcomingMatch.opponent_team_name,
            opponent_player_name: upcomingMatch.opponent_player_name,
            nine_played: upcomingMatch.nine_played
          });
        }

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
        {/* Player Info Card */}
        <Grid item xs={12}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>Player Information</Typography>
            <Typography>Email: {playerInfo.email || 'N/A'}</Typography>
            <Typography>Handicap Index: {playerInfo.index?.toFixed(1) || 'Not set'}</Typography>
            <Typography>Years in SAPS: {playerInfo.years_active ?? 'N/A'}</Typography>
          </Paper>
        </Grid>

        {/* Team Information Card */}
        {playerTeamInfo && (
          <Grid item xs={12}>
            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>Team Information</Typography>
              <Typography>Team: {playerTeamInfo.team_name || 'N/A'}</Typography>
              <Typography>Your Position: {playerTeamInfo.player_position ?? 'N/A'}</Typography>
            </Paper>
          </Grid>
        )}
        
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
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>Next Match</Typography>
            {nextMatch ? (
              <>
                <Typography>Date: {nextMatch.date && new Date(nextMatch.date).toLocaleDateString()}</Typography>
                <Typography>Course: {nextMatch.course}</Typography>
                <Typography>Tee Time: {nextMatch.teeTime || 'TBD'}</Typography>
                <Typography>Opponent Team: {nextMatch.opponent_team_name || 'TBD'}</Typography>
                <Typography>Opponent: {nextMatch.opponent_player_name || 'TBD'}</Typography>
                <Typography>Nine: {nextMatch.nine_played ? (nextMatch.nine_played === NinePlayed.Front ? 'Front 9' : 'Back 9') : 'TBD'}</Typography>
              </>
            ) : (
              <Typography>No upcoming matches</Typography>
            )}
          </Paper>
        </Grid>
        
        {/* Completed Matches */}
        <Grid item xs={12}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>Completed Matches</Typography>
            {completedMatches.length > 0 ? (
              <Box>
                {completedMatches.map((match) => (
                  <Box 
                    key={match.id} 
                    sx={{ 
                      display: 'flex', 
                      flexDirection: isMobile ? 'column' : 'row',
                      justifyContent: 'space-between',
                      alignItems: 'flex-start', 
                      borderBottom: '1px solid #eee', 
                      p: 1
                    }}
                  >
                    <Box sx={{ mb: isMobile ? 1 : 0 }}>
                      <Typography variant="body1">{match.course_name}</Typography>
                      <Typography variant="caption">{new Date(match.date).toLocaleDateString()}</Typography>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      <Chip label={`Gross: ${match.player_gross_score}`} size="small" />
                      <Chip label={`Net: ${match.player_net_score}`} size="small" />
                      <Chip label={`Points: ${match.player_points}`} color="primary" size="small" />
                    </Box>
                  </Box>
                ))}
              </Box>
            ) : (
              <Typography>No completed matches found</Typography>
            )}
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;
