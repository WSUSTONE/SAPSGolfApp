import { SupabaseClient } from '@supabase/supabase-js';
import { ServiceFactory } from './serviceFactory';
import { PlayerRepository } from './playerRepository';
import {
  MatchDetails,
  MatchStatus,
  PlayerMatchView,
  PlayerMatchExtended,
  UpcomingMatch,
  CompletedMatch,
  InProgressMatch,
  PlayerNextMatch,
  MatchLeaderInfo,
} from '../types/matchInterfaces';
import { NinePlayed } from '../types/enums';
import { CourseHole } from '../types';
import { Score } from '../types/scoreTypes';
import { getSharedLogger } from './logging';
import type { DebugDomain } from '../types/debug';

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
  private logger = getSharedLogger('matches' as DebugDomain, 'MatchesService');

  constructor(supabaseClient: SupabaseClient, factory: ServiceFactory) {
    this.supabase = supabaseClient;
    this.factory = factory;
    this.playerRepo = factory.getPlayerRepository();
  }

  private normalizeMatchPerspective(match: any, requestedPlayerId: string): any {
    const requestedId = String(requestedPlayerId || '');
    const rowPlayerId = String(match?.player_id || '');
    const rowOpponentId = String(match?.opponent_id || '');
    const orientationMeta = {
      row_player_id: match?.player_id ?? null,
      row_opponent_id: match?.opponent_id ?? null,
      is_perspective_normalized: false,
    };

    if (!requestedId || rowPlayerId === requestedId || rowOpponentId !== requestedId) {
      return {
        ...match,
        ...orientationMeta,
      };
    }

    return {
      ...match,
      row_player_id: match?.player_id ?? null,
      row_opponent_id: match?.opponent_id ?? null,
      is_perspective_normalized: true,
      player_id: match.opponent_id ?? match.player_id,
      opponent_id: match.player_id ?? match.opponent_id,
      player_name: match.opponent_name ?? match.player_name,
      opponent_name: match.player_name ?? match.opponent_name,
      player_handicap: match.opponent_handicap ?? match.player_handicap,
      opponent_handicap: match.player_handicap ?? match.opponent_handicap,
      player_team_id: match.opponent_team_id ?? match.player_team_id ?? match.opponent_actual_team_id,
      opponent_team_id: match.player_team_id ?? match.opponent_team_id,
      player_team_name: match.opponent_team_name ?? match.player_team_name ?? match.opponent_actual_team_name,
      opponent_team_name: match.player_team_name ?? match.opponent_team_name,
      player_tee_id: match.opponent_tee_id ?? match.player_tee_id,
      opponent_tee_id: match.player_tee_id ?? match.opponent_tee_id,
      tee_id: match.opponent_tee_id ?? match.player_tee_id ?? match.tee_id,
      points: match.opponent_points ?? match.points,
      opponent_points: match.points ?? match.opponent_points,
      gross_score: match.opponent_gross_score ?? match.gross_score,
      opponent_gross_score: match.gross_score ?? match.opponent_gross_score,
      net_score: match.opponent_net_score ?? match.net_score,
      opponent_net_score: match.net_score ?? match.opponent_net_score,
    };
  }

  /**
   * Get the actual match ID from a player match ID
   * This handles cases where the URL contains a player_matches.id instead of matches.id
   */
  public async getMatchIdFromPlayerMatchId(playerMatchId: string): Promise<string | null> {
    try {
      const { data, error } = await this.supabase
        .from('player_matches')
        .select('match_id')
        .eq('id', playerMatchId)
        .single();

      if (error) {
        this.logger('Error fetching match ID from player match ID', error);
        return null;
      }

      return data?.match_id || null;
    } catch (error) {
      this.logger('Error in getMatchIdFromPlayerMatchId', error);
      return null;
    }
  }

  public async getMatchDetails(matchId: string): Promise<MatchDetails | null> {
    this.logger('Fetching match details', { matchId });
    
    try {
      // Try to get match details directly first
      let { data, error } = await this.supabase.rpc('get_match_details', {
        p_match_id: matchId,
      });

      this.logger('Match details RPC response', data);

      // If no data found, check if this might be a player match ID
      if ((!data || data.length === 0) && !error) {
        this.logger('No data found from RPC, attempting to resolve player match ID');
        const realMatchId = await this.getMatchIdFromPlayerMatchId(matchId);
        if (realMatchId) {
          this.logger('Resolved player match ID to actual match ID', realMatchId);
          const result = await this.supabase.rpc('get_match_details', {
            p_match_id: realMatchId,
          });
          data = result.data;
          error = result.error;
        }
      }

      if (error) {
        this.logger('Error fetching match details', error);
        return null;
      }

      if (!data || data.length === 0) {
        this.logger('No match details found for ID', matchId);
        return null;
      }

      const matchData = data[0];
      this.logger('Match RPC payload', { matchData, originalMatchId: matchId });
      return {
        id: matchData.id, // Use the ID from RPC response (this is the actual matches.id)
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
        week_number: matchData.week_number,
      } as MatchDetails;
    } catch (error) {
      this.logger('Error fetching match details (catch)', error);
      return null;
    }
  }

  public async getPlayerMatches(matchId: string): Promise<PlayerMatchView[]> {
    this.logger('Fetching player matches for match', matchId);
    
    // Use RPC function to bypass the problematic player_matches_extended view
    const { data, error } = await (this.supabase as any).rpc('get_player_matches_for_match', {
      p_match_id: matchId
    });

    if (error) {
      this.logger('Error fetching player matches for match', error);
      return [];
    }
    
    this.logger('Player matches RPC result', {
      count: data?.length ?? 0,
      sample: data && data.length > 0 ? data[0] : null,
    });

    const normalized = (data || []).map((row: any) => ({
      ...row,
      position: row.position ?? row.pos,
      status: row.status ?? row.match_status,
      date: row.date ?? row.match_date,
    }));

    return normalized as PlayerMatchView[];
  }

  public async getPlayerMatchesByPlayerId(playerId: string, seasonId?: string): Promise<PlayerMatchExtended[]> {
    try {
      this.logger('Fetching player matches by player ID', { playerId, seasonId: seasonId || 'active' });
      
      // Use the updated RLS function that supports separate tee IDs
      const { data: rpcData, error: rpcError } = await this.supabase.rpc('get_player_matches_by_id', {
        p_player_id: playerId,
        p_season_id: seasonId || null
      });
      
      if (rpcError) {
        this.logger('Error fetching player matches using RLS function', rpcError);
        throw rpcError;
      }
      
      if (rpcData && rpcData.length > 0) {
        this.logger('[MatchesService] Raw match sample', {
          keys: Object.keys(rpcData[0]),
          sample: rpcData[0],
        });
      }

      const normalizedPerspectiveData = (rpcData || []).map((match: any) =>
        this.normalizeMatchPerspective(match, playerId)
      );

      // Transform the RLS function data to match PlayerMatchExtended interface
      const transformedData = normalizedPerspectiveData.map((match: any) => ({
        ...match,
        status:
          match.status ??
          match.match_status ??
          match.player_match_status ??
          match.match_state ??
          null,
        // Ensure backward compatibility with existing interface
        tee_id: match.player_tee_id || match.tee_id, // Use player_tee_id as primary, fallback to tee_id
        player_name:
          match.player_name ||
          match.player_display_name ||
          match.player_full_name ||
          match.player_primary_name ||
          match.player,
        opponent_name:
          match.opponent_name ||
          match.opponent_player_name ||
          match.opponent_display_name ||
          match.opponent_primary_name ||
          match.opponent,
        team_name: match.team_name || match.player_team_name || match.team || null,
        opponent_team_name:
          match.opponent_team_name ||
          match.opponent_actual_team_name ||
          match.opponent_team_display_name ||
          match.opponent_team ||
          null,
      }));

      if (transformedData.length > 0) {
        this.logger('[MatchesService] Transformed match sample', {
          keys: Object.keys(transformedData[0]),
          sample: transformedData[0],
        });
      }
      
      return transformedData as PlayerMatchExtended[];
    } catch (error) {
      this.logger('Error in getPlayerMatchesByPlayerId', error);
      throw error;
    }
  }

  public async updateMatchStatus(
    matchId: string,
    status: MatchStatus
  ): Promise<MatchDetails | null> {
    this.logger('Attempting to update match status', { matchId, status });
    
    try {
      // Use RPC function to bypass RLS restrictions
      const { data, error } = await this.supabase.rpc('update_match_status', {
        p_match_id: matchId,
        p_status: status
      });

      if (error) {
        this.logger(`Error updating match status to ${status}`, error);
        
        // If RPC function doesn't exist yet, fall back to direct update
        if (error.code === '42883') { // function does not exist
          this.logger('RPC function not found, falling back to direct update');
          const fallbackResult = await this.supabase
            .from('matches')
            .update({ status })
            .eq('id', matchId)
            .select()
            .single();
          
          if (fallbackResult.error) {
            this.logger('Fallback update failed', fallbackResult.error);
            throw fallbackResult.error;
          }
          
          return fallbackResult.data as MatchDetails;
        }
        
        throw error;
      }

      if (!data || data.length === 0) {
        this.logger('No data returned from update_match_status RPC');
        return null;
      }

      this.logger('Successfully updated match status via RPC');
      return data[0] as MatchDetails;
    } catch (error) {
      this.logger('Unexpected error updating match status', error);
      throw error;
    }
  }

  /**
   * Get the match leader information using the get_match_leader RPC
   * This calculates live scores and points based on recorded scores
   */
  async getMatchLeader(matchId: string): Promise<MatchLeaderInfo | null> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_match_leader', {
          p_match_id: matchId
        });

      if (error) {
        this.logger('Error fetching match leader', error);
        return null;
      }

      if (!data || !data.found) {
        this.logger('No match leader data found');
        return null;
      }

      return data as MatchLeaderInfo;
    } catch (error) {
      this.logger('Error in getMatchLeader', error);
      return null;
    }
  }

  /**
   * Get course holes for a course
   */
  async getCourseHoles(
    courseId: string,
    teeId: string,
    ninePlayed: NinePlayed
  ): Promise<CourseHole[]> {
    try {
      this.logger('getCourseHoles RPC request', { courseId, teeId, ninePlayed });
      
      const { data: holes, error } = await this.supabase.rpc('get_course_holes', {
        p_course_id: courseId,
        p_tee_id: teeId,
      });

      this.logger('getCourseHoles RPC response', { holeCount: holes?.length ?? 0, error });

      if (error) {
        this.logger('Error fetching course holes', error);
        return [];
      }

      if (!holes || holes.length === 0) {
        this.logger('No holes data returned from getCourseHoles');
        return [];
      }

      const typedHoles = holes as CourseHole[];
      this.logger('Processing holes for ninePlayed', { ninePlayed, total: typedHoles.length });

      if (ninePlayed === NinePlayed.Front) {
        const frontNine = typedHoles.slice(0, 9);
        this.logger('Returning front 9 holes', frontNine.length);
        return frontNine;
      } else {
        const backNine = typedHoles.slice(9, 18);
        this.logger('Returning back 9 holes', backNine.length);
        return backNine;
      }
    } catch (error) {
      this.logger('Error in getCourseHoles', error);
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
      this.logger('Fetching next match for player ID', playerId);
      
      // Use RLS function to get player matches with separate tee support
      const { data: rpcData, error } = await this.supabase.rpc('get_player_matches_by_id', {
        p_player_id: playerId
      });

      if (error) {
        this.logger('Error fetching player matches via RLS', error);
        throw error;
      }

      if (!rpcData || rpcData.length === 0) {
        return null;
      }

      const normalizedPerspectiveData = rpcData.map((match: any) =>
        this.normalizeMatchPerspective(match, playerId)
      );

      // Filter for active matches and sort by priority
      const activeMatches = normalizedPerspectiveData.filter((match: any) => 
        ['in_progress', 'scheduled', 'upcoming'].includes(match.status)
      );

      if (activeMatches.length === 0) {
        return null;
      }

      // Sort by status priority (in_progress first, then scheduled/upcoming)
      // Then by date and tee_time
      activeMatches.sort((a: any, b: any) => {
        const statusPriority = { 'in_progress': 1, 'scheduled': 2, 'upcoming': 2 };
        const aPriority = statusPriority[a.status as keyof typeof statusPriority] || 3;
        const bPriority = statusPriority[b.status as keyof typeof statusPriority] || 3;
        
        if (aPriority !== bPriority) return aPriority - bPriority;
        
        // If same status, sort by date then tee_time
        const dateCompare = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        if (dateCompare !== 0) return dateCompare;
        
        return (a.tee_time || '').localeCompare(b.tee_time || '');
      });

      const nextMatch = activeMatches[0];

      // Transform the data to match PlayerNextMatch interface
      const result: PlayerNextMatch = {
        ...nextMatch,
        player_match_id: nextMatch.id,
        // Ensure backward compatibility with tee_id
        tee_id: nextMatch.player_tee_id || nextMatch.tee_id,
      };

      return result;
    } catch (error) {
      this.logger('Error in getPlayerNextMatch', error);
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
      this.logger('Fetching completed matches for player ID', playerId);
      
      // Get all player matches and filter for completed
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'completed');
      
      if (error) {
        this.logger('Error fetching completed matches', error);
        throw error;
      }
      
      return (matches || []) as CompletedMatch[];
    } catch (error) {
      this.logger('Error in getPlayerCompletedMatches', error);
      throw error;
    }
  }

  /**
   * Gets a player's in-progress match if one exists
   * @param playerId The ID of the player
   * @returns The player's in-progress match or null if none exists
   */
  public async getPlayerInProgressMatch(playerId: string): Promise<PlayerMatchExtended | null> {
    try {
      this.logger('Fetching in-progress match for player ID', playerId);
      
      // Get player matches and filter for in_progress
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'in_progress')
        .limit(1);
      
      if (error) {
        this.logger('Error fetching in-progress match', error);
        throw error;
      }
      
      return matches && matches.length > 0 ? matches[0] as PlayerMatchExtended : null;
    } catch (error) {
      this.logger('Error in getPlayerInProgressMatch', error);
      throw error;
    }
  }

  /**
   * Gets upcoming matches for a player
   * @param playerId The ID of the player
   * @returns Array of upcoming matches
   */
  public async getPlayerUpcomingMatches(playerId: string): Promise<PlayerMatchExtended[]> {
    try {
      this.logger('Fetching upcoming matches for player ID', playerId);
      
      // Get player matches and filter for scheduled
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'scheduled');
      
      if (error) {
        this.logger('Error fetching upcoming matches', error);
        throw error;
      }
      
      return (matches || []) as PlayerMatchExtended[];
    } catch (error) {
      this.logger('Error in getPlayerUpcomingMatches', error);
      throw error;
    }
  }

  /**
   * Get a single player match by its ID from player_matches_extended view
   * @param playerMatchId The ID of the player match
   * @returns The player match or null if not found
   */
  public async getPlayerMatchById(playerMatchId: string): Promise<PlayerMatchExtended | null> {
    try {
      this.logger('Fetching player match by ID', playerMatchId);
      
      // Use RPC function to work with RLS
      const { data, error } = await this.supabase
        .rpc('get_player_match_by_id', { p_player_match_id: playerMatchId })
        .single();
      
      if (error) {
        this.logger('Error fetching player match by ID via RPC', error);
        return null;
      }
      
      if (!data) {
        this.logger('No player match found for ID', playerMatchId);
        return null;
      }
      
      return data as PlayerMatchExtended;
    } catch (error) {
      this.logger('Error in getPlayerMatchById', error);
      return null;
    }
  }

  /**
   * Get scores for a player match
   * @param playerMatchId The ID of the player_match
   * @returns Array of scores for the player match
   */
  public async getScoresByPlayerMatchId(playerMatchId: string): Promise<Score[]> {
    try {
      this.logger('Fetching scores for player match ID', playerMatchId);
      
      // First try to use the RPC function
      try {
        const { data: rpcData, error: rpcError } = await this.supabase.rpc('get_player_match_scores', {
          p_player_match_id: playerMatchId
        });
        
        if (!rpcError && rpcData) {
          this.logger('Successfully fetched scores using RPC', { playerMatchId });
          return rpcData as Score[];
        } else if (rpcError) {
          this.logger('RPC error while fetching scores', rpcError);
        }
      } catch (rpcErr) {
        this.logger('RPC method not available, falling back to direct score query', rpcErr);
      }
      
      // Fall back to direct query if RPC fails
      // Get the match_id and player_id from player_matches for fallback query
      const { data: playerMatch, error: playerMatchError } = await this.supabase
        .from('player_matches')
        .select('match_id, player_id')
        .eq('id', playerMatchId)
        .single();
        
      if (playerMatchError) {
        this.logger('Error fetching player_match details for scores', playerMatchError);
        return [];
      }
      
      // Try different approaches to query scores based on possible schema variations
      let data: any[] = [];
      let error: any = null;
      
      // Approach 1: Try using match_id and player_id (as per documentation)
      try {
        const response = await this.supabase
          .from('scores')
          .select('*')
          .eq('match_id', playerMatch.match_id)
          .eq('player_id', playerMatch.player_id);
        
        if (!response.error && response.data && response.data.length > 0) {
          this.logger('Successfully fetched scores using match_id/player_id filter', { matchId: playerMatch.match_id, playerId: playerMatch.player_id });
          return response.data as Score[];
        }
      } catch (err) {
        this.logger('Error fetching scores via match_id/player_id approach', err);
      }
      
      // Approach 2: Try using player_match_id directly
      try {
        const response = await this.supabase
          .from('scores')
          .select('*')
          .eq('player_match_id', playerMatchId);
        
        if (!response.error && response.data && response.data.length > 0) {
          this.logger('Successfully fetched scores using player_match_id');
          return response.data as Score[];
        }
      } catch (err) {
        this.logger('Error fetching scores via player_match_id approach', err);
      }
      
      // Approach 3: Try using a more generic query to inspect what's available
      try {
        const { data: tableInfo, error: tableError } = await this.supabase
          .from('scores')
          .select('*')
          .limit(1);
        
        if (!tableError && tableInfo) {
          this.logger('Scores table structure sample', tableInfo);
          // If we got here, the table exists but our queries didn't match
          // Return empty array since we couldn't find matching scores
        }
      } catch (err) {
        this.logger('Error inspecting scores table', err);
      }
      
      // If we got here, we couldn't find any scores with our approaches
      this.logger('No scores found for player match ID', playerMatchId);
      return [];
    } catch (error) {
      this.logger('Error in getScoresByPlayerMatchId', error);
      return [];
    }
  }
  
  /**
   * Creates a new score for a hole
   * @param matchId The match ID
   * @param playerId The player ID
   * @param holeNumber The hole number
   * @param grossScore The gross score value
   * @returns The created score or null if creation failed
   */
  public async createScore(
    matchId: string,
    playerId: string,
    holeNumber: number,
    grossScore: number = 0
  ): Promise<Score | null> {
    try {
      this.logger('Creating score for hole', { matchId, playerId, holeNumber });
      
      const { data, error } = await this.supabase
        .from('scores')
        .insert({
          match_id: matchId,
          player_id: playerId,
          hole_number: holeNumber,
          gross_score: grossScore
        })
        .select()
        .single();
      
      if (error) {
        this.logger('Error creating score', error);
        throw error;
      }
      
      return data as Score;
    } catch (error) {
      this.logger('Error in createScore', error);
      return null;
    }
  }

  /**
   * Updates a score for a hole, creating it first if it doesn't exist
   * @param scoreId The ID of the score to update, or a default ID string if it needs to be created
   * @param strokes The new gross score value
   * @param scoreData Optional data needed to create the score if it doesn't exist
   * @returns The updated or created score, or null if the operation failed
   */
  public async updateScore(
    scoreId: string, 
    strokes: number, 
    scoreData?: { 
      matchId: string, 
      playerId: string, 
      holeNumber: number 
    }
  ): Promise<Score | null> {
    try {
      this.logger('Updating score strokes', { scoreId, strokes });
      
      // Check if this is a default ID that needs to be created first
      if (scoreId.startsWith('default-') && scoreData) {
        this.logger('Creating new score record for default ID', scoreId);
        const newScore = await this.createScore(
          scoreData.matchId,
          scoreData.playerId,
          scoreData.holeNumber,
          strokes
        );
        
        if (newScore) {
          this.logger('Successfully created new score for hole', newScore.hole_number);
          return newScore;
        } else {
          this.logger('Failed to create new score');
          return null;
        }
      }
      
      // For existing scores, try the RPC function first
      try {
        const { data: rpcData, error: rpcError } = await this.supabase.rpc('update_player_score', {
          p_score_id: scoreId,
          p_gross_score: strokes
        });
        
        if (!rpcError && rpcData) {
          this.logger('Successfully updated score using RPC', { scoreId });
          return rpcData as Score;
        }
      } catch (rpcErr) {
        this.logger('RPC method not available for updating score, falling back to direct update', rpcErr);
      }
      
      // Fall back to direct update if RPC fails
      const { data, error } = await this.supabase
        .from('scores')
        .update({ gross_score: strokes })
        .eq('id', scoreId)
        .select()
        .single();
      
      if (error) {
        this.logger('Error updating score via direct query', error);
        throw error;
      }
      
      return data as Score;
    } catch (error) {
      this.logger('Error in updateScore', error);
      return null;
    }
  }

  /**
   * Get matches by season ID
   */
  public async getMatchesBySeason(seasonId: string): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .from('matches')
        .select(`
          id,
          date,
          season_id,
          home_team_id,
          away_team_id,
          course,
          course_id,
          status,
          week_number,
          is_playoff,
          notes,
          home_team_score,
          away_team_score,
          created_at,
          updated_at,
          home_team:teams!home_team_id(id, name),
          away_team:teams!away_team_id(id, name),
          course_data:courses(id, name)
        `)
        .eq('season_id', seasonId)
        .order('date', { ascending: true });

      if (error) {
        console.error('Error loading matches by season:', error);
        return { success: false, error: error.message };
      }

      // Transform the data to match expected format
      const transformedData = data?.map((match: any) => ({
        ...match,
        home_team_name: match.home_team?.name,
        away_team_name: match.away_team?.name,
        course_name: match.course_data?.name || match.course, // Fallback to legacy course field
        home_team_score: match.home_team_score || null,
        away_team_score: match.away_team_score || null
      })) || [];

      return { success: true, data: transformedData };
    } catch (error) {
      console.error('Error in getMatchesBySeason:', error);
      return { success: false, error: 'Failed to load matches' };
    }
  }

  /**
   * Create a new match
   */
  public async createMatch(matchData: {
    season_id: string;
    home_team_id: string;
    away_team_id: string;
    course_id?: string;
    match_date?: string;
    status: string;
    week_number?: number;
    is_playoff?: boolean;
    notes?: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      // Use RPC function to create match (bypasses RLS)
      // Note: create_team_match only supports basic parameters, additional fields need to be updated separately
      const { data, error } = await (this.supabase as any).rpc('create_team_match', {
        p_home_team_id: matchData.home_team_id,
        p_away_team_id: matchData.away_team_id,
        p_date: matchData.match_date || null,
        p_course_id: matchData.course_id || null,
        p_course: null, // Legacy field, can be null
        p_week_number: matchData.week_number || null,
        p_season_id: matchData.season_id,
        p_status: matchData.status
      });

      if (error) {
        console.error('Error creating match:', error);
        return { success: false, error: error.message };
      }

      // Extract the match ID from the response
      // The RPC function returns TABLE(match_id uuid), so data is an array
      const matchId = Array.isArray(data) && data.length > 0 
        ? data[0].match_id || data[0].id
        : data?.match_id || data?.id;
      
      if (!matchId) {
        console.error('No match ID returned from create_team_match. Data:', data);
        return { success: false, error: 'Failed to get match ID' };
      }

      // If we have additional fields to set, update the match after creation
      if (matchData.is_playoff || matchData.notes) {
        const updateResult = await this.updateMatch(matchId, {
          is_playoff: matchData.is_playoff,
          notes: matchData.notes
        });

        if (!updateResult.success) {
          console.warn('Match created but failed to update additional fields:', updateResult.error);
          // Still return success since the core match was created
        }
      }

      return { success: true, data: { id: matchId } };
    } catch (error) {
      console.error('Error creating match:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Update an existing match
   */
  public async updateMatch(matchId: string, matchData: {
    home_team_id?: string;
    away_team_id?: string;
    course_id?: string;
    match_date?: string;
    status?: string;
    is_playoff?: boolean;
    notes?: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const updateData: any = {};
      
      if (matchData.home_team_id !== undefined) updateData.home_team_id = matchData.home_team_id;
      if (matchData.away_team_id !== undefined) updateData.away_team_id = matchData.away_team_id;
      if (matchData.course_id !== undefined) updateData.course_id = matchData.course_id || null;
      if (matchData.match_date !== undefined) updateData.date = matchData.match_date || null;
      if (matchData.status !== undefined) updateData.status = matchData.status;
      if (matchData.is_playoff !== undefined) updateData.is_playoff = matchData.is_playoff;
      if (matchData.notes !== undefined) updateData.notes = matchData.notes || null;

      const { data, error } = await this.supabase
        .from('matches')
        .update(updateData)
        .eq('id', matchId)
        .select()
        .single();

      if (error) {
        console.error('Error updating match:', error);
        return { success: false, error: error.message };
      }

      return { success: true, data };
    } catch (error) {
      console.error('Error in updateMatch:', error);
      return { success: false, error: 'Failed to update match' };
    }
  }

  /**
   * Delete a match
   */
  public async deleteMatch(matchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('matches')
        .delete()
        .eq('id', matchId);

      if (error) {
        console.error('Error deleting match:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('Error in deleteMatch:', error);
      return { success: false, error: 'Failed to delete match' };
    }
  }

  /**
   * Recalculate player_handicap / opponent_handicap for all player_matches in a given match
   * using current player indexes and tee slope/rating.
   */
  public async recalculateMatchHandicaps(matchId: string): Promise<{ success: boolean; rowsUpdated?: number; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('recalculate_player_match_handicaps', {
        p_match_id: matchId,
      });
      if (error) return { success: false, error: error.message };
      return { success: true, rowsUpdated: data?.rows_updated ?? 0 };
    } catch (error) {
      return { success: false, error: error instanceof Error ? error.message : 'Failed to recalculate handicaps' };
    }
  }

  /**
   * Generate player matches for a specific week
   */
  public async generatePlayerMatchesForWeek(weekNumber: number, seasonId?: string, nineToPlay?: 'front' | 'back', firstTeeTime?: string, teeTimeGapMinutes?: number, positionNines?: Record<string, string>): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      console.log(`[GeneratePlayerMatches] Starting generation for week ${weekNumber}`);
      console.log(`[GeneratePlayerMatches] Season ID: ${seasonId || 'using active season'}`);
      console.log(`[GeneratePlayerMatches] Nine to play: ${nineToPlay || 'auto'}`);
      console.log(`[GeneratePlayerMatches] First tee time: ${firstTeeTime || 'default'}`);
      console.log(`[GeneratePlayerMatches] Tee time gap: ${teeTimeGapMinutes ?? 8} min`);

      const params: Record<string, unknown> = {
        p_week_number: weekNumber,
        p_season_id: seasonId || null,
        p_nine_to_play: nineToPlay || null,
      };
      if (firstTeeTime) {
        params.p_first_tee_time = firstTeeTime;
      }
      if (teeTimeGapMinutes != null && !isNaN(teeTimeGapMinutes)) {
        params.p_tee_time_gap_minutes = teeTimeGapMinutes;
      }
      if (positionNines && Object.keys(positionNines).length > 0) {
        params.p_position_nines = positionNines;
      }

      console.log('[GeneratePlayerMatches] Calling RPC with params:', params);

      const { data, error } = await (this.supabase as any).rpc('populate_player_matches_for_week', params);

      if (error) {
        console.error('[GeneratePlayerMatches] ❌ RPC returned error:', error);
        return { success: false, error: error.message };
      }

      const normalizedData = Array.isArray(data) ? data[0] : data;
      console.log('[GeneratePlayerMatches] ✅ Successfully generated player matches:', normalizedData);
      return { success: true, data: normalizedData || {} };
    } catch (error) {
      console.error('[GeneratePlayerMatches] ❌ Exception caught:', error);
      return { success: false, error: 'Failed to generate player matches' };
    }
  }

  /**
   * Swap entire player match groups between tee time slots
   */
  public async swapPlayerMatchGroups(sourceNine: 'front' | 'back', sourceTeeTime: string, targetNine: 'front' | 'back', targetTeeTime: string, weekNumber?: number, seasonId?: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      console.log(`[SwapPlayerMatchGroups] Swapping groups: ${sourceNine} ${sourceTeeTime} -> ${targetNine} ${targetTeeTime}`);
      console.log(`[SwapPlayerMatchGroups] Week: ${weekNumber || 'current'}`);
      console.log(`[SwapPlayerMatchGroups] Season ID: ${seasonId || 'using active season'}`);

      const params: Record<string, unknown> = {
        p_source_nine: sourceNine,
        p_source_tee_time: sourceTeeTime,
        p_target_nine: targetNine,
        p_target_tee_time: targetTeeTime,
        p_week_number: weekNumber,
        p_season_id: seasonId || null,
      };

      console.log('[SwapPlayerMatchGroups] Calling RPC with params:', params);

      const { data, error } = await (this.supabase as any).rpc('admin_swap_player_match_groups', params);

      if (error) {
        console.error('[SwapPlayerMatchGroups] ❌ RPC returned error:', error);
        return { success: false, error: error.message };
      }

      console.log('[SwapPlayerMatchGroups] ✅ Successfully swapped groups:', data);
      return { success: true, data };
    } catch (error) {
      console.error('[SwapPlayerMatchGroups] ❌ Exception caught:', error);
      return { success: false, error: 'Failed to swap player match groups' };
    }
  }

  /**
   * Start a week - recalculates and locks handicaps for all player matches
   */
  public async startWeek(weekNumber: number, seasonId?: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      console.log(`[StartWeek] Starting week ${weekNumber}`);
      console.log(`[StartWeek] Season ID: ${seasonId || 'using active season'}`);
      
      const params = {
        p_week_number: weekNumber,
        p_season_id: seasonId || null
      };
      
      console.log(`[StartWeek] Calling RPC with params:`, params);
      
      const { data, error } = await (this.supabase as any).rpc('start_week', params);

      console.log(`[StartWeek] RPC Response data:`, data);
      console.log(`[StartWeek] RPC Response error:`, error);

      if (error) {
        console.error('[StartWeek] ❌ RPC returned error:', error);
        return { success: false, error: error.message };
      }

      console.log(`[StartWeek] ✅ Successfully started week`);
      return { success: true, data };
    } catch (error) {
      console.error('[StartWeek] ❌ Exception caught:', error);
      return { success: false, error: 'Failed to start week' };
    }
  }

  /**
   * Get player matches for a specific week using RPC
   */
  public async getPlayerMatchesByWeek(seasonId: string, weekNumber: number): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('get_player_matches_by_week', {
        p_season_id: seasonId,
        p_week_number: weekNumber
      });

      if (error) {
        console.error('Error loading player matches by week:', error);
        return { success: false, error: error.message };
      }

      return { success: true, data: data || [] };
    } catch (error) {
      console.error('Error in getPlayerMatchesByWeek:', error);
      return { success: false, error: 'Failed to load player matches' };
    }
  }

  /**
   * Update tee time for a player match using RPC
   */
  public async updatePlayerMatchTeeTime(playerMatchId: string, teeTime: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('update_player_match_tee_time', {
        p_player_match_id: playerMatchId,
        p_tee_time: teeTime
      });

      if (error) {
        console.error('Error updating player match tee time:', error);
        return { success: false, error: error.message };
      }

      // RPC returns array, get first result
      const result = Array.isArray(data) && data.length > 0 ? data[0] : data;

      return { success: true, data: result };
    } catch (error) {
      console.error('Error in updatePlayerMatchTeeTime:', error);
      return { success: false, error: 'Failed to update tee time' };
    }
  }

  /**
   * Move a player match pair (both sides) to a new tee time.
   * Uses admin RPC that updates both the player and mirror opponent row.
   */
  public async movePlayerMatchPair(playerMatchId: string, newTeeTime: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('admin_move_player_match_pair', {
        p_player_match_id: playerMatchId,
        p_new_tee_time: newTeeTime
      });

      if (error) {
        // Fallback to single-row update if RPC not deployed yet
        if (error.code === '42883') {
          return this.updatePlayerMatchTeeTime(playerMatchId, newTeeTime);
        }
        return { success: false, error: error.message };
      }

      const result = Array.isArray(data) ? data[0] : data;
      if (result && result.success === false) {
        return { success: false, error: result.error };
      }
      return { success: true, data: result };
    } catch (error) {
      console.error('Error in movePlayerMatchPair:', error);
      return { success: false, error: 'Failed to move player match pair' };
    }
  }

  /**
   * Update nine_played for a player match pair (both sides).
   * Uses admin RPC that updates both the player and mirror opponent row.
   */
  public async updatePlayerMatchNine(playerMatchId: string, ninePlayed: 'front' | 'back'): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('admin_update_player_match_nine', {
        p_player_match_id: playerMatchId,
        p_nine_played: ninePlayed
      });

      if (error) {
        // Fallback to direct update if RPC not deployed yet
        if (error.code === '42883') {
          const { error: updateError } = await this.supabase
            .from('player_matches')
            .update({ nine_played: ninePlayed, updated_at: new Date().toISOString() })
            .eq('id', playerMatchId);
          if (updateError) return { success: false, error: updateError.message };
          return { success: true };
        }
        return { success: false, error: error.message };
      }

      const result = Array.isArray(data) ? data[0] : data;
      if (result && result.success === false) {
        return { success: false, error: result.error };
      }
      return { success: true, data: result };
    } catch (error) {
      console.error('Error in updatePlayerMatchNine:', error);
      return { success: false, error: 'Failed to update nine' };
    }
  }

  /**
   * Get scorecard data for admin score entry
   */
  public async getPlayerMatchScorecard(playerMatchId: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      console.log(`[GetScorecard] Getting scorecard for player match: ${playerMatchId}`);
      
      const { data, error } = await (this.supabase as any).rpc('get_player_match_scorecard', {
        p_player_match_id: playerMatchId
      });

      if (error) {
        console.error('[GetScorecard] ❌ RPC returned error:', error);
        return { success: false, error: error.message };
      }

      // The function returns jsonb (single object). Guard against the case where
      // it was previously deployed as RETURNS TABLE, which gives a one-row array.
      const record = Array.isArray(data) ? data[0] : data;
      console.log('[GetScorecard] ✅ Successfully retrieved scorecard');
      return { success: true, data: record };
    } catch (error) {
      console.error('[GetScorecard] ❌ Exception caught:', error);
      return { success: false, error: 'Failed to get scorecard' };
    }
  }

  /**
   * Update a single player_matches row with final totals and points (admin score entry).
   * Used when there is no mirror opponent row — one row per pairing.
   */
  public async updatePlayerMatchTotals(playerMatchId: string, totals: {
    playerGross: number;
    playerNet: number;
    opponentGross: number;
    opponentNet: number;
    playerPoints: number;
    opponentPoints: number;
    playerAbsent?: boolean;
    opponentAbsent?: boolean;
    status?: 'completed' | 'in_progress' | null;
  }): Promise<{ success: boolean; error?: string; status?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('update_player_match_totals', {
        p_player_match_id: playerMatchId,
        p_gross_score: totals.playerGross,
        p_net_score: totals.playerNet,
        p_opponent_gross_score: totals.opponentGross,
        p_opponent_net_score: totals.opponentNet,
        p_points: totals.playerPoints,
        p_opponent_points: totals.opponentPoints,
        p_player_absent: totals.playerAbsent ?? false,
        p_opponent_absent: totals.opponentAbsent ?? false,
        p_status: totals.status ?? null,
      });
      if (error) return { success: false, error: error.message };
      if (data && !data.success) return { success: false, error: data.error };
      return { success: true };
    } catch (err: any) {
      console.error('[UpdateTotals] exception:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Get the player_match row id for a given player within a match.
   * player_matches uses a single-row-per-pair model: one row holds both players.
   * A player appears as either player_id or opponent_id, so we check both columns.
   */
  public async getOpponentPlayerMatchId(matchId: string, opponentPlayerId: string): Promise<string | null> {
    try {
      const { data } = await this.supabase
        .from('player_matches')
        .select('id')
        .eq('match_id', matchId)
        .or(`player_id.eq.${opponentPlayerId},opponent_id.eq.${opponentPlayerId}`)
        .limit(1);
      return data?.[0]?.id ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Mark a player as absent for their match.
   * The calling user must be the player themselves or an admin.
   * Awards 8 points to the opponent and records 0 for the absent player.
   */
  public async markPlayerAbsent(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('mark_player_absent', {
        p_player_match_id: playerMatchId,
        p_is_opponent: false,
      });
      if (error) return { success: false, error: error.message };
      if (data && !data.success) return { success: false, error: data.error };
      return { success: true };
    } catch (err: any) {
      console.error('[MarkAbsent] exception:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Mark the opponent side of a player_match row as absent (admin only).
   * Uses the same mark_player_absent RPC with p_is_opponent=true.
   */
  public async markOpponentAbsent(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('mark_player_absent', {
        p_player_match_id: playerMatchId,
        p_is_opponent: true,
      });
      if (error) return { success: false, error: error.message };
      if (data && !data.success) return { success: false, error: data.error };
      return { success: true };
    } catch (err: any) {
      console.error('[MarkOpponentAbsent] exception:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Unmark a player as absent (admin only).
   * Resets points to 0 for both players and clears absent flags.
   */
  public async unmarkPlayerAbsent(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('unmark_player_absent', {
        p_player_match_id: playerMatchId,
        p_is_opponent: false,
      });
      if (error) return { success: false, error: error.message };
      if (data && !data.success) return { success: false, error: data.error };
      return { success: true };
    } catch (err: any) {
      console.error('[UnmarkPlayerAbsent] exception:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Unmark the opponent side as absent (admin only).
   * Resets points to 0 for both players and clears absent flags.
   */
  public async unmarkOpponentAbsent(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('unmark_player_absent', {
        p_player_match_id: playerMatchId,
        p_is_opponent: true,
      });
      if (error) return { success: false, error: error.message };
      if (data && !data.success) return { success: false, error: data.error };
      return { success: true };
    } catch (err: any) {
      console.error('[UnmarkOpponentAbsent] exception:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Mark both players as absent for their match (admin only).
   * Awards 0 points to both players.
   */
  public async markBothAbsent(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('mark_both_absent', {
        p_player_match_id: playerMatchId,
      });
      if (error) return { success: false, error: error.message };
      if (data && !data.success) return { success: false, error: data.error };
      return { success: true };
    } catch (err: any) {
      console.error('[MarkBothAbsent] exception:', err);
      return { success: false, error: err.message };
    }
  }

  /**
   * Save scores for a player match
   */
  public async savePlayerMatchScores(playerMatchId: string, scores: any[]): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      console.log(`[SaveScores] Saving scores for player match: ${playerMatchId}`);
      console.log(`[SaveScores] Scores:`, scores);
      
      const { data, error } = await (this.supabase as any).rpc('save_player_match_scores', {
        p_player_match_id: playerMatchId,
        p_scores: scores
      });

      if (error) {
        console.error('[SaveScores] ❌ RPC returned error:', error);
        return { success: false, error: error.message };
      }

      console.log('[SaveScores] ✅ Successfully saved scores');
      return { success: true, data };
    } catch (error) {
      console.error('[SaveScores] ❌ Exception caught:', error);
      return { success: false, error: 'Failed to save scores' };
    }
  }

  /**
   * Create a basic team match without player assignments
   * This is step 1 of the two-step process for individual matches
   */
  public async createBasicMatch(matchData: {
    season_id: string;
    home_team_id: string;
    away_team_id: string;
    course_id?: string;
    match_date?: string;
    status: string;
    week_number?: number;
    notes?: string;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      // Use RPC function to create match (bypasses RLS)
      const { data, error } = await (this.supabase as any).rpc('create_team_match', {
        p_home_team_id: matchData.home_team_id,
        p_away_team_id: matchData.away_team_id,
        p_date: matchData.match_date || null,
        p_course_id: matchData.course_id || null,
        p_course: null, // Legacy field, can be null
        p_week_number: matchData.week_number || null,
        p_season_id: matchData.season_id,
        p_status: matchData.status
      });

      if (error) {
        console.error('Error creating basic match:', error);
        return { success: false, error: error.message };
      }

      // Update additional fields if provided
      if (data && matchData.notes) {
        const updateResult = await this.updateMatch(data.id, {
          notes: matchData.notes
        });

        if (!updateResult.success) {
          console.warn('Match created but failed to update notes:', updateResult.error);
        }
      }

      return { success: true, data };
    } catch (error) {
      console.error('Error creating basic match:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Get player matches for a team match
   * Used to see what player assignments exist for a match
   */
  public async getPlayerMatchesForMatch(matchId: string): Promise<{ success: boolean; data?: any[]; error?: string }> {
    try {
      // Use RLS function instead of view
      const { data, error } = await this.supabase.rpc('get_player_matches_for_match', {
        p_match_id: matchId
      });

      if (error) {
        console.error('Error loading player matches for match via RLS:', error);
        return { success: false, error: error.message };
      }

      // Sort by position for consistent ordering
      const sortedData = (data || []).sort((a: any, b: any) => (a.position || 0) - (b.position || 0));

      return { success: true, data: sortedData };
    } catch (error) {
      console.error('Error in getPlayerMatchesForMatch:', error);
      return { success: false, error: 'Failed to load player matches' };
    }
  }

  /**
   * Create or update a player match for an individual match
   * This is step 2 of the two-step process for individual matches
   */
  public async createOrUpdatePlayerMatch(playerMatchData: {
    match_id: string;
    player_id: string;
    opponent_id: string;
    tee_time?: string;
    nine_played?: 'front' | 'back';
    tee_id?: string;
    player_handicap?: number;
    opponent_handicap?: number;
    position?: number;
  }): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      // Check if player match already exists
      const { data: existingMatch, error: checkError } = await this.supabase
        .from('player_matches')
        .select('id')
        .eq('match_id', playerMatchData.match_id)
        .eq('player_id', playerMatchData.player_id)
        .maybeSingle();

      if (checkError) {
        console.error('Error checking for existing player match:', checkError);
        return { success: false, error: checkError.message };
      }

      const playerMatchRecord = {
        match_id: playerMatchData.match_id,
        player_id: playerMatchData.player_id,
        opponent_id: playerMatchData.opponent_id,
        tee_time: playerMatchData.tee_time || null,
        nine_played: playerMatchData.nine_played || 'front',
        tee_id: playerMatchData.tee_id || null,
        player_handicap: playerMatchData.player_handicap || null,
        opponent_handicap: playerMatchData.opponent_handicap || null,
        position: playerMatchData.position || null,
      };

      let result;
      if (existingMatch) {
        // Update existing player match
        const { data, error } = await this.supabase
          .from('player_matches')
          .update(playerMatchRecord)
          .eq('id', existingMatch.id)
          .select()
          .single();

        if (error) {
          console.error('Error updating player match:', error);
          return { success: false, error: error.message };
        }
        result = data;
      } else {
        // Create new player match
        const { data, error } = await this.supabase
          .from('player_matches')
          .insert(playerMatchRecord)
          .select()
          .single();

        if (error) {
          console.error('Error creating player match:', error);
          return { success: false, error: error.message };
        }
        result = data;
      }

      return { success: true, data: result };
    } catch (error) {
      console.error('Error in createOrUpdatePlayerMatch:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Delete a player match
   */
  public async deletePlayerMatch(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { error } = await this.supabase
        .from('player_matches')
        .delete()
        .eq('id', playerMatchId);

      if (error) {
        console.error('Error deleting player match:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      console.error('Error in deletePlayerMatch:', error);
      return { success: false, error: 'Failed to delete player match' };
    }
  }

  /**
   * Auto-populate player matches for a team match
   * This creates player matches based on team rosters and positions
   */
  public async autoPopulatePlayerMatches(matchId: string): Promise<{ success: boolean; data?: any; error?: string }> {
    try {
      // Use the existing RPC function to populate player matches
      const { data, error } = await this.supabase.rpc('populate_player_matches_for_match', {
        p_match_id: matchId
      });

      if (error) {
        console.error('Error auto-populating player matches:', error);
        return { success: false, error: error.message };
      }

      return { success: true, data };
    } catch (error) {
      console.error('Error in autoPopulatePlayerMatches:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }
}
