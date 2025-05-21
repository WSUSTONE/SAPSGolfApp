import { supabase } from './supabaseClient';
import { PostgrestFilterBuilder } from '@supabase/postgrest-js';

/**
 * Enhanced Supabase client with automatic fixes for common issues
 * This wrapper prevents 406 Not Acceptable errors by always using 
 * select('*') when querying tables that have known content negotiation issues
 */

// List of tables that experience 406 errors when select() is called with specific fields
const PROBLEMATIC_TABLES = ['team_players'];

// Enhanced query function
export const query = {
  /**
   * Create a fixed query for a table that prevents 406 errors
   * @param tableName The table to query
   * @returns A query builder with fixed select method
   */
  from: (tableName: string) => {
    const originalBuilder = supabase.from(tableName);
    
    // If this is a problematic table, enhance its select method
    if (PROBLEMATIC_TABLES.includes(tableName)) {
      // Create a proxy to intercept the select method
      return {
        ...originalBuilder,
        
        // Override select to always use * for problematic tables
        select: (columns: string | undefined) => {
          console.log(`[Enhanced Supabase Client] Using select('*') for ${tableName} to prevent 406 errors`);
          return originalBuilder.select('*');
        },
        
        // Add other methods that might need enhancement in the future
        single: () => {
          return originalBuilder.select('*').single();
        }
      };
    }
    
    // Otherwise return the original builder
    return originalBuilder;
  }
};

// Export both the original supabase client and our enhanced query helper
export { supabase };

/**
 * Usage example:
 * 
 * // Instead of:
 * const { data, error } = await supabase
 *   .from('team_players')
 *   .select('team_id')
 *   .eq('player_id', playerId);
 * 
 * // Use this:
 * const { data, error } = await query
 *   .from('team_players')
 *   .select('team_id')  // This will actually use select('*') internally
 *   .eq('player_id', playerId);
 */
