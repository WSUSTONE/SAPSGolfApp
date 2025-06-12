import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { v4 as uuidv4 } from 'uuid';

// Types for External Golf Course API Response
export interface ExtApiHole {
  par: number;
  yardage: number;
  handicap: number;
}

export interface ExtApiTeeBox {
  tee_name: string;
  course_rating: number;
  slope_rating: number;
  bogey_rating?: number;
  total_yards: number;
  total_meters?: number;
  number_of_holes: number;
  par_total: number;
  holes?: ExtApiHole[];
}

export interface ExtApiCourseResponse {
  id: number;
  club_name: string;
  course_name: string;
  location: {
    address: string;
    city: string;
    state: string;
    country: string;
    latitude: number;
    longitude: number;
  };
  tees: {
    female?: ExtApiTeeBox[];
    male?: ExtApiTeeBox[];
  };
}

interface ExtCourseSearchResponse {
  courses: ExtApiCourseResponse[];
}

// Transformation function (adapted from golfCourseApi.ts)
// In a real scenario, this might involve more complex mapping to shared Course/Tee types
// For now, it largely preserves the structure of ExtApiCourseResponse
const transformExternalCoursesToAppFormat = (courses: ExtApiCourseResponse[]): ExtApiCourseResponse[] => {
  // Placeholder: In a real app, you might map this to your internal `Course` type
  // or a specific DTO. For now, we return the same structure for simplicity.
  // This function was called transformApiCoursesToAppFormat in golfCourseApi.ts
  // and its original implementation might have more logic.
  // We assume here it just returns the courses as is or with minimal transformation
  // if the target type is also ExtApiCourseResponse.
  return courses.map(course => ({
    ...course, // Basic pass-through for now
    // Example of potential transformation: 
    // course_name: course.course_name || course.club_name, 
  }));
};
import {
  Tournament as SharedTournament,
  TournamentPlayer as SharedTournamentPlayer,
  TournamentTeam as SharedTournamentTeam,
  TournamentRound as SharedTournamentRound,
} from '../types/tournament';
import { Player, Team, Season, Course, Match } from '../types';
import { TeamMatch } from '../types/team'; // Explicitly import TeamMatch

/**
 * Interface for linking a player to a team with a position.
 */
export interface TeamPlayerInput {
  player_id: string;
  position: number;
  // Add any other fields relevant to the team_players table if needed
}

/**
 * Admin operation response interface
 */
export interface AdminOperationResult<T> {
  data: T | null;
  error: PostgrestError | Error | null;
  success: boolean;
}

/**
 * AdminService provides methods for admin operations
 * using database views and functions for optimal performance
 */
/**
 * Interface for data needed to create a player_matches record.
 */
export interface PlayerMatchInput {
  match_id: string;
  player_id: string;
  team_id: string;
  opponent_id: string;
  position: number;
  nine_played: 'front' | 'back'; // Or string, depending on how it's stored
  // Add other optional fields if they can be set during generation
}

// Move TeamOrBye type alias to module level
export type TeamOrBye = Team | { id: string; name: string };

// Export types for use in other modules
// Removed added interfaces to avoid conflicts with imported types

