import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { Player, Team, TeamMember, UpcomingMatch } from '../types';
import { PlayerGenerator } from './testdatahelpers/playerGenerator';
import { MatchGenerator } from './testdatahelpers/matchGenerator';
import { TeamGenerator } from './testdatahelpers/teamGenerator';
import { PlayerAssignmentService } from './testdatahelpers/playerAssignment';
import { PlayerMatchService } from './testdatahelpers/playerMatchService';
import { DataCleanupService } from './testdatahelpers/dataCleanup';
import { TeamPositionService } from './testdatahelpers/teamPositionService';
import { getSharedLogger } from './logging';
import type { DebugDomain } from '../types/debug';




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
  private logger = getSharedLogger('matches' as DebugDomain, 'TestDataManagementService');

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
  async reorderTeamPositions(teamId: string, seasonId?: string) {
    return this.teamPositionService.reorderTeamPositionsByIndex(teamId, seasonId);
  }

  /**
   * Reorders positions for all teams in a season based on player handicap index.
   * Players with lower index (better golfers) should have lower position numbers.
   */
  async reorderAllTeamPositionsInSeason(seasonId: string) {
    return this.teamPositionService.reorderAllTeamPositionsInSeason(seasonId);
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
   * Populates player matches for a specific week using the team matches that exist.
   * This creates individual player vs player matches based on team rosters.
   * @param seasonId The ID of the season
   * @param weekNumber The week number to process (1-based)
   * @returns Operation result with counts of processed matches and any errors
   */
  async populatePlayerMatchesForWeek(
    seasonId: string,
    weekNumber: number
  ): Promise<TestDataOperationResult<{ matchesProcessed: number; matchesWithErrors: number }>> {
    try {
      // Call the fixed populate_player_matches_for_week database function
      const { data, error } = await this.supabase.rpc('populate_player_matches_for_week', {
        p_week_number: weekNumber
      });

      if (error) {
        this.logger('Error calling populate_player_matches_for_week', error);
        return {
          data: null,
          error: error,
          success: false,
          message: `Failed to populate player matches for week ${weekNumber}: ${error.message}`
        };
      }

      // After RPC call succeeds, calculate and populate handicaps using the original working logic
      this.logger('populate_player_matches_for_week RPC succeeded, calculating handicaps...');
      
      // Get all matches for this week (same as original PlayerMatchService logic)
      const { data: matches, error: matchError } = await this.supabase
        .from('matches')
        .select('*')
        .eq('week_number', weekNumber);

      if (matchError) {
        this.logger('Error fetching matches for handicap calculation', matchError);
        return {
          data: null,
          error: matchError,
          success: false,
          message: `Failed to fetch matches for week ${weekNumber}: ${matchError.message}`
        };
      }

      if (!matches || matches.length === 0) {
        return {
          data: { matchesProcessed: 0, matchesWithErrors: 0 },
          error: null,
          success: true,
          message: `No matches found for week ${weekNumber}`
        };
      }

      this.logger('Matches found for week', { weekNumber, count: matches.length });
      
      let matchesWithErrors = 0;
      
      // Process each match for handicap calculations (original logic)
      for (const match of matches) {
        try {
          this.logger('Processing match for HCP update', match.id);
          
          // Get player matches for this match
          const { data: playerMatches, error: pmError } = await this.supabase
            .from('player_matches')
            .select('*')
            .eq('match_id', match.id);

          if (pmError) {
            this.logger('Error fetching player matches for match', { matchId: match.id, error: pmError });
            matchesWithErrors++;
            continue;
          }

          if (!playerMatches || playerMatches.length === 0) {
            this.logger('No player matches found for match', match.id);
            continue;
          }

          this.logger('Player match count for match', { matchId: match.id, count: playerMatches.length });
          
          // Get course ID from the match
          const courseId = match.course_id;
          if (!courseId) {
            this.logger('No course ID found for match', match.id);
            continue;
          }

          this.logger('Processing course for match handicap updates', { matchId: match.id, courseId });
          
          // Get tee data for handicap calculations using RPC function (original approach)
          const { data: teeData, error: teeError } = await this.supabase
            .rpc('get_course_tees', { p_course_id: courseId });

          if (teeError) {
            this.logger('Error fetching tees for course', { courseId, error: teeError });
            matchesWithErrors++;
            continue;
          }

          if (!teeData || teeData.length === 0) {
            this.logger('No tee data found for course, skipping match', { courseId, matchId: match.id });
            continue;
          }
          
          this.logger('Tee count for course', { courseId, count: teeData.length });
          
          // Calculate handicaps for each player match (original logic)
          for (const playerMatch of playerMatches) {
            if (!playerMatch.player_tee_id || !playerMatch.player_id || !playerMatch.opponent_id) {
              continue;
            }

            this.logger('Calculating handicaps for player match', playerMatch.id);

            // Find the tee data for this player match
            const matchTee = teeData.find((tee: any) => tee.id === playerMatch.player_tee_id);
            if (!matchTee) {
              this.logger('Tee data not found for tee_id', playerMatch.player_tee_id);
              continue;
            }

            // Get player data (original approach)
            const { data: player, error: playerError } = await this.supabase
              .from('players')
              .select('*')
              .eq('id', playerMatch.player_id)
              .single();

            const { data: opponent, error: opponentError } = await this.supabase
              .from('players')
              .select('*')
              .eq('id', playerMatch.opponent_id)
              .single();

            if (playerError || opponentError || !player || !opponent) {
              this.logger('Player data not found for match', playerMatch.id);
              continue;
            }

            // Calculate handicaps using original formula: (Handicap Index × Slope Rating) ÷ 113
            const playerCourseHcp = Math.round(((player.index || 0) * (matchTee.slope || 113)) / 113);
            const opponentCourseHcp = Math.round(((opponent.index || 0) * (matchTee.slope || 113)) / 113);

            this.logger('Calculated handicaps', {
              playerMatchId: playerMatch.id,
              playerId: playerMatch.player_id,
              playerCourseHcp,
              opponentId: playerMatch.opponent_id,
              opponentCourseHcp,
            });

            // Update handicaps using RPC function (original approach that worked!)
            const { data: updateResult, error: updateError } = await this.supabase
              .rpc('update_player_match_handicaps', {
                p_player_match_id: playerMatch.id,
                p_player_handicap: playerCourseHcp,
                p_opponent_handicap: opponentCourseHcp,
              });

            if (updateError) {
              this.logger('Error updating handicaps in database', updateError);
            } else if (updateResult) {
              this.logger('Successfully updated handicaps for players', {
                playerId: playerMatch.player_id,
                opponentId: playerMatch.opponent_id,
              });
            } else {
              this.logger('No player match found to update', playerMatch.id);
            }
          }
        } catch (error) {
          this.logger('Error processing match for HCP update', { matchId: match.id, error });
          matchesWithErrors++;
        }
      }

      const processedCount = matches.length - matchesWithErrors;
      const message = `Successfully processed ${processedCount} matches. ${matchesWithErrors} matches skipped due to errors.`;

      return {
        data: { matchesProcessed: processedCount, matchesWithErrors },
        error: null,
        success: true,
        message
      };
    } catch (error: any) {
      this.logger('Unexpected error in populatePlayerMatchesForWeek', error);
      return {
        data: null,
        error: error,
        success: false,
        message: `Unexpected error populating player matches for week ${weekNumber}: ${error.message || 'Unknown error'}`
      };
    }
  }

  /**
   * True up player matches for a specific week and team.
   * Rebuilds player_matches for all matches in the given season/week where the team participates,
   * then recalculates handicaps for the affected player matches.
   */
  async trueUpMatchesForWeekAndTeam(
    seasonId: string,
    weekNumber: number,
    teamId: string
  ): Promise<TestDataOperationResult<{ matchesProcessed: number; matchesWithErrors: number }>> {
    try {
      // Find matches for the season/week where the team is either home or away
      const { data: matches, error: matchError } = await this.supabase
        .from('matches')
        .select('*')
        .eq('season_id', seasonId)
        .eq('week_number', weekNumber)
        .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`);

      if (matchError) {
        return {
          data: null,
          error: matchError,
          success: false,
          message: `Failed to fetch matches for week ${weekNumber}: ${matchError.message}`
        };
      }

      if (!matches || matches.length === 0) {
        return {
          data: { matchesProcessed: 0, matchesWithErrors: 0 },
          error: null,
          success: true,
          message: `No matches found for team in week ${weekNumber}`
        };
      }

      let matchesWithErrors = 0;

      for (const match of matches) {
        try {
          // Rebuild player_matches for this match via RPC
          const { error: rpcError } = await this.supabase
            .rpc('populate_player_matches_for_match' as any, { p_match_id: match.id });

          if (rpcError) {
            this.logger('RPC error during true-up', { matchId: match.id, error: rpcError });
            matchesWithErrors++;
            continue;
          }

          // Recalculate handicaps similar to populatePlayerMatchesForWeek logic
          const { data: playerMatches, error: pmError } = await this.supabase
            .from('player_matches')
            .select('*')
            .eq('match_id', match.id);

          if (pmError) {
            this.logger('Error fetching player matches during true-up', { matchId: match.id, error: pmError });
            matchesWithErrors++;
            continue;
          }

          if (!playerMatches || playerMatches.length === 0) {
            continue;
          }

          const courseId = match.course_id;
          if (!courseId) {
            // Skip HCP calc if no course
            continue;
          }

          const { data: teeData, error: teeError } = await this.supabase
            .rpc('get_course_tees', { p_course_id: courseId });

          if (teeError || !teeData || teeData.length === 0) {
            this.logger('Error fetching tees during true-up', { courseId, error: teeError });
            continue;
          }

          for (const pm of playerMatches) {
            if (pm.player_tee_id && pm.player_id && pm.opponent_id) {
              const matchTee = teeData.find((tee: any) => tee.id === pm.player_tee_id);
              if (!matchTee) continue;

              // Calculate course handicaps using (HI * slope)/113 based on match tee
              const { data: player, error: playerError } = await this.supabase
                .from('players')
                .select('*')
                .eq('id', pm.player_id)
                .single();

              const { data: opponent, error: opponentError } = await this.supabase
                .from('players')
                .select('*')
                .eq('id', pm.opponent_id)
                .single();

              if (playerError || opponentError || !player || !opponent) {
                this.logger('Error fetching players during true-up', { playerMatchId: pm.id, playerError, opponentError });
                continue;
              }

              const playerCourseHcp = Math.round(((player.index || 0) * (matchTee.slope || 113)) / 113);
              const opponentCourseHcp = Math.round(((opponent.index || 0) * (matchTee.slope || 113)) / 113);

              const { error: updateError } = await this.supabase
                .rpc('update_player_match_handicaps', {
                  p_player_match_id: pm.id,
                  p_player_handicap: playerCourseHcp,
                  p_opponent_handicap: opponentCourseHcp
                });

              if (updateError) {
                this.logger('Error updating handicaps during true-up', { playerMatchId: pm.id, error: updateError });
              }
            }
          }
        } catch (err) {
          this.logger('Unexpected error during true-up match processing', { matchId: match.id, error: err });
          matchesWithErrors++;
        }
      }

      const processedCount = matches.length - matchesWithErrors;
      return {
        data: { matchesProcessed: processedCount, matchesWithErrors },
        error: null,
        success: true,
        message: `Processed ${processedCount} matches. ${matchesWithErrors} with errors.`
      };
    } catch (error: any) {
      return {
        data: null,
        error,
        success: false,
        message: `Unexpected error truing up week ${weekNumber} for team: ${error.message || 'Unknown error'}`
      };
    }
  }

  /**
   * Reorders team positions based on player handicap index.
   * Players with lower index (better golfers) should have lower position numbers.
   */
  async reorderTeamPositionsByIndex(teamId: string): Promise<TestDataOperationResult<{ updatedCount: number }>> {
    return this.teamPositionService.reorderTeamPositionsByIndex(teamId);
  }

  /**
   * Handicap Index Utilities
   */
  async updateAllPlayerIndexes(): Promise<TestDataOperationResult<{ updatedCount: number }>> {
    try {
      const { data, error } = await this.supabase.rpc('update_all_player_indexes');
      if (error) {
        return {
          success: false,
          data: null,
          error,
          message: `Failed to update player indexes: ${error.message}`
        };
      }

      const updatedCount = Array.isArray(data) ? data.filter((r: any) => r.updated).length : 0;
      return {
        success: true,
        data: { updatedCount },
        error: null,
        message: `Updated handicap index for ${updatedCount} players`
      };
    } catch (err: any) {
      return {
        success: false,
        data: null,
        error: err,
        message: `Unexpected error updating indexes: ${err?.message || 'Unknown error'}`
      };
    }
  }

  async updatePlayerIndexFromGross(playerId: string): Promise<TestDataOperationResult<{ index: number | null }>> {
    try {
      const { data, error } = await this.supabase.rpc('update_player_index_combined' as any, {
        p_player_id: playerId
      });
      if (error) {
        return {
          success: false,
          data: null,
          error,
          message: `Failed to update player index: ${error.message}`
        };
      }

      return {
        success: true,
        data: { index: (data as unknown as number) ?? null },
        error: null,
        message: 'Player index updated'
      };
    } catch (err: any) {
      return {
        success: false,
        data: null,
        error: err,
        message: `Unexpected error updating player index: ${err?.message || 'Unknown error'}`
      };
    }
  }

  async getPlayerHandicapCard(playerId: string): Promise<TestDataOperationResult<Array<{
    round_date: string | null;
    course_name: string | null;
    tee_name: string | null;
    gross_total: number | null;
    adjusted_gross_total: number | null;
    differential: number | null;
  }>>> {
    try {
      const { data, error } = await this.supabase.rpc('get_player_handicap_card' as any, {
        p_player_id: playerId
      }) as any;

      if (error) {
        return {
          success: false,
          data: null,
          error,
          message: `Failed to fetch handicap card: ${error.message}`
        };
      }

      return {
        success: true,
        data: (data as any[]) || [],
        error: null,
        message: 'Fetched handicap card'
      };
    } catch (err: any) {
      return {
        success: false,
        data: null,
        error: err,
        message: `Unexpected error fetching handicap card: ${err?.message || 'Unknown error'}`
      };
    }
  }
}
