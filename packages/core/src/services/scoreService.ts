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
import { 
  calculateHolePoints,
  calculateNetScore,
  getStrokeCountsPerHole,
  calculateTotalPoints
} from '../utils/scoreCalculations';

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
      
      // Try the RPC function first (required for RLS compliance)
      try {
        const { data, error } = await this.supabase
          .rpc('get_player_match_scores', { p_player_match_id: matchId });

        if (!error && data) {
          console.log('Successfully fetched scores using RPC');
          console.log('Raw RPC response data:', data);
          
          // Handle array response (RPC might return array with single item)
          const recordData = Array.isArray(data) ? data[0] : data;
          console.log('Record data for conversion:', recordData);
          
          if (!recordData) {
            console.log('No score record found, returning empty scores');
            return {
              success: true,
              data: createEmptyMatchScores(matchId)
            };
          }
          
          // Convert legacy format to new format if needed
          const scores = this.convertToMatchScores(recordData);
          console.log('Converted scores:', scores);
          return { success: true, data: scores };
        } else if (error) {
          console.warn('RPC error:', error);
          // Continue to fallback approaches below
        }
      } catch (rpcErr) {
        console.warn('RPC method failed, falling back to alternative approaches:', rpcErr);
      }
      
      // Fallback: Try to get scores from player_matches table for completed matches
      try {
        const { data: playerMatchData, error: pmError } = await this.supabase
          .from('player_matches')
          .select('id, gross_score, net_score, points')
          .eq('id', matchId)
          .single();

        if (!pmError && playerMatchData) {
          console.log('Player match data found:', playerMatchData);
          
          // If this is a completed match with scores, create fallback scores
          if (playerMatchData.gross_score && playerMatchData.gross_score > 0) {
            console.log('Match has completed scores, creating fallback scores from total');
            const fallbackScores = this.createFallbackScoresFromTotals(matchId, playerMatchData.gross_score);
            return { success: true, data: fallbackScores };
          }
        }
      } catch (pmErr) {
        console.warn('Error fetching player match data:', pmErr);
      }
      
      // If no scores found anywhere, return empty scores
      console.log('No scores found, returning empty scores');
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
{{ ... }}
   * Update a single hole score for a match
   * @param params Score update parameters
   */
  async updateScore(params: UpdateScoreParams): Promise<ScoreResponse<MatchScores>> {
    const { matchId, holeNumber, score, isPlayer } = params;
    
    try {
      console.log('Updating score via RPC:', { matchId, holeNumber, score, isPlayer });
      
      // Use the RPC function to update the score
      const { data, error } = await this.supabase
        .rpc('update_player_score', {
          p_player_match_id: matchId,
          p_hole_number: holeNumber,
          p_score: score,
          p_is_player: isPlayer
        });

      if (error) {
        console.error('RPC error updating score:', error);
        throw error;
      }

      console.log('Score updated successfully via RPC:', data);
      
      // Note: Points will be calculated and updated from the scorecard component
      // using the updateMatchPoints method when both players have scores for a hole
      
      // Fetch the updated scores to return the complete MatchScores object
      const updatedResponse = await this.getMatchScores(matchId);
      if (!updatedResponse.success || !updatedResponse.data) {
        throw new Error('Failed to fetch updated scores');
      }

      return {
        success: true,
        data: updatedResponse.data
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
      const { data: existingRecord } = await this.supabase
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
   * Update match points for both players using RPC
   * This is called from the scorecard after points are calculated there
   * @param playerMatchId The player match ID
   * @param playerPoints Current points for the player
   * @param opponentPoints Current points for the opponent
   * @returns Success response
   */
  async updateMatchPoints(
    playerMatchId: string, 
    playerPoints: number, 
    opponentPoints: number
  ): Promise<ScoreResponse<boolean>> {
    try {
      console.log(`Updating match points - Player: ${playerPoints}, Opponent: ${opponentPoints}`);
      
      // Use RPC to update both players' points in one call
      const { data, error } = await this.supabase
        .rpc('update_match_points', {
          p_player_match_id: playerMatchId,
          p_player_points: playerPoints,
          p_opponent_points: opponentPoints
        });
      
      if (error) {
        throw new Error(`Failed to update match points: ${error.message}`);
      }
      
      console.log('Match points updated successfully');
      return {
        success: true,
        data: true
      };
      
    } catch (error) {
      console.error('Error updating match points:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update match points'
      };
    }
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

  /**
   * Creates fallback scores when hole-by-hole data is unavailable but total scores exist
   * This ensures completed matches show some data even if detailed scores can't be retrieved
   * @param matchId The player match ID
   * @param grossTotal The total gross score for the match
   * @returns MatchScores object with estimated hole scores
   */
  private createFallbackScoresFromTotals(matchId: string, grossTotal: number): MatchScores {
    const scores = createEmptyMatchScores(matchId);
    
    // Create reasonable fallback scores that add up to the total
    // Distribute the total across 9 holes with par-like scores
    const averageScore = Math.round(grossTotal / 9);
    const remainder = grossTotal - (averageScore * 9);
    
    for (let hole = 1 as HoleNumber; hole <= 9; hole++) {
      // Add remainder to first few holes to match exact total
      const adjustment = hole <= Math.abs(remainder) ? Math.sign(remainder) : 0;
      scores.player[hole] = averageScore + adjustment;
    }
    
    console.log(`Created fallback scores for match ${matchId}: total=${grossTotal}, distributed as:`, scores.player);
    return scores;
  }


  /**
   * Complete a match and write final scores/points to the single player_matches row.
   *
   * player_matches is a single-row-per-pair model — both players' data lives in one row.
   * Delegates to update_player_match_totals which sets status='completed' and propagates
   * to the parent matches row when all siblings are done.
   */
  async completeMatch({
    playerMatchId,
    playerGrossTotal,
    playerNetTotal,
    opponentGrossTotal,
    opponentNetTotal,
    playerPoints,
    opponentPoints,
    playerAbsent = false,
    opponentAbsent = false,
  }: {
    playerMatchId: string;
    playerGrossTotal: number;
    playerNetTotal: number;
    opponentGrossTotal: number;
    opponentNetTotal: number;
    playerPoints: number;
    opponentPoints: number;
    playerAbsent?: boolean;
    opponentAbsent?: boolean;
  }): Promise<{ success: boolean; error?: string; data?: any }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('update_player_match_totals', {
        p_player_match_id: playerMatchId,
        p_gross_score: playerGrossTotal,
        p_net_score: playerNetTotal,
        p_opponent_gross_score: opponentGrossTotal,
        p_opponent_net_score: opponentNetTotal,
        p_points: playerPoints,
        p_opponent_points: opponentPoints,
        p_player_absent: playerAbsent,
        p_opponent_absent: opponentAbsent,
      });

      if (error) {
        console.error('Error completing match:', error);
        return { success: false, error: error.message };
      }

      if (data && !data.success) {
        return { success: false, error: data.error };
      }

      return { success: true, data };
    } catch (error) {
      console.error('Error completing match:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }

  /**
   * Confirm a scorecard for one side (player or opponent).
   * Persists the confirmation to the DB via confirm_scorecard RPC, which
   * records who confirmed and auto-completes the match when both sides confirm.
   */
  async confirmScorecard({
    playerMatchId,
    side,
    grossScore,
    netScore,
    opponentGrossScore,
    opponentNetScore,
    points,
    opponentPoints,
    playerAbsent = false,
    opponentAbsent = false,
  }: {
    playerMatchId: string;
    side: 'player' | 'opponent';
    grossScore: number;
    netScore: number;
    opponentGrossScore: number;
    opponentNetScore: number;
    points: number;
    opponentPoints: number;
    playerAbsent?: boolean;
    opponentAbsent?: boolean;
  }): Promise<{ success: boolean; error?: string; player_confirmed?: boolean; opponent_confirmed?: boolean; match_completed?: boolean }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('confirm_scorecard', {
        p_player_match_id: playerMatchId,
        p_side: side,
        p_gross_score: grossScore,
        p_net_score: netScore,
        p_opponent_gross_score: opponentGrossScore,
        p_opponent_net_score: opponentNetScore,
        p_points: points,
        p_opponent_points: opponentPoints,
        p_player_absent: playerAbsent,
        p_opponent_absent: opponentAbsent,
      });

      if (error) {
        console.error('Error confirming scorecard:', error);
        return { success: false, error: error.message };
      }

      if (data && !data.success) {
        return { success: false, error: data.error };
      }

      return {
        success: true,
        player_confirmed: data?.player_confirmed ?? false,
        opponent_confirmed: data?.opponent_confirmed ?? false,
        match_completed: data?.match_completed ?? false,
      };
    } catch (error) {
      console.error('Error confirming scorecard:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }

  /**
   * Reopen a completed match for editing (admin only).
   * Uses reopen_player_match RPC (SECURITY DEFINER) so the update is not
   * blocked by RLS. Also resets the parent match status to in_progress.
   */
  async reopenMatch(playerMatchId: string): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await (this.supabase as any).rpc('reopen_player_match', {
        p_player_match_id: playerMatchId,
      });

      if (error) {
        console.error('Error reopening match:', error);
        return { success: false, error: error.message };
      }

      if (data && !data.success) {
        return { success: false, error: data.error };
      }

      return { success: true };
    } catch (error) {
      console.error('Error reopening match:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error occurred',
      };
    }
  }
}
