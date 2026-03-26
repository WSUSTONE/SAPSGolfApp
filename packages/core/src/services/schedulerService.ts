
import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';

export class SchedulerService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  public async populateUpcomingWeekMatches(weekNumber: number) {
    console.log(`Running populate_player_matches_for_week for week ${weekNumber}...`);
    try {
      const { data, error } = await this.supabase.rpc('populate_player_matches_for_week', {
        p_week_number: weekNumber,
      });

      if (error) {
        console.error('Error populating player matches for week:', error);
        throw error;
      }

      console.log(`Successfully populated player matches for week ${weekNumber}`);
      return { success: true, data };
    } catch (error) {
      console.error('Failed to populate player matches:', error);
      return { success: false, error };
    } 
  }
}