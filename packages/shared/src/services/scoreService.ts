import { SupabaseClient } from '@supabase/supabase-js';
import { ServiceFactory } from './serviceFactory';
import { 
  MatchScores,
  UpdateScoreParams,
  ScoreResponse,
  HoleNumber,
  createEmptyMatchScores,
  setHoleScore
} from '../types/scoreTypes';

/**
 * Simplified service for handling match scores
 * 
 * - Uses match_scores table with 1:1 relationship to player_matches
 * - Each row contains all scores for both players in a match
 * - Scores are stored as p_hole1-9 (player) and o_hole1-9 (opponent)
 */
export class ScoreService {
  private supabase: SupabaseClient;
  private factory: ServiceFactory;

  constructor(supabaseClient: SupabaseClient, factory: ServiceFactory) {
    this.supabase = supabaseClient;
    this.factory = factory;
  }

  /**
   * Get all scores for a match
   * @param matchId The ID of the match (matches player_matches.id)
   */
  async getMatchScores(matchId: string): Promise<ScoreResponse<MatchScores>> {
    try {
      console.log(`Fetching scores for player match ID: ${matchId}`);
      
      // First try to use the RPC function
      try {
        const { data, error } = await this.supabase
          .rpc('get_player_match_scores', { p_player_match_id: matchId });

        if (!error && data) {
          console.log('Successfully fetched scores using RPC');
          // Convert legacy format to new format if needed
          const scores = this.convertToMatchScores(data);
          return { success: true, data: scores };
        } else if (error) {
          console.warn('RPC error:', error);
        }
      } catch (rpcErr) {
        console.warn('RPC method failed, falling back to direct query:', rpcErr);
      }
      
      // Fall back to direct query if RPC fails
      // Get the match_id and player_id from player_matches for fallback query
      const { data: playerMatch, error: playerMatchError } = await this.supabase
        .from('player_matches')
        .select('id, player_id')
        .eq('id', matchId)
        .single();
        
      if (playerMatchError) {
        console.warn('Error fetching player_match details:', playerMatchError);
        // Return empty scores if we can't find the player match
        return {
          success: true,
          data: createEmptyMatchScores(matchId)
        };
      }
      
      // Try different approaches to query scores based on possible schema variations
      let scoresData: any[] = [];
      
      // Approach 1: Try using match_id and player_id (as per documentation)
      try {
        const response = await this.supabase
          .from('scores')
          .select('*')
          .eq('id', playerMatch.id);
        
        if (!response.error && response.data && response.data.length > 0) {
          console.log('Successfully fetched scores using player_match_id');
          scoresData = response.data;
        } else if (response.error) {
          console.warn('Approach 1 failed:', response.error.message);
          // Check if this is an RLS error (400 Bad Request)
          if (response.error.code === '42501' || response.status === 400) {
            console.warn('RLS is blocking scores table access. Scorecard will display without scores.');
          }
        }
      } catch (err) {
        console.warn('Error with approach 1:', err);
      }
      
      // Approach 2: Try using player_match_id directly (if column exists)
      if (scoresData.length === 0) {
        try {
          const response = await this.supabase
            .from('scores')
            .select('*')
            .eq('player_match_id', matchId);
          
          if (!response.error && response.data && response.data.length > 0) {
            console.log('Successfully fetched scores using player_match_id');
            scoresData = response.data;
          } else if (response.error) {
            console.warn('Approach 2 failed:', response.error.message);
            // Check if this is an RLS error (400 Bad Request)
            if (response.error.code === '42501' || response.status === 400) {
              console.warn('RLS is blocking scores table access. Scorecard will display without scores.');
            }
          }
        } catch (err) {
          console.warn('Error with approach 2:', err);
        }
      }
      
      // Convert scores data to MatchScores format
      if (scoresData.length > 0) {
        const scores = this.convertScoresArrayToMatchScores(scoresData, matchId);
        return { success: true, data: scores };
      }
      
      // If no scores found, return empty scores object
      console.log('No scores found for player match ID:', matchId);
      return {
        success: true,
        data: createEmptyMatchScores(matchId)
      };
    } catch (error) {
      console.error('Error getting match scores:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get match scores'
      };
    }
  }

