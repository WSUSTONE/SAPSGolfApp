import { supabase } from './supabaseClient';

/**
 * Enhanced Supabase client with automatic fixes for common issues
 * This wrapper prevents 406 Not Acceptable errors by always using 
 * select('*') when querying tables that have known content negotiation issues
 */

// List of tables that experience 406 errors when select() is called with specific fields
const PROBLEMATIC_TABLES = ['team_players', 'player_statistics_base', 'admins'];

// Enhanced query function
export const query = {
  /**
   * Create a fixed query for a table that prevents 406 errors
   * @param tableName The table to query
   * @returns A query builder with fixed methods to prevent 406 errors
   */
  from: (tableName: string) => {
    // Start with the base query from supabase
    const baseQuery = supabase.from(tableName);
    
    // If this is a problematic table, add custom behavior
    if (PROBLEMATIC_TABLES.includes(tableName)) {
      // Return a modified object with our own implementations
      return {
        // Start with the base query for methods we don't override
        ...baseQuery,
        
        // Always use select(*) for these tables
        select: (columns?: string) => {
          console.log(`[Enhanced Supabase Client] Using select('*') for ${tableName} to prevent 406 errors`);
          const result = baseQuery.select('*');
          return result;
        },
        
        // Handle single() specially to ensure it uses select(*)
        single: () => {
          console.log(`[Enhanced Supabase Client] Using select('*').single() for ${tableName} to prevent 406 errors`);
          return baseQuery.select('*').single();
        },
        
        // Override eq to ensure it works with select(*)
        eq: (column: string, value: any) => {
          console.log(`[Enhanced Supabase Client] Using select('*').eq() for ${tableName} to prevent 406 errors`);
          return baseQuery.select('*').eq(column, value);
        },
        
        // Override order to ensure it works with select(*)
        order: (column: string, options?: { ascending?: boolean }) => {
          console.log(`[Enhanced Supabase Client] Using select('*').order() for ${tableName} to prevent 406 errors`);
          return baseQuery.select('*').order(column, options);
        },
        
        // Override in to ensure it works with select(*)
        in: (column: string, values: any[]) => {
          console.log(`[Enhanced Supabase Client] Using select('*').in() for ${tableName} to prevent 406 errors`);
          return baseQuery.select('*').in(column, values);
        }
      };
    }
    
    // For non-problematic tables, return the original builder
    return baseQuery;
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
