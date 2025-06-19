import { SupabaseClient } from '@supabase/supabase-js';
import { Player } from '../types/player';
import { PlayerMatchExtended } from './matchServices';

interface PlayerStatistics {
  player_id: string;
  player_name: string;
  team_id: string;
  team_name: string;
  matches_played: number;
  total_points: number;
  average_points: number;
  win_percentage: number;
  [key: string]: any;
}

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
   * Get a player by ID using RPC function
   */
  async getPlayerById(id: string): Promise<Player | null> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_player_by_id', { p_player_id: id });
        
      if (error) throw error;
      // Return the first item since the function returns an array
      return Array.isArray(data) ? data[0] as Player : null;
    } catch (error) {
      console.error('Error fetching player by ID:', error);
      return null;
    }
  }

  /**
   * Save a player (create or update)
   */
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
   * Get player statistics from leaderboard materialized view
   */
  async getPlayerStatistics(playerId: string): Promise<PlayerStatistics | null> {
    const { data, error } = await this.supabase
      .from('leaderboard_view')
      .select('*')
      .eq('player_id', playerId)
      .single();

    if (error) {
      // PGRST116 with '0 rows' in details means no record was found, which is an expected scenario.
      if (error.code === 'PGRST116' && typeof error.details === 'string' && error.details.includes('0 rows')) {
        // console.info(`No statistics found for player ${playerId}. Returning null.`); // Optional: Log as info if needed
        return null;
      } else {
        // For other types of errors, log them.
        console.error('Error fetching player statistics:', error);
        return null;
      }
    }

    return data as PlayerStatistics;
  }

  /**
   * Get player match history with detailed information using player_matches_extended view
   */
  async getPlayerMatchHistory(playerId: string): Promise<PlayerMatchExtended[]> {
    const { data, error } = await this.supabase
      .from('player_matches_extended')
      .select('*')
      .eq('player_id', playerId)
      .order('date', { ascending: false });
      
    if (error) {
      console.error('Error fetching player match history:', error);
      return [];
    }
    
    return data as PlayerMatchExtended[];
  }

  /**
   * Get player's upcoming matches using player_matches_extended view
   */
  async getPlayerUpcomingMatches(playerId: string): Promise<PlayerMatchExtended[]> {
    try {
      // Get current date in YYYY-MM-DD format
      const today = new Date().toISOString().split('T')[0];
      
      //todo get player position:
      const { data: playerPosition, error: playerPositionError } = await this.supabase
        .from('team_players')
        .select('position')
        .eq('player_id', playerId)
        .single();
      
      if (playerPositionError) {
        console.error('Error fetching player position:', playerId, playerPositionError);
        return [];
      }
      
      if (!playerPosition) {
        console.error('Player position not found for player:', playerId);
        return [];
      }
      
      const playerPositionNumber = playerPosition.position;
      // Query the player_matches_extended view directly
      const { data, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .order('week_number', { ascending: true })  // Then by week number
        .limit(5);  // Limit to 5 matches

      if (error) {
        console.error('Error fetching upcoming matches:', error);
        return [];
      }

      if (!data || data.length === 0) {
        return [];
      }

      // If there are multiple pending matches, take the one with the lowest week number
      const pendingMatches = data.filter(match => match.status === 'pending');
      const matchesToReturn = pendingMatches.length > 0 
        ? [pendingMatches[0]]  // Take the first one (lowest week number due to ordering)
        : [data[0]];  // Fallback to the first match if no pending matches

      console.log('Matches to return:', matchesToReturn);
     

      
      return matchesToReturn.map(match => ({
        id: match.id,
        match_id: match.match_id,
        player_id: match.player_id,
        opponent_id: match.opponent_id,
        points: match.points || 0,
        gross_score: match.gross_score || null,
        net_score: match.net_score || null,
        nine_played: match.nine_played as 'front' | 'back' || 'front',
        opponent_gross_score: match.opponent_gross_score || null,
        opponent_net_score: match.opponent_net_score || null,
        opponent_points: match.opponent_points || 0,
        player_name: match.player_name || '',
        opponent_name: match.opponent_name || '',
        team_id: match.team_id || '', 
        team_name: match.team_name || '',
        opponent_team_id: match.opponent_team_id || '',
        opponent_team_name: match.opponent_team_name || '',
        position: playerPositionNumber || 0, 
        date: match.date,
        tee_time: match.tee_time || '',
        course_name: match.course_name || '',
        course_id: match.course_id || '',
        season_id: match.season_id || '',
        week_number: match.week_number || 0,
        player_index: match.player_index || 0,
        opponent_index: match.opponent_index || 0,
        status: match.status || 'scheduled',
      }));
    } catch (error) {
      console.error('Unexpected error in getPlayerUpcomingMatches:', error);
      return [];
    }
  }

  /**
   * Get players with search
   */
  async searchPlayers(query: string): Promise<Player[]> {
    try {
      const { data, error } = await this.supabase.rpc(
        'search_players',
        { search_term: query || '' }
      );
        
      if (error) throw error;
      return data as Player[];
    } catch (error) {
      console.error('Error searching players:', error);
      
      // Fallback to direct query if RPC fails
      if (!query || query.trim() === '') {
        return this.getAllPlayers();
      }

      const searchTerm = `%${query}%`;
      
      const { data, error: fallbackError } = await this.supabase
        .from('players')
        .select('*')
        .or(`name.ilike.${searchTerm},email.ilike.${searchTerm}`)
        .order('name');

      if (fallbackError) {
        console.error('Fallback player search failed:', fallbackError);
        return [];
      }

      return data as Player[];
    }
  }

  /**
   * Get season statistics for a player
   * @param playerId UUID of the player
   * @param seasonId UUID of the season
   */
  async getPlayerSeasonStatistics(playerId: string, seasonId: string): Promise<PlayerStatistics | null> {
    const { data, error } = await this.supabase
      .from('player_season_statistics')
      .select('*')
      .eq('player_id', playerId)
      .eq('season_id', seasonId)
      .single();
      
    if (error) {
      console.error('Error fetching player season statistics:', error);
      return null;
    }
    
    return data as PlayerStatistics;
  }

  /**
   * Calculate or refresh statistics for a player in a season
   * Uses the calculate_season_statistics database function
   */
  async refreshPlayerSeasonStatistics(playerId: string, seasonId: string): Promise<boolean> {
    try {
      const { error } = await this.supabase.rpc(
        'calculate_season_statistics',
        { 
          p_season_id: seasonId,
          p_player_id: playerId 
        }
      );
        
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error refreshing player statistics:', error);
      return false;
    }
  }
  
  /**
   * Refresh all player statistics using the database function
   */
  async refreshAllPlayerStatistics(): Promise<boolean> {
    try {
      const { error } = await this.supabase.rpc('refresh_all_statistics');
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error refreshing all player statistics:', error);
      return false;
    }
  }
  
  /**
   * Get players and their latest statistics from the leaderboard view
   */
  async getPlayersLeaderboard(): Promise<PlayerStatistics[]> {
    const { data, error } = await this.supabase
      .from('leaderboard_view')
      .select('*')
      .order('total_points', { ascending: false });
      
    if (error) {
      console.error('Error fetching players leaderboard:', error);
      return [];
    }
    
    return data as PlayerStatistics[];
  }
}
