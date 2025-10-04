import { MatchesService } from './matchesService';
import { Season, Team } from '../types';
import { generateRoundRobinSchedule } from './matchesService.extensions';

/**
 * Add the new methods to the MatchesService prototype
 */
export function extendMatchesService() {
  /**
   * Generate a round-robin schedule for a season
   * @param season The season to generate a schedule for
   * @param teams The teams in the season
   * @returns Result object with success status and data/error
   */
  MatchesService.prototype.generateSchedule = async function(
    season: { id: string; start_date: string },
    teams: Team[]
  ) {
    try {
      // Generate matches using the helper function
      const matches = generateRoundRobinSchedule(season, teams);
      
      if (matches.length === 0) {
        return { success: false, error: 'Failed to generate schedule: insufficient teams' };
      }
      
      // First delete any existing matches
      const { error: deleteError } = await this.deleteMatchesForSeason(season.id);
      if (deleteError) {
        return { success: false, error: `Failed to clear existing matches: ${deleteError}` };
      }
      
      // Insert the generated matches
      const { data, error } = await this.createMatches(matches);
      
      if (error) {
        return { success: false, error: `Failed to create matches: ${error}` };
      }
      
      return { success: true, data };
    } catch (error) {
      console.error('Error in generateSchedule:', error);
      return { success: false, error: 'Failed to generate schedule' };
    }
  };

  /**
   * Create multiple matches at once
   * @param matches Array of match data objects
   * @returns Result object with success status and data/error
   */
  MatchesService.prototype.createMatches = async function(matches: any[]) {
    try {
      // Use the existing from method to access the database
      const { data, error } = await this.getSupabaseClient()
        .from('matches')
        .insert(matches)
        .select();

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, data };
    } catch (error) {
      return { success: false, error: 'Failed to create matches' };
    }
  };

  /**
   * Delete all matches for a season
   * @param seasonId The ID of the season
   * @returns Result object with success status and error if applicable
   */
  MatchesService.prototype.deleteMatchesForSeason = async function(seasonId: string) {
    try {
      // Use the existing from method to access the database
      const { error } = await this.getSupabaseClient()
        .from('matches')
        .delete()
        .eq('season_id', seasonId);

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      return { success: false, error: 'Failed to delete matches for season' };
    }
  };

  /**
   * True-up player matches for a specific match
   * This rebuilds player-vs-opponent pairings based on current team rosters
   * @param matchId The ID of the match to true-up
   * @returns Result object with success status and data/error
   */
  MatchesService.prototype.trueUpPlayerMatches = async function(matchId: string) {
    try {
      // Get match details
      const { data: match, error: matchError } = await this.getSupabaseClient()
        .from('matches')
        .select(`
          id, 
          home_team_id, 
          away_team_id, 
          status
        `)
        .eq('id', matchId)
        .single();

      if (matchError || !match) {
        return { success: false, error: 'Failed to fetch match details' };
      }

      // Get team players with rankings
      const { data: homePlayers, error: homeError } = await this.getSupabaseClient()
        .from('team_members')
        .select('player_id, rank')
        .eq('team_id', match.home_team_id)
        .order('rank', { ascending: true });

      const { data: awayPlayers, error: awayError } = await this.getSupabaseClient()
        .from('team_members')
        .select('player_id, rank')
        .eq('team_id', match.away_team_id)
        .order('rank', { ascending: true });

      if (homeError || awayError) {
        return { success: false, error: 'Failed to fetch team players' };
      }

      // Delete existing player matches
      const { error: deleteError } = await this.getSupabaseClient()
        .from('player_matches')
        .delete()
        .eq('match_id', matchId);

      if (deleteError) {
        return { success: false, error: 'Failed to delete existing player matches' };
      }

      // Create new player matches based on rankings
      const playerMatches = [];
      const maxPlayers = Math.min(homePlayers?.length || 0, awayPlayers?.length || 0);

      for (let i = 0; i < maxPlayers; i++) {
        const homePlayer = homePlayers?.[i];
        const awayPlayer = awayPlayers?.[i];

        if (homePlayer && awayPlayer) {
          playerMatches.push({
            match_id: matchId,
            player_id: homePlayer.player_id,
            opponent_id: awayPlayer.player_id,
            player_team_id: match.home_team_id,
            opponent_team_id: match.away_team_id,
            status: match.status
          });

          playerMatches.push({
            match_id: matchId,
            player_id: awayPlayer.player_id,
            opponent_id: homePlayer.player_id,
            player_team_id: match.away_team_id,
            opponent_team_id: match.home_team_id,
            status: match.status
          });
        }
      }

      // Insert new player matches
      if (playerMatches.length > 0) {
        const { data: insertedMatches, error: insertError } = await this.getSupabaseClient()
          .from('player_matches')
          .insert(playerMatches)
          .select();

        if (insertError) {
          return { success: false, error: 'Failed to insert player matches' };
        }

        return { success: true, data: insertedMatches };
      }

      return { success: true, data: [] };
    } catch (error) {
      return { success: false, error: 'Failed to true-up player matches' };
    }
  };

  /**
   * True-up player matches for all matches in a season
   * @param seasonId The ID of the season
   * @returns Result object with success status and data/error
   */
  MatchesService.prototype.trueUpAllMatchesForSeason = async function(seasonId: string) {
    try {
      // Get all matches for the season
      const { data: matches, error: matchesError } = await this.getSupabaseClient()
        .from('matches')
        .select('id')
        .eq('season_id', seasonId);

      if (matchesError) {
        return { success: false, error: 'Failed to fetch season matches' };
      }

      if (!matches || matches.length === 0) {
        return { success: true, data: [] };
      }

      // True-up each match
      const results = [];
      for (const match of matches) {
        const result = await this.trueUpPlayerMatches(match.id);
        results.push({
          match_id: match.id,
          success: result.success,
          error: result.error
        });
      }

      return { 
        success: true, 
        data: { 
          total: matches.length,
          successful: results.filter(r => r.success).length,
          failed: results.filter(r => !r.success).length,
          details: results
        } 
      };
    } catch (error) {
      return { success: false, error: 'Failed to true-up season matches' };
    }
  };
  
  /**
   * Get the Supabase client (helper method to access the private supabase property)
   * @returns The Supabase client instance
   */
  MatchesService.prototype.getSupabaseClient = function() {
    // @ts-ignore - This is a hack to access the private supabase property
    return this.supabase;
  };
}

// Extend the MatchesService type definition
declare module './matchesService' {
  interface MatchesService {
    // Add a method to get the Supabase client
    getSupabaseClient(): any;
    
    // Add a method to create multiple matches at once
    createMatches(matches: any[]): Promise<{ success: boolean; data?: any; error?: string }>;
    
    // Add the schedule generation method
    generateSchedule(
      season: { id: string; start_date: string },
      teams: Team[]
    ): Promise<{ success: boolean; data?: any[]; error?: string }>;
    
    
    deleteMatchesForSeason(
      seasonId: string
    ): Promise<{ success: boolean; error?: string }>;
    
    trueUpPlayerMatches(
      matchId: string
    ): Promise<{ success: boolean; data?: any; error?: string }>;
    
    trueUpAllMatchesForSeason(
      seasonId: string
    ): Promise<{ success: boolean; data?: any; error?: string }>;
  }
}
