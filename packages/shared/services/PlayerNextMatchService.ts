import { createClient } from '@saps/supabase';
import { PostgrestError } from '@supabase/supabase-js';

export interface PlayerNextMatch {
  player_match_id: string;
  player_id: string;
  opponent_id: string | null;
  tee_time: string | null;
  nine_played: string | null;
  tee_id: string | null;
  position: number | null;
  match_id: string;
  date: string;
  course_id: string;
  status: string;
  week_number: number | null;
  course_name: string;
  player_name: string;
  player_handicap: number | null;
  opponent_name: string | null;
  opponent_handicap: number | null;
  team_id: string | null;
  team_name: string | null;
  opponent_team_id: string | null;
  opponent_team_name: string | null;
  status_priority: number;
}

export class PlayerNextMatchService {
  private supabase = createClient();

  public async getPlayerNextMatch(playerId: string): Promise<PlayerNextMatch | null> {
    try {
      console.log(`Fetching next match for player ID: ${playerId}`);
      
      // First, try to use the specialized view for next player match
      const { data, error } = await this.supabase
        .rpc('get_player_next_match', { p_player_id: playerId });
      
      if (error) {
        console.error('Error fetching player next match:', error);
        throw error;
      }
      
      // Return first result or null if no matches found
      return data && data.length > 0 ? data[0] as PlayerNextMatch : null;
    } catch (error) {
      console.error('Error in getPlayerNextMatch:', error);
      throw error;
    }
  }
}

export default new PlayerNextMatchService();
