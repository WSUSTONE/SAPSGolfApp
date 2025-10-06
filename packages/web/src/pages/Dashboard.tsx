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

        // Use the combined dashboard data method for more efficient loading
        const {
          player: playerData,
          teamInfo,
          leaderboardStats
        } = await dashboardService.getPlayerDashboardData({
          id: player.id // Use player ID instead of auth user ID
        });

        console.log('Player data loaded successfully');
        
        setPlayerInfo(playerData || player);
        setPlayerTeamInfo(teamInfo);
        setLeaderboardStats(leaderboardStats);

        // Load last completed match
        try {
          const matchesService = serviceFactory.getMatchesService();
          const allMatches = await matchesService.getPlayerMatchesByPlayerId(player.id);
          
          // Filter for completed matches and get the most recent one
          const completedMatches = allMatches.filter((match: any) => match.status === 'completed');
          
          if (completedMatches && completedMatches.length > 0) {
            // Get the most recent completed match (assuming they're sorted by date)
            const rawMatch = completedMatches[0];
            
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
            
            setLastCompletedMatch(transformedMatch);
          }
        } catch (matchError) {
          console.warn('Failed to load last completed match:', matchError);
          // Keep lastCompletedMatch as null
        }

        // Load draft information
        if (supabase) {
          try {
            const draftService = new DraftService(supabase);
            const draftResult = await draftService.getActiveSeasonDraft();
            if (draftResult.success && draftResult.data) {
              setDraftInfo(draftResult.data);
            }
          } catch (draftError) {
            console.warn('Failed to load draft info:', draftError);
            // Keep draftInfo as null
          }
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
