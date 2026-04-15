// This file's content is from its optimized version, now integrated as the standard file.
import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';
import { Typography, Box, Paper, Grid, Button, Skeleton } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import PhoneIphoneIcon from '@mui/icons-material/PhoneIphone';
import RefreshIcon from '@mui/icons-material/Refresh';
import type { PlayerInfo, TeamInfo, LeaderboardStats } from '@saps-golf/core/services/dashboardService';
import { DraftService } from '@saps-golf/core';
import { PlayerNextMatchComponent } from '../components/PlayerNextMatch';
import { PlayerTournamentMatches } from '../components/PlayerTournamentMatches';
import MatchCard from '../components/MatchCard';
import { DraftCard } from '../components/DraftCard';
import MainHero from '../components/common/MainHero';
import { useOpponentContacts } from '../hooks/useOpponentContacts';
// PlayerLeaderboardEntry import removed as it's not used

const Dashboard = () => {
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
  const [draftDismissed, setDraftDismissed] = useState(() => {
    try {
      const dismissed = JSON.parse(localStorage.getItem('dismissedDrafts') || '[]');
      return dismissed as string[];
    } catch {
      return [] as string[];
    }
  });
  const logDashboard = useDebugLogger('ui', 'Dashboard');

  const lastMatchOpponentId = lastCompletedMatch?.opponent_id;
  const opponentContacts = useOpponentContacts(lastMatchOpponentId ? [lastMatchOpponentId] : []);

  const getYearsInLeague = (yearJoined?: number | null, skippedYears?: number[] | null) => {
    if (!yearJoined) return null;
    const currentYear = new Date().getFullYear();
    const rawYears = Math.max(0, currentYear - yearJoined + 1);
    const validSkippedYears = Array.isArray(skippedYears)
      ? skippedYears.filter((year) => Number.isFinite(Number(year)) && Number(year) >= yearJoined && Number(year) <= currentYear)
      : [];

    return Math.max(0, rawYears - validSkippedYears.length);
  };

  const resolveJoinYear = (record: any): number | null => {
    if (!record) return null;
    if (record.year_joined != null) return Number(record.year_joined);
    if (record.years_active != null) return new Date().getFullYear() - Number(record.years_active);
    return null;
  };

  useEffect(() => {
    const loadData = async () => {
      try {
        logDashboard('--- Dashboard Data Loading: start ---');
        setLoading(true);
        setError(null);

        if (!user?.id || !user?.email) {
          logDashboard('Missing user ID or email; aborting load.');
          setError('Please sign in to view your dashboard');
          return;
        }

        if (!isLinked || !player?.id) {
          logDashboard('User is not linked to a player account; aborting load.');
          setError('Your account is not linked to a player profile. Please contact an administrator.');
          return;
        }
        
        logDashboard(`Loading data for player: ${player.name} (${player.id})`);

        // PERFORMANCE OPTIMIZATION: Load data more efficiently
        logDashboard('Loading player info and team info...');
        
        // Load basic player and team info (fast)
        const [playerData, teamInfo] = await Promise.all([
          dashboardService.getPlayerInfo({ id: player.id }),
          dashboardService.getPlayerTeamInfo(player.id)
        ]);

        logDashboard('Player and team info loaded.');
        const fallbackPlayerInfo: PlayerInfo = {
          id: player.id,
          name: player.name ?? 'Player',
          email: player.email ?? undefined,
          index: player.index ?? undefined,
          phone: player.phone ?? undefined,
        };
        const fallbackJoinYear = resolveJoinYear(player as any);
        if (fallbackJoinYear != null) {
          fallbackPlayerInfo.year_joined = fallbackJoinYear;
        }
        if (Array.isArray((player as any).skipped_years)) {
          (fallbackPlayerInfo as any).skipped_years = (player as any).skipped_years;
        }

        // Some RPC paths can omit year_joined; preserve it from auth-linked player context.
        const mergedPlayerInfo: PlayerInfo = {
          ...fallbackPlayerInfo,
          ...(playerData ?? {}),
        };
        if (resolveJoinYear(mergedPlayerInfo as any) == null && fallbackJoinYear != null) {
          mergedPlayerInfo.year_joined = fallbackJoinYear;
        }

        setPlayerInfo(mergedPlayerInfo);
        setPlayerTeamInfo(teamInfo);

        // Load matches and draft info in parallel for maximum speed
        logDashboard('Loading matches and draft info in parallel...');
        const [allMatches, draftResult] = await Promise.all([
          serviceFactory.getMatchesService().getPlayerMatchesByPlayerId(player.id),
          supabase ? (async () => {
            try {
              const draftService = new DraftService(supabase);
              return await draftService.getActiveSeasonDraft();
            } catch (error) {
              logDashboard('Failed to load draft info', error);
              return { success: false, data: null };
            }
          })() : Promise.resolve({ success: false, data: null })
        ]);
        
        logDashboard('Matches and draft info loaded.', { matchCount: allMatches.length });
        
        // Process match data
        const completedMatches = allMatches.filter((match: any) => match.status === 'completed');
        
        // Set last completed match
        if (completedMatches && completedMatches.length > 0) {
          const rawMatch = completedMatches[0];
          
          logDashboard('Raw match data.', rawMatch);
          logDashboard('Player/opponent summary.', {
            playerName: rawMatch.player_name,
            opponentName: rawMatch.opponent_name,
            opponentTeam: rawMatch.opponent_team_name,
          });
          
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
          
          logDashboard('Transformed match ready for card.', transformedMatch);
          setLastCompletedMatch(transformedMatch);
        }

        // Calculate leaderboard stats from match data (no slow RPC call!)
        logDashboard('Calculating leaderboard stats from match data...');
        if (completedMatches.length > 0) {
          const totalPoints = completedMatches.reduce((sum: number, match: any) => sum + (match.points_earned || match.points || 0), 0);
          const matchesPlayed = completedMatches.length;
          const avgPoints = matchesPlayed > 0 ? (totalPoints / matchesPlayed) : 0;
          
          const calculatedStats: LeaderboardStats = {
            player_id: player.id,
            rank: 0,
            points: totalPoints,
            total_players: matchesPlayed,
          };
          
          // Try to get actual rank from leaderboard service (non-blocking)
          try {
            const fullStats = await dashboardService.getPlayerLeaderboardStats(player.id);
            if (fullStats) {
              calculatedStats.rank = fullStats.rank;
              calculatedStats.total_players = fullStats.total_players;
              calculatedStats.team_rank = fullStats.team_rank;
            }
          } catch {
            // Rank unavailable — will show points only
          }
          
          logDashboard('Leaderboard stats calculated.', {
            totalPoints,
            matchesPlayed,
            avgPoints: Number(avgPoints.toFixed(2)),
          });
          
          setLeaderboardStats(calculatedStats);
        }

        // Set draft info
        if (draftResult.success && draftResult.data) {
          setDraftInfo(draftResult.data);
        }
      } catch (err: any) {
        logDashboard('Error loading dashboard data', err);
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
        logDashboard('--- Dashboard Data Loading: end ---');
      }
    };

    if (user?.id && user?.email && isLinked && player?.id) {
      loadData();
    }
  }, [user?.id, user?.email, player?.id, isLinked]);

  const retryLoad = () => {
    setLoading(true);
    setError(null);
    // Trigger re-render which will re-run the useEffect
    setPlayerInfo(null);
  };

  if (loading) {
    return (
      <Box sx={{ p: { xs: 1, sm: 2, md: 3 } }}>
        <Skeleton variant="text" width={200} height={40} sx={{ mb: 2 }} />
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <Skeleton variant="rounded" height={80} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Skeleton variant="rounded" height={160} />
          </Grid>
          <Grid item xs={12} sm={6}>
            <Skeleton variant="rounded" height={160} />
          </Grid>
          <Grid item xs={12}>
            <Skeleton variant="rounded" height={200} />
          </Grid>
        </Grid>
      </Box>
    );
  }

  if (error) {
    return (
      <Box sx={{ p: 3, textAlign: 'center' }}>
        <Typography color="error" gutterBottom>Error: {error}</Typography>
        <Button
          variant="outlined"
          startIcon={<RefreshIcon />}
          onClick={retryLoad}
          sx={{ mt: 1 }}
        >
          Retry
        </Button>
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
    <Box sx={{ p: { xs: 1, sm: 2, md: 3 }, maxWidth: 1400, mx: 'auto' }}>
      <MainHero
        title={playerInfo?.name || 'Dashboard'}
        subtitle="Your SAPS Golf Dashboard"
      />

      {/* Mobile App Banner — always full width */}
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, borderLeft: '4px solid', borderColor: 'primary.main', mb: { xs: 1.5, sm: 2, md: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
          <Box>
            <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: { xs: '1rem', sm: '1.25rem' } }}>
              <PhoneIphoneIcon fontSize="small" />
              Get the Mobile App
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Install the SAPS Golf mobile app for quicker scoring and on-the-go access.
            </Typography>
          </Box>
          <Button variant="outlined" size="small" component={RouterLink} to="/get-mobile-app" sx={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
            View Install Instructions
          </Button>
        </Box>
      </Paper>

      {/* Draft Card — full width */}
      {draftInfo && !draftDismissed.includes(draftInfo.draft?.id) && (
        <Box sx={{ mb: { xs: 1.5, sm: 2, md: 3 } }}>
          <DraftCard
            draft={draftInfo.draft}
            playerInDraft={draftInfo.playerInDraft}
            isPlayersTurn={draftInfo.isPlayersTurn}
            playerTeamName={draftInfo.playerTeamName}
            playerPositionBucket={draftInfo.playerPositionBucket}
            onDismiss={draftInfo.draft?.status === 'completed' ? () => {
              const next = [...draftDismissed, draftInfo.draft.id];
              setDraftDismissed(next);
              localStorage.setItem('dismissedDrafts', JSON.stringify(next));
            } : undefined}
          />
        </Box>
      )}

      {/* Tournament Matches — full width */}
      <Box sx={{ mb: { xs: 1.5, sm: 2, md: 3 } }}>
        <PlayerTournamentMatches />
      </Box>

      {/* Main 2-column layout: left=matches, right=leaderboard */}
      <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }} alignItems="flex-start">

        {/* ── LEFT COLUMN (matches) ── */}
        <Grid item xs={12} md={8}>
          <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }}>

            {/* Next Match (Coming Up) */}
            <Grid item xs={12}>
              <PlayerNextMatchComponent />
            </Grid>

            {/* Last Completed Match */}
            <Grid item xs={12}>
              <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
                <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                  Last Completed Match
                </Typography>
                {lastCompletedMatch ? (
                  <MatchCard match={lastCompletedMatch} opponentContact={lastMatchOpponentId ? opponentContacts[lastMatchOpponentId] : undefined} />
                ) : (
                  <Box sx={{ py: 1 }}>
                    <Typography variant="body2" fontWeight="bold">No completed matches yet</Typography>
                    <Typography variant="body2" color="textSecondary">
                      Your match results will appear here after completion.
                    </Typography>
                    {playerInfo && (
                      <Typography variant="body2" color="textSecondary" sx={{ mb: 1 }}>
                        {getYearsInLeague(resolveJoinYear(playerInfo as any), (playerInfo as any)?.skipped_years)} years in league
                      </Typography>
                    )}
                  </Box>
                )}
              </Paper>
            </Grid>

          </Grid>
        </Grid>

        {/* ── RIGHT COLUMN (leaderboard only) ── */}
        <Grid item xs={12} md={4}>
          <Grid container spacing={{ xs: 1.5, sm: 2, md: 3 }}>

            {/* Leaderboard Card */}
            {leaderboardStats && (
              <Grid item xs={12} sm={6} md={12}>
                <Paper sx={{ p: { xs: 1.5, sm: 2 } }}>
                  <Typography variant="h6" gutterBottom sx={{ fontSize: { xs: '1rem', sm: '1.25rem' } }}>
                    Leaderboard
                  </Typography>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                    {leaderboardStats.rank > 0 && (
                      <Typography variant="body2">
                        <strong>Overall Position:</strong> #{leaderboardStats.rank} of {leaderboardStats.total_players}
                      </Typography>
                    )}
                    <Typography variant="body2"><strong>Points:</strong> {leaderboardStats.points}</Typography>
                    {leaderboardStats.team_rank !== undefined && (
                      <Typography variant="body2"><strong>Team Standing:</strong> #{leaderboardStats.team_rank}</Typography>
                    )}
                  </Box>
                </Paper>
              </Grid>
            )}

          </Grid>
        </Grid>

      </Grid>
    </Box>
  );
};

export default Dashboard;
