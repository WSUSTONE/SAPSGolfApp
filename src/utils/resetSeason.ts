import { supabase } from './supabaseClient';
import { getTeamPlayersByPlayerId } from './teamPlayerRPC';

// Function to reset a season by clearing all match data while keeping teams intact
export const resetSeason = async (seasonId?: string) => {
  try {
    console.log('Starting season reset...');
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
    
    console.log(`Resetting season with ID: ${seasonId}`);
    
    // Get all matches for this season
    const { data: matches, error: matchesError } = await supabase
      .from('matches')
      .select('id')
      .eq('season_id', seasonId);
    
    if (matchesError) throw matchesError;
    
    if (!matches || matches.length === 0) {
      console.log('No matches found for this season');
      return { success: true, message: 'Season reset successfully' };
    }
    
    const matchIds = matches.map(match => match.id);
    console.log(`Found ${matchIds.length} matches to reset`);
    
    // Step 1: Delete player_matches data
    console.log('Deleting player_matches data...');
    const { error: playerMatchesError } = await supabase
      .from('player_matches')
      .delete()
      .in('match_id', matchIds);
    
    if (playerMatchesError) throw playerMatchesError;
    
    // Step 2: Reset match status to 'scheduled'
    console.log('Resetting match statuses to scheduled...');
    const { error: matchUpdateError } = await supabase
      .from('matches')
      .update({ 
        status: 'scheduled',
        home_team_score: null,
        away_team_score: null
      })
      .in('id', matchIds);
    
    if (matchUpdateError) throw matchUpdateError;
    
    // Step 3: Clear player_statistics table for this season
    console.log('Clearing player statistics for this season...');
    
    // First, get all players in matches for this season
    const { data: playerMatches, error: playerMatchesQueryError } = await supabase
      .from('player_matches')
      .select('player_id')
      .in('match_id', matchIds);
    
    if (playerMatchesQueryError) {
      console.error('Error fetching player matches:', playerMatchesQueryError);
      throw playerMatchesQueryError;
    }
    
    if (playerMatches && playerMatches.length > 0) {
      // Extract unique player IDs who participated in matches this season
      const playerIds = [...new Set(playerMatches.map(pm => pm.player_id))];
      console.log(`Found ${playerIds.length} players with statistics to reset`);
      
      // Reset statistics for these players
      // Option 1: Delete and let the system recalculate
      const { error: deleteStatsError } = await supabase
        .from('player_statistics')
        .delete()
        .in('player_id', playerIds);
      
      if (deleteStatsError) {
        console.error('Error deleting player statistics:', deleteStatsError);
        throw deleteStatsError;
      }
      
      // Option 2: Update statistics to zero (uncommenting this if deletion is not preferred)
      /* 
      const { error: updateStatsError } = await supabase
        .from('player_statistics')
        .update({
          matches_played: 0,
          total_points: 0,
          average_points: 0,
          average_gross_score: 0,
          average_net_score: 0
        })
        .in('player_id', playerIds);
      
      if (updateStatsError) {
        console.error('Error updating player statistics:', updateStatsError);
        throw updateStatsError;
      }
      */
    }
    
    console.log('Season reset completed successfully');
    
    return { 
      success: true, 
      message: `Successfully reset ${matches.length} matches and player statistics for the season while keeping teams intact` 
    };
  } catch (error) {
    console.error('Error resetting season:', error);
    return { success: false, message: 'Error resetting season', error };
  }
};

// Function to clean up players who are not associated with any team
export const cleanupOrphanedPlayers = async () => {
  try {
    console.log('Starting cleanup of orphaned players...');
    
    // Get all players
    const { data: allPlayers, error: playersError } = await supabase
      .from('players')
      .select('id, name');
      
    if (playersError) throw playersError;
    
    if (!allPlayers || allPlayers.length === 0) {
      console.log('No players found in the system');
      return { success: true, message: 'No players found in the system' };
    }
    
    console.log(`Checking ${allPlayers.length} players for team associations...`);
    
    // Check each player for team associations
    const orphanedPlayerIds: string[] = [];
    
    for (const player of allPlayers) {
      const teamPlayers = await getTeamPlayersByPlayerId(player.id);
      if (!teamPlayers || teamPlayers.length === 0) {
        console.log(`Player ${player.name} (${player.id}) has no team associations`);
        orphanedPlayerIds.push(player.id);
      }
    }
    
    if (orphanedPlayerIds.length === 0) {
      console.log('No orphaned players found');
      return { success: true, message: 'No orphaned players found' };
    }
    
    console.log(`Found ${orphanedPlayerIds.length} orphaned players`);
    
    // First, delete dependent records in player_statistics_base
    const { error: statsDeleteError } = await supabase
      .from('player_statistics_base')
      .delete()
      .in('player_id', orphanedPlayerIds);
      
    if (statsDeleteError) {
      console.warn('Warning: Could not delete player statistics:', statsDeleteError);
      // Continue with player deletion even if stats deletion fails
    }
    
    // Then delete the orphaned players
    const { error: deleteError } = await supabase
      .from('players')
      .delete()
      .in('id', orphanedPlayerIds);
      
    if (deleteError) throw deleteError;
    
    console.log(`Successfully removed ${orphanedPlayerIds.length} orphaned players`);
    return { 
      success: true, 
      message: `Successfully removed ${orphanedPlayerIds.length} orphaned players` 
    };
    
  } catch (error) {
    console.error('Error cleaning up orphaned players:', error);
    return { 
      success: false, 
      message: `Error cleaning up orphaned players: ${error instanceof Error ? error.message : 'Unknown error'}` 
    };
  }
};
