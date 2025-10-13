import { SupabaseClient } from '@supabase/supabase-js';

export interface PlayerTeeEligibilityInfo {
  current_age: number | null;
  years_until_white_tee: number | null;
  years_until_yellow_tee: number | null;
  eligible_for_white: boolean;
  eligible_for_yellow: boolean;
  current_preference: string | null;
  uses_age_adjusted: boolean;
  preference_locked: boolean;
}

export interface TeePreferenceUpdate {
  preferred_tee_name: 'Blue' | 'White' | 'Yellow';
  use_age_adjusted_tee: boolean;
}

/**
 * Service for managing player tee preferences based on age eligibility
 */
export class PlayerTeePreferenceService {
  constructor(private supabase: SupabaseClient) {}

  /**
   * Get player's tee eligibility information including age, years until eligibility, and current preferences
   */
  async getPlayerTeeEligibilityInfo(
    playerId: string, 
    seasonId?: string
  ): Promise<PlayerTeeEligibilityInfo | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_player_tee_eligibility_info', {
        p_player_id: playerId,
        p_season_id: seasonId || null
      });

      if (error) {
        console.error('Error getting player tee eligibility info:', error);
        return null;
      }

      return data && data.length > 0 ? data[0] : null;
    } catch (error) {
      console.error('Error in getPlayerTeeEligibilityInfo:', error);
      return null;
    }
  }

  /**
   * Update player's tee preference for a season
   */
  async updatePlayerTeePreference(
    playerId: string,
    seasonId: string,
    preference: TeePreferenceUpdate,
    adminOverride: boolean = false
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('update_player_tee_preference', {
        p_player_id: playerId,
        p_season_id: seasonId,
        p_preferred_tee_name: preference.preferred_tee_name,
        p_use_age_adjusted_tee: preference.use_age_adjusted_tee,
        p_admin_override: adminOverride
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Get the actual tee ID that a player should use for a specific match
   */
  async getPlayerTeeForMatch(
    playerId: string,
    seasonId: string,
    courseId: string,
    position: number
  ): Promise<string | null> {
    try {
      const { data, error } = await this.supabase.rpc('get_player_tee_for_match', {
        p_player_id: playerId,
        p_season_id: seasonId,
        p_course_id: courseId,
        p_position: position
      });

      if (error) {
        console.error('Error getting player tee for match:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error in getPlayerTeeForMatch:', error);
      return null;
    }
  }

  /**
   * Lock all tee preferences for a season (called when season starts)
   */
  async lockTeePreferencesForSeason(seasonId: string): Promise<{ success: boolean; lockedCount?: number; error?: string }> {
    try {
      const { data, error } = await this.supabase.rpc('lock_tee_preferences_for_season', {
        p_season_id: seasonId
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return { success: true, lockedCount: data };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Get all players' tee preferences for a season (admin function)
   */
  async getSeasonTeePreferences(seasonId: string): Promise<Array<{
    player_id: string;
    player_name: string;
    preferred_tee_name: string;
    use_age_adjusted_tee: boolean;
    is_locked: boolean;
    eligibility_info: PlayerTeeEligibilityInfo;
  }> | null> {
    try {
      // Get all players with their preferences
      const { data: preferences, error: prefError } = await this.supabase
        .from('player_season_tee_preferences')
        .select(`
          player_id,
          preferred_tee_name,
          use_age_adjusted_tee,
          is_locked,
          players!inner (
            name
          )
        `)
        .eq('season_id', seasonId);

      if (prefError) {
        console.error('Error getting season tee preferences:', prefError);
        return null;
      }

      // Get eligibility info for each player
      const result = [];
      for (const pref of preferences || []) {
        const eligibilityInfo = await this.getPlayerTeeEligibilityInfo(pref.player_id, seasonId);
        
        result.push({
          player_id: pref.player_id,
          player_name: (pref.players as any).name,
          preferred_tee_name: pref.preferred_tee_name,
          use_age_adjusted_tee: pref.use_age_adjusted_tee,
          is_locked: pref.is_locked,
          eligibility_info: eligibilityInfo || {
            current_age: null,
            years_until_white_tee: null,
            years_until_yellow_tee: null,
            eligible_for_white: false,
            eligible_for_yellow: false,
            current_preference: null,
            uses_age_adjusted: false,
            preference_locked: false
          }
        });
      }

      return result;
    } catch (error) {
      console.error('Error in getSeasonTeePreferences:', error);
      return null;
    }
  }

  /**
   * Helper function to get tee eligibility display text
   */
  getTeeEligibilityDisplayText(eligibilityInfo: PlayerTeeEligibilityInfo): string {
    if (!eligibilityInfo.current_age) {
      return 'Age not available';
    }

    const age = eligibilityInfo.current_age;
    
    if (eligibilityInfo.eligible_for_yellow) {
      return `Age ${age} - Eligible for Yellow tees`;
    } else if (eligibilityInfo.eligible_for_white) {
      const yearsToYellow = eligibilityInfo.years_until_yellow_tee;
      return `Age ${age} - Eligible for White tees (${yearsToYellow} years until Yellow)`;
    } else {
      const yearsToWhite = eligibilityInfo.years_until_white_tee;
      return `Age ${age} - ${yearsToWhite} years until White tees`;
    }
  }

  /**
   * Helper function to get available tee options for a player
   */
  getAvailableTeeOptions(eligibilityInfo: PlayerTeeEligibilityInfo, position: number): Array<{
    value: 'Blue' | 'White' | 'Yellow';
    label: string;
    description: string;
  }> {
    const options: Array<{
      value: 'Blue' | 'White' | 'Yellow';
      label: string;
      description: string;
    }> = [];
    
    // Position-based default
    const defaultTee = position <= 3 ? 'Blue' as const : 'White' as const;
    options.push({
      value: defaultTee,
      label: `${defaultTee} (Default for position ${position})`,
      description: `Standard tee for positions ${position <= 3 ? '1-3' : '4-6'}`
    });

    // Age-based options
    if (eligibilityInfo.eligible_for_white && defaultTee !== 'White') {
      options.push({
        value: 'White' as const,
        label: 'White (Age 60+)',
        description: 'Available due to age eligibility'
      });
    }

    if (eligibilityInfo.eligible_for_yellow) {
      options.push({
        value: 'Yellow' as const,
        label: 'Yellow (Age 70+)',
        description: 'Available due to age eligibility'
      });
    }

    return options;
  }
}
