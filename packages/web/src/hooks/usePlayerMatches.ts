import { useState, useEffect, useMemo } from 'react';
import {
  PlayerMatchExtended,
  ServiceFactory,
} from '@saps-golf/shared';
import { useSupabase } from '../contexts/SupabaseContext';

/**
 * Hook to fetch all matches (upcoming and completed) for a given player using the optimized service.
 * @param playerId - The ID of the player whose matches to fetch.
 * @param seasonId - Optional season ID to filter matches. If not provided, uses active season.
 * @returns Object containing upcoming matches, completed matches, loading state, and any errors.
 */
export function usePlayerMatches(playerId?: string, seasonId?: string) {
  const supabase = useSupabase();
  console.log(`[usePlayerMatches] Hook rendered with playerId: ${playerId}`);

  const matchesService = useMemo(() => {
    const factory = new ServiceFactory(supabase);
    return factory.getMatchesService();
  }, [supabase]);

  const [matches, setMatches] = useState<PlayerMatchExtended[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    console.log(`[usePlayerMatches] useEffect triggered with playerId: ${playerId}, seasonId: ${seasonId}`);
    const fetchMatches = async () => {
      if (!playerId) {
        console.log('[usePlayerMatches] No playerId, skipping fetch.');
        setLoading(false);
        return;
      }

      try {
        console.log(`[usePlayerMatches] Fetching matches for playerId: ${playerId}, seasonId: ${seasonId}`);
        setLoading(true);
        setError(null);

        // Fetch all matches using the optimized service method
        const allMatches = await matchesService.getPlayerMatchesByPlayerId(playerId, seasonId);
        console.log('[usePlayerMatches] Fetched matches data:', allMatches);
        setMatches(allMatches);

      } catch (err) {
        console.error('Error fetching player matches:', err);
        setError(err instanceof Error ? err : new Error('Failed to fetch matches'));
      } finally {
        setLoading(false);
      }
    };

    fetchMatches();
  }, [playerId, seasonId, matchesService]);

  return { matches, loading, error };
}
