import { SupabaseClient } from '@supabase/supabase-js';

export interface AgeOverrideInfo {
  course_id: string;
  course_name: string;
  tee_id: string;
  tee_name: string;
  min_age: number;
  eligible: boolean;
  years_until: number | null;
}

export interface PlayerTeeEligibilityInfo {
  current_age: number | null;
  eligible_age_overrides: AgeOverrideInfo[];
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
      const { data, error } = await (this.supabase as any).rpc('update_player_tee_preference', {
        p_player_id: playerId,
        p_season_id: seasonId,
        p_preferred_tee_id: preference.preferred_tee_id || null,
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
          preferred_tee_id,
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
          preferred_tee_name: pref.preferred_tee_name || ((pref as any).preferred_tee_id ? 'Custom tee' : ''),
          use_age_adjusted_tee: pref.use_age_adjusted_tee,
          is_locked: pref.is_locked,
          eligibility_info: eligibilityInfo || {
            current_age: null,
            eligible_age_overrides: [],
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
    const overrides = eligibilityInfo.eligible_age_overrides || [];

    if (overrides.length === 0) {
      return `Age ${age} - No age-based tee overrides configured`;
    }

    const eligible = overrides
      .filter((o: any) => o.eligible && (o.tier === 'senior' || o.min_age >= 70))
      .sort((a, b) => a.min_age - b.min_age);

    if (eligible.length > 0) {
      const details = eligible
        .map(o => `${o.min_age}+ (${o.tee_name})`)
        .join(', ');
      return `Age ${age} - Eligible overrides: ${details}`;
    }

    const nextOverride = overrides
      .filter(o => o.years_until != null)
      .sort((a, b) => (a.years_until as number) - (b.years_until as number))[0];

    if (nextOverride && nextOverride.years_until != null) {
      const years = Math.max(0, nextOverride.years_until);
      return `Age ${age} - ${years} year${years === 1 ? '' : 's'} until ${nextOverride.min_age}+ override (${nextOverride.tee_name})`;
    }

    return `Age ${age} - No age-based overrides currently available`;
  }

  /**
   * Helper function to get available tee options for a player
   * @param adminOverride When true, always includes senior/forward tees regardless of player age
   */
  async getAvailableTeeOptions(
    playerId: string,
    seasonId: string,
    position: number,
    adminOverride: boolean = false
  ): Promise<AvailableTeeOption[]> {
    const options: AvailableTeeOption[] = [];
    const addedTeeNames = new Set<string>();
    const eligibilityInfo = await this.getPlayerTeeEligibilityInfo(playerId, seasonId);
    const currentAge = eligibilityInfo?.current_age ?? null;
    const canUseSeniorTees = adminOverride || (currentAge != null && currentAge >= 70);
    
    try {
      // Determine position group
      const positionGroup = position <= 3 ? 1 : 2;
      const preferredGroupLabel = positionGroup === 1 ? '1-3' : '4-6';
      
      // Get the default tee for this position group
      const { data: mappings } = await this.supabase
        .from('season_tee_mappings')
        .select('tee_id, position_group')
        .eq('season_id', seasonId)
        .eq('position_group', positionGroup);

      // Get forward (group 2) and senior (group 3) tee mappings for age-adjusted selections
      const { data: forwardMappings } = await this.supabase
        .from('season_tee_mappings')
        .select('tee_id')
        .eq('season_id', seasonId)
        .eq('position_group', 2);

      const { data: seniorMappings } = await this.supabase
        .from('season_tee_mappings')
        .select('tee_id')
        .eq('season_id', seasonId)
        .eq('position_group', 3);
        
      // Get tee details for mapped tees
      const mappingIds = mappings?.map(m => m.tee_id) || [];
      const forwardMappingIds = forwardMappings?.map(m => m.tee_id) || [];
      const seniorMappingIds = seniorMappings?.map(m => m.tee_id) || [];
      
      if (mappingIds.length > 0) {
        const { data: tees } = await this.supabase
          .from('tees')
          .select('id, name, slope, rating')
          .in('id', mappingIds);

        for (const tee of tees || []) {
          if (!addedTeeNames.has(tee.name)) {
            addedTeeNames.add(tee.name);
            options.push({
              tee_id: tee.id,
              tee_name: tee.name,
              slope: tee.slope,
              rating: tee.rating,
              label: `${tee.name} (Default for positions ${preferredGroupLabel})`,
              description: `Position group ${positionGroup} tee`,
              is_default_for_position: true
            });
          }
        }
      }

      // Age 60+ can select forward tees (group 2 / Light Blue)
      const canUseForwardTees = adminOverride || (currentAge != null && currentAge >= 60);
      if (canUseForwardTees && forwardMappingIds.length > 0) {
        const { data: forwardTees } = await this.supabase
          .from('tees')
          .select('id, name, slope, rating')
          .in('id', forwardMappingIds);

        for (const tee of forwardTees || []) {
          if (!addedTeeNames.has(tee.name)) {
            addedTeeNames.add(tee.name);
            const ageLabel = currentAge && currentAge >= 70 ? 'Light Blue (60+ option)' : 'Light Blue (60+)';
            options.push({
              tee_id: tee.id,
              tee_name: tee.name,
              slope: tee.slope,
              rating: tee.rating,
              label: `${tee.name} (${ageLabel})`,
              description: currentAge && currentAge >= 70 
                ? 'Forward tee option available at age 60+' 
                : 'Forward tee available at age 60+',
              is_default_for_position: false
            });
          }
        }
      }

      // Age 70+ can also select senior tees (group 3 / Grey)
      if (canUseSeniorTees && seniorMappingIds.length > 0) {
        const { data: seniorTees } = await this.supabase
          .from('tees')
          .select('id, name, slope, rating')
          .in('id', seniorMappingIds);

        for (const tee of seniorTees || []) {
          if (!addedTeeNames.has(tee.name)) {
            addedTeeNames.add(tee.name);
            options.push({
              tee_id: tee.id,
              tee_name: tee.name,
              slope: tee.slope,
              rating: tee.rating,
              label: `${tee.name} (Grey - 70+ senior option)`,
              description: 'Most forward tee option for age 70+',
              is_default_for_position: false
            });
          }
        }
      }

      // Get age-eligible tees from eligibility info
      if (eligibilityInfo) {
        // Include both forward (60+) and senior (70+) tees as selectable options.
        // Players 60-69 can select forward tees (group 2).
        // Players 70+ can select both forward (group 2) and senior (group 3) tees.
        const eligibleOverrides = (eligibilityInfo.eligible_age_overrides || []).filter(
          (o: any) => {
            // Must be eligible based on age
            if (!adminOverride && !o.eligible) return false;
            // Include forward (60+) and senior (70+) options
            return o.tier === 'forward' || o.tier === 'senior' || o.min_age >= 60;
          }
        );
        
        for (const override of eligibleOverrides) {
          if (!addedTeeNames.has(override.tee_name)) {
            addedTeeNames.add(override.tee_name);
            options.push({
              tee_id: override.tee_id,
              tee_name: override.tee_name,
              slope: 0,
              rating: 0,
              label: `${override.tee_name} (Age ${override.min_age}+)`,
              description: `Available at ${override.course_name}`,
              is_default_for_position: false
            });
          }
        }

        // Also include current preference tee if set and not already listed
        if (eligibilityInfo.current_preference_tee_id) {
          const { data: currentTee } = await this.supabase
            .from('tees')
            .select('id, name, slope, rating')
            .eq('id', eligibilityInfo.current_preference_tee_id)
            .single();
            
          if (currentTee && !addedTeeNames.has(currentTee.name)) {
            addedTeeNames.add(currentTee.name);
            options.push({
              tee_id: currentTee.id,
              tee_name: currentTee.name,
              slope: currentTee.slope,
              rating: currentTee.rating,
              label: `${currentTee.name} (Current preference)`,
              description: 'Currently selected tee',
              is_default_for_position: false
            });
          }
        }
      }

    } catch (error) {
      console.error('Error getting available tee options:', error);
    }

    return options;
  }
}
