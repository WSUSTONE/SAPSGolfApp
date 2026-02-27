import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { TestDataOperationResult } from './types';
import { createSuccessResult, createErrorResult } from './utils';

export interface SeasonResetSummary {
  seasonId: string;
  seasonName: string;
  tablesReset: string[];
  recordsDeleted: {
    [tableName: string]: number;
  };
  totalRecordsDeleted: number;
  resetDurationMs: number;
}

export class SeasonResetService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Validates that a season is eligible for reset (must contain "test" or "TEST" in name)
   */
  async validateTestSeason(seasonId: string): Promise<TestDataOperationResult<{ seasonName: string }>> {
    try {
      const { data: season, error } = await this.supabase
        .from('seasons')
        .select('id, name')
        .eq('id', seasonId)
        .single();

      if (error) {
        return createErrorResult(error, `Season not found: ${seasonId}`);
      }

      if (!season.name.toLowerCase().includes('test')) {
        return createErrorResult(
          new Error('Season name validation failed'),
          `Season "${season.name}" does not contain "test" or "TEST" in the name. Only test seasons can be reset.`
        );
      }

      return createSuccessResult(
        { seasonName: season.name },
        `Season "${season.name}" is eligible for reset.`
      );
    } catch (error) {
      return createErrorResult(
        error as Error,
        `Failed to validate season: ${(error as Error).message}`
      );
    }
  }

  /**
   * Performs a complete reset of a test season using the database RPC function
   */
  async resetTestSeason(seasonId: string): Promise<TestDataOperationResult<SeasonResetSummary>> {
    try {
      console.log(`🔄 Starting reset for season: ${seasonId}`);
      
      // Use the database RPC function for atomic reset
      const { data, error } = await this.supabase.rpc('reset_test_season' as any, {
        p_season_id: seasonId
      });

      if (error) {
        console.error('❌ RPC reset failed:', error);
        throw error;
      }

      const result = data as any;
      if (!result?.success) {
        throw new Error(result?.error || 'RPC function returned failure');
      }

      // Transform RPC result to our interface
      const summary: SeasonResetSummary = {
        seasonId: result.season_id,
        seasonName: result.season_name,
        tablesReset: Object.keys(result.records_deleted_by_table || {}),
        recordsDeleted: result.records_deleted_by_table || {},
        totalRecordsDeleted: result.total_records_deleted || 0,
        resetDurationMs: result.duration_ms || 0
      };

      console.log(`🎉 Season reset completed via RPC in ${summary.resetDurationMs}ms`);
      console.log(`📊 Summary: ${summary.totalRecordsDeleted} total records deleted from ${summary.tablesReset.length} tables`);

      return createSuccessResult(
        summary,
        result.message || `Successfully reset test season "${summary.seasonName}".`
      );

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      console.error('❌ Season reset failed:', error);
      return createErrorResult(
        error as Error,
        `Failed to reset season: ${errorMessage}`
      );
    }
  }

  /**
   * Gets a preview of what would be deleted without actually deleting
   */
  async previewSeasonReset(seasonId: string): Promise<TestDataOperationResult<{ 
    seasonName: string;
    recordCounts: { [tableName: string]: number };
    totalRecords: number;
  }>> {
    try {
      console.log(`🔍 Previewing reset for season: ${seasonId}`);
      
      // Use the database RPC function for preview
      const { data, error } = await this.supabase.rpc('preview_test_season_reset' as any, {
        p_season_id: seasonId
      });

      if (error) {
        console.error('❌ RPC preview failed:', error);
        throw error;
      }

      const result = data as any;
      if (!result?.success) {
        throw new Error(result?.error || 'RPC function returned failure');
      }

      console.log(`📊 Preview complete: ${result.total_records} total records would be deleted`);

      return createSuccessResult(
        {
          seasonName: result.season_name,
          recordCounts: result.record_counts_by_table || {},
          totalRecords: result.total_records || 0
        },
        result.message || `Preview complete: ${result.total_records} records would be deleted.`
      );

    } catch (error) {
      return createErrorResult(
        error as Error,
        `Failed to preview season reset: ${(error as Error).message}`
      );
    }
  }

  /**
   * Permanently deletes a season and ALL related data (matches, teams, drafts, etc.)
   * then deletes the season record itself. No name restriction — UI must confirm.
   */
  async deleteSeason(seasonId: string): Promise<TestDataOperationResult<{
    seasonName: string;
    recordsDeleted: { [tableName: string]: number };
    totalRecordsDeleted: number;
  }>> {
    try {
      console.log(`🗑️ Starting full delete for season: ${seasonId}`);

      const { data, error } = await this.supabase.rpc('delete_season' as any, {
        p_season_id: seasonId
      });

      if (error) {
        console.error('❌ RPC delete_season failed:', error);
        throw error;
      }

      const result = data as any;
      if (!result?.success) {
        throw new Error(result?.message || 'RPC function returned failure');
      }

      console.log(`🎉 Season deleted: ${result.total_records_deleted} records removed`);

      return createSuccessResult(
        {
          seasonName: result.season_name,
          recordsDeleted: result.records_deleted_by_table || {},
          totalRecordsDeleted: result.total_records_deleted || 0,
        },
        result.message || `Season "${result.season_name}" deleted successfully.`
      );
    } catch (error) {
      return createErrorResult(
        error as Error,
        `Failed to delete season: ${(error as Error).message}`
      );
    }
  }

  /**
   * Gets a preview of what would be deleted if a season were deleted.
   * Reuses the same preview RPC as reset (same data scope minus the season row itself).
   */
  async previewSeasonDelete(seasonId: string): Promise<TestDataOperationResult<{
    seasonName: string;
    recordCounts: { [tableName: string]: number };
    totalRecords: number;
  }>> {
    return this.previewSeasonReset(seasonId);
  }

  /**
   * Lists all test seasons (seasons with "test" in the name)
   */
  async getTestSeasons(): Promise<TestDataOperationResult<Array<{ id: string; name: string; is_active: boolean; created_at: string }>>> {
    try {
      const { data: seasons, error } = await this.supabase
        .from('seasons')
        .select('id, name, is_active, created_at')
        .ilike('name', '%test%')
        .order('created_at', { ascending: false });

      if (error) {
        return createErrorResult(error, 'Failed to fetch test seasons');
      }

      // Transform the data to ensure non-null types
      const transformedSeasons = (seasons || []).map(season => ({
        id: season.id,
        name: season.name,
        is_active: season.is_active ?? false,
        created_at: season.created_at ?? new Date().toISOString()
      }));

      return createSuccessResult(
        transformedSeasons,
        `Found ${transformedSeasons.length} test seasons.`
      );
    } catch (error) {
      return createErrorResult(
        error as Error,
        `Failed to get test seasons: ${(error as Error).message}`
      );
    }
  }
}