  /**
   * Update a single hole score for a match
   * @param params Score update parameters
   */
  async updateScore(params: UpdateScoreParams): Promise<ScoreResponse<MatchScores>> {
    const { matchId, holeNumber, score, isPlayer } = params;
    
    try {
      // Get existing scores or create new ones
      const existingResponse = await this.getMatchScores(matchId);
      if (!existingResponse.success || !existingResponse.data) {
        throw new Error('Failed to fetch existing scores');
      }

      // Update the score in memory
      const updatedScores = setHoleScore(existingResponse.data, holeNumber, score, isPlayer);
      
      // Convert to database format
      const dbRecord = this.convertToDbRecord(updatedScores);
      
      // Update in database
      const { data: updated, error } = await this.supabase
        .from('match_scores')
        .upsert({
          ...dbRecord,
          updated_at: new Date().toISOString()
        }, { 
          onConflict: 'id' 
        })
        .select()
        .single();

      if (error) throw error;

      // Convert back to our format
      const result = this.convertToMatchScores(updated);
      return {
        success: true,
        data: result
      };
    } catch (error) {
      console.error('Error updating score:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update score'
      };
    }
  }

  /**
   * Gets or creates a score record for a match
   * @param matchId The ID of the match
   * @returns The score record data
   */
  public async getOrCreateScoreRecord(
    matchId: string
  ): Promise<ScoreResponse<MatchScores>> {
    try {
      // First try to get the existing record
      const { data: existingRecord, error: fetchError } = await this.supabase
        .from('match_scores')
        .select('*')
        .eq('id', matchId)
        .single();

      // If record exists, return it
      if (existingRecord) {
        return {
          success: true,
          data: this.convertToMatchScores(existingRecord)
        };
      }

      // If not found, create a new record with default values
      const newScores = createEmptyMatchScores(matchId);
      const dbRecord = this.convertToDbRecord(newScores);

      // Insert the new record
      const { data: insertedRecord, error: insertError } = await this.supabase
        .from('match_scores')
        .insert(dbRecord)
        .select()
        .single();

      if (insertError) throw insertError;
      
      return {
        success: true,
        data: this.convertToMatchScores(insertedRecord)
      };
    } catch (error) {
      console.error('Unexpected error in getOrCreateScoreRecord:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'An unknown error occurred'
      };
    }
  }

  /**
   * Gets the column name for a specific hole and player type
   * @param holeNumber The hole number (1-9)
   * @param isPlayer Whether to get player's column (true) or opponent's column (false)
   * @returns The column name as a string
   */
  private getHoleColumnName(holeNumber: number, isPlayer: boolean): string {
    if (holeNumber < 1 || holeNumber > 9) {
      throw new Error('Hole number must be between 1 and 9');
    }
    const prefix = isPlayer ? 'p_hole' : 'o_hole';
    return `${prefix}${holeNumber}`;
  }

  /**
   * Gets a specific hole score from a score record
   * @param record The score record data
   * @param holeNumber The hole number (1-9)
   * @param isPlayer Whether to get the player's score (true) or opponent's score (false)
   * @returns The score for the hole, or null if not set
   */
  public getHoleScore(record: MatchScores, holeNumber: number, isPlayer: boolean): number | null {
    const columnName = this.getHoleColumnName(holeNumber, isPlayer) as keyof MatchScores;
    const score = record[columnName];
    return typeof score === 'number' ? score : null;
  }

  /**
   * Checks if a hole score has been set
   * @param record The score record data
   * @param holeNumber The hole number (1-9)
   * @param isPlayer Whether to check the player's score (true) or opponent's score (false)
   * @returns True if the hole score has been set, false otherwise
   */
  public hasHoleScore(record: MatchScores, holeNumber: number, isPlayer: boolean): boolean {
    return this.getHoleScore(record, holeNumber, isPlayer) !== null;
  }

  /**
   * Gets the total number of holes played in a round
   * @param record The score record data
   * @param isPlayer Whether to count the player's scores (true) or opponent's scores (false)
   * @returns The number of holes that have been scored
   */
  public getHolesPlayed(record: MatchScores, isPlayer: boolean): number {
    let count = 0;
    for (let i = 1; i <= 9; i++) {
      if (this.hasHoleScore(record, i, isPlayer)) {
        count++;
      }
    }
    return count;
  }

