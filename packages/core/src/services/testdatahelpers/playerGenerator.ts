import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../../types/supabase';
import { Player } from '../../types';
import { TestDataOperationResult } from './types';
import { createSuccessResult, createErrorResult } from './utils';
export class PlayerGenerator {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Generates a specified number of test players with random realistic names
   */
  async generateTestPlayers(count: number): Promise<TestDataOperationResult<Player[]>> {
    try {
      if (count <= 0) {
        return createErrorResult(
          new Error('Count must be greater than 0'),
          'Count must be greater than 0'
        );
      }

      // Arrays of first and last names for generating random player names
      const firstNames = [
        'John', 'Mike', 'David', 'Robert', 'James', 'William', 'Thomas', 'Charles', 'Daniel', 'Matthew',
        'Richard', 'Joseph', 'Christopher', 'Paul', 'Mark', 'Donald', 'George', 'Kenneth', 'Steven', 'Edward',
        'Sarah', 'Jessica', 'Jennifer', 'Amanda', 'Ashley', 'Elizabeth', 'Linda', 'Patricia', 'Mary', 'Susan',
        'Margaret', 'Karen', 'Nancy', 'Lisa', 'Betty', 'Dorothy', 'Sandra', 'Carol', 'Ruth', 'Sharon'
      ];
      
      const lastNames = [
        'Smith', 'Johnson', 'Williams', 'Jones', 'Brown', 'Davis', 'Miller', 'Wilson', 'Moore', 'Taylor',
        'Anderson', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Garcia', 'Martinez', 'Robinson',
        'Clark', 'Rodriguez', 'Lewis', 'Lee', 'Walker', 'Hall', 'Allen', 'Young', 'Hernandez', 'King',
        'Wright', 'Lopez', 'Hill', 'Scott', 'Green', 'Adams', 'Baker', 'Gonzalez', 'Nelson', 'Carter'
      ];
      
      const testPlayers = [];
      for (let i = 0; i < count; i++) {
        // Generate random first and last name
        const randomFirstName = firstNames[Math.floor(Math.random() * firstNames.length)];
        const randomLastName = lastNames[Math.floor(Math.random() * lastNames.length)];
        const fullName = `[test] ${randomFirstName} ${randomLastName}`;
        
        // Create email from name (lowercase, no spaces)
        const email = `${randomFirstName.toLowerCase()}.${randomLastName.toLowerCase()}${Math.floor(Math.random() * 100)}@example.com`;
        
        // Generate random handicap index between 0 and 36.0
        const index = parseFloat((Math.random() * 36).toFixed(1));
        
        testPlayers.push({
          id: crypto.randomUUID(),
          name: fullName,
          email,
          phone: `(${Math.floor(Math.random() * 900) + 100}) ${Math.floor(Math.random() * 900) + 100}-${Math.floor(Math.random() * 9000) + 1000}`,
          index,
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        });
      }

      // Insert the test players
      const { data: insertedPlayers, error } = await this.supabase
        .from('players')
        .insert(testPlayers)
        .select();

      if (error) {
        throw error;
      }

      return createSuccessResult(
        insertedPlayers as Player[],
        `Successfully generated ${insertedPlayers?.length || 0} test players`
      );
    } catch (error) {
      console.error('Error generating test players:', error);
      return createErrorResult(
        error as Error,
        'Failed to generate test players'
      );
    }
  }

  /**
   * Removes test players from the database
   */
  async removeTestPlayers(): Promise<TestDataOperationResult<{ deletedCount: number }>> {
    try {
      // Delete players with [TEST] in their name
      const { data, error } = await this.supabase
        .from('players')
        .delete()
        .ilike('name', '%[TEST]%')
        .select('id');

      if (error) {
        throw error;
      }

      return createSuccessResult(
        { deletedCount: data?.length || 0 },
        `Successfully removed ${data?.length || 0} test players`
      );
    } catch (error) {
      console.error('Error removing test players:', error);
      return createErrorResult(
        error as Error,
        'Failed to remove test players'
      );
    }
  }
}
