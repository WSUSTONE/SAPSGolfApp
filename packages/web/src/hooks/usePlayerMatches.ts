import { useState, useEffect, useMemo } from 'react';
import {
  UpcomingMatch,
  CompletedMatch,
  ServiceFactory,
} from '@saps-golf/shared';
import { useSupabase } from '../contexts/SupabaseContext';

/**
 * Hook to fetch all matches (upcoming and completed) for a given player.
 * @param playerId - The ID of the player whose matches to fetch.
 * @returns Object containing upcoming matches, completed matches, loading state, and any errors.
 */
export function usePlayerMatches(playerId?: string) {
  const supabase = useSupabase();
  
  // Services are memoized to prevent re-creation on every render.
  const { matchesService, playerRepository } = useMemo(() => {
    const factory = new ServiceFactory(supabase);
    return {
      matchesService: factory.getMatchesService(),
      playerRepository: factory.getPlayerRepository(),
    };
  }, [supabase]);

  const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
  const [completedMatches, setCompletedMatches] = useState<CompletedMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchMatches = async () => {
      if (!playerId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);
        console.log(`[usePlayerMatches] Fetching matches for player ID: ${playerId}`);

        // First, get the player's team ID, as it's needed for upcoming matches.
        const player = await playerRepository.getPlayerById(playerId);
        if (!player || !player.team_id) {
          throw new Error('Could not find player or team for the current user.');
        }
        const teamId = player.team_id;

        // Fetch upcoming and completed matches in parallel for efficiency.
        const [upcoming, completed] = await Promise.all([
          matchesService.getUpcomingMatchesForTeam(teamId),
          matchesService.getPlayerCompletedMatches(playerId),
        ]);

        setUpcomingMatches(upcoming);
        setCompletedMatches(completed);
        console.log(`[usePlayerMatches] Fetched matches for player ID: ${playerId}`);
      } catch (err) {
        console.error('Error fetching player matches:', err);
        setError(err instanceof Error ? err : new Error('Failed to fetch matches'));
      } finally {
        setLoading(false);
      }
    };

    fetchMatches();
  }, [playerId, matchesService, playerRepository]);

  return { upcomingMatches, completedMatches, loading, error };
}
