import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { Player, Team, TeamMember, Season, Course, UpcomingMatch } from '../types';
import { PlayerGenerator } from './testdatahelpers/playerGenerator';
import { MatchGenerator } from './testdatahelpers/matchGenerator';
import { TeamGenerator } from './testdatahelpers/teamGenerator';
import { PlayerAssignmentService } from './testdatahelpers/playerAssignment';
import { PlayerMatchService } from './testdatahelpers/playerMatchService';
import { DataCleanupService } from './testdatahelpers/dataCleanup';
import { TeamPositionService } from './testdatahelpers/teamPositionService';




export interface TestDataOperationResult<T> {
  data: T | null;
  error: PostgrestError | Error | null;
  success: boolean;
  message: string;
}

export class TestDataManagementService {
  private supabase: SupabaseClient<Database>;

  private playerAssignmentService: PlayerAssignmentService;
  private playerGenerator: PlayerGenerator;
  private matchGenerator: MatchGenerator;
  private teamGenerator: TeamGenerator;
  private playerMatchService: PlayerMatchService;
  private teamPositionService: TeamPositionService;
  private dataCleanupService: DataCleanupService;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    this.playerAssignmentService = new PlayerAssignmentService(this.supabase);
    this.playerGenerator = new PlayerGenerator(this.supabase);
    this.matchGenerator = new MatchGenerator(this.supabase);
    this.teamGenerator = new TeamGenerator(this.supabase);
    this.playerMatchService = new PlayerMatchService(this.supabase);
    this.dataCleanupService = new DataCleanupService(this.supabase);  
    this.teamPositionService = new TeamPositionService(this.supabase);
    }

  /**
   * Generates a specified number of test players with random realistic names.
   */
  async generateTestPlayers(count: number): Promise<TestDataOperationResult<Player[]>> {
    return this.playerGenerator.generateTestPlayers(count);
  }

  /**
   * Reorders team positions based on player handicap index
   * @param teamId The ID of the team to reorder
   */
  async reorderTeamPositions(teamId: string) {
    return this.teamPositionService.reorderTeamPositionsByIndex(teamId);
  }


  /**
   * Generates a specified number of test teams for a season.
   */
  async generateTestTeams(seasonId: string, count: number): Promise<TestDataOperationResult<Team[]>> {
    return this.teamGenerator.generateTestTeams(seasonId, count);
  }

  /**
   * Generates a specified number of test matches for a season.
   */
  async generateTestMatches(seasonId: string, count: number): Promise<TestDataOperationResult<UpcomingMatch[]>> {
    return this.matchGenerator.generateTestMatches(seasonId, count);
  }

  async removeOrphanedData(): Promise<TestDataOperationResult<{ deletedPlayerSeasonStats: number; deletedPlayerBaseStats: number }>> {
    return this.dataCleanupService.removeOrphanedData();
  }

  async assignPlayersToAllTeamsInSeason(
    seasonId: string,
    playersPerTeam: number, // Simplified to a single number for all teams for now
    includeTestPlayers: boolean
  ): Promise<TestDataOperationResult<{ createdTeamPlayerRecords: TeamMember[] }>> {
    return this.playerAssignmentService.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, includeTestPlayers);
  }

  /**
   * Assigns a specified number of players to a single team, ensuring players are unique to that team.
   * Players are sorted by their index into positions 1-6 with the lowest index as position 1.
   * 
   * @param teamId The ID of the team to assign players to
   * @param playerCount The number of players to assign to the team (default: 6)
   * @param includeTestPlayers Whether to include test players in the assignment (default: true)
   * @returns Operation result with created team player records
   */
  async assignPlayersToTeam(
    teamId: string,
    playerCount: number = 6,
    includeTestPlayers: boolean = true
  ): Promise<TestDataOperationResult<TeamMember[]>> {
   return await this.playerAssignmentService.assignPlayersToTeam(teamId, playerCount, includeTestPlayers);
  }

  async generateTeamsWithRandomNames(
    seasonId: string,
    teamCount: 2 | 4 | 8 | 12 | 16
  ): Promise<TestDataOperationResult<Team[]>> {
    return await this.teamGenerator.generateTeamsWithRandomNames(seasonId, teamCount);
  }

  async simulateMatchWeekResultsForSeason(
    seasonId: string,
    weekNumber: number = 1
  ): Promise<TestDataOperationResult<{ matchesSimulated: number; playerMatchesUpdated: number; scoresCreated: number }>> {
    try {
      // First populate player matches for the week
      const populateResult = await this.playerMatchService.populatePlayerMatchesForWeek(seasonId, weekNumber);
      
      if (!populateResult.success) {
        return {
          success: false,
          data: null,
          error: populateResult.error,
          message: `Failed to populate player matches: ${populateResult.message}`
        };
      }
      
      // Return success with basic counts
      return {
        success: true,
        data: {
          matchesSimulated: 0, // Placeholder - actual simulation would be implemented here
          playerMatchesUpdated: 0,
          scoresCreated: 0
        },
        error: null,
        message: `Successfully processed week ${weekNumber} for season ${seasonId}`
      };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: error as Error,
        message: `Error simulating match results: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Populates player matches for all matches in a specific week of a season
   * @param seasonId The ID of the season
   * @param weekNumber The week number to process (1-based)
   * @returns Operation result with counts of processed matches and any errors
   */
  async populatePlayerMatchesForWeek(
    seasonId: string,
    weekNumber: number
  ): Promise<TestDataOperationResult<{ matchesProcessed: number; matchesWithErrors: number }>> {
    return await this.playerMatchService.populatePlayerMatchesForWeek(seasonId, weekNumber);
  }

  /**
   * Reorders team positions based on player handicap index.
   * Players with lower index (better golfers) should have lower position numbers.
   */
  async reorderTeamPositionsByIndex(teamId: string): Promise<TestDataOperationResult<{ updatedCount: number }>> {
    return this.teamPositionService.reorderTeamPositionsByIndex(teamId);
  }
}
