import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { PlayerRepository } from './playerRepository';
import { Season } from '../types/team'; // Import canonical Season type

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
  years_active?: number | null;
  is_active?: boolean;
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
 * Player match history record
 */
export interface PlayerMatchHistory {
  match_id: string;
  date: string;
  course: string;
  opponent_name: string;
  gross_score: number;
  net_score: number;
  points: number;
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
  matchHistory: PlayerMatchHistory[];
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

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    this.playerRepository = new PlayerRepository(supabaseClient);
  }

  /**
   * Get player profile information
   */
  async getPlayerProfile(playerId: string): Promise<PlayerProfile | null> {
    try {
      if (!playerId) {
        throw new Error('Player ID is required');
      }

      const { data, error } = await this.supabase
        .from('players')
        .select('*')
        .eq('id', playerId)
        .single();

      if (error) throw error;
      return data || null;
    } catch (error) {
      console.error('Error fetching player profile:', error);
      return null;
    }
  }

  /**
   * Get list of all seasons
   */
  async getSeasons(): Promise<import('../types/team').Season[]> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .order('start_date', { ascending: false });

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching seasons:', error);
      return [];
    }
  }

  /**
   * Get current active season
   */
  async getCurrentSeason(): Promise<import('../types/team').Season | null> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      return data || null;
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

      // Try to get from player_season_statistics view first
      const { data, error } = await this.supabase
        .from('player_season_statistics')
        .select(`
          *,
          seasons!inner(name)
        `)
        .eq('player_id', playerId)
        .eq('season_id', seasonId)
        .single();

      if (error) {
        // If not found in the view, try to calculate basic stats from player_matches
        const { data: matches, error: matchesError } = await this.supabase
          .from('player_matches')
          .select(`
            id,
            player_id,
            gross_score,
            net_score,
            points,
            matches!inner(
              date,
              season_id
            )
          `)
          .eq('player_id', playerId)
          .eq('matches.season_id', seasonId);

        if (matchesError) throw matchesError;

        if (matches && matches.length > 0) {
          // Calculate basic stats from matches
          const totalPoints = matches.reduce((sum, match) => sum + (match.points || 0), 0);
          const totalGross = matches.reduce((sum, match) => sum + (match.gross_score || 0), 0);
          const totalNet = matches.reduce((sum, match) => sum + (match.net_score || 0), 0);
          
          const { data: player } = await this.supabase
            .from('players')
            .select('name')
            .eq('id', playerId)
            .single();

          return {
            player_id: playerId,
            player_name: player?.name || 'Unknown Player',
            matches_played: matches.length,
            matches_won: 0, // Cannot determine from basic data
            total_points: totalPoints,
            average_points: totalPoints / matches.length,
            average_gross_score: totalGross / matches.length,
            average_net_score: totalNet / matches.length,
            low_gross_score: Math.min(...matches.map(m => m.gross_score || 100)),
            low_net_score: Math.min(...matches.map(m => m.net_score || 100)),
            position: 0, // Cannot determine from basic data
            season_id: seasonId
          };
        }

        return null;
      }

      // Format and return the data with all required properties
      return {
        player_id: data.player_id || playerId,
        player_name: data.player_name || '',
        matches_played: data.matches_played || 0,
        matches_won: data.matches_won || 0,
        total_points: data.total_points || 0,
        average_points: data.average_points || 0,
        average_gross_score: data.average_gross_score || 0,
        average_net_score: data.average_net_score || 0,
        low_gross_score: data.low_gross_score || 0,
        low_net_score: data.low_net_score || 0,
        position: data.final_rank || 0,
        season_id: data.season_id || '',
        season_name: data.seasons?.name
      };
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
  async getPlayerMatchHistory(playerId: string, seasonId?: string, limit: number = 10): Promise<PlayerMatchHistory[]> {
    try {
      if (!playerId) return [];

      let query = this.supabase
        .from('player_matches_extended')
        .select(`
          match_id,
          date,
          course,
          opponent_name,
          gross_score,
          net_score,
          points,
          season_id,
          season_name
        `)
        .eq('player_id', playerId)
        .order('date', { ascending: false })
        .limit(limit);

      // Remove season_id filter since it doesn't exist in the view
      // Instead, we'll filter the results after fetching if needed
      const { data, error } = await query;

      if (error) {
        console.error('Error fetching match history:', error);
        return [];
      }

      if (!data) return [];

      // Type assertion to ensure we have the correct type
      const matches = data as unknown as PlayerMatchHistory[];
      
      // Filter by season if needed
      if (seasonId) {
        return matches.filter(match => match.season_id === seasonId);
      }

      return matches;
    } catch (error) {
      console.error('Error fetching player match history:', error);
      return [];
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
        this.getPlayerMatchHistory(playerId, selectedSeasonId || undefined)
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
