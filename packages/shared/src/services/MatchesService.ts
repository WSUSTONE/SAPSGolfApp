// packages/shared/src/services/MatchesService.ts
import { MatchWithDetails, Player, PlayerMatch } from '../types';

import { SupabaseClient } from '@supabase/supabase-js';
import { ServiceFactory } from './serviceFactory';
import { PlayerRepository } from './playerRepository';
import {
  MatchDetails,
  PlayerMatchup,
  MatchStatus,
  PlayerMatchView,
  PlayerMatchExtended,
  UpcomingMatch,
  CompletedMatch,
  InProgressMatch,
  PlayerNextMatch,
} from '../types/matchInterfaces';
import { NinePlayed } from '../types/enums';
import { CourseHole } from '../types';

// Re-export types for backward compatibility
export type {
  PlayerMatchView,
  PlayerMatchExtended,
  UpcomingMatch,
  CompletedMatch,
  InProgressMatch,
  PlayerNextMatch,
};

/**
 * Service for optimized match-related operations using database views and RPCs
 */
export class MatchesService {
  private supabase: SupabaseClient;
  private factory: ServiceFactory;
  private playerRepo: PlayerRepository;

  constructor(supabaseClient: SupabaseClient, factory: ServiceFactory) {
    this.supabase = supabaseClient;
    this.factory = factory;
    this.playerRepo = factory.getPlayerRepository();
  }

  public async getMatchDetails(matchId: string): Promise<MatchDetails | null> {
    console.log(`Fetching match details for match ID: ${matchId}`);
    
    try {
      const { data, error } = await this.supabase.rpc('get_match_details', {
        p_match_id: matchId,
      });

      if (error) {
        console.error('Error fetching match details:', error);
        return null;
      }

      console.log('Match details RPC response:', data);
      
      if (!data || data.length === 0) {
        console.log('No match details found for ID:', matchId);
        return null;
      }

      const matchData = data[0];
      console.log('Using match data:', matchData);
    return {
      id: matchData.id,
      date: matchData.date,
      status: matchData.status,
      course_name: matchData.course_name,
      season_name: matchData.season_name,
      home_team_name: matchData.home_team_name,
      away_team_name: matchData.away_team_name,
      home_team_score: matchData.home_team_score,
      away_team_score: matchData.away_team_score,
      home_team_id: matchData.home_team_id,
      away_team_id: matchData.away_team_id,
      season_id: matchData.season_id,
      course_id: matchData.course_id,
    } as MatchDetails;
    } catch (error) {
      console.error('Error fetching match details:', error);
      return null;
    }
  }

  public async getPlayerMatches(matchId: string): Promise<PlayerMatchView[]> {
    console.log(`Fetching player matches for match ID: ${matchId}`);
    
    const { data, error } = await this.supabase
      .from('player_matches_extended')
      .select('*')
      .eq('match_id', matchId);

    if (error) {
      console.error('Error fetching player matches for match:', error);
      return [];
    }
    
    console.log('Raw player matches data from database:', data);
    if (data && data.length > 0) {
      console.log('First player match fields:', Object.keys(data[0]));
      console.log('First player match player_handicap:', data[0].player_handicap);
      console.log('First player match handicap:', data[0].handicap);
      console.log('First player match player_index:', data[0].player_index);
    }
    
    return (data as PlayerMatchView[]) || [];
  }

