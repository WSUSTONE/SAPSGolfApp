import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { TestDataOperationResult } from './types';
import { TeamMember } from '../../types';
import { createSuccessResult, createErrorResult } from './utils';
import { PlayerGenerator } from './playerGenerator';
import { TeamService, TeamPlayerInput as AdminTeamPlayerInput } from '../admin/teams';

export class PlayerAssignmentService {
  private supabase: SupabaseClient<Database>;
  private playerGenerator: PlayerGenerator;
  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    this.playerGenerator = new PlayerGenerator(supabaseClient);
  }

  /**
   * Assigns players to all teams in a season
   */
  async assignPlayersToAllTeamsInSeason(
     seasonId: string,
     playersPerTeam: number, // Simplified to a single number for all teams for now
     includeTestPlayers: boolean
   ): Promise<TestDataOperationResult<{ createdTeamPlayerRecords: TeamMember[] }>> {
     if (playersPerTeam <= 0) {
       return createSuccessResult(
         { createdTeamPlayerRecords: [] },
         'Players per team is 0 or less, no assignments made.'
       );
     }
 
     try {
       console.log(`Assigning players to all teams in season ${seasonId}. Players per team: ${playersPerTeam}, Include test players: ${includeTestPlayers}`);
 
       // 1. Get teams for this season
       const { data: teams, error: teamsError } = await this.supabase
         .from('teams')
         .select('id, name, season_id') // Ensure Team type matches
         .eq('season_id', seasonId);
 
       if (teamsError) {
         throw new Error(`Failed to fetch teams for season ${seasonId}: ${teamsError.message}`);
       }
       if (!teams || teams.length === 0) {
         return createSuccessResult(
           { createdTeamPlayerRecords: [] },
           `No teams found for season ${seasonId}. No players assigned.`
         );
       }
 
       // 2. Get players
       let playerQuery = this.supabase.from('players').select('id, name, email, index'); // Ensure Player type matches
       if (!includeTestPlayers) {
         playerQuery = playerQuery.not('name', 'ilike', '%[test]%');
       }
       const { data: allPlayers, error: playersError } = await playerQuery;
 
       if (playersError) {
         throw new Error(`Failed to fetch players: ${playersError.message}`);
       }
       if (!allPlayers || allPlayers.length === 0) {
         return createSuccessResult(
           { createdTeamPlayerRecords: [] },
           'No players found to assign.'
         );
       }
       
       // 3. Prepare team_players records (logic from TestDataTools.assignPlayersToTeams)
       const teamPlayerRecordsToInsert: Omit<TeamMember, 'id'>[] = []; // Use Omit as 'id' is auto-generated
       let playerIndex = 0;
       
       const shuffledPlayers = [...allPlayers];
       for (let i = shuffledPlayers.length - 1; i > 0; i--) {
         const j = Math.floor(Math.random() * (i + 1));
         [shuffledPlayers[i], shuffledPlayers[j]] = [shuffledPlayers[j], shuffledPlayers[i]];
       }
 
       for (const team of teams) {
         // Check if there are enough remaining players to form a full team
         if (shuffledPlayers.length - playerIndex < playersPerTeam) {
           console.warn(`Not enough players available to fully assign to team ${team.id}. Required: ${playersPerTeam}, Available: ${shuffledPlayers.length - playerIndex}. Skipping team.`);
           continue; // Skip this team if it cannot be fully populated
         }
 
         for (let currentPosition = 1; currentPosition <= playersPerTeam; currentPosition++) {
           const player = shuffledPlayers[playerIndex++];
           teamPlayerRecordsToInsert.push({
             team_id: team.id,
             player_id: player.id,
             position: currentPosition,
             created_at: new Date().toISOString(),
             updated_at: new Date().toISOString(),
             is_active: true,
             joined_date: new Date().toISOString(),
           });
         }
       }
 
       // 4. Insert the team player associations
       if (teamPlayerRecordsToInsert.length > 0) {
         const { data: createdRecords, error: insertError } = await this.supabase
           .from('team_players')
           .insert(teamPlayerRecordsToInsert)
           .select();

         if (insertError) {
           throw new Error(`Failed to assign players to teams: ${insertError.message}`);
         }

         return createSuccessResult(
           { createdTeamPlayerRecords: createdRecords as TeamMember[] },
           `Successfully assigned players to ${teams.length} teams`
         );
       }

       return createSuccessResult(
         { createdTeamPlayerRecords: [] },
         'No team player records to insert'
       );
     } catch (error) {
       const errorMessage = error instanceof Error ? error.message : 'Failed to assign players to teams';
       console.error('Error assigning players to teams:', error);
       return createErrorResult(
         error as Error,
         errorMessage
       );
     }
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
      try {
        // 1. Get the team to verify it exists
        const { data: team, error: teamError } = await this.supabase
          .from('teams')
          .select('id, name, season_id')
          .eq('id', teamId)
          .single();
  
        if (teamError) {
          throw new Error(`Team with ID ${teamId} not found: ${teamError.message}`);
        }
  
        // 2. Check if the team already has players assigned
        const { data: existingPlayers, error: existingPlayersError } = await this.supabase
          .from('team_players')
          .select('player_id')
          .eq('team_id', teamId);
  
        if (existingPlayersError) {
          throw new Error(`Failed to check existing players for team ${teamId}: ${existingPlayersError.message}`);
        }
  
        // Get the set of player IDs already assigned to this team
        const existingPlayerIds = new Set(existingPlayers?.map(tp => tp.player_id) || []);
  
        // 3. Get players from other teams in the same season to exclude them
        const { data: otherTeamPlayers, error: otherTeamPlayersError } = await this.supabase
          .from('team_players')
          .select('player_id, teams!inner(season_id)')
          .eq('teams.season_id', team.season_id)
          .neq('team_id', teamId);
  
        if (otherTeamPlayersError) {
          throw new Error(`Failed to fetch players from other teams in the season: ${otherTeamPlayersError.message}`);
        }
  
        // Get the set of player IDs already assigned to other teams in this season
        const otherTeamPlayerIds = new Set(otherTeamPlayers?.map(tp => tp.player_id) || []);
  
        // 4. Get available players not assigned to any team in this season
        let playerQuery = this.supabase.from('players').select('id, name, email, index');
        
        if (!includeTestPlayers) {
          playerQuery = playerQuery.not('name', 'ilike', '%[test]%');
        }
  
        const { data: allPlayers, error: playersError } = await playerQuery;
  
        if (playersError) {
          throw new Error(`Failed to fetch players: ${playersError.message}`);
        }
  
        // Filter out players already assigned to any team in this season
        const availablePlayers = allPlayers.filter(player => 
          !existingPlayerIds.has(player.id) && !otherTeamPlayerIds.has(player.id)
        );
  
        if (availablePlayers.length < playerCount) {
          // Not enough players available, create more test players
          const playersNeeded = playerCount - availablePlayers.length;
          console.log(`Not enough available players. Creating ${playersNeeded} new test players.`);
          
          const { data: newPlayers, error: newPlayersError } = await this.playerGenerator.generateTestPlayers(playersNeeded);
          
          if (newPlayersError) {
            throw new Error(`Failed to create new test players: ${newPlayersError.message}`);
          }
          
          availablePlayers.push(...(newPlayers || []));
        }
  
        // Sort players by index (ascending) to assign positions correctly
        availablePlayers.sort((a, b) => (a.index || 0) - (b.index || 0));
  
        // Take only the number of players we need
        const playersToAssign = availablePlayers.slice(0, playerCount);

        // 5. Save via SECURITY DEFINER RPC to bypass RLS and ensure atomic roster sync
        const teamService = new TeamService(this.supabase);
        const inputs: AdminTeamPlayerInput[] = playersToAssign.map((p) => ({
          player_id: p.id,
          // Let saveTeam sort by index and assign contiguous positions
          position: 0,
        }));

        const saveRes = await teamService.saveTeam(
          { id: teamId, name: team.name, season_id: team.season_id } as any,
          inputs
        );

        if (!saveRes.success) {
          const errMsg = (saveRes.error as any)?.message || `${saveRes.error}`;
          throw new Error(`Failed to assign players to team ${teamId}: ${errMsg}`);
        }

        // Fetch the created roster to return to caller
        const { data: createdTeamPlayers, error: fetchError } = await this.supabase
          .from('team_players')
          .select('*')
          .eq('team_id', teamId)
          .order('position');

        if (fetchError) {
          throw new Error(`Assigned via RPC, but failed to fetch team players: ${fetchError.message}`);
        }

        const message = `Successfully assigned ${createdTeamPlayers?.length || 0} players to team ${team.name} (${teamId}).`;
        console.log(message);

        return createSuccessResult(
          createdTeamPlayers as TeamMember[],
          message
        );
  
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during player assignment.';
        console.error('Error assigning players to team:', errorMessage, error);
        return createErrorResult(
          error as Error,
          errorMessage
        );
      }
    }
  }