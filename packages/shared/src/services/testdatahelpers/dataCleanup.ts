import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { TestDataOperationResult } from './types';
import { createSuccessResult, createErrorResult } from './utils';

export class DataCleanupService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Removes orphaned data from the database
   */
  async removeOrphanedData(): Promise<TestDataOperationResult<{
      deletedPlayerSeasonStats: number;
      deletedPlayerBaseStats: number;
    }>> {
      console.log('Starting revised orphan data removal process...');
      let deletedPlayerSeasonStats = 0;
      let deletedPlayerBaseStats = 0;
  
      try {
        // 1. Get active season IDs
        const { data: activeSeasons, error: activeSeasonsError } = await this.supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true);
  
        if (activeSeasonsError) throw new Error(`Failed to fetch active seasons: ${activeSeasonsError.message}`);
        
        const activeSeasonIds = activeSeasons?.map(s => s.id) || [];
        if (activeSeasonIds.length === 0) {
          console.log('No active seasons found. All players with stats who are not in any team (even in inactive seasons) might be considered orphans by this logic if team_players is empty or they are not listed.');
        }
  
        let activePlayerIds = new Set<string>();
  
        if (activeSeasonIds.length > 0) {
          // 2. Get teams in active seasons
          const { data: teamsInActiveSeasons, error: teamsError } = await this.supabase
            .from('teams')
            .select('id')
            .in('season_id', activeSeasonIds);
  
          if (teamsError) throw new Error(`Failed to fetch teams in active seasons: ${teamsError.message}`);
  
          if (teamsInActiveSeasons && teamsInActiveSeasons.length > 0) {
            const activeTeamIds = teamsInActiveSeasons.map(t => t.id);
  
            // 3. Get players in active teams
            const { data: playersInActiveTeams, error: teamPlayersError } = await this.supabase
              .from('team_players')
              .select('player_id')
              .in('team_id', activeTeamIds);
  
            if (teamPlayersError) throw new Error(`Failed to fetch players in active teams: ${teamPlayersError.message}`);
            
            if (playersInActiveTeams) {
              playersInActiveTeams.forEach(tp => {
                if (tp.player_id) activePlayerIds.add(tp.player_id);
              });
            }
          }
        }
        console.log(`Found ${activePlayerIds.size} players associated with active seasons.`);
  
        // 4. Get all player_ids from player_season_statistics
        const { data: playersInSeasonStatsData, error: seasonStatsError } = await this.supabase
          .from('player_season_statistics')
          .select('player_id');
  
        if (seasonStatsError) throw new Error(`Failed to fetch players from player_season_statistics: ${seasonStatsError.message}`);
        const seasonStatsPlayerIds = new Set(playersInSeasonStatsData?.map(s => s.player_id).filter(id => id !== null) as string[] || []);
  
        // 5. Get all player_ids from player_statistics_base
        const { data: playersInBaseStatsData, error: baseStatsError } = await this.supabase
          .from('player_statistics_base')
          .select('player_id');
  
        if (baseStatsError) throw new Error(`Failed to fetch players from player_statistics_base: ${baseStatsError.message}`);
        const baseStatsPlayerIds = new Set(playersInBaseStatsData?.map(s => s.player_id).filter(id => id !== null) as string[] || []);
        
        // 6. Identify Orphaned Players
        const allPlayersWithStats = new Set([...seasonStatsPlayerIds, ...baseStatsPlayerIds]);
        const orphanPlayerIds: string[] = [];
        allPlayersWithStats.forEach(playerId => {
          if (!activePlayerIds.has(playerId)) {
            orphanPlayerIds.push(playerId);
          }
        });
  
        if (orphanPlayerIds.length === 0) {
          const message = 'No orphan player statistics found to remove.';
          console.log(message);
          return createSuccessResult(
            { deletedPlayerSeasonStats, deletedPlayerBaseStats },
            message
          );
        }
        console.log(`Found ${orphanPlayerIds.length} players with orphaned statistics: ${orphanPlayerIds.join(', ')}`);
  
        // 7. Delete Orphaned Data
        // Delete from player_season_statistics
        const { count: pssCount, error: deletePssError } = await this.supabase
          .from('player_season_statistics')
          .delete()
          .in('player_id', orphanPlayerIds);
  
        if (deletePssError) {
          console.warn(`Warning: Failed to delete some orphan player_season_statistics: ${deletePssError.message}.`);
        } else {
          deletedPlayerSeasonStats = pssCount || 0;
          console.log(`Deleted ${deletedPlayerSeasonStats} orphan player_season_statistics records.`);
        }
  
        // Delete from player_statistics_base
        const { count: psbCount, error: deletePsbError } = await this.supabase
          .from('player_statistics_base')
          .delete()
          .in('player_id', orphanPlayerIds);
  
        if (deletePsbError) {
          console.warn(`Warning: Failed to delete some orphan player_statistics_base: ${deletePsbError.message}.`);
          if (deletePssError) { // If both deletions had issues
            throw new Error(`Failed to delete orphan statistics. PSS Error: ${deletePssError?.message || 'None'}, PSB Error: ${deletePsbError.message}`);
          }
        } else {
          deletedPlayerBaseStats = psbCount || 0;
          console.log(`Deleted ${deletedPlayerBaseStats} orphan player_statistics_base records.`);
        }
        
        const message = `Orphan data removal complete. PlayerSeasonStats deleted: ${deletedPlayerSeasonStats}, PlayerBaseStats deleted: ${deletedPlayerBaseStats}.`;
        console.log(message);
        
        if (deletePssError || deletePsbError) {
          const errorMessage = `Failed to delete some orphan statistics. PSS Error: ${deletePssError?.message || 'None'}, PSB Error: ${deletePsbError?.message || 'None'}`;
          return createErrorResult<{ 
            deletedPlayerSeasonStats: number; 
            deletedPlayerBaseStats: number; 
          }>(
            new Error(errorMessage),
            message
          );
        }
        
        return createSuccessResult(
          { deletedPlayerSeasonStats, deletedPlayerBaseStats },
          message
        );
  
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during revised orphan data removal.';
        console.error('Error removing revised orphan data:', errorMessage, error);
        return createErrorResult(
          error as Error,
          errorMessage
        );
      }
    }
}
