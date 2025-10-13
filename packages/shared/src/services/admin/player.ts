import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { AdminOperationResult } from "../../types/admin";
import { Player } from "../../types";




export class PlayerService {
    private supabase: SupabaseClient<Database>;
    constructor(supabaseClient: SupabaseClient<Database>) {
        this.supabase = supabaseClient;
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
            // Try RPC function first (bypasses RLS)
            const { data: rpcResult, error: rpcError } = await this.supabase
                .rpc('admin_update_player' as any, {
                    p_player_id: playerId,
                    p_name: player.name,
                    p_email: player.email,
                    p_phone: player.phone,
                    p_index: player.index,
                    p_date_of_birth: player.date_of_birth
                });

            if (!rpcError) {
                return {
                    data: rpcResult,
                    error: null,
                    success: true
                };
            }

            // If RPC doesn't exist, fall back to direct update
            if (rpcError.code === '42883') { // function does not exist
                // Add updated_at timestamp
                const updateData = {
                    ...player,
                    updated_at: new Date().toISOString()
                };

                const { data, error } = await this.supabase
                .from('players')
                .update(updateData)
                .eq('id', playerId)
                .select();

                if (error) throw error;

                if (!data || data.length === 0) {
                    return {
                        data: null,
                        error: new Error(`Player with ID ${playerId} not found or update blocked by RLS policy`),
                        success: false
                    };
                }

                return {
                data: data[0],
                error: null,
                success: true
                };
            } else {
                throw rpcError;
            }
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
     * Get player by ID using the get_player_by_id function if available
     */
    async getPlayerById(playerId: string): Promise<AdminOperationResult<Player>> {
        try {
            // Try direct query first
            const { data, error } = await this.supabase
            .from('players')
            .select('*')
            .eq('id', playerId);

            if (error) throw error;

            if (!data || data.length === 0) {
                return {
                data: null,
                error: new Error(`Player with ID ${playerId} not found`),
                success: false
                };
            }

            return {
            data: data[0] as Player,
            error: null,
            success: true
            };
        } catch (error) {
            console.error(`Error fetching player ${playerId}:`, error);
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
}
