import { SupabaseClient } from '@supabase/supabase-js';
import { TournamentScore, PlayerMatch, ScoreResponse } from '../types';

export class TournamentScoreService {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }
  /**
   * Get all scores for a specific tournament round
   */
  async getScoresForRound(
    tournamentId: string,
    roundId: string
  ): Promise<ScoreResponse<TournamentScore[]>> {
    try {
      const { data, error } = await this.supabase
        .from('tournament_scores')
        .select('*')
        .eq('tournament_id', tournamentId)
        .eq('tournament_round_id', roundId)
        .order('position', { ascending: true });

      if (error) throw error;

      return {
        success: true,
        data: data || []
      };
    } catch (error) {
      console.error('Error fetching tournament round scores:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch tournament round scores'
      };
    }
  }

  /**
   * Get a player's scores for a specific tournament round
   */
  async getPlayerScoresForRound(
    playerId: string,
    roundId: string
  ): Promise<ScoreResponse<PlayerMatch[]>> {
    try {
      const { data, error } = await this.supabase
        .from('players_match_scores')
        .select('*')
        .eq('player_id', playerId)
        .eq('tournament_round_id', roundId)
        .order('hole_number', { ascending: true });

      if (error) throw error;

      return {
        success: true,
        data: data || []
      };
    } catch (error) {
      console.error('Error fetching player tournament scores:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch player tournament scores'
      };
    }
  }

  /**
   * Save a player's score for a hole in a tournament round
   */
  async saveHoleScore(
    playerId: string,
    matchId: string,
    roundId: string,
    holeNumber: number,
    grossScore: number,
    netScore: number,
    pointsEarned: number
  ): Promise<ScoreResponse<PlayerMatch>> {
    try {
      const { data, error } = await this.supabase
        .from('players_match_scores')
        .upsert(
          {
            player_id: playerId,
            match_id: matchId,
            tournament_round_id: roundId,
            hole_number: holeNumber,
            gross_score: grossScore,
            net_score: netScore,
            points_earned: pointsEarned,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'player_id,match_id,tournament_round_id,hole_number' }
        )
        .select()
        .single();

      if (error) throw error;

      return {
        success: true,
        data
      };
    } catch (error) {
      console.error('Error saving hole score:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to save hole score'
      };
    }
  }

  /**
   * Update a player's tournament score summary
   */
  async updateTournamentScore(
    tournamentId: string,
    playerId: string,
    roundId: string,
    updates: Partial<Omit<TournamentScore, 'id' | 'tournament_id' | 'player_id' | 'tournament_round_id'>>
  ): Promise<ScoreResponse<TournamentScore>> {
    try {
      const { data, error } = await this.supabase
        .from('tournament_scores')
        .upsert(
          {
            tournament_id: tournamentId,
            player_id: playerId,
            tournament_round_id: roundId,
            ...updates,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'tournament_id,player_id,tournament_round_id' }
        )
        .select()
        .single();

      if (error) throw error;

      return {
        success: true,
        data
      };
    } catch (error) {
      console.error('Error updating tournament score:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update tournament score'
      };
    }
  }

  /**
   * Calculate and update all scores for a tournament round
   */
  async calculateRoundScores(roundId: string): Promise<ScoreResponse<boolean>> {
    try {
      // This would be implemented as a database function
      const { data, error } = await this.supabase.rpc('calculate_tournament_round_scores', {
        p_round_id: roundId
      });

      if (error) throw error;

      return {
        success: true,
        data: true
      };
    } catch (error) {
      console.error('Error calculating round scores:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to calculate round scores'
      };
    }
  }

  /**
   * Get the leaderboard for a tournament
   */
  async getTournamentLeaderboard(
    tournamentId: string
  ): Promise<ScoreResponse<Array<{ player_id: string; total_points: number; position: number }>>> {
    try {
      const { data, error } = await this.supabase.rpc('get_tournament_leaderboard', {
        p_tournament_id: tournamentId
      });

      if (error) throw error;

      return {
        success: true,
        data: data || []
      };
    } catch (error) {
      console.error('Error fetching tournament leaderboard:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch tournament leaderboard'
      };
    }
  }
}
