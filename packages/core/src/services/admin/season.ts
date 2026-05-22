import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { AdminOperationResult } from "../../types/admin";
import { Season } from "../../types";

export class SeasonService {
    private supabase: SupabaseClient<Database>;
    constructor(supabaseClient: SupabaseClient<Database>) {
        this.supabase = supabaseClient;
    }



    /**
     * Get all seasons
     */
    async getSeasons(): Promise<AdminOperationResult<Season[]>> {
        try {
            // Define the database season type that includes nullable is_active
            interface DbSeason {
                id: string;
                name: string;
                start_date: string;
                end_date: string;
                is_active: boolean | null;
                season_type: 'team_based' | 'individual' | 'tournament';
                created_at: string | null;
                updated_at: string | null;
                created_by: string | null;
                creator: string | null;
            }
            
            // Get all seasons from the database
            const { data, error } = await this.supabase
              .from('seasons')
              .select('*')
              .order('start_date', { ascending: false });
              
            if (error) throw error;
            
            // Convert the raw database results to properly typed Season objects
            const seasons: Season[] = (data as DbSeason[]).map(season => ({
                ...season,
                is_active: Boolean(season.is_active) // Ensure is_active is always a boolean
            }));
            
            return { success: true, data: seasons, error: null };
        } catch (error) {
            console.error('Error in getSeasons:', error);
            return { success: false, error: error as Error, data: [] };
        }
    }

    /**
     * Get a season by ID
     */
    async getSeasonById(id: string): Promise<AdminOperationResult<Season>> {
        try {
            const { data, error } = await this.supabase
            .from('seasons')
            .select('*')
            .eq('id', id)
            .single();
            if (error) {
            return { success: false, error: error as PostgrestError | Error, data: null };
            }
            return { success: true, data: data as Season, error: null };
        } catch (err: any) {
            return { success: false, error: err.message || 'An unexpected error occurred', data: null };
        }
    }

    /**
       * Create a new season
       */
      async createSeason(seasonData: Omit<Season, 'id' | 'created_at' | 'updated_at'>): Promise<AdminOperationResult<Season>> {
        console.log('🔥 SEASON SERVICE createSeason METHOD CALLED - USING RPC!', seasonData);
        try {
          // Use the RPC function to create the season (bypasses RLS)
          // The RPC function handles deactivating other seasons internally
          console.log('🚀 Calling create_season RPC with data:', seasonData);
          
          const rpcParams = {
            p_name: seasonData.name,
            p_start_date: seasonData.start_date,
            p_end_date: seasonData.end_date,
            p_is_active: seasonData.is_active || false,
            p_season_type: seasonData.season_type || 'team_based',
            p_split_week_number: seasonData.split_week_number ?? null,
          };
          
          console.log('🚀 RPC Parameters:', rpcParams);
          
          // Force fresh RPC call (bypassing cached function signature)
          const { data, error } = await (this.supabase as any).rpc('create_season', rpcParams);
          
          console.log('🚀 RPC response:', { data, error });
          
          if (error) {
            console.error('Error in create_season RPC:', error);
            return {
              success: false,
              error: error as PostgrestError | Error,
              data: null
            };
          }
          
          return {
            success: true,
            data: data as Season,
            error: null
          };
        } catch (error) {
          console.error('Error creating season:', error);
          return {
            data: null,
            error: error as PostgrestError | Error,
            success: false
          };
        }
      }
    
