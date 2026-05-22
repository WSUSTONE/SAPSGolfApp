import { MatchesService } from './matchesService';
import { Season, Team } from '../types';
import {
  generateRoundRobinSchedule,
  GenerateRoundRobinOptions,
} from './matchesService.extensions';

interface GenerateScheduleOptions extends GenerateRoundRobinOptions {
  selectedCourseIds?: string[];
  firstCourseId?: string;
}

/**
 * Add the new methods to the MatchesService prototype
 */
export function extendMatchesService() {
  const deleteMatchesByIds = async (supabase: any, matchIds: string[]) => {
    if (matchIds.length === 0) {
      return { success: true };
    }

    const { data: playerMatches, error: playerMatchQueryError } = await supabase
      .from('player_matches')
      .select('id')
      .in('match_id', matchIds);

    if (playerMatchQueryError) {
      return { success: false, error: playerMatchQueryError.message };
    }

    const playerMatchIds = (playerMatches || []).map((pm: any) => pm.id);

    // Remove dependent rows first to avoid FK delete failures.
    const { error: scoreDeleteError } = await supabase
      .from('scores')
      .delete()
      .in('match_id', matchIds);

    if (scoreDeleteError) {
      return { success: false, error: scoreDeleteError.message };
    }

    if (playerMatchIds.length > 0) {
      const { error: scoreByPlayerMatchDeleteError } = await supabase
        .from('scores')
        .delete()
        .in('id', playerMatchIds);

      if (scoreByPlayerMatchDeleteError) {
        return { success: false, error: scoreByPlayerMatchDeleteError.message };
      }
    }

    const dependentTables: Array<{ table: string; column: string }> = [
      { table: 'match_edit_history', column: 'match_id' },
      { table: 'match_edit_log', column: 'match_id' },
      { table: 'calendar_events', column: 'match_id' },
    ];

    for (const dependency of dependentTables) {
      const { error } = await supabase
        .from(dependency.table as any)
        .delete()
        .in(dependency.column as any, matchIds);

      if (error) {
        // Some environments may not have optional audit tables yet.
        if (error.code === '42P01' || error.code === '42501') {
          continue;
        }
        return { success: false, error: error.message };
      }
    }

    const { error: playerMatchDeleteError } = await supabase
      .from('player_matches')
      .delete()
      .in('match_id', matchIds);

    if (playerMatchDeleteError) {
      return { success: false, error: playerMatchDeleteError.message };
    }

    const { error: matchDeleteError } = await supabase
      .from('matches')
      .delete()
      .in('id', matchIds);

    if (matchDeleteError) {
      return { success: false, error: matchDeleteError.message };
    }

    return { success: true };
  };

  /**
   * Generate a round-robin schedule for a season
   * @param season The season to generate a schedule for
   * @param teams The teams in the season
   * @returns Result object with success status and data/error
   */
  MatchesService.prototype.generateSchedule = async function(
    season: { id: string; start_date: string },
    teams: Team[],
    options?: GenerateScheduleOptions
  ) {
    try {
      const supabase = this.getSupabaseClient();

      // Use only courses configured for this season via season_tee_mappings.
      // This prevents schedule generation from spreading matches across unrelated courses.
      const { data: seasonMappings, error: mappingsError } = await supabase
        .from('season_tee_mappings')
        .select('course_id')
        .eq('season_id', season.id);

      if (mappingsError) {
        console.error('Error fetching season tee mappings:', mappingsError);
        return { success: false, error: `Failed to load season course mappings: ${mappingsError.message}` };
      }

      const mappedCourseIds = Array.from(
        new Set((seasonMappings || []).map((m: any) => m.course_id).filter(Boolean))
      );

      if (mappedCourseIds.length === 0) {
        return {
          success: false,
          error:
            'No courses are configured for this season. Please set Season Tee Mappings before generating a schedule.',
        };
      }

      const { data: courses, error: courseError } = await supabase
        .from('courses')
        .select('id, name')
        .in('id', mappedCourseIds)
        .order('name');

      if (courseError) {
        console.error('Error fetching mapped courses:', courseError);
        return { success: false, error: `Failed to fetch mapped courses: ${courseError.message}` };
      }

      if (!courses || courses.length === 0) {
        return {
          success: false,
          error:
            'No valid courses were found for this season mappings. Please verify Season Tee Mappings and courses.',
        };
      }
      
      const mappedCourseIdSet = new Set(courses.map((c: any) => c.id));

      let selectedMappedCourseIds = (options?.selectedCourseIds || []).filter((courseId) =>
        mappedCourseIdSet.has(courseId)
      );

      if (options?.selectedCourseIds && options.selectedCourseIds.length > 0 && selectedMappedCourseIds.length === 0) {
        return {
          success: false,
          error: 'Selected courses are not valid for this season. Please choose courses from this season\'s tee mappings.',
        };
      }

      // Use selected mapped courses if provided; otherwise use all mapped courses.
      const courseIds = selectedMappedCourseIds.length > 0
        ? selectedMappedCourseIds
        : courses.map((c: any) => c.id);

      let orderedCourseIds = [...courseIds];
      if (options?.firstCourseId && orderedCourseIds.includes(options.firstCourseId)) {
        orderedCourseIds = [
          options.firstCourseId,
          ...orderedCourseIds.filter((courseId) => courseId !== options.firstCourseId),
        ];
      }
      
      console.log('Mapped courses available for scheduling:', courses.map((c: any) => c.name).join(', '));
      
      if (orderedCourseIds.length === 0) {
        return { success: false, error: 'No courses available for scheduling.' };
      }
      
      if (orderedCourseIds.length === 1) {
        console.warn('Only one mapped course found. All matches will use the same course.');
      }
      
      // Generate matches using the helper function with alternating courses
      const matches = generateRoundRobinSchedule(season, teams, orderedCourseIds, {
        courseRotation: options?.courseRotation || 'weekly',
        matchDayOfWeek: options?.matchDayOfWeek,
      });
      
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
      const supabase = this.getSupabaseClient();

      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_delete_matches_for_season', {
        p_season_id: seasonId,
      });

      if (!rpcError) {
        if (rpcData?.success) {
          return { success: true };
        }
        return { success: false, error: rpcData?.error || rpcData?.message || 'Failed to delete matches for season' };
      }

      // Fallback for environments where the RPC migration has not been applied yet.
      if (rpcError.code !== '42883') {
        return { success: false, error: rpcError.message };
      }

      // Fast path: if DB-level cascades are configured in this environment,
      // this clears the season in one operation.
      const { error: directDeleteError } = await supabase
        .from('matches')
        .delete()
        .eq('season_id', seasonId);

      if (!directDeleteError) {
        return { success: true };
      }

      const { data: seasonMatches, error: matchQueryError } = await supabase
        .from('matches')
        .select('id')
        .eq('season_id', seasonId);

      if (matchQueryError) {
        return { success: false, error: matchQueryError.message };
      }

      const matchIds = (seasonMatches || []).map((m: any) => m.id);
      return deleteMatchesByIds(supabase, matchIds);
    } catch (error) {
      return { success: false, error: 'Failed to delete matches for season' };
    }
  };

  MatchesService.prototype.deleteMatchesForWeek = async function(seasonId: string, weekNumber: number) {
    try {
      const supabase = this.getSupabaseClient();

      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_delete_matches_for_week', {
        p_season_id: seasonId,
        p_week_number: weekNumber,
      });

      if (!rpcError) {
        if (rpcData?.success) {
          return { success: true };
        }
        return { success: false, error: rpcData?.error || rpcData?.message || 'Failed to delete matches for week' };
      }

      // Fallback for environments where the RPC migration has not been applied yet.
      if (rpcError.code !== '42883') {
        return { success: false, error: rpcError.message };
      }

      const { data: weekMatches, error: weekMatchQueryError } = await supabase
        .from('matches')
        .select('id')
        .eq('season_id', seasonId)
        .eq('week_number', weekNumber);

      if (weekMatchQueryError) {
        return { success: false, error: weekMatchQueryError.message };
      }

      const matchIds = (weekMatches || []).map((m: any) => m.id);
      return deleteMatchesByIds(supabase, matchIds);
    } catch (error) {
      return { success: false, error: 'Failed to delete matches for week' };
    }
  };

  /**
   * Delete a week and renumber subsequent weeks to maintain continuous numbering.
   * Also adjusts split_week_number on the season if affected.
   */
  MatchesService.prototype.deleteAndRenumberWeek = async function(seasonId: string, weekNumber: number) {
    try {
      const supabase = this.getSupabaseClient();

      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_delete_and_renumber_week', {
        p_season_id: seasonId,
        p_week_number: weekNumber,
      });

      if (!rpcError) {
        if (rpcData?.success) {
          return { 
            success: true, 
            deletedMatches: rpcData.deleted_matches,
            renumberedMatches: rpcData.renumbered_matches,
            oldSplitWeek: rpcData.old_split_week,
            newSplitWeek: rpcData.new_split_week,
            message: rpcData.message
          };
        }
        return { success: false, error: rpcData?.error || rpcData?.message || 'Failed to delete and renumber week' };
      }

      // Fallback to regular delete if new RPC not available
      if (rpcError.code === '42883') {
        return this.deleteMatchesForWeek(seasonId, weekNumber);
      }

      return { success: false, error: rpcError.message };
    } catch (error) {
      return { success: false, error: 'Failed to delete and renumber week' };
    }
  };

  MatchesService.prototype.updateCourseForWeek = async function(seasonId: string, weekNumber: number, courseId: string) {
    try {
      const supabase = this.getSupabaseClient();

      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_update_week_course', {
        p_season_id: seasonId,
        p_week_number: weekNumber,
        p_course_id: courseId,
      });

      if (!rpcError) {
        if (rpcData?.success) {
          return { success: true, data: rpcData };
        }
        return { success: false, error: rpcData?.error || rpcData?.message || 'Failed to update week course' };
      }

      // Fallback for environments where the RPC migration has not been applied yet.
      if (rpcError.code !== '42883') {
        return { success: false, error: rpcError.message };
      }

      const { data, error } = await supabase
        .from('matches')
        .update({ course_id: courseId })
        .eq('season_id', seasonId)
        .eq('week_number', weekNumber)
        .select('id');

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, data: data || [] };
    } catch (error) {
      return { success: false, error: 'Failed to update week course' };
    }
  };

  /**
   * Set or clear skip reason for a week (Holiday, Weather, etc.)
   * This marks the week as skipped but preserves week numbering
   */
  MatchesService.prototype.setWeekSkipReason = async function(seasonId: string, weekNumber: number, skipReason: string | null) {
    try {
      const supabase = this.getSupabaseClient();

      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_set_week_skip_reason', {
        p_season_id: seasonId,
        p_week_number: weekNumber,
        p_skip_reason: skipReason,
      });

      if (!rpcError) {
        if (rpcData?.success) {
          return { 
            success: true, 
            updatedMatches: rpcData.updated_matches,
            skipReason: rpcData.skip_reason,
            message: rpcData.message
          };
        }
        return { success: false, error: rpcData?.error || rpcData?.message || 'Failed to set skip reason' };
      }

      // Fallback if RPC not available
      if (rpcError.code === '42883') {
        const { data, error } = await supabase
          .from('matches')
          .update({ skip_reason: skipReason })
          .eq('season_id', seasonId)
          .eq('week_number', weekNumber)
          .select('id');

        if (error) {
          return { success: false, error: error.message };
        }

        return { 
          success: true, 
          updatedMatches: data?.length || 0,
          skipReason: skipReason,
          message: skipReason ? `Set skip reason "${skipReason}" for week ${weekNumber}` : `Cleared skip reason for week ${weekNumber}`
        };
      }

      return { success: false, error: rpcError.message };
    } catch (error) {
      return { success: false, error: 'Failed to set skip reason' };
    }
  };

  /**
   * Insert a week and renumber subsequent weeks up to make room.
   * Use this to restore a deleted week before marking it as skipped.
   */
  MatchesService.prototype.insertAndRenumberWeek = async function(
    seasonId: string, 
    weekNumber: number, 
    weekDate?: string,
    courseId?: string
  ) {
    try {
      const supabase = this.getSupabaseClient();

      const { data: rpcData, error: rpcError } = await supabase.rpc('admin_insert_and_renumber_week', {
        p_season_id: seasonId,
        p_week_number: weekNumber,
        p_week_date: weekDate || null,
        p_course_id: courseId || null,
      });

      if (!rpcError) {
        if (rpcData?.success) {
          return { 
            success: true, 
            insertedWeek: rpcData.inserted_week,
            renumberedMatches: rpcData.renumbered_matches,
            createdMatches: rpcData.created_matches,
            weekDate: rpcData.week_date,
            oldSplitWeek: rpcData.old_split_week,
            newSplitWeek: rpcData.new_split_week,
            message: rpcData.message
          };
        }
        return { success: false, error: rpcData?.error || rpcData?.message || 'Failed to insert week' };
      }

      return { success: false, error: rpcError.message };
    } catch (error) {
      return { success: false, error: 'Failed to insert and renumber week' };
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
      teams: Team[],
      options?: {
        courseRotation?: 'weekly' | 'per_match';
        selectedCourseIds?: string[];
        firstCourseId?: string;
        matchDayOfWeek?: number;
      }
    ): Promise<{ success: boolean; data?: any[]; error?: string }>;
    
    
    deleteMatchesForSeason(
      seasonId: string
    ): Promise<{ success: boolean; error?: string }>;

    deleteMatchesForWeek(
      seasonId: string,
      weekNumber: number
    ): Promise<{ success: boolean; error?: string }>;

    deleteAndRenumberWeek(
      seasonId: string,
      weekNumber: number
    ): Promise<{ success: boolean; deletedMatches?: number; renumberedMatches?: number; oldSplitWeek?: number | null; newSplitWeek?: number | null; message?: string; error?: string }>;

    insertAndRenumberWeek(
      seasonId: string,
      weekNumber: number,
      weekDate?: string,
      courseId?: string
    ): Promise<{ success: boolean; insertedWeek?: number; renumberedMatches?: number; createdMatches?: number; weekDate?: string; oldSplitWeek?: number | null; newSplitWeek?: number | null; message?: string; error?: string }>;

    setWeekSkipReason(
      seasonId: string,
      weekNumber: number,
      skipReason: string | null
    ): Promise<{ success: boolean; updatedMatches?: number; skipReason?: string | null; message?: string; error?: string }>;

    updateCourseForWeek(
      seasonId: string,
      weekNumber: number,
      courseId: string
    ): Promise<{ success: boolean; data?: any; error?: string }>;
    
    trueUpPlayerMatches(
      matchId: string
    ): Promise<{ success: boolean; data?: any; error?: string }>;
    
    trueUpAllMatchesForSeason(
      seasonId: string
    ): Promise<{ success: boolean; data?: any; error?: string }>;
  }
}
