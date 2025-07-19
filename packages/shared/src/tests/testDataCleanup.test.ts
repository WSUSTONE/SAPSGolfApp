// testDataCleanup.test.ts
import { TestDataManagementService } from '../services/testDataManagementService';
import { SupabaseClient } from '@supabase/supabase-js';
beforeAll(() => {
  // Suppress console.error and console.warn output during tests
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  // Keep console.log for test debugging
  // jest.spyOn(console, 'log').mockImplementation(() => {});
});
afterAll(() => {
  // Restore the original console methods
  jest.restoreAllMocks();
});
describe('TestDataManagementService', () => {
  let service: TestDataManagementService;
  let supabaseMock: any;

  beforeEach(() => {
    // Create a mock Supabase client with all necessary methods
    supabaseMock = {
      from: jest.fn().mockImplementation((table: string) => {
        // Default mock implementation for all tables
        const mockBuilder = {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          in: jest.fn().mockReturnThis(),
          delete: jest.fn().mockReturnThis(),
        };
        return mockBuilder;
      })
    };

    // Create the service with the mocked Supabase client
    service = new TestDataManagementService(supabaseMock as unknown as SupabaseClient);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('removeOrphanedData', () => {
    it('should handle error when fetching active seasons', async () => {
      // Mock the Supabase client to simulate an error when fetching active seasons
      supabaseMock.from.mockImplementation((table: string) => {
        if (table === 'seasons') {
          return {
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({
              data: null,
              error: { message: 'Error fetching seasons' }
            })
          };
        }
        return {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          in: jest.fn().mockReturnThis(),
          delete: jest.fn().mockReturnThis()
        };
      });

      const result = await service.removeOrphanedData();

      expect(result.success).toBe(false);
      expect(result.message).toContain('Failed to fetch active seasons');
      expect(result.error).toBeDefined();
    });

    it('should handle delete errors gracefully', async () => {
      const mockActiveSeasons = [{ id: 'season-1' }];
      const mockTeams = [{ id: 'team-1' }];
      const mockActivePlayers = [{ player_id: 'active-player-1' }];
      const mockOrphanedStats = [{ player_id: 'orphan-1' }];
      const deleteError = { message: 'Delete failed' };

      // Set up the mock implementation for each table
      supabaseMock.from.mockImplementation((table: string) => {
        const mockBuilder = {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          in: jest.fn().mockImplementation((column: string, values: any) => {
            if (table === 'teams' && column === 'season_id') {
              return Promise.resolve({ data: mockTeams, error: null });
            } else if (table === 'team_players' && column === 'team_id') {
              return Promise.resolve({ data: mockActivePlayers, error: null });
            }
            return mockBuilder;
          }),
          delete: jest.fn().mockReturnThis()
        };

        // Handle specific table cases
        if (table === 'seasons') {
          mockBuilder.eq = jest.fn().mockResolvedValue({ 
            data: mockActiveSeasons, 
            error: null 
          });
        } 
        else if (table === 'player_season_statistics' || table === 'player_statistics_base') {
          mockBuilder.select = jest.fn().mockResolvedValue({ 
            data: mockOrphanedStats, 
            error: null 
          });
          mockBuilder.in = jest.fn().mockResolvedValue({ 
            count: null, 
            error: deleteError 
          });
        }

        return mockBuilder;
      });

      const result = await service.removeOrphanedData();

      expect(result.success).toBe(false);
      expect(result.message).toContain('Failed to delete orphan statistics');
      expect(result.error).toBeDefined();
    });
  });
});