
// services/scheduler.service.ts
import { createClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // Make sure to use a service role key
);

export async function populateUpcomingWeekMatches(weekNumber: number) {
  console.log(`Running populate_player_matches_for_week for week ${weekNumber}...`);
  try {
    const { data, error } = await supabase
      .rpc('populate_player_matches_for_week', {
        p_week_number: weekNumber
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