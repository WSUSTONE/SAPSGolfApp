import { SupabaseClient, PostgrestError } from "@supabase/supabase-js";
import type { Database } from "../types/supabase";
import { CourseDataImportService, CourseDataImportResult } from "./courseDataImportService";

// Removed ServiceFactory import to break circular dependency
// import { ServiceFactory } from "./serviceFactory";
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
  TournamentDaySchedule,
  TournamentSessionMatch,
  CreateTournamentInput,
  UpsertTournamentTeamConfigInput,
  UpsertTournamentIndividualConfigInput,
  UpsertTournamentDayInput,
  UpsertTournamentPlayerPointInput,
  InsertTournamentSessionMatchInput,
  UpdateTournamentSessionMatchInput,
} from '../types/tournament';
import type { Player, Team, Season, Course, PlayerMatch, TeamMatch, BaseMatch, UpcomingMatch } from '../types';
import { SchedulingService } from './admin/scheduling';
import { AdminOperationResult } from '../types/admin';
import { SeasonService } from './admin/season';
import { TeamPlayerInput, TeamService } from './admin/teams';
import { MatchService } from './admin/matches';
import { PlayerService } from "./admin/player";
import { PlayerSideGamesService, SetPlayerSideGamesInput } from './playerSideGamesService';
import { PlayerSideGames } from '../types/playerSideGames';
import { TournamentService } from './admin/tournament';
import { TournamentCupService } from './admin/tournamentCup';

// Move TeamOrBye type alias to module level
export type TeamOrBye = Team | { id: string; name: string };

// Export types for use in other modules
// Removed added interfaces to avoid conflicts with imported types

type WebsiteFeedbackRow = Database['public']['Tables']['website_feedback']['Row'] & {
  player_name?: string | null;
};

export class AdminService {
  private supabase: SupabaseClient<Database>;
  private scheduling: SchedulingService;
  private seasonService: SeasonService;
  private teamService: TeamService;
  private matchService: MatchService;
  private tournamentService: TournamentService;
  private tournamentCupService: TournamentCupService;
  private playerService: PlayerService;
  private playerSideGamesService: PlayerSideGamesService;

  constructor(
    supabaseClient: SupabaseClient<Database>,
    tournamentService?: TournamentService,
    tournamentCupService?: TournamentCupService
  ) {
    this.supabase = supabaseClient;
    this.scheduling = new SchedulingService(this.supabase);
    this.seasonService = new SeasonService(this.supabase);
    
    // Initialize TeamService (admin version only needs Supabase client)
    this.teamService = new TeamService(this.supabase);
    
    this.matchService = new MatchService(this.supabase);
    this.playerService = new PlayerService(this.supabase);
    this.playerSideGamesService = new PlayerSideGamesService(this.supabase);
    
    // Accept TournamentService as an optional parameter or create it without passing ServiceFactory
    this.tournamentService = tournamentService || new TournamentService(this.supabase);
    this.tournamentCupService = tournamentCupService || new TournamentCupService(this.supabase, this.tournamentService);
  }

  getSupabaseClient(): SupabaseClient<Database> {
    return this.supabase;
  }

  async getWebsiteFeedback(limit = 200): Promise<AdminOperationResult<WebsiteFeedbackRow[]>> {
    try {
      const safeLimit = Math.min(Math.max(limit, 1), 1000);
      const { data, error } = await this.supabase.rpc('get_website_feedback', {
        p_limit: safeLimit,
      });

      if (error) {
        throw error;
      }

      return {
        data: (data as WebsiteFeedbackRow[]) || [],
        error: null,
        success: true,
      };
    } catch (error) {
      console.error('Error fetching website feedback:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
      };
    }
  }

  async getPlayerNamesForAuth(
    authUserIds: string[],
  ): Promise<AdminOperationResult<{ auth_user_id: string; player_name: string | null }[]>> {
    try {
      const { data, error } = await this.supabase.rpc('get_player_names_for_auth', {
        p_auth_ids: authUserIds,
      });

      if (error) {
        throw error;
      }

      return {
        data: (data as { auth_user_id: string; player_name: string | null }[]) || [],
        error: null,
        success: true,
      };
    } catch (error) {
      console.error('Error fetching player names for auth IDs:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
      };
    }
  }

