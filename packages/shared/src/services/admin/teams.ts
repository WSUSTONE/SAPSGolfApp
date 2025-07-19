import { SupabaseClient, PostgrestError} from "@supabase/supabase-js";
import { Database } from "../../types/supabase";
import { AdminOperationResult } from "../../types/admin";
import { Team } from "../../types";
import { v4 as uuid } from 'uuid';
/**
 * Interface for linking a player to a team with a position.
 */
export interface TeamPlayerInput {
    player_id: string;
    position: number;
    // Add any other fields relevant to the team_players table if needed
}

export class TeamService {
    private supabase: SupabaseClient<Database>;
    constructor(supabaseClient: SupabaseClient<Database>) {
        this.supabase = supabaseClient;
    }

    /**
       * Get all teams
       */
      async getTeams(): Promise<{ success: boolean; data: Team[] | null; error: any }> {
        try {
          const { data, error } = await this.supabase.from('teams').select('*');
          if (error) throw error;
          return { success: true, data: data as Team[], error: null };
        } catch (error) {
          return { success: false, data: null, error };
        }
      }
    
    /**
     * Get a team by ID
     */
    async getTeamById(id: string): Promise<AdminOperationResult<Team>> {
        try {
            const { data, error } = await this.supabase
            .from('teams')
            .select('*')
            .eq('id', id)
            .single();
            if (error) {
            return { success: false, error: error as PostgrestError | Error, data: null };
            }
            return { success: true, data: data as Team, error: null };
        } catch (err: any) {
            return { success: false, error: err.message || 'An unexpected error occurred', data: null };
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
          savedTeam = data as Team;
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
          savedTeam = data as Team;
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
        if (players.length > 0 && teamId) {
          const playerUpserts = players.map(player => ({
            id: uuid(),
            team_id: teamId!, // Use non-null assertion to satisfy TypeScript
            player_id: player.player_id,
            position: player.position,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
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
            data: data as Team[] || [],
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
}
