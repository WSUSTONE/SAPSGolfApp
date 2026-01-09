import { SupabaseClient } from '@supabase/supabase-js';
import { TestDataManagementService } from '../services/testDataManagementService';
import { Database } from '../types/supabase';

describe('TestDataManagementService - Data Verification', () => {
  let service: TestDataManagementService;
  let supabaseMock: any;

  beforeEach(() => {
    // Mock Supabase client with method chaining
    supabaseMock = {
      rpc: jest.fn(),
      from: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      update: jest.fn().mockReturnThis(),
      delete: jest.fn().mockReturnThis(),
      single: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      insert: jest.fn().mockResolvedValue({ error: null })
    };

    service = new TestDataManagementService(supabaseMock as unknown as SupabaseClient<Database>);
    
    // Suppress console output during tests
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
  });

  describe('reorderTeamPositionsByIndex', () => {
    const teamId = 'team-123';

    it('should reorder team positions based on player indices', async () => {
      supabaseMock.rpc.mockResolvedValueOnce({
        data: { success: true, updated_count: 3, message: 'Updated positions for 3 players on team.' },
        error: null
      });
      
      const result = await service.reorderTeamPositionsByIndex(teamId);
      
      // Verify the results
      expect(result.success).toBe(true);
      expect(result.data?.updatedCount).toBe(3);

      expect(supabaseMock.rpc).toHaveBeenCalledWith('reorder_team_positions_by_index', {
        p_team_id: teamId,
        p_season_id: null
      });
    });

    it('should handle empty team', async () => {
      supabaseMock.rpc.mockResolvedValueOnce({
        data: { success: true, updated_count: 0, message: 'No position changes needed.' },
        error: null
      });

      const result = await service.reorderTeamPositionsByIndex(teamId);
      
      expect(result.success).toBe(true);
      expect(result.data?.updatedCount).toBe(0);
      expect(supabaseMock.update).not.toHaveBeenCalled();
      expect(supabaseMock.rpc).toHaveBeenCalledWith('reorder_team_positions_by_index', {
        p_team_id: teamId,
        p_season_id: null
      });
    });

    it('should handle database errors', async () => {
      const error = new Error('Database error');
      supabaseMock.rpc.mockRejectedValueOnce(error);

      const result = await service.reorderTeamPositionsByIndex(teamId);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});