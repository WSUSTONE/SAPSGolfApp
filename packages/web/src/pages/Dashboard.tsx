// This file's content is from its optimized version, now integrated as the standard file.
import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { Typography, Box, Paper, Grid, useMediaQuery, useTheme } from '@mui/material';
import type { PlayerInfo, TeamInfo, LeaderboardStats } from '@saps-golf/shared/services/dashboardService';
import { PlayerNextMatchComponent } from '../components/PlayerNextMatch';
import MatchCard from '../components/MatchCard';
import { PlayerLeaderboardEntry } from '@saps-golf/shared/types/leaderboard';

const Dashboard = () => {
  const { user } = useAuth();
  const serviceFactory = useServiceFactory();
  const dashboardService = useMemo(() => serviceFactory.getDashboardService(), [serviceFactory]);
  // LeaderboardService state to handle async initialization
  const [leaderboardService, setLeaderboardService] = useState<{ getPlayerLeaderboard: () => Promise<any[]> } | null>(null);
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  // const [upcomingMatches, setUpcomingMatches] = useState<DashboardUpcomingMatch[]>([]); // This state was unused, nextMatch is used instead
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaderboardStats, setLeaderboardStats] = useState<LeaderboardStats | null>(null);
  const [playerLeaderboardEntry, setPlayerLeaderboardEntry] = useState<PlayerLeaderboardEntry | null>(null);
  const [lastCompletedMatch, setLastCompletedMatch] = useState<any>(null);
  const [dataLoaded, setDataLoaded] = useState(false);

  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));

  useEffect(() => {
    const loadData = async () => {
      // Prevent double execution only if data is already loaded
      if (dataLoaded) {
        return;
      }
      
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

        // Initialize leaderboard service if not already done
        if (!leaderboardService) {
          try {
            const service = await serviceFactory.getLeaderboardService();
            setLeaderboardService(service);
            
            // Load enhanced leaderboard data now that service is available
            if (service && typeof service.getPlayerLeaderboard === 'function') {
              const playerLeaderboard = await service.getPlayerLeaderboard();
              const currentPlayerEntry = playerLeaderboard.find((entry: any) => entry.player_id === user.id);
              setPlayerLeaderboardEntry(currentPlayerEntry || null);
            }
          } catch (leaderboardError) {
            console.warn('Failed to initialize or use LeaderboardService:', leaderboardError);
            // Keep the basic leaderboard stats as fallback
          }
        } else {
          // Service already initialized, just load the data
          try {
            const playerLeaderboard = await leaderboardService.getPlayerLeaderboard();
            const currentPlayerEntry = playerLeaderboard.find((entry: any) => entry.player_id === user.id);
            setPlayerLeaderboardEntry(currentPlayerEntry || null);
          } catch (leaderboardError) {
            console.warn('Failed to load enhanced leaderboard data:', leaderboardError);
            // Keep the basic leaderboard stats as fallback
          }
        }

        // Load last completed match
        try {
          const matchesService = serviceFactory.getMatchesService();
          const allMatches = await matchesService.getPlayerMatchesByPlayerId(user.id);
          
          console.log('All player matches:', allMatches);
          
          // Filter for completed matches and get the most recent one
          const completedMatches = allMatches.filter((match: any) => match.status === 'completed');
          
          console.log('Completed matches:', completedMatches);
          
          if (completedMatches && completedMatches.length > 0) {
            // Get the most recent completed match (assuming they're sorted by date)
            const lastMatch = completedMatches[0];
            
            // Ensure all expected fields are present for MatchCard
            console.log('Last completed match (pre-transform):', lastMatch);
            
            // Explicitly map all required fields to ensure nothing is missing
            const transformedMatch = {
              id: lastMatch.match_id || lastMatch.id,
              match_id: lastMatch.match_id || lastMatch.id,
              player_name: lastMatch.player_name,
              opponent_name: lastMatch.opponent_name,
              course_name: lastMatch.course_name,
              date: lastMatch.date,
              tee_time: lastMatch.tee_time || '',
              status: lastMatch.status,
              player_points: lastMatch.points,
              opponent_points: lastMatch.opponent_points,
              player_gross_score: lastMatch.gross_score,
              opponent_gross_score: lastMatch.opponent_gross_score,
              player_net_score: lastMatch.net_score,
              opponent_net_score: lastMatch.opponent_net_score,
              nine_played: lastMatch.nine_played
            };
            
            console.log('Transformed match for MatchCard:', transformedMatch);
            setLastCompletedMatch(transformedMatch);
          }
        } catch (matchError) {
          console.warn('Failed to load last completed match:', matchError);
          // Keep lastCompletedMatch as null
        }
      } catch (err: any) {
        console.error('Error loading dashboard data:', err);
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
        setDataLoaded(true);
        console.groupEnd();
      }
    };

    if (user?.id && user?.email && !dataLoaded) {
      loadData();
    }
  }, [user?.id, user?.email, dataLoaded]); // Remove dashboardService dependency to prevent re-runs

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
      <Typography variant={isMobile ? 'h5' : 'h4'} gutterBottom>{playerInfo.name}</Typography>
      
      <Grid container spacing={isMobile ? 1 : 3}>
        {/* Profile Card - Combined Player and Team Info */}
        <Grid item xs={12} md={6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Grid container spacing={2}>
              <Grid item xs={12} sm={6}>
                <Typography variant="body2">Email: {playerInfo.email || 'N/A'}</Typography>
                <Typography variant="body2">Index: {playerInfo.index?.toFixed(1) || 'Not set'}</Typography>
                <Typography variant="body2">Years in SAPS: {playerInfo.years_active ?? 'N/A'}</Typography>
              </Grid>
              {playerTeamInfo && (
                <Grid item xs={12} sm={6}>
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
        
        {/* Last Completed Match */}
        <Grid item xs={12}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>Last Completed Match</Typography>
            {lastCompletedMatch ? (
              <MatchCard match={lastCompletedMatch} />
            ) : (
              <Typography variant="body2" color="textSecondary">
                No completed matches found
              </Typography>
            )}
          </Paper>
        </Grid>

      </Grid>
    </Box>
  );
};

export default Dashboard;
