// hooks/useMatchDetails.ts
import { useState, useEffect } from 'react';
import { MatchDetails, MatchesService, PlayerRepository } from '@saps-golf/shared'; // Adjust the import path as needed
import { useParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useSupabase } from '../contexts/SupabaseContext';
import { UpcomingMatch, CompletedMatch } from '@saps-golf/shared';
import { id } from 'date-fns/locale';

export function useMatchDetails(playerId?: string) {
    const supabase = useSupabase();
    const matchService = new MatchesService(supabase, new PlayerRepository(supabase));
    const [data, setData] = useState<MatchDetails | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const [upcomingMatches, setUpcomingMatches] = useState<UpcomingMatch[]>([]);
    const [completedMatches, setCompletedMatches] = useState<CompletedMatch[]>([]);
    const [opponentUpcomingMatches, setOpponentUpcomingMatches] = useState<UpcomingMatch[]>([]);
    const [opponentCompletedMatches, setOpponentCompletedMatches] = useState<CompletedMatch[]>([]);    
    useEffect(() => {
      const fetchData = async () => {
        if (!playerId) {
          setLoading(false);
          return;
        }

        try {
          setLoading(true);
          const matches = await matchService.getUpcomingMatchesForPlayer(playerId);
          if (!matches || matches.length === 0) {
            throw new Error('Matches not found');
          }
          console.log('Matches loaded:', matches);
          const matchDetails = await matchService.getMatchDetails(matches[0].match_id, playerId);
          if (!matchDetails) {
            throw new Error('Match not found');
          }
          console.log('Match details loaded:', matchDetails);
          const [upcoming, completed] = await Promise.all([
            matchService.getUpcomingMatchesForPlayer(matchDetails.player_id),
            matchService.getCompletedMatchesForPlayer(matchDetails.player_id)
          ]);
          console.log('Upcoming matches loaded:', upcoming);
          console.log('Completed matches loaded:', completed);            
          const [opponentUpcoming, opponentCompleted] = await Promise.all([
            matchService.getUpcomingMatchesForPlayer(matchDetails.opponent_id),
            matchService.getCompletedMatchesForPlayer(matchDetails.opponent_id)
          ]);
          console.log('Opponent upcoming matches loaded:', opponentUpcoming);
          console.log('Opponent completed matches loaded:', opponentCompleted);
          setData(matchDetails);
          setUpcomingMatches(upcoming);
          setCompletedMatches(completed);
          setOpponentUpcomingMatches(opponentUpcoming);
          setOpponentCompletedMatches(opponentCompleted);
        } catch (err) {
          setError(err instanceof Error ? err : new Error('Failed to fetch match details'));
        } finally {
          setLoading(false);
        }
      };
  
      fetchData();
    }, [playerId]);
  
    return { data, loading, error, upcomingMatches, completedMatches, opponentUpcomingMatches, opponentCompletedMatches };
  }

  export function useHeadtoHead(playerId?: string, opponentId?: string, matchId?: string) {
    const supabase = useSupabase();
    const matchService = new MatchesService(supabase, new PlayerRepository(supabase));
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);
    const [playerTeamUpcomingHeadtoHead, setPlayerTeamUpcomingHeadtoHead] = useState<UpcomingMatch[]>([]);
    const [playerTeamCompletedHeadtoHead, setPlayerTeamCompletedHeadtoHead] = useState<CompletedMatch[]>([]);
    const [opponentTeamUpcomingHeadtoHead, setOpponentTeamUpcomingHeadtoHead] = useState<UpcomingMatch[]>([]);
    const [opponentTeamCompletedHeadtoHead, setOpponentTeamCompletedHeadtoHead] = useState<CompletedMatch[]>([]);

    useEffect(() => {
        const fetchData = async () => {
          if (!matchId || !playerId || !opponentId) {
            setLoading(false);
            return;
          }
  
          try {
            setLoading(true);
            const matchDetails = await matchService.getMatchDetails(matchId, playerId);
            if (!matchDetails) {
            throw new Error('Match not found');
            }
            console.log('Match details loaded:', matchDetails);
            const playerTeamUpcomingHeadtoHeadTemp = await matchService.getUpcomingMatchesForPlayer(matchDetails.player_id);
            const playerTeamCompletedHeadtoHeadTemp = await matchService.getCompletedMatchesForPlayer(matchDetails.player_id);
            const opponentTeamUpcomingHeadtoHeadTemp = await matchService.getUpcomingMatchesForPlayer(matchDetails.opponent_id);
            const opponentTeamCompletedHeadtoHeadTemp = await matchService.getCompletedMatchesForPlayer(matchDetails.opponent_id);
             
            // Filter and sort upcoming matches - use team_id from the match details
            const playerUpcomingTeamPlayers = playerTeamUpcomingHeadtoHeadTemp
            .filter(match => match.team_id === matchDetails.player_team_id)
            .sort((a, b) => (a.position || 0) - (b.position || 0));

            const opponentUpcomingTeamPlayers = opponentTeamUpcomingHeadtoHeadTemp
            .filter(match => match.team_id === matchDetails.opponent_team_id)
            .sort((a, b) => (a.position || 0) - (b.position || 0));

            // Filter and sort completed matches - use team_id from the match details
            const playerCompletedTeamPlayers = playerTeamCompletedHeadtoHeadTemp
            .filter(match => match.team_id === matchDetails.player_team_id)
            .sort((a, b) => (a.position || 0) - (b.position || 0));

            const opponentCompletedTeamPlayers = opponentTeamCompletedHeadtoHeadTemp
            .filter(match => match.team_id === matchDetails.opponent_team_id)
            .sort((a, b) => (a.position || 0) - (b.position || 0));

            console.log('Filtered Player Team:', playerUpcomingTeamPlayers);
            console.log('Filtered Opponent Team:', opponentUpcomingTeamPlayers);

            // Set the state with filtered and sorted data
            setPlayerTeamUpcomingHeadtoHead(playerUpcomingTeamPlayers);
            setOpponentTeamUpcomingHeadtoHead(opponentUpcomingTeamPlayers);
            setPlayerTeamCompletedHeadtoHead(playerCompletedTeamPlayers);
            setOpponentTeamCompletedHeadtoHead(opponentCompletedTeamPlayers);

        } catch (err) {
            setError(err instanceof Error ? err : new Error('Failed to fetch match details'));
        } finally {
            setLoading(false);
        }
    };

    fetchData();
    }, [matchId, playerId, opponentId]);
    return { playerTeamUpcomingHeadtoHead, opponentTeamUpcomingHeadtoHead, playerTeamCompletedHeadtoHead, opponentTeamCompletedHeadtoHead };
  }