import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { PlayerRepository } from './playerRepository';
import { ServiceFactory } from './serviceFactory';
import { Season } from '../types/team'; // Import canonical Season type
import { CompletedMatch } from '../types/matchInterfaces';

/**
 * Player profile information
 */
export interface PlayerProfile {
  id: string;
  name: string;
  email?: string;
  phone?: string | null;
  date_of_birth?: string | null;
  index?: number;
  year_joined?: number | null;
  is_active?: boolean;
  discord_handle?: string | null;
  profile_photo_url?: string | null;
  tee_time_preference?: 'dont_care' | 'before_4pm' | 'after_4pm' | 'other' | null;
  tee_time_preference_note?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/**
 * Player season statistics
 */
export interface PlayerSeasonStats {
  player_id: string;
  player_name: string;
  matches_played: number;
  matches_won?: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score?: number;
  low_net_score?: number;
  position: number;
  season_id: string;
  season_name?: string;
}

/**
 * Aggregated player data structure
 */
export interface PlayerDetailsData {
  profile: PlayerProfile | null;
  currentSeasonStats: PlayerSeasonStats | null;
  seasonStats: PlayerSeasonStats | null;
  matchHistory: CompletedMatch[];
  seasons: Season[];
  selectedSeason: string | null;
}

/**
 * Optimized service for player details
 * Using database views and efficient queries
 */
export class PlayerService {
  private supabase: SupabaseClient<Database>;
  private playerRepository: PlayerRepository;

  constructor(supabaseClient: SupabaseClient<Database>, factory: ServiceFactory) {
    this.supabase = supabaseClient;
    this.playerRepository = factory.getPlayerRepository();
  }

  /**
   * Get player profile information
   */
  async getPlayerProfile(playerId: string): Promise<PlayerProfile | null> {
    try {
      if (!playerId) {
        throw new Error('Player ID is required');
      }

      const data = await this.playerRepository.getPlayerById(playerId);
      return data as PlayerProfile | null;
    } catch (error) {
      console.error('Error fetching player profile:', error);
      return null;
    }
  }

  /**
   * Get list of all seasons
   */
  async getSeasons(): Promise<Season[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_all_seasons');

      if (error) throw error;
      return data as Season[] || [];
    } catch (error) {
      console.error('Error fetching seasons:', error);
      return [];
    }
  }

  /**
   * Get current active season
   */
  async getCurrentSeason(): Promise<Season | null> {
    try {
      const seasons = await this.getSeasons();
      const activeSeason = seasons.find(s => s.is_active);
      return activeSeason || null;
    } catch (error) {
      console.error('Error fetching current season:', error);
      return null;
    }
  }

  /**
   * Get player statistics for a specific season
   */
  async getPlayerSeasonStats(playerId: string, seasonId: string): Promise<PlayerSeasonStats | null> {
    try {
      if (!playerId || !seasonId) return null;

      const playerStats = this.playerRepository.getPlayerStatistics(playerId);
      if (!playerStats) {
        return null;
      }
      
      const playerMatches = await this.playerRepository.getPlayerMatchHistory(playerId);       

      if (playerMatches && playerMatches.length > 0) {
        // Calculate basic stats from matches
        let matchesWon = 0
        playerMatches.forEach(match => {
          if(match.player_points && match.player_points > 6){
            matchesWon++;
          }
        })
        const totalPoints = playerMatches.reduce((sum, match) => sum + (match.player_points || 0), 0);
        const totalGross = playerMatches.reduce((sum, match) => sum + (match.player_gross_score || 0), 0);
        const totalNet = playerMatches.reduce((sum, match) => sum + (match.player_net_score || 0), 0); 

        return {
          player_id: playerId,
          player_name: playerMatches[0].player_name || 'Unknown Player',
          matches_played: playerMatches.length,
          matches_won: matchesWon,
          total_points: totalPoints,
          average_points: totalPoints / playerMatches.length,
          average_gross_score: totalGross / playerMatches.length,
          average_net_score: totalNet / playerMatches.length,
          low_gross_score: Math.min(...playerMatches.map(m => m.player_gross_score || 100)),
          low_net_score: Math.min(...playerMatches.map(m => m.player_net_score || 100)),
          position: playerMatches[0].position || 0,
          season_id: seasonId
        };
      }else{
        return null;
      }
    } catch (error) {
      console.error('Error fetching player season stats:', error);
      return null;
    }
  }