      /**
       * Update an existing season
       */
      async updateSeason(
        seasonId: string,
        seasonData: Partial<Omit<Season, 'id' | 'created_at' | 'updated_at'>>
      ): Promise<AdminOperationResult<Season>> {
        try {
          // Use the RPC function to update the season (bypasses RLS)
          // The RPC function handles deactivating other seasons internally
          const { data, error } = await (this.supabase as any).rpc('update_season', {
            p_id: seasonId,
            p_name: seasonData.name,
            p_start_date: seasonData.start_date,
            p_end_date: seasonData.end_date,
            p_is_active: seasonData.is_active,
            p_season_type: seasonData.season_type,
            p_split_week_number: seasonData.split_week_number ?? 0, // 0 clears the split week
          });
          
          if (error) {
            console.error('Error in update_season RPC:', error);
            return {
              success: false,
              error: error as PostgrestError | Error,
              data: null
            };
          }
          
          return {
            success: true,
            data: data as Season,
            error: null
          };
        } catch (error) {
          console.error(`Error updating season ${seasonId}:`, error);
          return {
            data: null,
            error: error as PostgrestError | Error,
            success: false
          };
        }
      }
/**
   * Delete a season by ID.
   * This should cascade delete related matches and scores but not players.
   */
  async deleteSeason(seasonId: string): Promise<AdminOperationResult<{ id: string }>> {
    try {
      // This assumes database policies (ON DELETE CASCADE) are set up for related tables like matches, scores, etc.
      const { error } = await this.supabase
        .from('seasons')
        .delete()
        .eq('id', seasonId);

      if (error) throw error;

      return {
        data: { id: seasonId },
        error: null,
        success: true
      };
    } catch (error) {
      console.error(`Error deleting season ${seasonId}:`, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false
      };
    }
  }

   
      // Function to reset a season by clearing all match data while keeping teams intact
    async resetSeason(seasonId?: string) {
    try {
      console.log('Starting season reset...');
      // If no season ID provided, get the active season
      if (!seasonId) {
        const { data: activeSeason, error: seasonError } = await this.supabase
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
      const { data: matches, error: matchesError } = await this.supabase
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
      
      // Step 0: Get all players in matches for this season BEFORE deleting data
      console.log('Finding players with statistics to reset...');
      const { data: playerMatches, error: playerMatchesQueryError } = await this.supabase
        .from('player_matches')
        .select('player_id')
        .in('match_id', matchIds);
      
      if (playerMatchesQueryError) {
        console.error('Error fetching player matches:', playerMatchesQueryError);
        throw playerMatchesQueryError;
      }
      
      // Extract unique player IDs who participated in matches this season
      const playerIds = playerMatches && playerMatches.length > 0 
        ? [...new Set(playerMatches.map(pm => pm.player_id))]
        : [];
      console.log(`Found ${playerIds.length} players with statistics to reset`);
      
      // Step 1: Delete player_matches data
      console.log('Deleting player_matches data...');
      const { error: playerMatchesError } = await this.supabase
        .from('player_matches')
        .delete()
        .in('match_id', matchIds);
      
      if (playerMatchesError) throw playerMatchesError;
      
      // Step 2: Reset match status to 'scheduled'
      console.log('Resetting match statuses to scheduled...');
      const { error: matchUpdateError } = await this.supabase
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
      
      if (playerIds.length > 0) {
        // Reset statistics for these players
        // Check if player_statistics table exists
        const { data: tableExists, error: tableCheckError } = await this.supabase
          .from('player_statistics')
          .select('id')
          .limit(1);
        
        if (!tableCheckError) {
          // Table exists, proceed with deletion
          const { error: deleteStatsError } = await this.supabase
            .from('player_statistics')
            .delete()
            .in('player_id', playerIds);
          
          if (deleteStatsError) {
            console.error('Error deleting player statistics:', deleteStatsError);
            throw deleteStatsError;
          }
        } else {
          console.log('player_statistics table not found, checking player_statistics_base instead');
          
          // Try player_statistics_base as fallback
          const { error: deleteBaseStatsError } = await this.supabase
            .from('player_statistics_base')
            .delete()
            .in('player_id', playerIds);
          
          if (deleteBaseStatsError) {
            console.warn('Warning: Could not delete player statistics base:', deleteBaseStatsError);
            // Continue execution even if this fails
          }
        }
        
      
        // Check and clear scores table if it exists
        const { data: scoresExists, error: scoresCheckError } = await this.supabase
          .from('scores')
          .select('id')
          .limit(1);
          
        if (!scoresCheckError) {
          console.log('Clearing scores table...');
          // Delete scores for players in these matches
          const { error: deleteScoresError } = await this.supabase
            .from('scores')
            .delete()
            .in('player_id', playerIds);
            
          if (deleteScoresError) {
            console.warn('Warning: Could not delete scores:', deleteScoresError);
            // Continue execution even if this fails
          }
        }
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
  }
}
