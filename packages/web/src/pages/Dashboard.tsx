// This file's content is from its optimized version, now integrated as the standard file.
import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { Typography, Box, Paper, Grid, useMediaQuery, useTheme } from '@mui/material';
import type { PlayerInfo, TeamInfo, LeaderboardStats } from '@saps-golf/shared/services/dashboardService';
import { DraftService } from '@saps-golf/shared';
import { PlayerNextMatchComponent } from '../components/PlayerNextMatch';
import MatchCard from '../components/MatchCard';
import { DraftCard } from '../components/DraftCard';
// PlayerLeaderboardEntry import removed as it's not used

const Dashboard = () => {
  const theme = useTheme();
  const serviceFactory = useServiceFactory();
  const dashboardService = useMemo(() => serviceFactory.getDashboardService(), [serviceFactory]);
  const [playerInfo, setPlayerInfo] = useState<PlayerInfo | null>(null);
  const [playerTeamInfo, setPlayerTeamInfo] = useState<TeamInfo | null>(null);
  const { user, player, isLinked } = useAuth();
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaderboardStats, setLeaderboardStats] = useState<LeaderboardStats | null>(null);
  const [lastCompletedMatch, setLastCompletedMatch] = useState<any>(null);
  const [draftInfo, setDraftInfo] = useState<any>(null);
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

        if (!isLinked || !player?.id) {
          console.error('User is not linked to a player account');
          setError('Your account is not linked to a player profile. Please contact an administrator.');
          return;
        }
        
        console.log(`Loading data for player: ${player.name} (${player.id})`);

        // PERFORMANCE OPTIMIZATION: Load data more efficiently
        console.log('🔄 Loading player info and team info...');
        
        // Load basic player and team info (fast)
        const [playerData, teamInfo] = await Promise.all([
          dashboardService.getPlayerInfo({ id: player.id }),
          dashboardService.getPlayerTeamInfo(player.id)
        ]);

        console.log('✅ Player and team info loaded');
        setPlayerInfo(playerData || player);
        setPlayerTeamInfo(teamInfo);

        // Load matches and draft info in parallel for maximum speed
        console.log('🔄 Loading matches and draft info in parallel...');
        const [allMatches, draftResult] = await Promise.all([
          serviceFactory.getMatchesService().getPlayerMatchesByPlayerId(player.id),
          supabase ? (async () => {
            try {
              const draftService = new DraftService(supabase);
              return await draftService.getActiveSeasonDraft();
            } catch (error) {
              console.warn('Failed to load draft info:', error);
              return { success: false, data: null };
            }
          })() : Promise.resolve({ success: false, data: null })
        ]);
        
        console.log('✅ Matches and draft info loaded:', allMatches.length, 'matches');
        
        // Process match data
        const completedMatches = allMatches.filter((match: any) => match.status === 'completed');
        
        // Set last completed match
        if (completedMatches && completedMatches.length > 0) {
          const rawMatch = completedMatches[0];
          
          console.log('🔍 Raw match data:', rawMatch);
          console.log('🔍 Player name:', rawMatch.player_name);
          console.log('🔍 Opponent name:', rawMatch.opponent_name);
          console.log('🔍 Opponent team name:', rawMatch.opponent_team_name);
          
          // Transform PlayerMatchExtended data to MatchCard expected format
          const transformedMatch = {
            ...rawMatch,
            // Map PlayerMatchExtended fields to MatchCard expected fields
            player_gross_score: rawMatch.gross_score,
            player_net_score: rawMatch.net_score,
            player_points: rawMatch.points,
            // opponent fields are already correctly named
            course_name: rawMatch.course_name,
            player_name: rawMatch.player_name,
            opponent_name: rawMatch.opponent_name,
            tee_time: rawMatch.tee_time || 'TBD'
          };
          
          console.log('🔍 Transformed match:', transformedMatch);
          setLastCompletedMatch(transformedMatch);
        }

        // Calculate leaderboard stats from match data (no slow RPC call!)
        console.log('🔄 Calculating leaderboard stats from match data...');
        if (completedMatches.length > 0) {
          const totalPoints = completedMatches.reduce((sum: number, match: any) => sum + (match.points_earned || match.points || 0), 0);
          const matchesPlayed = completedMatches.length;
          const avgPoints = matchesPlayed > 0 ? (totalPoints / matchesPlayed) : 0;
          
          const calculatedStats: LeaderboardStats = {
            player_id: player.id,
            rank: 0, // We don't calculate rank here since it requires all players' data
            total_points: totalPoints,
            matches_played: matchesPlayed,
            avg_points: avgPoints,
            wins: completedMatches.filter((m: any) => (m.points_earned || m.points || 0) > 6).length,
            losses: completedMatches.filter((m: any) => (m.points_earned || m.points || 0) < 6).length,
            ties: completedMatches.filter((m: any) => (m.points_earned || m.points || 0) === 6).length
          };
          
          console.log('✅ Leaderboard stats calculated:', {
            totalPoints,
            matchesPlayed,
            avgPoints: avgPoints.toFixed(2)
          });
          
          setLeaderboardStats(calculatedStats);
        }

        // Set draft info
        if (draftResult.success && draftResult.data) {
          setDraftInfo(draftResult.data);
        }
      } catch (err: any) {
        console.error('Error loading dashboard data:', err);
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
        console.groupEnd();
      }
    };

    if (user?.id && user?.email && isLinked && player?.id) {
      loadData();
    }
  }, [user, player, isLinked, dashboardService, serviceFactory, supabase]);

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
        {/* Draft Card - If there's an active draft */}
        {draftInfo && (
          <Grid item xs={12} md={draftInfo.draft.status === 'completed' ? 6 : 12}>
            <DraftCard
              draft={draftInfo.draft}
              playerInDraft={draftInfo.playerInDraft}
              isPlayersTurn={draftInfo.isPlayersTurn}
              playerTeamName={draftInfo.playerTeamName}
            />
          </Grid>
        )}

        {/* Profile Card - Combined Player and Team Info */}
        <Grid item xs={12} md={draftInfo?.draft.status === 'completed' ? 6 : 6}>
          <Paper sx={{ p: 2, height: '100%' }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
              <Typography variant="body2">
                <strong>Email:</strong> {playerInfo.email || 'N/A'}
              </Typography>
              <Typography variant="body2">
                <strong>Handicap Index:</strong> {playerInfo.index?.toFixed(1) || 'Not set'}
              </Typography>
              <Typography variant="body2">
                <strong>Years in SAPS:</strong> {playerInfo.years_active ?? 'N/A'}
              </Typography>
              {playerTeamInfo && (
                <>
                  <Typography variant="body2">
                    <strong>Team:</strong> {playerTeamInfo.team_name || 'N/A'}
                  </Typography>
                  <Typography variant="body2">
                    <strong>Position:</strong> #{playerTeamInfo.player_position ?? 'N/A'}
                  </Typography>
                </>
              )}
            </Box>
          </Paper>
        </Grid>
        
        {/* Leaderboard Position - Only show if data available */} 
        {leaderboardStats && (
          <Grid item xs={12} md={6}>
            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>Leaderboard</Typography>
              <Typography>Overall Position: {leaderboardStats.rank} of {leaderboardStats.total_players}</Typography>
              <Typography>Points: {leaderboardStats.points}</Typography>
              {leaderboardStats.team_rank !== undefined && (
                <Typography>Team Standing: {leaderboardStats.team_rank}</Typography>
              )}
            </Paper>
          </Grid>
        )}
        
        {/* Next Match */}
        <Grid item xs={12}>
          <PlayerNextMatchComponent />
        </Grid>
        
        {/* Last Completed Match - Only show if data available */}
        {lastCompletedMatch ? (
          <Grid item xs={12}>
            <Paper sx={{ p: 2 }}>
              <Typography variant="h6" gutterBottom>Last Completed Match</Typography>
              <MatchCard match={lastCompletedMatch} />
            </Paper>
          </Grid>
        ) : (
          <Grid item xs={12}>
            <Paper sx={{ p: 1.5 }}>
              <Typography variant="body1" fontWeight="bold">No completed matches found</Typography>
              <Typography variant="body2" color="textSecondary">
                Your match results will appear here after completion.
              </Typography>
            </Paper>
          </Grid>
        )}

      </Grid>
    </Box>
  );
};

export default Dashboard;