  /**
   * Get current season player stats
   */
  async getCurrentSeasonStats(playerId: string): Promise<PlayerSeasonStats | null> {
    try {
      if (!playerId) return null;

      const currentSeason = await this.getCurrentSeason();
      if (!currentSeason) return null;

      return this.getPlayerSeasonStats(playerId, currentSeason.id);
    } catch (error) {
      console.error('Error fetching current season stats:', error);
      return null;
    }
  }

  /**
   * Get player match history for a specific season
   */
  async getPlayerMatchHistory(playerId: string): Promise<CompletedMatch[]> {
    try {
      const playerHistory = await this.playerRepository.getPlayerMatchHistory(playerId);
      return playerHistory as CompletedMatch[];
    } catch (error) {
      console.error('Error fetching player match history:', error);
      return [];
    }
  }

  /**
   * Update player information
   */
  async updatePlayer(
    playerId: string, 
    updates: Partial<Omit<PlayerProfile, 'id' | 'created_at' | 'updated_at'>>
  ): Promise<{ success: boolean; data?: PlayerProfile; error?: any }> {
    try {
      if (!playerId) {
        throw new Error('Player ID is required');
      }

      const { data, error } = await this.supabase
        .from('players')
        .update({
          ...updates,
          updated_at: new Date().toISOString()
        })
        .eq('id', playerId)
        .select()
        .single();

      if (error) {
        console.error('Error updating player:', error);
        return { success: false, error };
      }

      return { success: true, data: data as PlayerProfile };
    } catch (error) {
      console.error('Error updating player:', error);
      return { success: false, error };
    }
  }

  /**
   * Create a new player
   */
  async createPlayer(
    playerData: Omit<PlayerProfile, 'id' | 'created_at' | 'updated_at'>
  ): Promise<{ success: boolean; data?: PlayerProfile; error?: any }> {
    try {
      const { data, error } = await this.supabase
        .from('players')
        .insert([{
          ...playerData,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }] as any)
        .select()
        .single();

      if (error) {
        console.error('Error creating player:', error);
        return { success: false, error };
      }

      return { success: true, data: data as PlayerProfile };
    } catch (error) {
      console.error('Error creating player:', error);
      return { success: false, error };
    }
  }

  /**
   * Get all player details data in a single call
   */
  async getPlayerDetailsData(playerId: string, seasonId?: string): Promise<PlayerDetailsData> {
    try {
      if (!playerId) {
        throw new Error('Player ID is required');
      }

      // Get seasons and current season first
      const [allSeasons, currentSeason] = await Promise.all([
        this.getSeasons(),
        this.getCurrentSeason()
      ]);

      // Use provided seasonId or fallback to current season
      const selectedSeasonId = seasonId || currentSeason?.id || null;

      // In parallel, get player profile, stats, and match history
      const [
        profile,
        currentSeasonStats,
        seasonStats,
        matchHistory
      ] = await Promise.all([
        this.getPlayerProfile(playerId),
        currentSeason ? this.getCurrentSeasonStats(playerId) : null,
        selectedSeasonId ? this.getPlayerSeasonStats(playerId, selectedSeasonId) : null,
        this.getPlayerMatchHistory(playerId)
      ]);

      return {
        profile,
        currentSeasonStats,
        seasonStats,
        matchHistory,
        seasons: allSeasons,
        selectedSeason: selectedSeasonId
      };
    } catch (error: any) {
      console.error('Error getting player details data:', error);
      throw error;
    }
  }
}