  public async getPlayerMatchesByPlayerId(playerId: string): Promise<PlayerMatchExtended[]> {
    try {
      console.log(`Fetching player matches for player ID: ${playerId}`);
      
      // First, try to use the optimized view for player matches
      const { data: viewData, error: viewError } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId);

      if (viewError) {
        console.warn('Error fetching from player_matches_extended view:', viewError);
        console.log('Falling back to RPC method...');
        
        // Fallback to using the RPC method
        const { data: rpcData, error: rpcError } = await this.supabase.rpc('get_player_matches_by_status', {
          p_player_id: playerId
        });
        
        if (rpcError) {
          console.error('Error fetching player matches using RPC:', rpcError);
          throw rpcError;
        }
        
        return (rpcData as PlayerMatchExtended[]) || [];
      }
      
      return (viewData as PlayerMatchExtended[]) || [];
    } catch (error) {
      console.error('Error in getPlayerMatchesByPlayerId:', error);
      throw error;
    }
  }

  public async updateMatchStatus(
    matchId: string,
    status: MatchStatus
  ): Promise<MatchDetails | null> {
    const { data, error } = await this.supabase
      .from('matches')
      .update({ status })
      .eq('id', matchId)
      .select()
      .single();

    if (error) {
      console.error(`Error updating match status to ${status}:`, error);
      throw error;
    }

    return data as MatchDetails;
  }

  async getCourseHoles(
    courseId: string,
    teeId: string,
    ninePlayed: NinePlayed
  ): Promise<CourseHole[]> {
    try {
      const { data: holes, error } = await this.supabase.rpc('get_course_holes', {
        p_course_id: courseId,
        p_tee_id: teeId,
      });

      if (error) {
        console.error('Error fetching course holes:', error);
        return [];
      }

      if (!holes || holes.length === 0) {
        return [];
      }

      const typedHoles = holes as CourseHole[];

      if (ninePlayed === NinePlayed.Front) {
        return typedHoles.slice(0, 9);
      } else {
        return typedHoles.slice(9, 18);
      }
    } catch (error) {
      console.error('Error in getCourseHoles:', error);
      return [];
    }
  }

  /**
   * Get the next match for a player, prioritizing InProgress matches over Upcoming ones
   * Uses player_matches_extended view directly instead of a dedicated view
   * @param playerId The UUID of the player
   * @returns The player's next match or null if none exists
   */
  public async getPlayerNextMatch(playerId: string): Promise<PlayerNextMatch | null> {
    try {
      console.log(`Fetching next match for player ID: ${playerId}`);
      
      // Use player_matches_extended directly instead of the RPC
      const { data, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .in('status', ['in_progress', 'scheduled', 'upcoming'])
        .order('status', { ascending: true }) // in_progress first (alphabetically)
        .order('date', { ascending: true })
        .order('tee_time', { ascending: true })
        .limit(1)
        .maybeSingle();
      
      if (error) {
        console.error('Error fetching player next match:', error);
        throw error;
      }
      
      // Return result or null if no match found
      return data as PlayerNextMatch | null;
    } catch (error) {
      console.error('Error in getPlayerNextMatch:', error);
      throw error;
    }
  }

  /**
   * Gets completed matches for a player
   * @param playerId The ID of the player
   * @returns Array of completed matches
   */
  public async getPlayerCompletedMatches(playerId: string): Promise<CompletedMatch[]> {
    try {
      console.log(`Fetching completed matches for player ID: ${playerId}`);
      
      // Get all player matches and filter for completed
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'completed');
      
      if (error) {
        console.error('Error fetching player completed matches:', error);
        throw error;
      }
      
      return (matches || []) as CompletedMatch[];
    } catch (error) {
      console.error('Error in getPlayerCompletedMatches:', error);
      throw error;
    }
  }

  /**
   * Gets a player's in-progress match if one exists
   * @param playerId The ID of the player
   * @returns The player's in-progress match or null if none exists
   */
  public async getPlayerInProgressMatch(playerId: string): Promise<InProgressMatch | null> {
    try {
      console.log(`Fetching in-progress match for player ID: ${playerId}`);
      
      // Get player matches and filter for in_progress
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'in_progress')
        .limit(1);
      
      if (error) {
        console.error('Error fetching player in-progress match:', error);
        throw error;
      }
      
      return matches && matches.length > 0 ? matches[0] as InProgressMatch : null;
    } catch (error) {
      console.error('Error in getPlayerInProgressMatch:', error);
      throw error;
    }
  }

  /**
   * Gets upcoming matches for a player
   * @param playerId The ID of the player
   * @returns Array of upcoming matches
   */
  public async getPlayerUpcomingMatches(playerId: string): Promise<UpcomingMatch[]> {
    try {
      console.log(`Fetching upcoming matches for player ID: ${playerId}`);
      
      // Get player matches and filter for scheduled
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'scheduled');
      
      if (error) {
        console.error('Error fetching player upcoming matches:', error);
        throw error;
      }
      
      return (matches || []) as UpcomingMatch[];
    } catch (error) {
      console.error('Error in getPlayerUpcomingMatches:', error);
      throw error;
    }
  }
}
