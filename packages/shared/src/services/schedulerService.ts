
// services/scheduler.service.ts
import { createClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';

const supabase = createClient<Database>(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // Make sure to use a service role key
);

export async function populateUpcomingWeekMatches() {
  console.log('Running populate_upcoming_week_matches...');
  try {
    const { data, error } = await supabase
      .rpc('populate_upcoming_week_matches');
    
    if (error) {
      console.error('Error populating upcoming week matches:', error);
      throw error;
    }
    
    console.log('Successfully populated upcoming week matches');
    return { success: true, data };
  } catch (error) {
    console.error('Failed to populate upcoming week matches:', error);
    return { success: false, error };
  }
}