import { useState, useEffect, useMemo } from 'react';
import {
  Match,
  MatchesService,
  UpcomingMatch,
  InProgressMatch,
  CompletedMatch,
  MatchStatus,
} from '@saps-golf/shared';
import { useSupabase } from '../contexts/SupabaseContext';

type PlayerMatches = UpcomingMatch | InProgressMatch | CompletedMatch;

/**
 * Hook to fetch and manage all details for a specific match, including the individual player matchups.
 * @param matchId - The ID of the match to fetch.
 * @returns Object containing the main match data, home and away player matches, loading state, and any errors.
 */
export function useMatchDetails(matchId?: string) {
  const supabase = useSupabase();
  // Use useMemo to prevent re-creating the service on every render
  const matchesService = useMemo(() => new MatchesService(supabase), [supabase]);

  const [match, setMatch] = useState<Match | null>(null);
  const [homePlayerMatches, setHomePlayerMatches] = useState<PlayerMatches[]>([]);
  const [awayPlayerMatches, setAwayPlayerMatches] = useState<PlayerMatches[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const fetchMatchDetails = async () => {
      if (!matchId) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // 1. Fetch the main match object
        const matchData = await matchesService.getMatchById(matchId);
        if (!matchData) {
          throw new Error('Match not found');
        }
        setMatch(matchData);

        // 2. Determine the status category for fetching player matches
        let playerMatchStatus: 'upcoming' | 'completed' | 'in_progress';
        if (matchData.status === MatchStatus.Completed) {
          playerMatchStatus = 'completed';
        } else if (matchData.status === MatchStatus.InProgress) {
          playerMatchStatus = 'in_progress';
        } else {
          playerMatchStatus = 'upcoming'; // Covers 'pending' and 'scheduled'
        }

        // 3. Fetch all player matches for both teams in parallel
        const [homeMatches, awayMatches] = await Promise.all([
          matchesService.getPlayerMatchesByStatus(
            matchId,
            matchData.home_team_id,
            playerMatchStatus
          ),
          matchesService.getPlayerMatchesByStatus(
            matchId,
            matchData.away_team_id,
            playerMatchStatus
          ),
        ]);

        setHomePlayerMatches(homeMatches);
        setAwayPlayerMatches(awayMatches);

      } catch (err) {
        console.error('Error fetching match details:', err);
        setError(
          err instanceof Error ? err : new Error('Failed to fetch match details')
        );
        // Clear data on error
        setMatch(null);
        setHomePlayerMatches([]);
        setAwayPlayerMatches([]);
      } finally {
        setLoading(false);
      }
    };

    fetchMatchDetails();
    // Adding matchesService to dependency array as it's created with useMemo
  }, [matchId, matchesService]);

  return { match, homePlayerMatches, awayPlayerMatches, loading, error };
}