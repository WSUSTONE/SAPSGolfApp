import { SupabaseClient } from '@supabase/supabase-js';

import { ServiceFactory } from './serviceFactory';
import { Player } from '../types/player';
import { InProgressMatch, UpcomingMatch, CompletedMatch } from '../types/matchInterfaces';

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

  async getPlayersByTeamId(teamId: string): Promise<Player[]> {
    const { data: teamPlayers, error: teamPlayersError } = await this.supabase
      .from('team_players')
      .select('player_id')
      .eq('team_id', teamId);

    if (teamPlayersError) {
      console.error('Error fetching team players:', teamPlayersError);
      return [];
    }

    if (!teamPlayers) {
      return [];
    }

    const playerIds = teamPlayers.map(tp => tp.player_id);

    const { data: players, error: playersError } = await this.supabase
      .from('players')
      .select('*')
      .in('id', playerIds);

    if (playersError) {
      console.error('Error fetching players:', playersError);
      return [];
    }

    return players || [];
  }

  private supabase: SupabaseClient;
  private factory: ServiceFactory;
  constructor(supabaseClient: SupabaseClient, factory: ServiceFactory) {
    this.supabase = supabaseClient;
    this.factory = factory;
  }

  /**
   * Get all players
   */
  async getAllPlayers(): Promise<Player[]> {
    const { data, error } = await this.supabase.rpc('get_all_players');

    if (error) {
      console.error('Error fetching players:', error);
      return [];
    }

    return data || [];
  }

  /**
   * Get active players
   */
  async getActivePlayers(): Promise<Player[]> {
    const { data, error } = await this.supabase.rpc('get_active_players');

    if (error) {
      console.error('Error fetching active players:', error);
      return [];
    }

    return data || [];
  }

  /**
   * Get a player by ID using RPC function
   */
  async getPlayerById(id: string): Promise<Player | null> {
    try {
      // Prefer direct table read to avoid stale RPC schemas/legacy fields.
      const { data: directData, error: directError } = await this.supabase
        .from('players')
        .select('*')
        .eq('id', id)
        .single();

      if (!directError && directData) {
        return directData as Player;
      }

      // Fallback for environments still relying on legacy RPC behavior.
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
          year_joined: player.year_joined,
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
          year_joined: player.year_joined,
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
      .from('player_season_statistics')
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
  async getPlayerMatchHistory(playerId: string): Promise<CompletedMatch[]> {
    try {
      // Get all player matches and filter for completed status
      const matchesService = this.factory.getMatchesService();
      const playerMatches = await matchesService.getPlayerMatchesByPlayerId(playerId);
      return playerMatches
        .filter(match => match.status === 'completed')
        .map(match => match as unknown as CompletedMatch);
    } catch (error) {
      console.error('Unexpected error in getPlayerMatchHistory:', error);
      return [];
    }
  }

  async getPlayerInProgressMatch(playerId: string): Promise<InProgressMatch | null> {
    try {
      // Get player matches and find one with in_progress status
      const matchesService = this.factory.getMatchesService();
      const playerMatches = await matchesService.getPlayerMatchesByPlayerId(playerId);
      const inProgressMatch = playerMatches.find(match => match.status === 'in_progress');
      return inProgressMatch ? (inProgressMatch as unknown as InProgressMatch) : null;
    } catch (error) {
      console.error('Unexpected error in getPlayerInProgressMatch:', error);
      return null;
    }
  }
  /**
   * Get player's upcoming matches using player_matches_extended view
   */
  async getPlayerUpcomingMatches(playerId: string): Promise<UpcomingMatch[]> {
    try {
      // Get all player matches and filter for scheduled status
      const matchesService = this.factory.getMatchesService();
      const playerMatches = await matchesService.getPlayerMatchesByPlayerId(playerId);
      return playerMatches
        .filter(match => match.status === 'scheduled')
        .map(match => match as unknown as UpcomingMatch);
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
