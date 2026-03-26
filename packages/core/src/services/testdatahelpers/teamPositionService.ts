import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { TestDataOperationResult } from './types';
import { createSuccessResult, createErrorResult } from './utils';

export class TeamPositionService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
     * Reorders team positions based on player handicap index.
     * Players with lower index (better golfers) should have lower position numbers.
     */
    async reorderTeamPositionsByIndex(teamId: string, seasonId?: string): Promise<TestDataOperationResult<{ updatedCount: number }>> {
    try {
      console.log(`🔄 Starting RPC-based reorder for team: ${teamId}, season: ${seasonId}`);
      
      // Use RPC function for better security and constraint handling
      const { data, error } = await (this.supabase as any).rpc('reorder_team_positions_by_index', {
        p_team_id: teamId,
        p_season_id: seasonId || null
      });

      if (error) {
        console.error('❌ Error calling reorder RPC function:', error);
        throw error;
      }

      console.log('📊 RPC function result:', data);

      // Type cast the response data
      const result = data as { success: boolean; error?: string; updated_count?: number; message?: string };

      if (!result?.success) {
        throw new Error(result?.error || 'RPC function returned failure');
      }

      const updatedCount = result.updated_count || 0;
      console.log(`✅ Successfully reordered ${updatedCount} team player positions via RPC`);

      return createSuccessResult(
        { updatedCount },
        result.message || `Updated positions for ${updatedCount} players on team.`
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      console.error('❌ RPC reorder failed:', errorMessage);
      return createErrorResult(
        error as Error,
        `Failed to reorder team positions: ${errorMessage}`
      );
    }
  }
  /**
   * Reorders team positions for all teams in a season based on player handicap index.
   * Players with lower index (better golfers) should have lower position numbers.
   */
  async reorderAllTeamPositionsInSeason(seasonId: string): Promise<TestDataOperationResult<{ teamsUpdated: number, playersUpdated: number }>> {
    try {
      console.log(`Starting reorderAllTeamPositionsInSeason for season: ${seasonId}`);
      
      // 1. Get all teams for this season
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select('id, name')
        .eq('season_id', seasonId);
  
      if (teamsError) {
        console.error('Error fetching teams:', teamsError);
        throw teamsError;
      }
      
      console.log(`Found ${teams?.length || 0} teams in season ${seasonId}:`, teams);
      
      if (!teams || teams.length === 0) {
        console.log('No teams found for this season');
        return createSuccessResult(
          { teamsUpdated: 0, playersUpdated: 0 },
          'No teams found for this season.'
        );
      }
  
      // 2. Reorder positions for each team
      let totalTeamsUpdated = 0;
      let totalPlayersUpdated = 0;
  
      for (const team of teams) {
        console.log(`Processing team: ${team.id} (${team.name})`);
        
        const result = await this.reorderTeamPositionsByIndex(team.id, seasonId);
        
        if (result.success && result.data && result.data.updatedCount > 0) {
          totalTeamsUpdated++;
          totalPlayersUpdated += result.data.updatedCount;
          console.log(`Updated ${result.data.updatedCount} player positions for team ${team.id}`);
        } else if (!result.success) {
          console.warn(`Failed to update team ${team.id}: ${result.message}`);
        } else {
          console.log(`No position changes needed for team ${team.id}`);
        }
      }
  
      const message = `Updated positions for ${totalPlayersUpdated} players across ${totalTeamsUpdated} teams.`;
      console.log(`Completed reordering. ${message}`);
      
      return createSuccessResult(
        { teamsUpdated: totalTeamsUpdated, playersUpdated: totalPlayersUpdated },
        message
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      console.error('Error in reorderAllTeamPositionsInSeason:', error);
      return createErrorResult(
        error as Error,
        `Failed to reorder team positions: ${errorMessage}`
      );
    }
  }
}
