import { supabase } from './supabaseClient';

// Function to reset a season by clearing all match data while keeping teams intact
export const resetSeason = async (seasonId?: string) => {
  try {
    // If no season ID provided, get the active season
    if (!seasonId) {
      const { data: activeSeason, error: seasonError } = await supabase
        .from('seasons')
        .select('id')
        .eq('is_active', true)
        .single();
      
      if (seasonError) throw seasonError;
      if (!activeSeason) {
        return { success: false, message: 'No active season found' };
      }
      
      seasonId = activeSeason.id;
    }
    
    // Get all matches for this season
    const { data: matches, error: matchesError } = await supabase
      .from('matches')
      .select('id')
      .eq('season_id', seasonId);
    
    if (matchesError) throw matchesError;
    
    if (!matches || matches.length === 0) {
      return { success: true, message: 'No matches found for this season' };
    }
    
    const matchIds = matches.map(match => match.id);
    
    // Start a transaction to delete all related data
    // 1. Delete match_results
    const { error: resultsError } = await supabase
      .from('match_results')
      .delete()
      .in('match_id', matchIds);
    
    if (resultsError) throw resultsError;
    
    // 2. Delete player_matches
    const { error: playerMatchesError } = await supabase
      .from('player_matches')
      .delete()
      .in('match_id', matchIds);
    
    if (playerMatchesError) throw playerMatchesError;
    
    // 3. Reset match status to 'scheduled'
    const { error: matchUpdateError } = await supabase
      .from('matches')
      .update({ status: 'scheduled' })
      .in('id', matchIds);
    
    if (matchUpdateError) throw matchUpdateError;
    
    // Note: We previously had match_scores table, but it's been replaced by match_results
    // which we've already deleted above
    
    return { 
      success: true, 
      message: `Successfully reset ${matches.length} matches for the season while keeping teams intact` 
    };
  } catch (error) {
    console.error('Error resetting season:', error);
    return { success: false, message: 'Error resetting season', error };
  }
};