  async isAdmin(player_id: string): Promise<boolean> {
    if (!player_id) {
      return false;
    }

    try {
      const { data, error } = await this.supabase.rpc('is_admin', {
        p_player_id: player_id,
      });

      if (error) {
        console.error('Error checking admin status via RPC:', error);
        return false;
      }

      return data ?? false;
    } catch (error) {
      console.error('Unexpected error in isAdmin RPC call:', error);
      return false;
    }
  }
  /**
   * Generate a round-robin schedule for a list of teams.
   * Delegates to the Scheduling service.
   */
  async generateRoundRobinSchedule(teams: Team[]): Promise<Array<Array<{ home: Team; away: Team }>>> {
    return this.scheduling.generateRoundRobinSchedule(teams);
  }

  /**
   * Delete a season by ID.
   * This should cascade delete related matches and scores but not players.
   */
  async deleteSeason(seasonId: string): Promise<AdminOperationResult<{ id: string }>> {
    return this.seasonService.deleteSeason(seasonId);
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
    return this.playerService.getPlayers();
  }

  async getPlayerSideGames(): Promise<AdminOperationResult<PlayerSideGames[]>> {
    try {
      const data = await this.playerSideGamesService.getAllPlayerSideGames();
      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error fetching player side games:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  async getPlayerSideGamesById(playerId: string): Promise<AdminOperationResult<PlayerSideGames | null>> {
    try {
      const data = await this.playerSideGamesService.getPlayerSideGames(playerId);
      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error fetching side games for player ${playerId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  async setPlayerSideGames(input: SetPlayerSideGamesInput): Promise<AdminOperationResult<PlayerSideGames | null>> {
    try {
      const data = await this.playerSideGamesService.setPlayerSideGames(input);
      if (!data) {
        return {
          data: null,
          error: new Error('Failed to update player side games'),
          success: false
        };
      }

      return {
        data,
        error: null,
        success: true
      };
    } catch (error) {
      console.error('Error updating player side games:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

  /**
   * Get player by ID using the get_player_by_id function if available
   */
  async getPlayerById(playerId: string): Promise<AdminOperationResult<Player>> {
    return this.playerService.getPlayerById(playerId);
  }

  /**
   * Delete a team by ID
   */
  async deleteTeam(teamId: string): Promise<AdminOperationResult<{ id: string }>> {
    return this.teamService.deleteTeam(teamId);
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
          city: course.city || null,
          state: course.state || null,
          country: course.country || null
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
          city: course.city || null,
          state: course.state || null,
          country: course.country || null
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
    return this.playerService.createPlayer(player);
  }

  /**
   * Update a player
   */
  async updatePlayer(
    playerId: string,
    player: Partial<Omit<Player, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<AdminOperationResult<Player>> {
    return this.playerService.updatePlayer(playerId, player);
  }

  /**
   * Delete a player
   */
  async deletePlayer(playerId: string): Promise<AdminOperationResult<null>> {
    return this.playerService.deletePlayer(playerId);
  }

  async generateTournamentCupMatches(tournamentId: string): Promise<AdminOperationResult<{ matchesCreated: number }>> {
    return this.tournamentCupService.generateCupMatches(tournamentId);
  }

  async recordTournamentPlayerPoints(
    entries: UpsertTournamentPlayerPointInput[]
  ): Promise<AdminOperationResult<{ entriesUpserted: number }>> {
    return this.tournamentCupService.recordPlayerPoints(entries);
  }

  /**
   * Get all teams for a season
   */
  async getTeamsBySeason(seasonId: string): Promise<AdminOperationResult<Team[]>> {
    return this.teamService.getTeamsBySeason(seasonId);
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
    return this.teamService.saveTeam(teamData, players);
  }
  
  /**
   * Get all players assigned to a team
   */
  async getTeamPlayers(teamId: string): Promise<AdminOperationResult<any[]>> {
    return this.teamService.getTeamPlayers(teamId);
  }

  /**
   * Get all seasons
   */
  async getSeasons(): Promise<AdminOperationResult<Season[]>> {
    return this.seasonService.getSeasons();
  }

  /**
   * Create a new season
   */
  async createSeason(seasonData: Omit<Season, 'id' | 'created_at' | 'updated_at'>): Promise<AdminOperationResult<Season>> {
    console.log('🔥 INTERFACECALLING createSeason METHOD CALLED - USING RPC!', seasonData);
    return this.seasonService.createSeason(seasonData);
  }

  /**
   * Update an existing season
   */
  async updateSeason(
    seasonId: string,
    seasonData: Partial<Omit<Season, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<AdminOperationResult<Season>> {
    return this.seasonService.updateSeason(seasonId, seasonData);
  }

  /**
   * Get all matches for a season using match_details_view
   */
  async getMatchesBySeason(seasonId: string): Promise<AdminOperationResult<TeamMatch[]>> {
    return this.matchService.getMatchesBySeason(seasonId);
  }

  /**
   * Get all courses using RPC function
   */
  async getCourses(): Promise<AdminOperationResult<Course[]>> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_all_courses' as any);
      
      if (error) throw error;
      
      return {
        data: (data as Course[]) || [],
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
    return this.playerService.isPlayerAdmin(playerId);
  }

  /**
   * Get reference counts for a player across all tables
   * Useful for merge preview
   */
  async getPlayerReferenceCounts(playerId: string) {
    return this.playerService.getPlayerReferenceCounts(playerId);
  }

  /**
   * Merge two players, updating all foreign key references
   * @param sourcePlayerId - Player to merge and delete
   * @param targetPlayerId - Player to keep
   * @param fieldOverrides - Field-by-field overrides
   * @param preferredAuthUserId - If both players have auth mappings, which auth user to keep
   * @param dryRun - If true, preview changes without committing
   */
  async mergePlayers(
    sourcePlayerId: string,
    targetPlayerId: string,
    fieldOverrides: Record<string, any> = {},
    preferredAuthUserId?: string,
    dryRun: boolean = false
  ) {
    return this.playerService.mergePlayers(
      sourcePlayerId,
      targetPlayerId,
      fieldOverrides,
      preferredAuthUserId,
      dryRun
    );
  }

  /**
   * Get all teams
   */
  async getTeams(): Promise<{ success: boolean; data: Team[] | null; error: any }> {
    return this.teamService.getTeams();
  }

// Function to reset a season by clearing all match data while keeping teams intact
async resetSeason(seasonId?: string) {
  return this.seasonService.resetSeason(seasonId);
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
    
    const activeSeasonIds = activeSeasons.map((season: { id: string }) => season.id);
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
      
      const playerIdsOnTeams = new Set(teamPlayers?.map((tp: { player_id: string }) => tp.player_id) || []);
      console.log(`Found ${playerIdsOnTeams.size} players assigned to teams in season ${seasonId}`);
      
      // 3. Find player statistics for this season where player is not on any team
      const { data: playerStats, error: statsError } = await (this.supabase as any)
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
    
      playerStats.forEach((stat: any) => {
          if(stat.player_id !== null && stat.id !== null){
          if (!playerIdsOnTeams.has(stat.player_id)) {
            orphanedStatIds.push(stat.id);
            // @ts-ignore - Handle nested player data from the join
            const playerName = stat.player?.name || 'Unknown';
            orphanedPlayerInfo.push({id: stat.player_id, name: playerName});
          }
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
    return this.tournamentService.getTournamentById(tournamentId);
  }

  async getTournamentsBySeason(seasonId: string): Promise<AdminOperationResult<SharedTournament[]>> {
    return this.tournamentService.getTournamentsBySeason(seasonId);
  }

  /**
   * Get teams participating in a tournament
   */
  async getTournamentTeams(tournamentId: string): Promise<AdminOperationResult<SharedTournamentTeam[]>> {
    return this.tournamentService.getTournamentTeams(tournamentId);
  }

  async createTournamentTeam(
    tournamentId: string,
    input: { 
      name: string; 
      position?: number | null;
      points_to_win?: number | null;
      is_defending_champion?: boolean;
    }
  ): Promise<AdminOperationResult<SharedTournamentTeam>> {
    return this.tournamentService.createTournamentTeam(tournamentId, input);
  }

  async updateTournamentTeam(
    teamId: string,
    input: { 
      name?: string; 
      position?: number | null;
      points_to_win?: number | null;
      is_defending_champion?: boolean;
    }
  ): Promise<AdminOperationResult<SharedTournamentTeam>> {
    return this.tournamentService.updateTournamentTeam(teamId, input);
  }

  async deleteTournamentTeam(teamId: string): Promise<AdminOperationResult<{ id: string }>> {
    return this.tournamentService.deleteTournamentTeam(teamId);
  }

  async assignPlayersToTournamentTeam(
    tournamentId: string,
    teamId: string,
    tournamentPlayerIds: string[]
  ): Promise<AdminOperationResult<{ updated: number }>> {
    return this.tournamentService.assignPlayersToTeam(tournamentId, teamId, tournamentPlayerIds);
  }

  async removePlayersFromTournamentTeam(
    tournamentId: string,
    tournamentPlayerIds: string[]
  ): Promise<AdminOperationResult<{ updated: number }>> {
    return this.tournamentService.removePlayersFromTeam(tournamentId, tournamentPlayerIds);
  }

  /**
   * Get rounds for a tournament
   */
  async getTournamentRounds(tournamentId: string): Promise<AdminOperationResult<SharedTournamentRound[]>> {
    return this.tournamentService.getTournamentRounds(tournamentId);
  }

  /**
   * Get tournament players with their stats
   */
  async getTournamentPlayers(tournamentId: string): Promise<AdminOperationResult<SharedTournamentPlayer[]>> {
    return this.tournamentService.getTournamentPlayers(tournamentId);
  }

  async getTournamentSessionMatches(
    tournamentId: string,
    sessionId?: string
  ): Promise<AdminOperationResult<TournamentSessionMatch[]>> {
    return this.tournamentService.getTournamentSessionMatches(tournamentId, sessionId);
  }

  async insertTournamentSessionMatch(
    input: InsertTournamentSessionMatchInput
  ): Promise<AdminOperationResult<TournamentSessionMatch>> {
    return this.tournamentService.insertTournamentSessionMatch(input);
  }

  async updateTournamentSessionMatch(
    input: UpdateTournamentSessionMatchInput
  ): Promise<AdminOperationResult<TournamentSessionMatch>> {
    return this.tournamentService.updateTournamentSessionMatch(input);
  }

  async deleteTournamentSessionMatch(matchId: string): Promise<AdminOperationResult<{ deleted: number }>> {
    return this.tournamentService.deleteTournamentSessionMatch(matchId);
  }

  async addPlayerToTournament(
    tournamentId: string,
    playerId: string,
    options?: { teamId?: string | null; indexOverride?: number | null; position?: number | null; isActive?: boolean }
  ): Promise<AdminOperationResult<SharedTournamentPlayer>> {
    return this.tournamentService.addPlayerToTournament(tournamentId, playerId, options);
  }

  async updateTournamentPlayer(
    tournamentPlayerId: string,
    tournamentId: string,
    input: { teamId?: string | null; indexOverride?: number | null; position?: number | null; isActive?: boolean; teeId?: string | null; ghostForTeamId?: string | null }
  ): Promise<AdminOperationResult<SharedTournamentPlayer>> {
    return this.tournamentService.updateTournamentPlayer(tournamentPlayerId, tournamentId, input);
  }

  async removePlayersFromTournament(
    tournamentId: string,
    tournamentPlayerIds: string[]
  ): Promise<AdminOperationResult<{ deleted: number }>> {
    return this.tournamentService.removePlayersFromTournament(tournamentId, tournamentPlayerIds);
  }

  async importSeasonTeams(
    tournamentId: string
  ): Promise<AdminOperationResult<{ teams_imported: number; players_imported: number }>> {
    return this.tournamentService.importSeasonTeams(tournamentId);
  }

  async createTournament(input: CreateTournamentInput): Promise<AdminOperationResult<SharedTournament>> {
    return this.tournamentService.createTournament(input);
  }

  async upsertTournamentTeamConfig(
    tournamentId: string,
    config: UpsertTournamentTeamConfigInput
  ) {
    return this.tournamentService.upsertTournamentTeamConfig(tournamentId, config);
  }

  async upsertTournamentIndividualConfig(
    tournamentId: string,
    config: UpsertTournamentIndividualConfigInput
  ) {
    return this.tournamentService.upsertTournamentIndividualConfig(tournamentId, config);
  }

  async upsertTournamentDay(tournamentId: string, day: UpsertTournamentDayInput) {
    return this.tournamentService.upsertTournamentDay(tournamentId, day);
  }

  async getTournamentSchedule(tournamentId: string) {
    return this.tournamentService.getTournamentSchedule(tournamentId);
  }

  async getTournamentFormatConfig(tournamentId: string) {
    return this.tournamentService.getTournamentFormatConfig(tournamentId);
  }

  async deleteTournament(tournamentId: string) {
    return this.tournamentService.deleteTournament(tournamentId);
  }

  /*
   * Creates match objects from a round-robin schedule
   * @param season Season object with id and start_date
   * @param teams Array of team objects
   * @returns Array of match objects ready to be inserted into the database
   */
  
  async createTeamMatchesFromSchedule(season: { id: string; start_date: string }, teams: Team[]): Promise<void> {
    return this.scheduling.createTeamMatchesFromSchedule(season, teams);
  }
/*
   * Creates match objects from a round-robin schedule
   * @param season Season object with id and start_date
   * @param teams Array of team objects
   * @returns Array of match objects ready to be inserted into the database
   */
  
// async createPlayerMatchesFromSchedule(weekNumber: number): Promise<BaseMatch[]> {
//   return this.scheduling.createPlayerMatchesForDate(weekNumber);
// }

  /**
   * Generates a full round-robin schedule for a season, creates team matches, and saves them.
   * Delegates to the Scheduling service.
   * @param seasonId - The ID of the season.
   * @param teams - An array of Team objects to be scheduled.
   * @param seasonStartDate - The start date of the season (ISO string).
   * @returns A promise that resolves to an array of TeamMatch objects.
   */


  /**
   * Saves matches to the database
   * @param matches Array of match objects
   * @returns Result of the database operation
   */
  async saveMatchesToDatabase(matches: UpcomingMatch[]) {
    return this.matchService.saveMatchesToDatabase(matches);
  }

  /**
   * Generates and saves a complete round-robin schedule for a season
   * @param season Season object with id and start_date
   * @param teams Array of team objects
   * @returns Array of created match objects
   */
  async generateAndSaveSchedule(season: { id: string, start_date: string }, teams: Team[]): Promise<TeamMatch[]> {
    await this.createTeamMatchesFromSchedule(season, teams);
    const result = await this.getMatchesBySeason(season.id);
    if (result.success && result.data) {
      return result.data;
    }
    return [];
  }

  /**
   * Delete matches for a season
   * (Schedule generation will be handled directly by the component)
   */
  async deleteMatchesForSeason(seasonId: string): Promise<AdminOperationResult<null>> {
    return this.matchService.deleteMatchesForSeason(seasonId);
  }

  /**
   * Get a season by ID
   */
  async getSeasonById(id: string): Promise<AdminOperationResult<Season>> {
    return this.seasonService.getSeasonById(id);
  }

  // New method to add a player to a team
  async addPlayerToTeam(teamId: string, playerId: string, position: number): Promise<AdminOperationResult<{ id: string }>> {
    return this.teamService.addPlayerToTeam(teamId, playerId, position);
  }

  // New method to remove a player from a team
  async removePlayerFromTeam(teamId: string, playerId: string): Promise<AdminOperationResult<null>> {
    return this.teamService.removePlayerFromTeam(teamId, playerId);
  }

  // New method to update a player's position in a team
  async updateTeamPlayerPosition(teamId: string, playerId: string, newPosition: number): Promise<AdminOperationResult<null>> {
    return this.teamService.updateTeamPlayerPosition(teamId, playerId, newPosition);
  }

  /**
   * Permanently replace a player on a team (per-season). Wraps TeamService.replaceTeamPlayer.
   */
  async replaceTeamPlayer(
    teamId: string,
    seasonId: string,
    oldPlayerId: string,
    newPlayerId: string
  ): Promise<AdminOperationResult<Team>> {
    return this.teamService.replaceTeamPlayer(teamId, seasonId, oldPlayerId, newPlayerId);
  }

  /**
   * Backfill player statistics from all completed matches
   * This will clear existing statistics and recalculate from all completed player_matches
   */
  async backfillPlayerStatistics(): Promise<AdminOperationResult<{
    processed_players: number;
    total_matches: number;
    success: boolean;
    message: string;
  }>> {
    try {
      // Use a direct SQL query since the RPC function may not be in types yet
      const { data, error } = await this.supabase
        .rpc('admin_backfill_player_statistics' as any);

      if (error) {
        console.error('Error backfilling player statistics:', error);
        return {
          success: false,
          data: null,
          error: error
        };
      }

      // The RPC function returns an array with one result object
      const result = Array.isArray(data) && data.length > 0 ? data[0] : null;
      
      if (!result) {
        return {
          success: false,
          data: null,
          error: new Error('No result returned from backfill function')
        };
      }

      return {
        success: result.success,
        data: {
          processed_players: result.processed_players,
          total_matches: result.total_matches,
          success: result.success,
          message: result.message
        },
        error: result.success ? null : new Error(result.message)
      };
    } catch (error) {
      console.error('Error calling backfill function:', error);
      return {
        success: false,
        data: null,
        error: error instanceof Error ? error : new Error('Unknown error occurred')
      };
    }
  }

  /**
   * Populate player_matches for a single team match by ID.
   * Rebuilds pairings and initializes scores for that match using current team rosters.
   */
  async populatePlayerMatchesForMatch(matchId: string): Promise<AdminOperationResult<null>> {
    try {
      const { error } = await this.supabase
        // cast to any to avoid typing issues if RPC isn't in generated types yet
        .rpc('populate_player_matches_for_match' as any, { p_match_id: matchId });

      if (error) {
        return { success: false, data: null, error };
      }

      return { success: true, data: null, error: null };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  /**
   * Edit scores for a completed match and recalculate all dependent data
   */
  async editMatchScores(
    matchId: string, 
    scores: Array<{hole_number: number, player_id: string, gross_score: number}>,
    editReason?: string
  ): Promise<AdminOperationResult<{
    updated_scores: number;
    recalculated_points: boolean;
    updated_team_scores: boolean;
  }>> {
    try {
      const { data, error } = await this.supabase
        .rpc('admin_edit_match_scores' as any, {
          p_match_id: matchId,
          p_scores: scores,
          p_admin_user_id: (await this.supabase.auth.getUser()).data.user?.id,
          p_edit_reason: editReason
        });

      if (error) {
        return { success: false, data: null, error };
      }

      const result = Array.isArray(data) && data.length > 0 ? data[0] : null;
      
      if (!result || !result.success) {
        return {
          success: false,
          data: null,
          error: new Error(result?.message || 'Failed to edit match scores')
        };
      }

      return {
        success: true,
        data: {
          updated_scores: result.updated_scores,
          recalculated_points: result.recalculated_points,
          updated_team_scores: result.updated_team_scores
        },
        error: null
      };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  /**
   * Get edit history for a match
   */
  async getMatchEditHistory(matchId: string): Promise<AdminOperationResult<Array<{
    edit_id: string;
    admin_name: string;
    edit_reason: string;
    edit_timestamp: string;
    changes_summary: string;
  }>>> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_match_edit_history' as any, { p_match_id: matchId });

      if (error) {
        return { success: false, data: null, error };
      }

      return {
        success: true,
        data: data || [],
        error: null
      };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  /**
   * Get match details with scores for editing
   */
  async getMatchForEditing(matchId: string): Promise<AdminOperationResult<{
    match: any;
    players: Array<{id: string, name: string, team_id: string}>;
    scores: Array<{hole_number: number, player_id: string, gross_score: number}>;
  }>> {
    try {
      // Get match details
      const { data: matchData, error: matchError } = await this.supabase
        .from('matches')
        .select(`
          *,
          course:courses(id, name),
          player_matches(
            id,
            player_id,
            team_id,
            gross_score,
            net_score,
            points,
            player:players(id, name, index)
          )
        `)
        .eq('id', matchId)
        .single();

      if (matchError) {
        return { success: false, data: null, error: matchError };
      }

      // Get all scores for the match
      const { data: scoresData, error: scoresError } = await this.supabase
        .from('scores')
        .select('hole_number, player_id, gross_score')
        .in('player_match_id', matchData.player_matches.map((pm: any) => pm.id)) as any;

      if (scoresError) {
        return { success: false, data: null, error: scoresError };
      }

      return {
        success: true,
        data: {
          match: matchData,
          players: matchData.player_matches.map((pm: any) => ({
            id: pm.player.id,
            name: pm.player.name,
            team_id: pm.team_id
          })),
          scores: scoresData || []
        },
        error: null
      };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }
}
