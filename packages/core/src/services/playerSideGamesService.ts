import { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';
import { PlayerSideGames } from '../types/playerSideGames';

export interface SetPlayerSideGamesInput {
  playerId: string;
  seasonId?: string;
  inPotGame?: boolean;
  inKpGame?: boolean;
  hasPaid?: boolean;
  amountPaid?: number;
}

export class PlayerSideGamesService {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async getAllPlayerSideGames(seasonId?: string): Promise<PlayerSideGames[]> {
    try {
      const { data, error } = await (this.supabase as SupabaseClient<any>).rpc('get_player_side_games', {
        p_season_id: seasonId || null
      });
      if (error) {
        console.error('Error fetching player side games:', error);
        return [];
      }

      return ((data as unknown) as PlayerSideGames[]) || [];
    } catch (error) {
      console.error('Unexpected error fetching player side games:', error);
      return [];
    }
  }

  async getPlayerSideGames(playerId: string, seasonId?: string): Promise<PlayerSideGames | null> {
    try {
      if (!playerId) {
        throw new Error('playerId is required');
      }

      let query = (this.supabase as SupabaseClient<any>)
        .from('player_side_games')
        .select('*')
        .eq('player_id', playerId);

      if (seasonId) {
        query = query.eq('season_id', seasonId);
      }

      const { data, error } = await query.maybeSingle();

      if (error) {
        console.error(`Error fetching player side games for player ${playerId}:`, error);
        return null;
      }

      return (data as unknown as PlayerSideGames) || null;
    } catch (error) {
      console.error(`Unexpected error fetching player side games for player ${playerId}:`, error);
      return null;
    }
  }

  async setPlayerSideGames(input: SetPlayerSideGamesInput): Promise<PlayerSideGames | null> {
    const { playerId, seasonId, inPotGame, inKpGame, hasPaid, amountPaid } = input;

    try {
      if (!playerId) {
        throw new Error('playerId is required');
      }

      const { data, error } = await (this.supabase as SupabaseClient<any>).rpc('set_player_side_games', {
        p_player_id: playerId,
        p_season_id: seasonId || null,
        p_in_pot_game: inPotGame,
        p_in_kp_game: inKpGame,
        p_has_paid: hasPaid,
        p_amount_paid: amountPaid,
      });

      if (error) {
        console.error('Error updating player side games:', error);
        return null;
      }

      return (data as unknown as PlayerSideGames) || null;
    } catch (error) {
      console.error('Unexpected error updating player side games:', error);
      return null;
    }
  }
}
