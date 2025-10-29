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
      // Get Heron Lakes courses (Great Blue and Greenback)
      const { data: courses, error: courseError } = await this.getSupabaseClient()
        .from('courses')
        .select('id, name')
        .or('name.ilike.%Great Blue%,name.ilike.%Greenback%');
      
      if (courseError) {
        console.error('Error fetching courses:', courseError);
        return { success: false, error: `Failed to fetch courses: ${courseError.message}` };
      }
      
      if (!courses || courses.length === 0) {
        console.error('No Heron Lakes courses found in database');
        return { success: false, error: 'No Heron Lakes courses available. Please create Great Blue and Greenback courses first.' };
      }
      
      // Find Great Blue and Greenback courses
      // Match "Great Blue" specifically (not just "blue")
      const greatBlueCourse = courses.find((c: any) => 
        c.name.toLowerCase().includes('great blue') || 
        c.name.toLowerCase().includes('blue course')
      );
      
      // Match "Greenback" specifically (not just "green")
      const greenbackCourse = courses.find((c: any) => 
        c.name.toLowerCase().includes('greenback') || 
        c.name.toLowerCase().includes('green back')
      );
      
      // Build course array in specific order: Great Blue first, Greenback second
      // This ensures Week 1 = Great Blue, Week 2 = Greenback, Week 3 = Great Blue, etc.
      const courseIds = [];
      if (greatBlueCourse) {
        courseIds.push(greatBlueCourse.id);
        console.log('Week 1, 3, 5... will use:', greatBlueCourse.name);
      }
      if (greenbackCourse) {
        courseIds.push(greenbackCourse.id);
        console.log('Week 2, 4, 6... will use:', greenbackCourse.name);
      }
      
      if (courseIds.length === 0) {
        return { success: false, error: 'Could not identify Great Blue or Greenback courses.' };
      }
      
      if (courseIds.length === 1) {
        console.warn('Only one Heron Lakes course found. All matches will use the same course.');
      }
      
      // Generate matches using the helper function with alternating courses
      const matches = generateRoundRobinSchedule(season, teams, courseIds);
      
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
      // Use the create_team_match RPC function which has SECURITY DEFINER to bypass RLS
      const createdMatches = [];
      
      for (const match of matches) {
        const { data, error } = await this.getSupabaseClient()
          .rpc('create_team_match', {
            p_home_team_id: match.home_team_id,
            p_away_team_id: match.away_team_id,
            p_date: match.date,
            p_course_id: match.course_id,
            p_course: match.course || '',
            p_week_number: match.week_number,
            p_season_id: match.season_id,
            p_status: match.status || 'scheduled'
          });

        if (error) {
          console.error('Error creating match:', error);
          return { success: false, error: error.message };
        }
        
        createdMatches.push(data);
      }

      return { success: true, data: createdMatches };
    } catch (error) {
      console.error('Exception in createMatches:', error);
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
      console.log(`[TrueUp] Starting true-up for match ${matchId}`);
      
      // Get match details
      const { data: match, error: matchError } = await this.getSupabaseClient()
        .from('matches')
        .select(`
          id, 
          home_team_id, 
          away_team_id,
          week_number,
          status
        `)
        .eq('id', matchId)
        .single();

      console.log(`[TrueUp] Match data:`, match);
      console.log(`[TrueUp] Match error:`, matchError);

      if (matchError || !match) {
        console.error(`[TrueUp] ❌ Failed to fetch match details`);
        return { success: false, error: 'Failed to fetch match details' };
      }

      // Get team players with rankings (use team_players table, not team_members)
      console.log(`[TrueUp] Fetching home team players for team ${match.home_team_id}`);
      const { data: homePlayers, error: homeError } = await this.getSupabaseClient()
        .from('team_players')
        .select('player_id, position')
        .eq('team_id', match.home_team_id)
        .order('position', { ascending: true });

      console.log(`[TrueUp] Home players:`, homePlayers);
      console.log(`[TrueUp] Home error:`, homeError);

      console.log(`[TrueUp] Fetching away team players for team ${match.away_team_id}`);
      const { data: awayPlayers, error: awayError } = await this.getSupabaseClient()
        .from('team_players')
        .select('player_id, position')
        .eq('team_id', match.away_team_id)
        .order('position', { ascending: true });

      console.log(`[TrueUp] Away players:`, awayPlayers);
      console.log(`[TrueUp] Away error:`, awayError);

      if (homeError || awayError) {
        console.error(`[TrueUp] ❌ Failed to fetch team players`);
        return { success: false, error: 'Failed to fetch team players' };
      }

      if (!homePlayers || homePlayers.length === 0) {
        console.error(`[TrueUp] ❌ No players found for home team ${match.home_team_id}`);
        return { success: false, error: 'Home team has no players assigned' };
      }

      if (!awayPlayers || awayPlayers.length === 0) {
        console.error(`[TrueUp] ❌ No players found for away team ${match.away_team_id}`);
        return { success: false, error: 'Away team has no players assigned' };
      }

      // Use RPC function to populate player matches (it will handle deletion and creation)
      console.log(`[TrueUp] Calling populate_player_matches_for_match RPC`);
      const { data: rpcResult, error: rpcError } = await this.getSupabaseClient()
        .rpc('populate_player_matches_for_match', { 
          p_match_id: matchId 
        });

      console.log(`[TrueUp] RPC Result:`, rpcResult);
      console.log(`[TrueUp] RPC Error:`, rpcError);

      if (rpcError) {
        console.error(`[TrueUp] ❌ RPC failed:`, rpcError);
        return { success: false, error: `Failed to populate player matches: ${rpcError.message}` };
      }

      console.log(`[TrueUp] ✅ Successfully created player matches for match ${matchId}`);
      return { success: true, data: rpcResult };

    } catch (error) {
      console.error(`[TrueUp] ❌ Exception:`, error);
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