  /**
   * Gets the total strokes for the nine holes
   * @param record The score record data
   * @param isPlayer Whether to get the player's score (true) or opponent's score (false)
   * @returns The total strokes for the nine holes, or null if not all holes are scored
   */
  public getTotalScore(record: MatchScores, isPlayer: boolean): number | null {
    let total = 0;
    for (let i = 1; i <= 9; i++) {
      const score = this.getHoleScore(record, i, isPlayer);
      if (score === null) return null;
      total += score;
    }
    return total;
  }

  /**
   * Checks if a round is completed
   * @param record The score record data
   * @param isPlayer Whether to check the player's round (true) or opponent's round (false)
   * @returns True if all nine holes are scored, false otherwise
   */
  public isRoundCompleted(record: MatchScores, isPlayer: boolean): boolean {
    return this.getHolesPlayed(record, isPlayer) === 9;
  }

  /**
   * Gets the total strokes for the front nine holes (holes 1-9)
   * @param record The score record data
   * @param isPlayer Whether to get player's score (true) or opponent's score (false)
   * @returns The total strokes for the front nine, or null if not all holes are scored
   */
  public getFrontNineScore(record: MatchScores, isPlayer: boolean): number | null {
    return this.getTotalScore(record, isPlayer);
  }

  /**
   * Gets the total strokes for the back nine holes (not used in 9-hole matches)
   * @returns Always returns null for 9-hole matches
   */
  public getBackNineScore(): null {
    return null; // Not applicable for 9-hole matches
  }
  
  /**
   * Converts a database record to our MatchScores type
   * Handles both legacy and new formats
   */
  private convertToMatchScores(record: any): MatchScores {
    // If already in the new format, just return it
    if (record.player && record.opponent) {
      return record as MatchScores;
    }

    // Convert from legacy format
    const scores = createEmptyMatchScores(record.id);
    
    for (let hole = 1 as HoleNumber; hole <= 9; hole++) {
      // Player scores (p_hole1, p_hole2, etc.)
      const playerScore = record[`p_hole${hole}`];
      if (playerScore !== null && playerScore !== undefined) {
        scores.player[hole] = Number(playerScore);
      }
      
      // Opponent scores (o_hole1, o_hole2, etc.)
      const opponentScore = record[`o_hole${hole}`];
      if (opponentScore !== null && opponentScore !== undefined) {
        scores.opponent[hole] = Number(opponentScore);
      }
    }
    
    if (record.updated_at) {
      scores.updated_at = record.updated_at;
    }
    
    return scores;
  }
  
  /**
   * Converts our MatchScores type to a database record
   */
  private convertToDbRecord(scores: MatchScores): any {
    const record: any = { id: scores.id };
    
    // Convert player scores to legacy format (p_hole1, p_hole2, etc.)
    for (let hole = 1 as HoleNumber; hole <= 9; hole++) {
      record[`p_hole${hole}`] = scores.player[hole];
      record[`o_hole${hole}`] = scores.opponent[hole];
    }
    
    if (scores.updated_at) {
      record.updated_at = scores.updated_at;
    }
    
    return record;
  }

  /**
   * Converts an array of individual hole scores to MatchScores format
   * @param scoresData Array of individual hole score records from the scores table
   * @param matchId The player match ID
   * @returns MatchScores object with all hole scores organized
   */
  private convertScoresArrayToMatchScores(scoresData: any[], matchId: string): MatchScores {
    const scores = createEmptyMatchScores(matchId);
    
    // Group scores by hole number
    for (const scoreRecord of scoresData) {
      const holeNumber = scoreRecord.hole_number as HoleNumber;
      const grossScore = scoreRecord.gross_score;
      
      if (holeNumber >= 1 && holeNumber <= 9 && grossScore !== null && grossScore !== undefined) {
        // For now, assume all scores in the array belong to the player
        // In a more complex scenario, we'd need to determine if it's player or opponent based on player_id
        scores.player[holeNumber] = Number(grossScore);
      }
    }
    
    return scores;
  }
}
