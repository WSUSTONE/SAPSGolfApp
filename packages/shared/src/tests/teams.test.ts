import { SupabaseClient } from '@supabase/supabase-js';
import { TeamPlayerInput, TeamService } from '../services/admin/teams';
import { Team } from '../types';
import { AdminOperationResult } from '../types/admin';
import { Database } from '../types/supabase';
import { v4 as uuid } from 'uuid';

// Mock Supabase client with complete query builder API
const mockSupabaseClient = {
  from: jest.fn(),
  rpc: jest.fn(),
} as unknown as SupabaseClient<Database>;

// Mock uuid
jest.mock('uuid', () => ({
  v4: jest.fn(),
}));

describe('TeamService', () => {
  let teamService: TeamService;
  let mockTeamInput: Omit<Team, 'id' | 'created_at' | 'updated_at'>;
  let mockTeamOutput: Team;
  let mockTeamPlayerInputs: TeamPlayerInput[];

  const mockSeasonId = 'season-uuid-123';
  const newTeamId = 'new-team-uuid-456';

  beforeEach(() => {
    teamService = new TeamService(mockSupabaseClient);
    (uuid as jest.Mock).mockReturnValue(newTeamId); // Mock uuid to return a consistent ID

    jest.clearAllMocks();

    mockTeamInput = {
      name: 'Test Team Alpha',
      season_id: mockSeasonId,
      // captain_id can be added if needed for tests
    };

    mockTeamOutput = {
      ...mockTeamInput,
      id: newTeamId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    mockTeamPlayerInputs = [
      { player_id: 'player-uuid-001', position: 1 },
      { player_id: 'player-uuid-002', position: 2 },
    ];
  });

  describe('saveTeam (create new team)', () => {
    let teamInsertMock: jest.Mock;
    let teamSelectAndSingleMock: jest.Mock;
    let teamPlayersUpsertMock: jest.Mock;
    let teamPlayersDeleteEqMock: jest.Mock;
    let teamPlayersDeleteMock: jest.Mock;

    beforeEach(() => {
      teamSelectAndSingleMock = jest.fn(); // This mock will be for the .single() call
      const selectMock = jest.fn().mockReturnValue({ single: teamSelectAndSingleMock });
      teamInsertMock = jest.fn().mockReturnValue({ select: selectMock });
      
      teamPlayersUpsertMock = jest.fn().mockResolvedValue({ error: null });
      teamPlayersDeleteEqMock = jest.fn().mockResolvedValue({ error: null });
      teamPlayersDeleteMock = jest.fn().mockReturnValue({ eq: teamPlayersDeleteEqMock });

      // Mock RPC for save_team_with_players
      (mockSupabaseClient.rpc as jest.Mock).mockImplementation((funcName: string) => {
        if (funcName === 'save_team') {
          return Promise.resolve({ data: mockTeamOutput, error: null });
        }
        return Promise.resolve({ data: null, error: { message: 'Unknown RPC function' } });
      });

      // Default mock for 'from' to handle different table calls
      (mockSupabaseClient.from as jest.Mock).mockImplementation((tableName: string) => {
        if (tableName === 'teams') {
          return { insert: teamInsertMock }; // Covers .insert().select().single()
        }
        if (tableName === 'team_players') {
          return { delete: teamPlayersDeleteMock, upsert: teamPlayersUpsertMock }; // Covers .delete().eq() and .upsert()
        }
        if (tableName === 'players') {
          // Mock for getPlayersIndexMap query: .select().in()
          const inMock = jest.fn().mockResolvedValue({ 
            data: mockTeamPlayerInputs.map(p => ({ 
              id: p.player_id, 
              name: `Player ${p.player_id}`, 
              index: 10 + p.position 
            })), 
            error: null 
          });
          const selectMock = jest.fn().mockReturnValue({ in: inMock });
          return { select: selectMock };
        }
        // Fallback for any other table
        return { 
          insert: jest.fn().mockReturnThis(), 
          select: jest.fn().mockReturnThis(), 
          update: jest.fn().mockReturnThis(),
          delete: jest.fn().mockReturnThis(), 
          eq: jest.fn().mockReturnThis(),
          in: jest.fn().mockResolvedValue({ data: [], error: null }),
          single: jest.fn().mockResolvedValue({ data: null, error: { message: 'Default mock error' } })
        };
      });
    });

    it('should create a new team and assign players successfully', async () => {
      // Mock successful RPC call
      (mockSupabaseClient.rpc as jest.Mock).mockResolvedValueOnce({ data: mockTeamOutput, error: null });

      const result = await teamService.saveTeam(mockTeamInput, mockTeamPlayerInputs);

      // Check RPC was called with correct parameters
      expect(mockSupabaseClient.rpc).toHaveBeenCalledWith(
        'save_team',
        expect.objectContaining({
          p_team_id: null,
          p_season_id: mockTeamInput.season_id,
          p_name: mockTeamInput.name,
          p_players: expect.any(Array)
        })
      );


      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTeamOutput);
      expect(result.error).toBeNull();
    });

    it('should return an error if Supabase fails to create the team', async () => {
      const dbError = { message: 'Supabase error creating team', code: 'T001', details: '', hint: '' };
      (mockSupabaseClient.rpc as jest.Mock).mockResolvedValueOnce({ data: null, error: dbError });
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const result = await teamService.saveTeam(mockTeamInput, mockTeamPlayerInputs);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error in saveTeam (RPC):', dbError);
      consoleErrorSpy.mockRestore();
    });

  });

  // Test suites for other TeamService methods (getTeams, getTeamById, updateTeam, deleteTeam, etc.) will go here
});
