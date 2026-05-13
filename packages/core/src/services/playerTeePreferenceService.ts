import { SupabaseClient } from '@supabase/supabase-js';

export interface AgeOverrideInfo {
  course_id: string;
  course_name: string;
  tee_id: string;
  tee_name: string;
  min_age: number;
  eligible: boolean;
  years_until: number | null;
  position_group: number;
}

export interface PlayerTeeEligibilityInfo {
  current_age: number | null;
  eligible_age_overrides: AgeOverrideInfo[];
  current_preference: string | null;
  current_preference_tee_id: string | null;
  current_preference_position_group: number | null;
  uses_age_adjusted: boolean;
  preference_locked: boolean;
}

export interface TeePreferenceUpdate {
  preferred_position_group: number | null;
  use_age_adjusted_tee: boolean;
}

export interface AvailableTeeOption {
  tee_id: string;
  tee_name: string;
  position_group: number | null;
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
        p_preferred_tee_id: null,
        p_use_age_adjusted_tee: preference.use_age_adjusted_tee,
        p_admin_override: adminOverride,
        p_preferred_position_group: preference.preferred_position_group ?? null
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
            current_preference_position_group: null,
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
    const eligibilityInfo = await this.getPlayerTeeEligibilityInfo(playerId, seasonId);
    const currentAge = eligibilityInfo?.current_age ?? null;

    try {
      // Determine the player's default position group (1 or 2)
      const positionGroup = position <= 3 ? 1 : 2;
      const positionGroupLabel = positionGroup === 1 ? '1-3' : '4-6';

      // ── Fetch one representative tee per group from season_tee_mappings ──
      // We join tees to get the name; DISTINCT ON group gives one row per group.
      // Slope/rating intentionally omitted for age-adjusted options because they
      // differ per course — the group is course-agnostic.
      const { data: groupRows } = await this.supabase
        .from('season_tee_mappings')
        .select('position_group, tee_id, tees(id, name, slope, rating)')
        .eq('season_id', seasonId)
        .in('position_group', [positionGroup, 2, 3])
        .order('position_group');

      // Deduplicate: one entry per position_group (first row wins)
      const seenGroups = new Set<number>();
      const groupMap = new Map<number, { tee_id: string; tee_name: string; slope: number; rating: number }>();

      for (const row of groupRows || []) {
        const grp = row.position_group as number;
        if (!seenGroups.has(grp)) {
          seenGroups.add(grp);
          const tee = row.tees as any;
          groupMap.set(grp, {
            tee_id: tee?.id ?? row.tee_id,
            tee_name: tee?.name ?? '',
            slope: tee?.slope ?? 0,
            rating: tee?.rating ?? 0,
          });
        }
      }

      // ── Default position tee ──
      const defaultTee = groupMap.get(positionGroup);
      if (defaultTee) {
        options.push({
          tee_id: defaultTee.tee_id,
          tee_name: defaultTee.tee_name,
          position_group: positionGroup,
          slope: defaultTee.slope,
          rating: defaultTee.rating,
          label: `${defaultTee.tee_name} (Default for positions ${positionGroupLabel})`,
          description: `Position group ${positionGroup} tee`,
          is_default_for_position: true,
        });
      }

      // ── Group 2: forward / Light Blue (age 60+) ──
      // Always shown for eligible players regardless of their default position group,
      // so players who bounce between positions can explicitly confirm their tee choice.
      const canUseForwardTees = adminOverride || (currentAge != null && currentAge >= 60);
      const forwardTee = groupMap.get(2);
      if (canUseForwardTees && forwardTee) {
        const isDefault = positionGroup === 2;
        const ageLabel = isDefault ? 'Default Tees' : 'Light Blue Tees';
        options.push({
          tee_id: forwardTee.tee_id,
          tee_name: forwardTee.tee_name,
          position_group: 2,
          slope: 0,
          rating: 0,
          label: `${forwardTee.tee_name} ${ageLabel}`,
          description: 'Applies at all courses this season',
          is_default_for_position: false,
        });
      }

      // ── Group 3: Grey tees (age 70+) ──
      const canUseGreyTees = adminOverride || (currentAge != null && currentAge >= 70);
      const greyTee = groupMap.get(3);
      if (canUseGreyTees && greyTee) {
        options.push({
          tee_id: greyTee.tee_id,
          tee_name: greyTee.tee_name,
          position_group: 3,
          slope: 0,
          rating: 0,
          label: `${greyTee.tee_name} Grey Tees`,
          description: 'Applies at all courses this season',
          is_default_for_position: false,
        });
      }

    } catch (error) {
      console.error('Error getting available tee options:', error);
    }

    return options;
  }
}
