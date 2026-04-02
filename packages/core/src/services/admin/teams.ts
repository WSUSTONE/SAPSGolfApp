import { SupabaseClient, PostgrestError} from "@supabase/supabase-js";
import { Database } from "../../types/supabase";
import { AdminOperationResult } from "../../types/admin";
import { Team } from "../../types";
import { validateProfanity } from "../../utils/profanityFilter";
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
     * Fetch a minimal set of player data needed for sorting by index.
     */
    private async getPlayersIndexMap(playerIds: string[]): Promise<Record<string, { index: number | null; name?: string }>> {
        if (playerIds.length === 0) return {};
        try {
            const { data, error } = await this.supabase
                .from('players')
                .select('id, name, index')
                .in('id', playerIds);
            if (error) throw error;
            const map: Record<string, { index: number | null; name?: string }> = {};
            (data || []).forEach((p: any) => {
                map[p.id] = { index: p.index ?? null, name: p.name };
            });
            return map;
        } catch (e) {
            console.error('Failed to fetch players for sorting:', e);
            return {};
        }
    }

    /**
     * Sort players by handicap index (ascending), nulls last. Ties by player name asc, then id.
     * Assign contiguous positions starting at 1.
     */
    private async sortAndAssignPositions(players: TeamPlayerInput[]): Promise<TeamPlayerInput[]> {
        const ids = players.map(p => p.player_id);
        const indexMap = await this.getPlayersIndexMap(ids);
        const sorted = [...players].sort((a, b) => {
            const ai = indexMap[a.player_id]?.index;
            const bi = indexMap[b.player_id]?.index;
            if (ai == null && bi == null) {
                const an = (indexMap[a.player_id]?.name || '').toLowerCase();
                const bn = (indexMap[b.player_id]?.name || '').toLowerCase();
                if (an === bn) return a.player_id.localeCompare(b.player_id);
                return an.localeCompare(bn);
            }
            if (ai == null) return 1;
            if (bi == null) return -1;
            if (ai !== bi) return ai - bi;
            const an = (indexMap[a.player_id]?.name || '').toLowerCase();
            const bn = (indexMap[b.player_id]?.name || '').toLowerCase();
            if (an === bn) return a.player_id.localeCompare(b.player_id);
            return an.localeCompare(bn);
        });
        return sorted.map((p, idx) => ({ player_id: p.player_id, position: idx + 1 }));
    }

    /**
     * Ensure a player is not already on another team in the same season (server-side will also enforce).
     */
    private async assertPlayerUniqueInSeason(playerId: string, seasonId: string, currentTeamId?: string): Promise<{ ok: boolean; conflictTeamId?: string; error?: any }> {
        try {
            const { data, error } = await this.supabase
                .from('team_players')
                .select('team_id, teams(season_id)')
                .eq('player_id', playerId);
            if (error) throw error;
            const conflict = (data as any[] | null)?.find(r => r.teams?.season_id === seasonId && r.team_id !== currentTeamId);
            if (conflict) return { ok: false, conflictTeamId: conflict.team_id };
            return { ok: true };
        } catch (e) {
            console.warn('Could not validate uniqueness; relying on DB constraint:', e);
            return { ok: true };
        }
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
      try {
        // Sort by handicap index and assign positions 1..n
        const sortedPlayers = await this.sortAndAssignPositions(players);

        // Debug: Inspect outbound roster positions prior to RPC
        try {
          const summary = sortedPlayers.map(p => `${p.player_id}:${p.position}`).join(', ');
          // Note: use console.log to ensure visibility in browser consoles (debug may be filtered)
          console.log('[TeamService.saveTeam] Outbound roster positions:', summary);
          console.log('[TeamService.saveTeam] Team payload:', {
            id: teamData.id ?? null,
            season_id: teamData.season_id,
            name: teamData.name
          });
        } catch (_) {
          // no-op
        }

        // Call secure RPC to atomically save team and roster and propagate to upcoming matches
        const { data, error } = await this.supabase.rpc('save_team' as any, {
          p_team_id: teamData.id ?? null,
          p_season_id: teamData.season_id,
          p_name: teamData.name,
          p_players: sortedPlayers as any
        });

        if (error) throw error;

        return {
          data: (Array.isArray(data) ? data[0] : data) as Team,
          error: null,
          success: true,
        };
      } catch (error) {
        console.error('Error in saveTeam (RPC):', error);
        return {
          data: null,
          error: error as PostgrestError | Error,
          success: false,
        };
      }
    }

    /**
     * Permanently replace a player on a team. New player starts at 0 points naturally; past/in-progress matches unaffected
     * by underlying RPC behavior. Validates season-wide uniqueness.
     */
    async replaceTeamPlayer(
      teamId: string,
      seasonId: string,
      oldPlayerId: string,
      newPlayerId: string
    ): Promise<AdminOperationResult<Team>> {
      try {
        // Log input parameters for debugging
        console.log('[TeamService.replaceTeamPlayer] Params:', { teamId, seasonId, oldPlayerId, newPlayerId });
        // Validate new player uniqueness in season
        const unique = await this.assertPlayerUniqueInSeason(newPlayerId, seasonId, teamId);
        if (!unique.ok) {
          return {
            success: false,
            data: null,
            error: new Error('Player is already assigned to another team in this season')
          };
        }

        // Fetch current team to get name
        const teamRes = await this.getTeamById(teamId);
        if (!teamRes.success || !teamRes.data) {
          return { success: false, data: null, error: teamRes.error || new Error('Team not found') };
        }

        // Fetch current roster
        const rosterRes = await this.getTeamPlayers(teamId);
        if (!rosterRes.success || !Array.isArray(rosterRes.data)) {
          return { success: false, data: null, error: rosterRes.error || new Error('Failed to load team roster') };
        }

        const currentIds: string[] = rosterRes.data.map((r: any) => r.player_id).filter(Boolean);
        console.log('[TeamService.replaceTeamPlayer] Current roster ids:', currentIds.join(', '));
        if (!currentIds.includes(oldPlayerId)) {
          return { success: false, data: null, error: new Error('Player to replace is not on this team') };
        }
        if (currentIds.includes(newPlayerId)) {
          return { success: false, data: null, error: new Error('New player is already on this team') };
        }

        const nextIds = currentIds.filter(id => id !== oldPlayerId).concat([newPlayerId]);
        console.log('[TeamService.replaceTeamPlayer] Next roster ids:', nextIds.join(', '));
        const nextPlayers: TeamPlayerInput[] = nextIds.map((id) => ({ player_id: id, position: 0 }));

        return await this.saveTeam(
          { id: teamId, name: teamRes.data.name, season_id: seasonId } as any,
          nextPlayers
        );
      } catch (error) {
        console.error('Error replacing team player:', error);
        return { success: false, data: null, error: error as PostgrestError | Error };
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

    /**
     * Update team name by a player (must be position 1 to edit).
     * Validates profanity filter before updating.
     */
    async updateTeamName(
        teamId: string,
        playerId: string,
        newName: string
    ): Promise<AdminOperationResult<Team>> {
        try {
            // Check profanity filter first
            const profanityCheck = validateProfanity(newName);
            if (!profanityCheck.isValid) {
                return {
                    data: null,
                    error: new Error(profanityCheck.message || 'Team name contains inappropriate language'),
                    success: false
                };
            }

            // Verify player is in position 1 on this team
            const { data: teamPlayer, error: playerError } = await this.supabase
                .from('team_players')
                .select('position')
                .eq('team_id', teamId)
                .eq('player_id', playerId)
                .single();

            if (playerError || !teamPlayer) {
                return {
                    data: null,
                    error: new Error('Player is not a member of this team'),
                    success: false
                };
            }

            if (teamPlayer.position !== 1) {
                return {
                    data: null,
                    error: new Error('Only the player in position 1 (captain) can change the team name'),
                    success: false
                };
            }

            // Call the RPC function to update team name (bypasses RLS).
            // Cast to any because the generated types don't include this function yet.
            const { data: rpcData, error: rpcError } = await (this.supabase as any)
                .rpc('update_team_name_by_captain', {
                    p_team_id: teamId,
                    p_player_id: playerId,
                    p_new_name: newName.trim()
                });

            if (rpcError) throw rpcError;

            const result = rpcData as { success: boolean; error?: string; name?: string };
            
            if (!result.success) {
                return {
                    data: null,
                    error: new Error(result.error || 'Failed to update team name'),
                    success: false
                };
            }

            return {
                data: { id: teamId, name: result.name || newName.trim() } as Team,
                error: null,
                success: true
            };
        } catch (error) {
            console.error(`Error updating team name for ${teamId}:`, error);
            return {
                data: null,
                error: error as PostgrestError | Error,
                success: false
            };
        }
    }
}
