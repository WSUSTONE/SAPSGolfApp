import { useState, useEffect, useMemo } from 'react';
import { PlayerMatchExtended } from '@saps-golf/core';
import { useServiceFactory } from '../contexts/ServiceContext';
import { useDebugLogger } from '../contexts/DebugLoggingContext';

/**
 * Hook to fetch all matches (upcoming and completed) for a given player using the optimized service.
 * @param playerId - The ID of the player whose matches to fetch.
 * @param seasonId - Optional season ID to filter matches. If not provided, uses active season.
 * @returns Object containing upcoming matches, completed matches, loading state, and any errors.
 */
export function usePlayerMatches(playerId?: string, seasonId?: string) {
  const serviceFactory = useServiceFactory();
  const logMatches = useDebugLogger('matches', 'usePlayerMatches');

  const matchesService = useMemo(() => {
    return serviceFactory.getMatchesService();
  }, [serviceFactory]);

  const [matches, setMatches] = useState<PlayerMatchExtended[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    logMatches('useEffect triggered', { playerId, seasonId });
    const fetchMatches = async () => {
      if (!playerId) {
        logMatches('No playerId provided, skipping fetch.');
        setLoading(false);
        return;
      }

      // Prevent duplicate calls while already loading
      if (loading) {
        logMatches('Already loading, skipping duplicate fetch.');
        return;
      }

      try {
        logMatches('Fetching matches', { playerId, seasonId });
        setLoading(true);
        setError(null);

        // Fetch all matches using the optimized service method
        const allMatches = await matchesService.getPlayerMatchesByPlayerId(playerId, seasonId);
        logMatches('Fetched matches data', allMatches);
        setMatches(allMatches);

      } catch (err) {
        logMatches('Error fetching player matches', err);
        setError(err instanceof Error ? err : new Error('Failed to fetch matches'));
      } finally {
        setLoading(false);
      }
    };

    fetchMatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playerId, seasonId]);

  return { matches, loading, error };
}
