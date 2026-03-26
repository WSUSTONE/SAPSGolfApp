import { SupabaseClient } from '@supabase/supabase-js';
import { Season, SeasonType } from '../types/season';

export class SeasonService {
  constructor(private supabase: SupabaseClient) {}

  /**
   * Get the active season for a specific season type
   * @param seasonType The type of season to get (team_based, individual, tournament)
   * @returns The active season of the specified type, or null if none exists
   */
  async getActiveSeasonByType(seasonType: SeasonType): Promise<Season | null> {
    try {
      const { data, error } = await this.supabase
        .rpc('get_active_season_by_type', { p_season_type: seasonType });

      if (error) {
        console.error(`Error getting active ${seasonType} season:`, error);
        return null;
      }

      return data && data.length > 0 ? data[0] : null;
    } catch (error) {
      console.error(`Error in getActiveSeasonByType(${seasonType}):`, error);
      return null;
    }
  }

  /**
   * Get all currently active seasons (one per type)
   * @returns Array of active seasons, grouped by type
   */
  async getAllActiveSeasons(): Promise<Season[]> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .order('season_type', { ascending: true });

      if (error) {
        console.error('Error getting all active seasons:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getAllActiveSeasons:', error);
      return [];
    }
  }

  /**
   * Safely activate a season (deactivates others of the same type)
   * @param seasonId The ID of the season to activate
   * @param seasonType The type of the season
   */
  async activateSeasonByType(seasonId: string, seasonType: SeasonType): Promise<{
    success: boolean;
    error?: string;
  }> {
    try {
      const { error } = await this.supabase
        .rpc('activate_season_by_type', {
          p_season_id: seasonId,
          p_season_type: seasonType
        });

      if (error) {
        console.error('Error activating season:', error);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error: any) {
      console.error('Error in activateSeasonByType:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Check if a season type has an active season
   * @param seasonType The season type to check
   * @returns True if there's an active season of this type
   */
  async hasActiveSeasonOfType(seasonType: SeasonType): Promise<boolean> {
    const activeSeason = await this.getActiveSeasonByType(seasonType);
    return activeSeason !== null;
  }
}
