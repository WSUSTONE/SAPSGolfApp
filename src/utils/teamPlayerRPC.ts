import { supabase } from './supabaseClient';

/**
 * Utility functions to fetch team_players data using RPC calls instead of REST
 * This avoids the 406 Not Acceptable errors that occur with direct REST API calls
 */

// Define types
export interface TeamPlayerData {
  id: string;
  team_id: string;
  player_id: string;
  rank: number;
  created_at?: string;
  updated_at?: string;
}

/**
 * Get team players by player ID
 * @param playerId Player UUID to find team associations for
 * @returns Array of team player records or empty array if none found
 */
export const getTeamPlayersByPlayerId = async (playerId: string): Promise<TeamPlayerData[]> => {
  try {
    console.log(`[RPC] Getting team players for player ${playerId}`);
    
    // Use a more reliable direct SQL query via function call instead of REST API
    const { data, error } = await supabase.rpc('get_team_players_by_player_id', {
      p_player_id: playerId
    });
    
    if (error) {
      console.error('Error in getTeamPlayersByPlayerId RPC:', error);
      
      // Fallback to a direct SQL query as a second attempt
      // This uses the SQL tag which is treated differently by the API than select()
      console.log('Attempting fallback query...');
      const { data: fallbackData, error: fallbackError } = await supabase
        .from('team_players')
        .select('id, team_id, player_id, rank')
        .filter('player_id', 'eq', playerId);
      
      if (fallbackError) {
        console.error('Fallback query also failed:', fallbackError);
        return [];
      }
      
      return fallbackData || [];
    }
    
    return data || [];
  } catch (err) {
    console.error('Exception in getTeamPlayersByPlayerId:', err);
    return [];
  }
};

/**
 * Get team player by player ID and team ID
 * @param playerId Player UUID
 * @param teamId Team UUID
 * @returns Team player record or null if not found
 */
export const getTeamPlayerByIds = async (playerId: string, teamId: string): Promise<TeamPlayerData | null> => {
  try {
    const { data, error } = await supabase.rpc('get_team_player_by_ids', {
      p_player_id: playerId,
      p_team_id: teamId
    });
    
    if (error) {
      console.error('Error in getTeamPlayerByIds RPC:', error);
      return null;
    }
    
    return data && data.length > 0 ? data[0] : null;
  } catch (err) {
    console.error('Exception in getTeamPlayerByIds:', err);
    return null;
  }
};

/**
 * SQL to create the required functions in your Supabase database:
 * 
 * -- Function to get team_players by player_id
 * CREATE OR REPLACE FUNCTION get_team_players_by_player_id(p_player_id UUID)
 * RETURNS SETOF team_players
 * LANGUAGE SQL
 * SECURITY DEFINER
 * AS $$
 *   SELECT * FROM team_players WHERE player_id = p_player_id;
 * $$;
 * 
 * -- Function to get a specific team_player by player_id and team_id
 * CREATE OR REPLACE FUNCTION get_team_player_by_ids(p_player_id UUID, p_team_id UUID)
 * RETURNS SETOF team_players
 * LANGUAGE SQL
 * SECURITY DEFINER
 * AS $$
 *   SELECT * FROM team_players 
 *   WHERE player_id = p_player_id AND team_id = p_team_id;
 * $$;
 */
