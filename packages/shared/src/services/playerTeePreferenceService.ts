import { SupabaseClient } from '@supabase/supabase-js';

export interface PlayerTeeEligibilityInfo {
  current_age: number | null;
  years_until_white_tee: number | null;
  years_until_yellow_tee: number | null;
  eligible_for_white: boolean;
  eligible_for_yellow: boolean;
  current_preference: string | null;
  current_preference_tee_id: string | null;
  uses_age_adjusted: boolean;
  preference_locked: boolean;
}

export interface TeePreferenceUpdate {
  preferred_tee_id: string | null;
  use_age_adjusted_tee: boolean;
}

export interface AvailableTeeOption {
  tee_id: string;
  tee_name: string;
  slope: number;
  rating: number;
  label: string;
  description: string;
  is_default_for_position: boolean;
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
        p_preferred_tee_id: preference.preferred_tee_id,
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
            current_preference_tee_id: null,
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
      return `Age ${age} - Eligible for Grey (Senior) tees`;
    } else if (eligibilityInfo.eligible_for_white) {
      const yearsToYellow = eligibilityInfo.years_until_yellow_tee;
      return `Age ${age} - Eligible for Blue tees (${yearsToYellow} years until Grey)`;
    } else {
      const yearsToWhite = eligibilityInfo.years_until_white_tee;
      return `Age ${age} - ${yearsToWhite} years until Blue tees`;
    }
  }

  /**
   * Helper function to get available tee options for a player
   */
  async getAvailableTeeOptions(
    playerId: string,
    seasonId: string,
    position: number
  ): Promise<AvailableTeeOption[]> {
    const options: AvailableTeeOption[] = [];
    
    try {
      // Get season tee mappings for the player's position group
      let positionGroup: number;
      if (position <= 3) {
        positionGroup = 1; // Positions 1-3
      } else if (position <= 6) {
        positionGroup = 2; // Positions 4-6
      } else {
        positionGroup = 3; // Seniors/Forward tees
      }
      
      const { data: mappings } = await this.supabase
        .from('season_tee_mappings')
        .select(`
          tee_id,
          tees!inner(name, slope, rating),
          position_group
        `)
        .eq('season_id', seasonId)
        .eq('position_group', positionGroup);
        
      // Get tee details separately since innerJoin is not available
      const mappingIds = mappings?.map(m => m.tee_id) || [];
      let teeDetails: any[] = [];
      
      if (mappingIds.length > 0) {
        const { data: tees } = await this.supabase
          .from('tees')
          .select('id, name, slope, rating')
          .in('id', mappingIds);
        teeDetails = tees || [];
      }

      if (mappings && mappings.length > 0) {
        // Add all available tees for this position group
        for (const mapping of mappings) {
          const teeDetail = teeDetails.find(t => t.id === mapping.tee_id);
          
          if (teeDetail) {
            // Determine if this is the default tee (first one or based on slope)
            const isDefault = mapping.position_group === 1 
              ? teeDetail.name === 'BURGUNDY'  // Default for position 1
              : mapping.position_group === 2 
                ? teeDetail.name === 'BLUE'     // Default for position 2
                : teeDetail.name === 'GREY';    // Default for position 3
            
            options.push({
              tee_id: mapping.tee_id,
              tee_name: teeDetail.name,
              slope: teeDetail.slope,
              rating: teeDetail.rating,
              label: `${teeDetail.name}${isDefault ? ' (Default)' : ''}`,
              description: `Available for positions ${
                mapping.position_group === 1 ? '1-3' : 
                mapping.position_group === 2 ? '4-6' : 
                'Seniors/Forward'
              }`,
              is_default_for_position: isDefault
            });
          }
        }
      }

      // Get player's current age-adjusted preference if eligible
      const eligibilityInfo = await this.getPlayerTeeEligibilityInfo(playerId, seasonId);
      
      if (eligibilityInfo?.uses_age_adjusted && eligibilityInfo?.current_preference_tee_id) {
        // Get details of current preference tee
        const { data: currentTee } = await this.supabase
          .from('tees')
          .select('id, name, slope, rating')
          .eq('id', eligibilityInfo.current_preference_tee_id)
          .single();
          
        if (currentTee && !options.find(opt => opt.tee_id === currentTee.id)) {
          options.push({
            tee_id: currentTee.id,
            tee_name: currentTee.name,
            slope: currentTee.slope,
            rating: currentTee.rating,
            label: `${currentTee.name} (Age-adjusted preference)`,
            description: 'Age-eligible tee based on player preference',
            is_default_for_position: false
          });
        }
      }

    } catch (error) {
      console.error('Error getting available tee options:', error);
    }

    return options;
  }
}
