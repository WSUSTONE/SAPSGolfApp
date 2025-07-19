import { SupabaseClient } from '@supabase/supabase-js';
import { TestDataManagementService } from '../services/testDataManagementService';
import { Database } from '../types/supabase';

describe('TestDataManagementService - Data Verification', () => {
  let service: TestDataManagementService;
  let supabaseMock: any;

  beforeEach(() => {
    // Mock Supabase client with method chaining
    supabaseMock = {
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
    const mockTeamPlayers = [
      { id: 'tp1', player_id: 'p1', position: 1, team_id: teamId },
      { id: 'tp2', player_id: 'p2', position: 2, team_id: teamId },
      { id: 'tp3', player_id: 'p3', position: 3, team_id: teamId },
    ];
    
    const mockPlayers = [
      { id: 'p1', name: 'Player 1', index: 12.5 },
      { id: 'p2', name: 'Player 2', index: 5.2 },
      { id: 'p3', name: 'Player 3', index: 8.1 },
    ];

    it('should reorder team positions based on player indices', async () => {
      // Mock the team players fetch
      const teamPlayersQuery = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValueOnce({
          data: mockTeamPlayers,
          error: null
        })
      };
      
      // Mock the players fetch
      const playersQuery = {
        select: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValueOnce({
          data: mockPlayers,
          error: null
        })
      };
      
      // Mock the update response
      const updateResponse = { 
        error: null 
      };
      
      const updateQuery = {
        update: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue(updateResponse)
      };
      
      // Set up the mock implementations in order
      supabaseMock.from
        .mockImplementationOnce(() => teamPlayersQuery)  // team_players select
        .mockImplementationOnce(() => playersQuery)      // players select
        .mockImplementation(() => updateQuery);           // team_players update
      
      const result = await service.reorderTeamPositionsByIndex(teamId);
      
      // Verify the results
      expect(result.success).toBe(true);
      expect(result.data?.updatedCount).toBe(3);
      
      // Verify the queries were called correctly
      expect(supabaseMock.from).toHaveBeenCalledWith('team_players');
      expect(teamPlayersQuery.select).toHaveBeenCalledWith('id, player_id, position, team_id');
      expect(teamPlayersQuery.eq).toHaveBeenCalledWith('team_id', teamId);
      
      expect(supabaseMock.from).toHaveBeenCalledWith('players');
      expect(playersQuery.select).toHaveBeenCalledWith('id, name, index');
      expect(playersQuery.in).toHaveBeenCalledWith('id', mockTeamPlayers.map(tp => tp.player_id));
      
      // Verify the update was called for each player
      expect(updateQuery.update).toHaveBeenCalled();
      expect(updateQuery.eq).toHaveBeenCalled();
    });

    it('should handle empty team', async () => {
      // Mock empty team players
      supabaseMock.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        data: [],
        error: null,
      });

      const result = await service.reorderTeamPositionsByIndex(teamId);
      
      expect(result.success).toBe(true);
      expect(result.data?.updatedCount).toBe(0);
      expect(supabaseMock.update).not.toHaveBeenCalled();
    });

    it('should handle database errors', async () => {
      const error = new Error('Database error');
      supabaseMock.from.mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        data: null,
        error,
      });

      const result = await service.reorderTeamPositionsByIndex(teamId);
      
      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});