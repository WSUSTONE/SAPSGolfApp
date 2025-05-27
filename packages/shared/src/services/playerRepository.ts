import { SupabaseClient } from '@supabase/supabase-js';
import { Player } from '../types/player';

/**
 * Repository for player-related database operations
 */
export class PlayerRepository {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  /**
   * Get all players
   */
  async getAllPlayers(): Promise<Player[]> {
    const { data, error } = await this.supabase
      .from('players')
      .select('*')
      .order('name');

    if (error) {
      console.error('Error fetching players:', error);
      return [];
    }

    return data as Player[];
  }

  /**
   * Get active players
   */
  async getActivePlayers(): Promise<Player[]> {
    const { data, error } = await this.supabase
      .from('players')
      .select('*')
      .eq('is_active', true)
      .order('name');

    if (error) {
      console.error('Error fetching active players:', error);
      return [];
    }

    return data as Player[];
  }

  /**
   * Get a player by ID
   */
  async getPlayerById(id: string): Promise<Player | null> {
    try {
      // First try with the standard query
      try {
        const { data, error } = await this.supabase
          .from('players')
          .select('*')
          .eq('id', id)
          .single();
          
        if (!error) return data as Player;
        throw error;
      } catch (error) {
        console.log('Standard player query failed, trying RPC...');
        
        // Fallback to RPC if standard query fails
        const { data, error: rpcError } = await this.supabase
          .rpc('get_player_by_id', { player_id: id });
          
        if (rpcError) {
          console.error('Error in player RPC:', rpcError);
          return null;
        }
        
        return data as Player;
      }
    } catch (error) {
      console.error('Error in getPlayerById:', error);
      return null;
    }
  }

  /**
   * Save a player (create or update)
   */
  /**
   * Get a player by email
   */
  async getPlayerByEmail(email: string): Promise<Player | null> {
    if (!email) return null;
    
    try {
      // First try with the standard query
      try {
        const { data, error } = await this.supabase
          .from('players')
          .select('*')
          .eq('email', email.toLowerCase().trim())
          .single();
          
        if (!error) return data as Player;
        throw error;
      } catch (error) {
        console.log('Standard player by email query failed, trying RPC...');
        
        // Fallback to RPC if standard query fails
        const { data, error: rpcError } = await this.supabase
          .rpc('get_player_by_email', { email_param: email.toLowerCase().trim() });
          
        if (rpcError) {
          console.error('Error in player by email RPC:', rpcError);
          return null;
        }
        
        return data as Player;
      }
    } catch (error) {
      console.error('Error in getPlayerByEmail:', error);
      return null;
    }
  }

  async savePlayer(player: Player): Promise<Player | null> {
    if (player.id) {
      // Update existing player
      const { data, error } = await this.supabase
        .from('players')
        .update({
          name: player.name,
          email: player.email,
          phone: player.phone,
          index: player.index,
          date_of_birth: player.date_of_birth,
          years_active: player.years_active,
          is_active: player.is_active
        })
        .eq('id', player.id)
        .select();

      if (error) {
        console.error('Error updating player:', error);
        return null;
      }

      return data?.[0] as Player;
    } else {
      // Create new player
      const { data, error } = await this.supabase
        .from('players')
        .insert([{
          name: player.name,
          email: player.email,
          phone: player.phone,
          index: player.index,
          date_of_birth: player.date_of_birth,
          years_active: player.years_active,
          is_active: player.is_active,
        }])
        .select();

      if (error) {
        console.error('Error creating player:', error);
        return null;
      }

      return data?.[0] as Player;
    }
  }

  /**
   * Get player handicap history
   */
  async getPlayerHandicapHistory(playerId: string): Promise<any[]> {
    const { data, error } = await this.supabase
      .from('player_handicap_history')
      .select('*')
      .eq('player_id', playerId)
      .order('date', { ascending: false });

    if (error) {
      console.error('Error fetching player handicap history:', error);
      return [];
    }

    return data;
  }

  /**
   * Get players with search
   */
  async searchPlayers(query: string): Promise<Player[]> {
    if (!query || query.trim() === '') {
      return this.getAllPlayers();
    }

    const searchTerm = `%${query}%`;
    
    const { data, error } = await this.supabase
      .from('players')
      .select('*')
      .or(`name.ilike.${searchTerm},email.ilike.${searchTerm}`)
      .order('name');

    if (error) {
      console.error('Error searching players:', error);
      return [];
    }

    return data as Player[];
  }
}
