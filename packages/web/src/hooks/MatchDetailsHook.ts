import { useState, useEffect, useMemo, useCallback } from 'react';
import { ServiceFactory, MatchDetails, PlayerMatchView, MatchStatus } from '@saps-golf/core';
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
        sample: playerMatchesData.length > 0 ? {
          team_id: (playerMatchesData[0] as any).team_id,
          opponent_team_id: (playerMatchesData[0] as any).opponent_team_id,
          position: playerMatchesData[0].position,
          player_name: playerMatchesData[0].player_name,
        } : null,
      });
      console.log('[MatchDetailsHook] Raw player matches:', playerMatchesData.map(pm => ({
        player_name: pm.player_name,
        position: pm.position,
        team_id: (pm as any).team_id,
        opponent_team_id: (pm as any).opponent_team_id,
      })));
      
      // All rows are canonical pairings — don't split, pass all sorted by position.
      // HeadToHeadTable uses home_team_id per row to determine left/right orientation.
      const allMatches = [...playerMatchesData].sort((a, b) => (a.position || 0) - (b.position || 0));

      logMatches('Processed player matches', { count: allMatches.length });

      setHomePlayerMatches(allMatches);
      setAwayPlayerMatches([]);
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

  const markPlayerAbsent = useCallback(async (playerMatchId: string): Promise<{ success: boolean; error?: string }> => {
    return matchesService.markPlayerAbsent(playerMatchId);
  }, [matchesService]);

  const markOpponentAbsent = useCallback(async (playerMatchId: string): Promise<{ success: boolean; error?: string }> => {
    return matchesService.markOpponentAbsent(playerMatchId);
  }, [matchesService]);

  const unmarkPlayerAbsent = useCallback(async (playerMatchId: string): Promise<{ success: boolean; error?: string }> => {
    return matchesService.unmarkPlayerAbsent(playerMatchId);
  }, [matchesService]);

  const unmarkOpponentAbsent = useCallback(async (playerMatchId: string): Promise<{ success: boolean; error?: string }> => {
    return matchesService.unmarkOpponentAbsent(playerMatchId);
  }, [matchesService]);

  return {
    match,
    homePlayerMatches,
    awayPlayerMatches,
    loading,
    error,
    updateMatchStatus,
    refreshMatchDetails: fetchMatchDetails,
    markPlayerAbsent,
    markOpponentAbsent,
    unmarkPlayerAbsent,
    unmarkOpponentAbsent,
  };
}