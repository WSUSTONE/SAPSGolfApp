import { useState, useEffect, useMemo, useCallback } from 'react';
import { ServiceFactory, MatchDetails, PlayerMatchView, MatchStatus } from '@saps-golf/shared';
import { useSupabase } from '../contexts/SupabaseContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

/**
 * Hook to fetch and manage all details for a specific match, including the individual player matchups.
 * @param matchId - The ID of the match to fetch.
 * @returns Object containing the main match data, home and away player matches, loading state, and any errors.
 */
export function useMatchDetails(matchId?: string) {
  const supabase = useSupabase();
  // Use useMemo to prevent re-creating the service on every render
  const factory = useMemo(() => new ServiceFactory(supabase), [supabase]);
  const matchesService = useMemo(() => factory.getMatchesService(), [factory]);
  const logMatches = useDebugLogger('matches', 'MatchDetailsHook');

  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [homePlayerMatches, setHomePlayerMatches] = useState<PlayerMatchView[]>([]);
  const [awayPlayerMatches, setAwayPlayerMatches] = useState<PlayerMatchView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchMatchDetails = useCallback(async () => {
    if (!matchId) return;

    setLoading(true);
    setError(null);

    try {
      logMatches('Fetching match details', { matchId });
      
      // Fetch match details - the service will handle ID resolution if needed
      const details = await matchesService.getMatchDetails(matchId);
      if (details) {
        logMatches('Match details loaded', details);
        setMatch(details);
      } else {
        setError(new Error('Match not found'));
        return;
      }

      // Fetch player matches using the resolved match ID from details
      const playerMatchesData = await matchesService.getPlayerMatches(details.id);
      logMatches('Player matches loaded', {
        count: playerMatchesData.length,
        homeTeamId: details.home_team_id,
        awayTeamId: details.away_team_id,
      });
      
      // The RPC already returns all player matches, no need to duplicate
      // Just separate by team
      const homeMatches = playerMatchesData.filter(pm => pm.team_id === details.home_team_id);
      const awayMatches = playerMatchesData.filter(pm => pm.team_id === details.away_team_id);
      
      logMatches('Processed player matches', {
        homeCount: homeMatches.length,
        awayCount: awayMatches.length,
      });
      
      // Sort by position to ensure consistent ordering
      homeMatches.sort((a, b) => (a.position || 0) - (b.position || 0));
      awayMatches.sort((a, b) => (a.position || 0) - (b.position || 0));
      
      setHomePlayerMatches(homeMatches);
      setAwayPlayerMatches(awayMatches);
    } catch (err) {
      logMatches('Error fetching match details', err);
      setError(new Error('Failed to load match details'));
    } finally {
      setLoading(false);
    }
  }, [matchId, matchesService, logMatches]);

  useEffect(() => {
    fetchMatchDetails();
  }, [fetchMatchDetails]);

  const updateMatchStatus = useCallback(async (status: MatchStatus) => {
    if (!match) return;

    try {
      logMatches('Updating match status', { matchId: match.id, status, urlMatchId: matchId });
      
      // Use the match ID from the loaded match details (this is guaranteed to be the correct matches.id)
      const success = await matchesService.updateMatchStatus(match.id, status);
      if (success) {
        setMatch({ ...match, status });
        logMatches('Match status updated successfully');
      } else {
        logMatches('Failed to update match status');
      }
    } catch (err) {
      logMatches('Error updating match status', err);
    }
  }, [match, matchesService, matchId]);

  return {
    match,
    homePlayerMatches,
    awayPlayerMatches,
    loading,
    error,
    updateMatchStatus,
    refreshMatchDetails: fetchMatchDetails,
  };
}