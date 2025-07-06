import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  MatchDetails,
  ServiceFactory,
  PlayerMatchView,
  MatchStatus,
} from '@saps-golf/shared';
import { useSupabase } from '../contexts/SupabaseContext';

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

  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [homePlayerMatches, setHomePlayerMatches] = useState<PlayerMatchView[]>([]);
  const [awayPlayerMatches, setAwayPlayerMatches] = useState<PlayerMatchView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchMatchDetails = useCallback(async () => {
    if (!matchId) return;

    try {
      setLoading(true);
      const matchDetails = await matchesService.getMatchDetails(matchId);
      setMatch(matchDetails);

      if (matchDetails) {
        const allPlayerMatches = await matchesService.getPlayerMatches(matchId);
        console.log('All player matches data:', allPlayerMatches);

        const homeMatches = allPlayerMatches.filter(
          (pm) => pm.team_id === matchDetails.home_team_id
        );
        const awayMatches = allPlayerMatches.filter(
          (pm) => pm.team_id === matchDetails.away_team_id
        );
        
        console.log('Home player matches:', homeMatches);
        console.log('Away player matches:', awayMatches);

        setHomePlayerMatches(homeMatches);
        setAwayPlayerMatches(awayMatches);
      }
    } catch (err) {
      setError(err as Error);
      console.error('Failed to fetch match details:', err);
    } finally {
      setLoading(false);
    }
  }, [matchId, matchesService]);

  useEffect(() => {
    fetchMatchDetails();
  }, [fetchMatchDetails]);

  const updateMatchStatus = useCallback(
    async (status: MatchStatus) => {
      if (!matchId) return;

      try {
        setLoading(true);
        const updatedMatch = await matchesService.updateMatchStatus(
          matchId,
          status
        );
        setMatch(updatedMatch);
      } catch (err) {
        setError(err as Error);
        console.error(`Failed to update match status to ${status}:`, err);
      } finally {
        setLoading(false);
      }
    },
    [matchId, matchesService]
  );

  return {
    match,
    homePlayerMatches,
    awayPlayerMatches,
    loading,
    error,
    updateMatchStatus,
  };
}