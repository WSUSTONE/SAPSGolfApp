import { SupabaseClient } from '@supabase/supabase-js';
import { TestDataManagementService } from '../services/TestDataManagementService';
import { Database } from '../types/supabase';
import { Player, Team } from '../types';

describe('TestDataManagementService - Data Assignment', () => {
  let service: TestDataManagementService;
  let supabaseMock: { from: jest.Mock };

  beforeEach(() => {
    supabaseMock = {
      from: jest.fn(),
    };
    service = new TestDataManagementService(supabaseMock as unknown as SupabaseClient<Database>);
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('assignPlayersToAllTeamsInSeason', () => {
    const seasonId = 'season-1';
    const playersPerTeam = 6;

    it('should assign players to all teams successfully', async () => {
      const teams: Partial<Team>[] = [{ id: 'team-1' }, { id: 'team-2' }];
      const players: Partial<Player>[] = Array.from({ length: 12 }, (_, i) => ({ id: `player-${i}` }));

      supabaseMock.from
        .mockReturnValueOnce({ // Mocks from('teams').select().eq()
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockResolvedValue({ data: teams, error: null }),
        })
        .mockReturnValueOnce({ // Mocks from('players').select().not()
          select: jest.fn().mockReturnThis(),
          not: jest.fn().mockResolvedValue({ data: players, error: null }),
        })
        .mockReturnValueOnce({ // Mocks from('team_players').insert().select()
          insert: jest.fn().mockReturnThis(),
          select: jest.fn().mockResolvedValue({ data: [{ id: 'tp-1' }], error: null }),
        });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);

      expect(result.success).toBe(true);
      expect(result.message).toContain('Successfully assigned');
      expect(supabaseMock.from).toHaveBeenCalledWith('teams');
      expect(supabaseMock.from).toHaveBeenCalledWith('players');
      expect(supabaseMock.from).toHaveBeenCalledWith('team_players');
    });

    it('should return error if fetching teams fails', async () => {
      const fetchError = { message: 'DB error fetching teams' };
      supabaseMock.from.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: null, error: fetchError }),
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);

      expect(result.success).toBe(false);
      expect(result.message).toContain('Failed to fetch teams');
    });

    it('should return a success message if no teams are found', async () => {
      supabaseMock.from.mockReturnValueOnce({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockResolvedValue({ data: [], error: null }),
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);

      expect(result.success).toBe(true);
      expect(result.message).toBe(`No teams found for season ${seasonId}. No players assigned.`);
    });

    it('should return error if inserting team players fails', async () => {
        const teams: Partial<Team>[] = [{ id: 'team-1' }];
        const players: Partial<Player>[] = Array.from({ length: 6 }, (_, i) => ({ id: `player-${i}` }));
        const insertError = { message: 'DB insert error' };
  
        supabaseMock.from
          .mockReturnValueOnce({ // from('teams')
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: teams, error: null }),
          })
          .mockReturnValueOnce({ // from('players')
            select: jest.fn().mockReturnThis(),
            not: jest.fn().mockResolvedValue({ data: players, error: null }),
          })
          .mockReturnValueOnce({ // from('team_players') -> insert fails
            insert: jest.fn().mockReturnThis(),
            select: jest.fn().mockResolvedValue({ data: null, error: insertError }),
          });
  
        const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);
  
        expect(result.success).toBe(false);
        expect(result.message).toContain('Error creating team player associations');
      });
  });
});