export class AdminService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Delete a season by ID.
   * This should cascade delete related matches and scores but not players.
   */
  async deleteSeason(seasonId: string): Promise<AdminOperationResult<{ id: string }>> {
    try {
      // This assumes database policies (ON DELETE CASCADE) are set up for related tables like matches, scores, etc.
      const { error } = await this.supabase
        .from('seasons')
        .delete()
        .eq('id', seasonId);

      if (error) throw error;

      return {
        data: { id: seasonId },
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error deleting season ${seasonId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Generates schedules for a given season by calling the 'generate_schedules' RPC function.
   *
   * @param season_id The ID of the season for which to generate schedules.
   * @returns An AdminOperationResult indicating the outcome of the operation.
   */
  async generateSchedules(season_id: string): Promise<AdminOperationResult<null>> {
    try {
      const { error } = await this.supabase.rpc('generate_schedules', {
        p_season_id: season_id,
      });

      if (error) {
        console.error('Error generating schedules:', error);
        throw error;
      }

      return {
        data: null,
        error: null,
        success: true,
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'An unknown error occurred';
      console.error('Failed to generate schedules:', errorMessage);
      return {
        data: null,
        error: error instanceof Error ? error : new Error(errorMessage),
        success: false,
      };
    }
  }


  /**
   * Get all tournaments
   */
  async getTournaments(): Promise<AdminOperationResult<SharedTournament[]>> {
    try {
      const { data, error } = await this.supabase
        .from('tournaments')
        .select(`
          *,
          season:season_id (id, name),
          course:course_id (id, name, city, state, country)
        `)
        .order('start_date', { ascending: false });
      
      if (error) throw error;
      
      return {
        data: (data as SharedTournament[]) || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error fetching tournaments:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get all players
   */
  async getPlayers(): Promise<AdminOperationResult<Player[]>> {
    try {
      // Try direct query with fallback
      const { data, error } = await this.supabase
        .from('players')
        .select('*')
        .order('name');
      
      if (error) throw error;
      
      return {
        data: data || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error fetching players:', error);
      
      // Try to use RPC function as fallback (if created)
      try {
        const { data, error: rpcError } = await this.supabase
          .rpc('get_all_players');
        
        if (rpcError) throw rpcError;
        
        return {
          data: data || [],
          error: null,
          success: true
        };
      } catch (rpcError) {
        console.error('Error in fallback RPC players fetch:', rpcError);
        return {
          data: null,
          error: error as PostgrestError | Error,
          success: false
        };
      }
    }
  }

  /**
   * Get player by ID using the get_player_by_id function if available
   */
  async getPlayerById(playerId: string): Promise<AdminOperationResult<Player>> {
    try {
      // Try direct query first
      const { data, error } = await this.supabase
        .from('players')
        .select('*')
        .eq('id', playerId)
        .single();
      
      if (error) throw error;
      
      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching player ${playerId}:`, error);
      
      // Try to use RPC function as fallback
      try {
        const { data, error: rpcError } = await this.supabase
          .rpc('get_player_by_id', { player_id_param: playerId });
        
        if (rpcError) throw rpcError;
        
        return {
          data: data as Player,
          error: null,
          success: true
        };
      } catch (rpcError) {
        console.error('Error in fallback RPC player fetch:', rpcError);
        return {
          data: null,
          error: error as PostgrestError | Error,
          success: false
        };
      }
    }
  }

  /**
   * Delete a team by ID
   */
  async deleteTeam(teamId: string): Promise<AdminOperationResult<{ id: string }>> {
    try {
      const { error } = await this.supabase
        .from('teams')
        .delete()
        .eq('id', teamId);

      if (error) throw error;

      return {
        data: { id: teamId },
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error deleting team ${teamId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Create a new course
   */
  async createCourse(course: Course): Promise<AdminOperationResult<Course>> {
    try {
      const { data, error } = await this.supabase
        .from('courses')
        .insert([{
          name: course.name,
          address: course.address,
          city: course.city,
          state: course.state,
          zip: course.zip,
          phone: course.phone,
          website: course.website,
          slope_rating: course.slope_rating,
          course_rating: course.course_rating,
          country: course.country || 'USA',
          metadata: course.metadata || null
        }])
        .select()
        .single();
      
      if (error) throw error;
      
      return {
        data: data as Course,
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error creating course:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Update an existing course
   */
  async updateCourse(course: Course): Promise<AdminOperationResult<Course>> {
    if (!course.id) {
      return {
        data: null,
        error: new Error('Course ID is required'),
        success: false
      };
    }

    try {
      const { data, error } = await this.supabase
        .from('courses')
        .update({
          name: course.name,
          address: course.address,
          city: course.city,
          state: course.state,
          zip: course.zip,
          phone: course.phone,
          website: course.website,
          slope_rating: course.slope_rating,
          course_rating: course.course_rating,
          country: course.country || 'USA',
          metadata: course.metadata || null
        })
        .eq('id', course.id)
        .select()
        .single();
      
      if (error) throw error;
      
      return {
        data: data as Course,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error updating course ${course.id}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Delete a course by ID
   */
  async deleteCourse(courseId: string): Promise<AdminOperationResult<{ id: string }>> {
    try {
      const { error } = await this.supabase
        .from('courses')
        .delete()
        .eq('id', courseId);

      if (error) throw error;

      return {
        data: { id: courseId },
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error deleting course ${courseId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Create a new player
   */
  async createPlayer(player: Omit<Player, 'id' | 'created_at' | 'updated_at'>): Promise<AdminOperationResult<Player>> {
    try {
      const { data, error } = await this.supabase
        .from('players')
        .insert([player])
        .select()
        .single();
      
      if (error) throw error;
      
      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error creating player:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Update a player
   */
  async updatePlayer(
    playerId: string,
    player: Partial<Omit<Player, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<AdminOperationResult<Player>> {
    try {
      const { data, error } = await this.supabase
        .from('players')
        .update(player)
        .eq('id', playerId)
        .select()
        .single();
      
      if (error) throw error;
      
      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error updating player ${playerId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Delete a player
   */
  async deletePlayer(playerId: string): Promise<AdminOperationResult<null>> {
    try {
      const { error } = await this.supabase
        .from('players')
        .delete()
        .eq('id', playerId);
      
      if (error) throw error;
      
      return {
        data: null,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error deleting player ${playerId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get all teams for a season
   */
  async getTeamsBySeason(seasonId: string): Promise<AdminOperationResult<Team[]>> {
    try {
      const { data, error } = await this.supabase
        .from('teams')
        .select('*')
        .eq('season_id', seasonId)
        .order('name');
      
      if (error) throw error;
      
      return {
        data: data || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching teams for season ${seasonId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }
  
  /**
   * Creates or updates a team and its player assignments.
   * If teamData.id is provided, it updates the existing team.
   * Otherwise, it creates a new team.
   */
  async saveTeam(
    teamData: Omit<Team, 'created_at' | 'updated_at' | 'id'> & { id?: string }, // id is optional for creation
    players: TeamPlayerInput[]
  ): Promise<AdminOperationResult<Team>> {
    let teamId = teamData.id;
    let savedTeam: Team | null = null;

    try {
      // Step 1: Create or Update the team
      if (teamId) {
        // Update existing team
        const { data, error } = await this.supabase
          .from('teams')
          .update({
            name: teamData.name,
            season_id: teamData.season_id,
          })
          .eq('id', teamId)
          .select()
          .single();
        if (error) throw error;
        savedTeam = data;
      } else {
        // Create new team
        const { data, error } = await this.supabase
          .from('teams')
          .insert({
            name: teamData.name,
            season_id: teamData.season_id,
          })
          .select()
          .single();
        if (error) throw error;
        savedTeam = data;
        teamId = savedTeam?.id; // Get the new team's ID
      }

      if (!teamId || !savedTeam) {
        throw new Error('Failed to save team details.');
      }

      // Step 2: Manage team_players
      // Delete existing team_players for this team before upserting new ones
      const { error: deleteError } = await this.supabase
        .from('team_players')
        .delete()
        .eq('team_id', teamId);

      if (deleteError) {
        console.warn('Warning: Error deleting existing team players, proceeding with upsert:', deleteError);
        // For a production app, you might want to handle this more gracefully or even roll back the team save.
      }

      // Prepare player upserts
      if (players.length > 0) {
        const playerUpserts = players.map(player => ({
          team_id: teamId,
          player_id: player.player_id,
          position: player.position,
        }));

        const { error: upsertError } = await this.supabase
          .from('team_players')
          .upsert(playerUpserts);

        if (upsertError) throw upsertError;
      }

      return {
        data: savedTeam,
        error: null,
        success: true,
      };
    } catch (error) {
      console.error('Error in saveTeam:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
      };
    }
  }
  
  /**
   * Get all players assigned to a team
   */
  async getTeamPlayers(teamId: string): Promise<AdminOperationResult<any[]>> {
    try {
      const { data, error } = await this.supabase
        .from('team_players')
        .select(`
          *,
          player:player_id (*)
        `)
        .eq('team_id', teamId)
        .order('position');
      
      if (error) throw error;
      
      return {
        data: data || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching team players for ${teamId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get all seasons
   */
  async getSeasons(): Promise<AdminOperationResult<Season[]>> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .order('start_date', { ascending: false });
      
      if (error) throw error;
      
      return {
        data: data || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error fetching seasons:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Create a new season
   */
  async createSeason(seasonData: Omit<Season, 'id' | 'created_at' | 'updated_at'>): Promise<AdminOperationResult<Season>> {
    try {
      if (seasonData.is_active) {
        // Deactivate all other seasons
        const { error: updateError } = await this.supabase
          .from('seasons')
          .update({ is_active: false })
          .neq('is_active', false); // Only update those that are currently true, to avoid unnecessary writes
        if (updateError) {
          console.warn('Could not deactivate other seasons:', updateError);
          // Decide if this should be a critical failure or a warning
        }
      }

      const { data, error } = await this.supabase
        .from('seasons')
        .insert([{
          name: seasonData.name,
          start_date: seasonData.start_date,
          end_date: seasonData.end_date,
          is_active: seasonData.is_active,
        }])
        .select()
        .single();

      if (error) throw error;

      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error creating season:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Update an existing season
   */
  async updateSeason(
    seasonId: string,
    seasonData: Partial<Omit<Season, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<AdminOperationResult<Season>> {
    try {
      if (seasonData.is_active === true) { // Explicitly check for true to handle undefined/false cases
        // Deactivate all other seasons
        const { error: updateError } = await this.supabase
          .from('seasons')
          .update({ is_active: false })
          .neq('id', seasonId) // Don't deactivate the current season being updated
          .eq('is_active', true); // Only update those that are currently true
        if (updateError) {
          console.warn('Could not deactivate other seasons:', updateError);
          // Decide if this should be a critical failure or a warning
        }
      }

      const { data, error } = await this.supabase
        .from('seasons')
        .update({
          name: seasonData.name,
          start_date: seasonData.start_date,
          end_date: seasonData.end_date,
          is_active: seasonData.is_active,
        })
        .eq('id', seasonId)
        .select()
        .single();

      if (error) throw error;

      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error updating season ${seasonId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get all matches for a season using match_details_view
   */
  async getMatchesBySeason(seasonId: string): Promise<AdminOperationResult<TeamMatch[]>> {
    if (!seasonId) return { success: false, error: new Error('No season ID provided'), data: [] };
    
    try {
      // Instead of using the view which is causing issues, go directly to the main query
      const { data, error } = await this.supabase
        .from('matches')
        .select(`
          id, season_id, home_team_id, away_team_id, course_id,
          date, week_number, home_team_score, away_team_score, status, tee_time, created_at, updated_at,
          home_team:home_team_id(id, name),
          away_team:away_team_id(id, name),
          course:course_id(id, name)
        `)
        .eq('season_id', seasonId)
        .order('week_number', { ascending: true })
        .order('date', { ascending: true });
      
      if (error) throw error;

      // Cast data as any to help with type conversion
      const matchData = data as any[];
      
      // Convert to proper structure for TeamMatch[]
      const mappedData = matchData?.map(match => {
        return {
          id: match.id,
          season_id: match.season_id,
          home_team_id: match.home_team_id,
          away_team_id: match.away_team_id,
          course_id: match.course_id,
          match_date: match.date,
          week_number: match.week_number,
          home_team_score: match.home_team_score,
          away_team_score: match.away_team_score,
          status: match.status,
          tee_time: match.tee_time,
          created_at: match.created_at,
          updated_at: match.updated_at,
          // Format the related objects correctly
          home_team: match.home_team ? match.home_team : null,
          away_team: match.away_team ? match.away_team : null,
          course_details: match.course ? match.course : null,
          // Additional fields might be required by TeamMatch
          course: match.course?.name || ''
        } as TeamMatch;
      }) || [];

      return {
        data: mappedData,
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error getting matches by season:', error);
      return {
        success: false,
        error: error as Error,
        data: []
      };
    }
  }

  /**
   * Get all courses
   */
  async getCourses(): Promise<AdminOperationResult<Course[]>> {
    try {
      const { data, error } = await this.supabase
        .from('courses')
        .select('*')
        .order('name');
      
      if (error) throw error;
      
      return {
        data: data || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error fetching courses:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Check if a player is an admin
   */
  async isPlayerAdmin(playerId: string): Promise<AdminOperationResult<boolean>> {
    try {
      // Try RPC function first
      try {
        const { data, error } = await this.supabase
          .rpc('is_player_admin', { player_id_param: playerId });
        
        if (error) throw error;
        
        return {
          data: !!data,
          error: null,
          success: true
        };
      } catch (rpcError) {
        // Fall back to direct query
        console.error('Error using is_player_admin RPC, falling back to direct query:', rpcError);
        
        const { data, error } = await this.supabase
          .from('admins')
          .select('id')
          .eq('player_id', playerId)
          .limit(1);
        
        if (error) throw error;
        
        return {
          data: data && data.length > 0,
          error: null,
          success: true
        };
      }
    } catch (error) {
      console.error(`Error checking admin status for player ${playerId}:`, error);
      return {
        data: false, // Default to false for security
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get all teams
   */
  async getTeams(): Promise<{ success: boolean; data: Team[] | null; error: any }> {
    try {
      const { data, error } = await this.supabase.from('teams').select('*');
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (error) {
      return { success: false, data: null, error };
    }
  }

// Function to reset a season by clearing all match data while keeping teams intact
async resetSeason(seasonId?: string) {
  try {
    console.log('Starting season reset...');
    // If no season ID provided, get the active season
    if (!seasonId) {
      const { data: activeSeason, error: seasonError } = await this.supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .single();
      
      if (seasonError) throw seasonError;
      if (!activeSeason) {
        return { success: false, message: 'No active season found' };
      }
      
      seasonId = activeSeason.id;
    }
    
    console.log(`Resetting season with ID: ${seasonId}`);
    
    // Get all matches for this season
    const { data: matches, error: matchesError } = await this.supabase
      .from('matches')
      .select('id')
      .eq('season_id', seasonId);
    
    if (matchesError) throw matchesError;
    
    if (!matches || matches.length === 0) {
      console.log('No matches found for this season');
      return { success: true, message: 'Season reset successfully' };
    }
    
    const matchIds = matches.map(match => match.id);
    console.log(`Found ${matchIds.length} matches to reset`);
    
    // Step 0: Get all players in matches for this season BEFORE deleting data
    console.log('Finding players with statistics to reset...');
    const { data: playerMatches, error: playerMatchesQueryError } = await this.supabase
      .from('player_matches')
      .select('player_id')
      .in('match_id', matchIds);
    
    if (playerMatchesQueryError) {
      console.error('Error fetching player matches:', playerMatchesQueryError);
      throw playerMatchesQueryError;
    }
    
    // Extract unique player IDs who participated in matches this season
    const playerIds = playerMatches && playerMatches.length > 0 
      ? [...new Set(playerMatches.map(pm => pm.player_id))]
      : [];
    console.log(`Found ${playerIds.length} players with statistics to reset`);
    
    // Step 1: Delete player_matches data
    console.log('Deleting player_matches data...');
    const { error: playerMatchesError } = await this.supabase
      .from('player_matches')
      .delete()
      .in('match_id', matchIds);
    
    if (playerMatchesError) throw playerMatchesError;
    
    // Step 2: Reset match status to 'scheduled'
    console.log('Resetting match statuses to scheduled...');
    const { error: matchUpdateError } = await this.supabase
      .from('matches')
      .update({ 
        status: 'scheduled',
        home_team_score: null,
        away_team_score: null
      })
      .in('id', matchIds);
    
    if (matchUpdateError) throw matchUpdateError;
    
    // Step 3: Clear player_statistics table for this season
    console.log('Clearing player statistics for this season...');
    
    if (playerIds.length > 0) {
      // Reset statistics for these players
      // Check if player_statistics table exists
      const { data: tableExists, error: tableCheckError } = await this.supabase
        .from('player_statistics')
        .select('id')
        .limit(1);
      
      if (!tableCheckError) {
        // Table exists, proceed with deletion
        const { error: deleteStatsError } = await this.supabase
          .from('player_statistics')
          .delete()
          .in('player_id', playerIds);
        
        if (deleteStatsError) {
          console.error('Error deleting player statistics:', deleteStatsError);
          throw deleteStatsError;
        }
      } else {
        console.log('player_statistics table not found, checking player_statistics_base instead');
        
        // Try player_statistics_base as fallback
        const { error: deleteBaseStatsError } = await this.supabase
          .from('player_statistics_base')
          .delete()
          .in('player_id', playerIds);
        
        if (deleteBaseStatsError) {
          console.warn('Warning: Could not delete player statistics base:', deleteBaseStatsError);
          // Continue execution even if this fails
        }
      }
      
      // Check and clear match_statistics table if it exists
      const { data: matchStatsExists, error: matchStatsCheckError } = await this.supabase
        .from('match_statistics')
        .select('id')
        .limit(1);
        
      if (!matchStatsCheckError) {
        console.log('Clearing match_statistics table...');
        // Get match statistics related to the player matches
        const { error: deleteMatchStatsError } = await this.supabase
          .from('match_statistics')
          .delete()
          .in('player_id', playerIds);
          
        if (deleteMatchStatsError) {
          console.warn('Warning: Could not delete match statistics:', deleteMatchStatsError);
          // Continue execution even if this fails
        }
      }
      
      // Check and clear scores table if it exists
      const { data: scoresExists, error: scoresCheckError } = await this.supabase
        .from('scores')
        .select('id')
        .limit(1);
        
      if (!scoresCheckError) {
        console.log('Clearing scores table...');
        // Delete scores for players in these matches
        const { error: deleteScoresError } = await this.supabase
          .from('scores')
          .delete()
          .in('player_id', playerIds);
          
        if (deleteScoresError) {
          console.warn('Warning: Could not delete scores:', deleteScoresError);
          // Continue execution even if this fails
        }
      }
    }
    
    console.log('Season reset completed successfully');
    
    return { 
      success: true, 
      message: `Successfully reset ${matches.length} matches and player statistics for the season while keeping teams intact` 
    };
  } catch (error) {
    console.error('Error resetting season:', error);
    return { success: false, message: 'Error resetting season', error };
  }
}

/**
 * Cleans up orphaned player statistics from leaderboards
 * Only removes players from leaderboards who are associated with a season but not assigned to any team
 * Does NOT delete actual player records from the database
 */
async cleanupOrphanedPlayers() {
  try {
    console.log('Starting cleanup of orphaned player statistics...');
    
    // Get all active seasons
    const { data: activeSeasons, error: seasonError } = await this.supabase
      .from('seasons')
      .select('id')
      .eq('is_active', true);
      
    if (seasonError) throw seasonError;
    
    if (!activeSeasons || activeSeasons.length === 0) {
      console.log('No active seasons found');
      return { success: true, message: 'No active seasons found - nothing to clean up' };
    }
    
    const activeSeasonIds = activeSeasons.map(season => season.id);
    console.log(`Found ${activeSeasonIds.length} active seasons`);
    
    // For each active season, find players in leaderboards who aren't on any team
    let totalCleanedEntries = 0;
    
    for (const seasonId of activeSeasonIds) {
      console.log(`Processing season ID: ${seasonId}`);
      
      // 1. Get all team players for this season
      const { data: seasonTeams } = await this.supabase
        .from('teams')
        .select('id')
        .eq('season_id', seasonId);
      
      if (!seasonTeams || seasonTeams.length === 0) {
        console.log(`No teams found for season ${seasonId}, skipping`);
        continue;
      }
      
      const teamIds = seasonTeams.map(team => team.id);
      
      // 2. Get all players assigned to teams in this season
      const { data: teamPlayers, error: teamPlayersError } = await this.supabase
        .from('team_players')
        .select('player_id')
        .in('team_id', teamIds);
      
      if (teamPlayersError) {
        console.warn(`Warning: Could not fetch team players for season ${seasonId}:`, teamPlayersError);
        continue;
      }
      
      const playerIdsOnTeams = new Set(teamPlayers?.map(tp => tp.player_id) || []);
      console.log(`Found ${playerIdsOnTeams.size} players assigned to teams in season ${seasonId}`);
      
      // 3. Find player statistics for this season where player is not on any team
      const { data: playerStats, error: statsError } = await this.supabase
        .from('player_statistics')
        .select('id, player_id, player:players(name)')
        .eq('season_id', seasonId);
      
      if (statsError) {
        console.warn(`Warning: Could not fetch player statistics for season ${seasonId}:`, statsError);
        continue;
      }
      
      if (!playerStats || playerStats.length === 0) {
        console.log(`No player statistics found for season ${seasonId}`);
        continue;
      }
      
      // 4. Identify orphaned statistics entries (player on leaderboard but not on any team)
      const orphanedStatIds: string[] = [];
      const orphanedPlayerInfo: {id: string; name: string}[] = [];
      
      playerStats.forEach(stat => {
        if (!playerIdsOnTeams.has(stat.player_id)) {
          orphanedStatIds.push(stat.id);
          // @ts-ignore - Handle nested player data from the join
          const playerName = stat.player?.name || 'Unknown';
          orphanedPlayerInfo.push({id: stat.player_id, name: playerName});
        }
      });
      
      console.log(`Found ${orphanedStatIds.length} orphaned statistics entries in season ${seasonId}`);
      
      if (orphanedStatIds.length === 0) continue;
      
      // Log which players are being removed from the leaderboard
      orphanedPlayerInfo.forEach(player => {
        console.log(`Removing ${player.name} (${player.id}) from season ${seasonId} leaderboard`);
      });
      
      // 5. Remove only the orphaned statistics entries, NOT the players themselves
      const { error: deleteError } = await this.supabase
        .from('player_statistics')
        .delete()
        .in('id', orphanedStatIds);
      
      if (deleteError) {
        console.warn(`Warning: Could not delete orphaned statistics for season ${seasonId}:`, deleteError);
        continue;
      }
      
      totalCleanedEntries += orphanedStatIds.length;
    }
    
    console.log(`Successfully cleaned up ${totalCleanedEntries} orphaned statistics entries`);
    return { 
      success: true, 
      message: `Successfully removed ${totalCleanedEntries} orphaned statistics entries from leaderboards` 
    };
  } catch (error) {
    console.error('Error cleaning up orphaned player statistics:', error);
    return { 
      success: false, 
      error, 
      message: 'Failed to clean up orphaned player statistics' 
    };
  }
}

  /**
   * Get a specific tournament by its ID
   */
  async getTournamentById(tournamentId: string): Promise<AdminOperationResult<SharedTournament | null>> {
    try {
      const { data, error } = await this.supabase
        .from('tournaments')
        .select(`
          *,
          is_registration_open,
          season:season_id (id, name),
          course:course_id (id, name, city, state, country)
        `)
        .eq('id', tournamentId)
        .maybeSingle();

      if (error) throw error;

      return {
        data: data as SharedTournament | null,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching tournament by ID ${tournamentId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get teams participating in a tournament
   */
  async getTournamentTeams(tournamentId: string): Promise<AdminOperationResult<SharedTournamentTeam[]>> {
    try {
      const { data, error } = await this.supabase
        .from('tournament_teams')
        .select(`
          *,
          team:team_id (*)
        `)
        .eq('tournament_id', tournamentId);

      if (error) throw error;

      return {
        data: (data as SharedTournamentTeam[]) || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching teams for tournament ${tournamentId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get rounds for a tournament
   */
  async getTournamentRounds(tournamentId: string): Promise<AdminOperationResult<SharedTournamentRound[]>> {
    try {
      const { data, error } = await this.supabase
        .from('tournament_rounds')
        .select(`
          *,
          tournament:tournament_id (*)
        `)
        .eq('tournament_id', tournamentId);

      if (error) throw error;

      return {
        data: (data as SharedTournamentRound[]) || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching rounds for tournament ${tournamentId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Check if the current user is an admin by checking if their ID exists in the admins table
   */
  async isAdmin(): Promise<boolean> {
    try {
      const { data: { user }, error: userError } = await this.supabase.auth.getUser();
      
      if (userError || !user) {
        console.error('Error getting user:', userError);
        return false;
      }

      // First try the RPC function
      const { data: isAdmin, error: rpcError } = await this.supabase
        .rpc('is_player_admin', { player_id_param: user.id });

      if (rpcError) {
        console.error('Error checking admin status with RPC:', rpcError);
        
        // Fallback to direct query if RPC fails
        const { data: adminData, error: queryError } = await this.supabase
          .from('admins')
          .select('player_id')
          .eq('player_id', user.id)
          .single();

        if (queryError) {
          // If no record found, it's not an error - just means not an admin
          if (queryError.code === 'PGRST116') { // No rows returned
            console.log('User is not an admin');
            return false;
          }
          console.error('Error checking admin status with direct query:', queryError);
          return false;
        }

        return !!adminData;
      }

      return !!isAdmin;
    } catch (error) {
      console.error('Unexpected error in isAdmin:', error);
      return false;
    }
  }

  /**
   * Get tournament players with their stats
   */
  async getTournamentPlayers(tournamentId: string): Promise<AdminOperationResult<SharedTournamentPlayer[]>> {
    try {
      const { data, error } = await this.supabase
        .from('tournament_players')
        .select(`
          *,
          player:player_id (*),
          team:team_id (*)
        `)
        .eq('tournament_id', tournamentId)
        .order('position', { ascending: true });

      if (error) throw error;

      return {
        data: (data as SharedTournamentPlayer[]) || [],
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching players for tournament ${tournamentId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }
  /* Using the "circle method" where one team stays fixed and others rotate
  * @param teams Array of team objects
  * @returns Array of matchups for each round
  */
  async generateRoundRobinSchedule(teams: Team[]): Promise<Array<Array<{ home: Team; away: TeamOrBye }>>> {
    const numTeams: number = teams.length;
    if (numTeams < 2) {
      return [];
    }
    const rounds: number = numTeams % 2 === 0 ? numTeams - 1 : numTeams;
    let teamList: Team[] = [...teams];  // Use teamList to avoid mutating original teams array
    const schedule: Array<Array<{ home: Team; away: TeamOrBye }>> = [];

    for (let round: number = 0; round < rounds; round++) {
      const roundMatches: Array<{ home: Team; away: TeamOrBye }> = [];
      const fixedTeam: Team = teamList[0];  // Fix the first team for standard rotation
      const rotatedTeams: Team[] = teamList.slice(1);
      const rotatedLength: number = rotatedTeams.length;

      for (let i: number = 0; i < Math.floor(rotatedLength / 2); i++) {
        const home: Team = rotatedTeams[i];
        const away: Team = rotatedTeams[rotatedLength - 1 - i];
        roundMatches.push({ home, away });
      }

      if (numTeams % 2 !== 0) {
        const byeAway: TeamOrBye = { id: 'bye', name: 'Bye' };
        roundMatches.push({ home: fixedTeam, away: byeAway });
      }

      schedule.push(roundMatches);

      // Rotate teams: shift the second team to the end for standard round-robin
      const secondTeam: Team = rotatedTeams.shift()!;
      rotatedTeams.push(secondTeam);
    }

    return schedule;
  }

  /**
   * Creates match objects from a round-robin schedule
   * @param season Season object with id and start_date
   * @param teams Array of team objects
   * @returns Array of match objects ready to be inserted into the database
   */
  async createMatchesFromSchedule(season: { id: string; start_date: string }, teams: Team[]): Promise<TeamMatch[]> {
    const teamMatches: TeamMatch[] = [];
    const { data: coursesData, error: coursesError } = await this.supabase
      .from('courses')
      .select('id, name')
      .ilike('name', '%Heron Lakes%')
      .or('name.ilike.%Blue%,name.ilike.%Green%');
    
    if (coursesError) {
      throw coursesError;
    }
    
    const schedule = await this.generateRoundRobinSchedule(teams); // Call the corrected method
    //TODO: figure out which course green or blue is for this week and then rotate the 1-3 on one side and 4-6 on the other

    // Simplified match creation logic based on schema
    schedule.forEach((round, roundIndex) => {
      round.forEach(match => {
        if (match.home.id !== 'bye' && match.away.id !== 'bye') {
          const matchDate = new Date(season.start_date);
          matchDate.setDate(matchDate.getDate() + roundIndex); // Approximate date assignment
          teamMatches.push({
            id: uuidv4(),
            match_date: matchDate.toISOString().split('T')[0], // Convert to date string
            season_id: season.id,
            home_team_id: match.home.id,
            away_team_id: match.away.id,
            course_id: coursesData.find(course => course.name.includes('Blue'))?.id || '', // Default or select from coursesData
            status: 'scheduled',
            week_number: roundIndex + 1,
            // Add other fields as per TeamMatch type
          } as TeamMatch);
        }
      });
    });
    
    return teamMatches; // Return array for insertion
  }

  /**
   * Saves matches to the database
   * @param matches Array of match objects
   * @returns Result of the database operation
   */
  async saveMatchesToDatabase(matches: TeamMatch[]) {
    const { data, error } = await this.supabase
      .from('matches')
      .insert(matches)
      .select();
    
    if (error) {
      console.error('Error creating matches:', error);
      throw error;
    }
    
    return data;
  }

  /**
   * Generates and saves a complete round-robin schedule for a season
   * @param season Season object with id and start_date
   * @param teams Array of team objects
   * @returns Array of created match objects
   */
  async generateAndSaveSchedule(season: { id: string, start_date: string }, teams: Team[]): Promise<TeamMatch[]> {
    const matches = await this.createMatchesFromSchedule(season, teams);
    await this.saveMatchesToDatabase(matches);
    return matches;
  }

  /**
   * Delete matches for a season
   * (Schedule generation will be handled directly by the component)
   */
  async deleteMatchesForSeason(seasonId: string): Promise<AdminOperationResult<null>> {
    try {
      // Delete existing matches for this season
      const { error: deleteError } = await this.supabase
        .from('matches')
        .delete()
        .eq('season_id', seasonId);
      
      if (deleteError) throw deleteError;
      
      return {
        data: null,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error deleting matches for season ${seasonId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get a season by ID
   */
  async getSeasonById(id: string): Promise<AdminOperationResult<Season>> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('id', id)
        .single();
      if (error) {
        return { success: false, error: error as PostgrestError | Error, data: null };
      }
      return { success: true, data, error: null };
    } catch (err: any) {
      return { success: false, error: err.message || 'An unexpected error occurred', data: null };
    }
  }

  // New method to add a player to a team
  async addPlayerToTeam(teamId: string, playerId: string, position: number): Promise<AdminOperationResult<{ id: string }>> {
    try {
      const newAssignment = {
        team_id: teamId,
        player_id: playerId,
        position: position
      };
      const { data, error } = await this.supabase
        .from('team_players')
        .insert([newAssignment])
        .select('id')
        .single();
      
      if (error) throw error;
      
      return {
        data: data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error adding player to team:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  // New method to remove a player from a team
  async removePlayerFromTeam(teamId: string, playerId: string): Promise<AdminOperationResult<null>> {
    try {
      const { error } = await this.supabase
        .from('team_players')
        .delete()
        .eq('team_id', teamId)
        .eq('player_id', playerId);
      
      if (error) throw error;
      
      return {
        data: null,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error removing player from team:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  // New method to update a player's position in a team
  async updateTeamPlayerPosition(teamId: string, playerId: string, newPosition: number): Promise<AdminOperationResult<null>> {
    try {
      const { error } = await this.supabase
        .from('team_players')
        .update({ position: newPosition })
        .eq('team_id', teamId)
        .eq('player_id', playerId);
      
      if (error) throw error;
      
      return {
        data: null,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error updating player position:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }
}
