import { useState, useEffect, useMemo, useCallback } from 'react';
import { ServiceFactory, MatchDetails, PlayerMatchView, MatchStatus } from '@saps-golf/shared';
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

    setLoading(true);
    setError(null);

    try {
      console.log('MatchDetailsHook: Fetching match details for ID:', matchId);
      
      // Fetch match details - the service will handle ID resolution if needed
      const details = await matchesService.getMatchDetails(matchId);
      if (details) {
        console.log('MatchDetailsHook: Match details loaded with ID:', details.id);
        setMatch(details);
      } else {
        setError(new Error('Match not found'));
        return;
      }

      // Fetch player matches using the resolved match ID from details
      const playerMatchesData = await matchesService.getPlayerMatches(details.id);
      console.log('MatchDetailsHook: All player matches data:', playerMatchesData);
      
      // Process matches to ensure we have both players for each match
      const processedMatches = playerMatchesData.flatMap(pm => {
        const matches = [];
        
        // Add the main player
        matches.push({
          ...pm,
          // Ensure we use consistent field names for the player data
          player_id: pm.player_id,
          player_name: pm.player_name,
          player_handicap: pm.player_handicap,
          position: pm.position,
          team_id: pm.team_id,
          opponent_id: pm.opponent_id,
          opponent_name: pm.opponent_name,
          opponent_handicap: pm.opponent_handicap,
          points: pm.points || 0,
          gross_score: pm.gross_score,
          net_score: pm.net_score,
          status: pm.status,
          match_id: pm.match_id
        });
        
        // If there's an opponent, add them as a separate record
        if (pm.opponent_id) {
          matches.push({
            ...pm,
            // Swap player and opponent fields
            player_id: pm.opponent_id,
            player_name: pm.opponent_name,
            player_handicap: pm.opponent_handicap,
            opponent_id: pm.player_id,
            opponent_name: pm.player_name,
            opponent_handicap: pm.player_handicap,
            // Invert points since this is from the opponent's perspective
            points: pm.opponent_points || 0,
            // Keep other fields the same
            position: pm.position,
            team_id: pm.opponent_team_id,
            gross_score: pm.opponent_gross_score,
            net_score: pm.opponent_net_score,
            status: pm.status,
            match_id: pm.match_id
          });
        }
        
        return matches;
      });
      
      // Now separate by team
      const homeMatches = processedMatches.filter(pm => pm.team_id === details.home_team_id);
      const awayMatches = processedMatches.filter(pm => pm.team_id === details.away_team_id);
      
      console.log('MatchDetailsHook: Processed home player matches:', homeMatches);
      console.log('MatchDetailsHook: Processed away player matches:', awayMatches);
      
      // Sort by position to ensure consistent ordering
      homeMatches.sort((a, b) => (a.position || 0) - (b.position || 0));
      awayMatches.sort((a, b) => (a.position || 0) - (b.position || 0));
      
      setHomePlayerMatches(homeMatches);
      setAwayPlayerMatches(awayMatches);
    } catch (err) {
      console.error('MatchDetailsHook: Error fetching match details:', err);
      setError(new Error('Failed to load match details'));
    } finally {
      setLoading(false);
    }
  }, [matchId, matchesService]);

  useEffect(() => {
    fetchMatchDetails();
  }, [fetchMatchDetails]);

  const updateMatchStatus = useCallback(async (status: MatchStatus) => {
    if (!match) return;

    try {
      console.log('MatchDetailsHook: Updating match status for ID:', match.id, 'to status:', status);
      console.log('MatchDetailsHook: Full match object:', match);
      console.log('MatchDetailsHook: Original matchId from URL:', matchId);
      
      // Double-check: let's verify this ID exists in the matches table first
      console.log('MatchDetailsHook: About to call updateMatchStatus with ID:', match.id);
      
      // Use the match ID from the loaded match details (this is guaranteed to be the correct matches.id)
      const success = await matchesService.updateMatchStatus(match.id, status);
      if (success) {
        setMatch({ ...match, status });
        console.log('MatchDetailsHook: Match status updated successfully');
      } else {
        console.error('MatchDetailsHook: Failed to update match status');
      }
    } catch (err) {
      console.error('MatchDetailsHook: Error updating match status:', err);
      console.error('MatchDetailsHook: Error details:', JSON.stringify(err, null, 2));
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