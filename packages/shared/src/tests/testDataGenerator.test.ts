import { SupabaseClient } from '@supabase/supabase-js';
import { TestDataManagementService } from '../services/TestDataManagementService';
import { Player, Team } from '../types';
import { Database } from '../types/supabase';

describe('TestDataManagementService - Data Generation', () => {
  let service: TestDataManagementService;
  let supabaseMock: any;

  beforeEach(() => {
    supabaseMock = {
      from: jest.fn().mockReturnThis(),
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      rpc: jest.fn(),
      eq: jest.fn(),
      in: jest.fn(),
      not: jest.fn(),
      single: jest.fn(),
    };
    service = new TestDataManagementService(supabaseMock as unknown as SupabaseClient<Database>);
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('generateTestPlayers', () => {
    it('should generate the specified number of test players', async () => {
      const playerCount = 5;
      const mockPlayers = Array.from({ length: playerCount }, (_, i) => ({ id: `p-${i}`, name: `[test] Player ${i}` }));
      supabaseMock.from.mockReturnValue({ insert: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue({ data: mockPlayers, error: null }) }) });

      const result = await service.generateTestPlayers(playerCount);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(playerCount);
      expect(result.message).toBe(`${playerCount} test players created.`);
      expect(supabaseMock.from).toHaveBeenCalledWith('players');
      const insertMock = supabaseMock.from.mock.results[0].value.insert;
      expect(insertMock).toHaveBeenCalledTimes(1);
      expect(insertMock.mock.calls[0][0].length).toBe(playerCount);
    });

    it('should return an error if player generation fails', async () => {
      const error = { message: 'Insert failed' };
      supabaseMock.from.mockReturnValue({ insert: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue({ data: null, error }) }) });

      const result = await service.generateTestPlayers(5);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(expect.objectContaining(error));
    });
  });

  describe('generateTestTeams', () => {
    const seasonId = 'season-123';

    it('should generate the specified number of test teams', async () => {
      const teamCount = 4;
      const mockTeams = Array.from({ length: teamCount }, (_, i) => ({ id: `t-${i}`, name: `[test] Team ${i}`, season_id: seasonId }));
      supabaseMock.from.mockReturnValue({ insert: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue({ data: mockTeams, error: null }) }) });

      const result = await service.generateTestTeams(seasonId, teamCount);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(teamCount);
      expect(result.message).toBe(`${teamCount} test teams created.`);
      expect(supabaseMock.from).toHaveBeenCalledWith('teams');
      const insertMock = supabaseMock.from.mock.results[0].value.insert;
      expect(insertMock).toHaveBeenCalledTimes(1);
      const insertArg = insertMock.mock.calls[0][0];
      expect(insertArg.length).toBe(teamCount);
      expect(insertArg[0].season_id).toBe(seasonId);
    });

    it('should return an error if team generation fails', async () => {
      const error = { message: 'Insert failed' };
      supabaseMock.from.mockReturnValue({ insert: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue({ data: null, error }) }) });

      const result = await service.generateTestTeams(seasonId, 4);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(expect.objectContaining(error));
    });
  });

  describe('generateTeamsWithRandomNames', () => {
    const seasonId = 'season-456';

    it('should generate teams with random names successfully', async () => {
      const teamCount = 8;
      const mockTeams = Array.from({ length: teamCount }, (_, i) => ({ id: `t-${i}`, name: `Team ${i}` }));
      supabaseMock.from.mockReturnValueOnce({ // Mock for season check
        select: jest.fn().mockReturnValue({ 
          eq: jest.fn().mockReturnValue({ 
            single: jest.fn().mockResolvedValue({ data: { id: seasonId, name: 'Test Season' }, error: null })
          })
        })
      }).mockReturnValueOnce({ // Mock for team insert
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({ data: mockTeams, error: null })
        })
      });

      const result = await service.generateTeamsWithRandomNames(seasonId, teamCount);

      expect(result.success).toBe(true);
      expect(result.data).toHaveLength(teamCount);
      expect(result.message).toContain(`${teamCount} teams with random names created`);
      expect(supabaseMock.from).toHaveBeenCalledWith('seasons');
      expect(supabaseMock.from).toHaveBeenCalledWith('teams');
    });

    it('should return an error if season does not exist', async () => {
      const error = { message: 'Season not found' };
      supabaseMock.from.mockReturnValueOnce({
        select: jest.fn().mockReturnValue({
          eq: jest.fn().mockReturnValue({
            single: jest.fn().mockResolvedValue({ data: null, error })
          })
        })
      });

      const result = await service.generateTeamsWithRandomNames(seasonId, 4);

      expect(result.success).toBe(false);
      expect(result.message).toContain(`Season with ID ${seasonId} not found`);
    });

    it('should throw an error for invalid team count', async () => {
      // @ts-ignore
      const result = await service.generateTeamsWithRandomNames(seasonId, 5);
      expect(result.success).toBe(false);
      expect(result.message).toBe('Team count must be 2, 4, 8, 12, or 16');
    });

    it('should return an error result if Supabase insert fails', async () => {
      const playerCount = 1;
      const mockError = { message: 'Insert failed', details: 'DB error', hint: '', code: '500' };

      supabaseMock.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({ data: null, error: mockError }),
        }),
      });

      const result = await service.generateTestPlayers(playerCount);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(mockError);
      expect(result.message).toBe(mockError.message);
    });

    it('should handle exceptions during player generation', async () => {
        supabaseMock.from.mockImplementation(() => {
            throw new Error("Unexpected Supabase error");
        });

        const result = await service.generateTestPlayers(1);
        expect(result.success).toBe(false);
        expect(result.data).toBeNull();
        expect(result.error).toBeInstanceOf(Error);
        expect(result.message).toBe("Unexpected Supabase error");
    });
  });

  describe('generateTestTeams', () => {
    const testSeasonId = 'season-uuid-123';
    const teamCount = 3;

    it('should generate the specified number of test teams for a season', async () => {
      const mockTeamData = Array(teamCount).fill(null).map((_, i) => ({
        id: `team-id-${i}`,
        name: `[test] Team ${Date.now() + i}`,
        season_id: testSeasonId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        // Add any other required Team properties if your type has them
      }));

      supabaseMock.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({ data: mockTeamData, error: null }),
        }),
      });

      const result = await service.generateTestTeams(testSeasonId, teamCount);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTeamData);
      expect(result.data?.length).toBe(teamCount);
      expect(supabaseMock.from).toHaveBeenCalledWith('teams');
      
      // @ts-ignore
      const insertChain = supabaseMock.from.mock.results[0].value.insert;
      expect(insertChain).toHaveBeenCalledTimes(1);
      
      const teamsToInsert = insertChain.mock.calls[0][0];
      expect(teamsToInsert.length).toBe(teamCount);

      teamsToInsert.forEach((team: { name: string, season_id: string }) => {
        expect(team.name.startsWith('[test] Team ')).toBe(true);
        expect(team.season_id).toBe(testSeasonId);
      });
    });

    it('should return an error result if Supabase insert fails for teams', async () => {
      const mockError = { message: 'Team insert failed', details: 'DB error', hint: '', code: '500' };

      supabaseMock.from.mockReturnValue({
        insert: jest.fn().mockReturnValue({
          select: jest.fn().mockResolvedValue({ data: null, error: mockError }),
        }),
      });

      const result = await service.generateTestTeams(testSeasonId, teamCount);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(mockError);
      expect(result.message).toBe(mockError.message);
    });

    it('should handle exceptions during team generation', async () => {
      supabaseMock.from.mockImplementation(() => {
        throw new Error("Unexpected Supabase error during team generation");
      });

      const result = await service.generateTestTeams(testSeasonId, teamCount);
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toBeInstanceOf(Error);
      expect(result.message).toBe("Unexpected Supabase error during team generation");
    });
  });

  describe('assignPlayersToAllTeamsInSeason', () => {
    const seasonId = 'season-for-assignment-tests';
    const playersPerTeam = 4;
    let mockPlayers: Player[];
    let mockTeams: { id: string; name: string; season_id: string }[];

    beforeEach(() => {
      // Setup base data for all tests in this suite
      mockTeams = [
        { id: 'team-1', name: 'Team Alpha', season_id: seasonId },
        { id: 'team-2', name: 'Team Beta', season_id: seasonId },
      ];

      const totalPlayersToMock = mockTeams.length * playersPerTeam * 2;
      mockPlayers = Array.from({ length: totalPlayersToMock }, (_, i) => ({
        id: `player-${i}`,
        name: i % 2 === 0 ? `Regular Player ${i}` : `[test] Player ${i}`,
        email: `player${i}@test.com`,
        index: 10 + i,
        phone: '123-456-7890',
        date_of_birth: '1990-01-01',
        years_active: 2,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }));

      // Default success mock implementation
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'teams') {
          return { 
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: mockTeams, error: null })
          };
        }
        if (tableName === 'players') {
          const playerQueryMock = {
            not: jest.fn().mockResolvedValue({ data: mockPlayers.filter(p => !p.name.includes('[test]')), error: null }),
          };
          return { 
            select: jest.fn(() => playerQueryMock),
          };
        }
        if (tableName === 'team_players') {
          return {
            insert: jest.fn((records) => ({
              select: jest.fn().mockResolvedValue({ data: records, error: null }),
            })),
          };
        }
        return { from: jest.fn().mockReturnThis() };
      });
    });

    it('should assign players to teams successfully and designate captains', async () => {
      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);

      expect(result.success).toBe(true);
      expect(result.data?.createdTeamPlayerRecords).toBeDefined();
      const createdRecords = result.data!.createdTeamPlayerRecords;

      const nonTestPlayers = mockPlayers.filter(p => !p.name.includes('[test]'));
      expect(createdRecords.length).toBe(mockTeams.length * playersPerTeam);
      expect(createdRecords.length).toBeLessThanOrEqual(nonTestPlayers.length);

      const teamPlayerCounts: Record<string, number> = {};
      const teamCaptainCounts: Record<string, number> = {};

      createdRecords.forEach(record => {
        teamPlayerCounts[record.team_id] = (teamPlayerCounts[record.team_id] || 0) + 1;
        if (record.position === 1) {
          teamCaptainCounts[record.team_id] = (teamCaptainCounts[record.team_id] || 0) + 1;
        }
      });

      mockTeams.forEach(team => {
        expect(teamPlayerCounts[team.id]).toBe(playersPerTeam);
        expect(teamCaptainCounts[team.id]).toBe(1);
      });
    });

    it('should return an error if fetching players fails', async () => {
      const mockError = { message: 'Error fetching players', details: 'DB error', hint: '', code: '500' };
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      // Override the default mock from beforeEach to simulate a failure
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'teams') {
          // This call happens first and should succeed
          return { 
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: mockTeams, error: null })
          };
        }
        if (tableName === 'players') {
          // This is the call that we want to fail
          return { 
            select: jest.fn().mockReturnValue({ 
              not: jest.fn().mockResolvedValue({ data: null, error: mockError })
            })
          };
        }
        // Default return for any other table calls
        return { from: jest.fn().mockReturnThis() };
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);

      expect(result.success).toBe(false);
      expect(result.message).toContain('Failed to fetch players');
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        'Error assigning players to teams in season:',
        `Failed to fetch players: ${mockError.message}`,
        expect.any(Error)
      );
    });

    it('should handle error when fetching teams', async () => {
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      const mockError = { message: 'Error fetching teams', details: 'DB error', hint: '', code: '500' };
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'teams') {
          return { 
            select: jest.fn().mockReturnThis(), 
            eq: jest.fn().mockResolvedValue({ data: null, error: mockError }) 
          };
        }
        return { from: jest.fn().mockReturnThis() }; // Fallback
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, true);

      expect(result.success).toBe(false);
      expect(result.message).toContain(mockError.message);
      expect(result.error).toBeInstanceOf(Error);
    });

    it('should handle error when inserting team_players', async () => {
      const mockError = { message: 'Insert failed', details: 'DB error', hint: '', code: '500' };
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'teams') {
          return { 
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: mockTeams, error: null })
          };
        }
        if (tableName === 'players') {
          return { 
            select: jest.fn().mockResolvedValue({ data: mockPlayers, error: null })
          };
        }
        if (tableName === 'team_players') {
          return {
            insert: jest.fn().mockReturnValue({ 
              select: jest.fn().mockResolvedValue({ data: null, error: mockError })
            }),
          };
        }
        return { from: jest.fn().mockReturnThis() };
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, true);

      expect(result.success).toBe(false);
      expect(result.message).toContain(mockError.message);
      expect(result.error).toBeInstanceOf(Error);
    });

    it('should assign fewer players if not enough are available, and log a warning', async () => {
      const fewPlayers = mockPlayers.slice(0, 3); // Not enough for a full team
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'players') {
          return { 
            select: jest.fn().mockReturnValue({ 
              not: jest.fn().mockResolvedValue({ data: fewPlayers, error: null })
            })
          };
        }
        if (tableName === 'teams') {
          return { 
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: mockTeams, error: null })
          };
        }
        if (tableName === 'team_players') {
          return {
            insert: jest.fn((records) => ({
              select: jest.fn().mockResolvedValue({ data: records, error: null }),
            })),
          };
        }
        return { from: jest.fn().mockReturnThis() };
      });

      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);

      expect(result.success).toBe(true);
      expect(result.data?.createdTeamPlayerRecords.length).toBe(0); // No full teams can be made
      expect(consoleWarnSpy).toHaveBeenCalledWith(expect.stringContaining('Not enough players available to fully assign'));

      consoleWarnSpy.mockRestore();
    });

    it('should return success with message if no players are found', async () => {
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'players') {
          return { 
            select: jest.fn().mockReturnValue({ 
              not: jest.fn().mockResolvedValue({ data: [], error: null })
            })
          };
        }
        if (tableName === 'teams') {
          return { 
            select: jest.fn().mockReturnThis(),
            eq: jest.fn().mockResolvedValue({ data: mockTeams, error: null })
          };
        }
        return { from: jest.fn().mockReturnThis() };
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, false);
      expect(result.success).toBe(true);
      expect(result.message).toBe('No players found to assign.');
    });

    it('should return success with message if no teams are found', async () => {
      supabaseMock.from.mockImplementation((tableName: string) => {
        if (tableName === 'teams') {
          return { 
            select: jest.fn().mockReturnThis(), 
            eq: jest.fn().mockResolvedValue({ data: [], error: null }) 
          };
        }
        // Player mock is not strictly needed but good practice
        if (tableName === 'players') {
          return { 
            select: jest.fn().mockResolvedValue({ data: mockPlayers, error: null })
          };
        }
        return { from: jest.fn().mockReturnThis() };
      });

      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, playersPerTeam, true);
      expect(result.success).toBe(true);
      expect(result.message).toBe(`No teams found for season ${seasonId}. No players assigned.`);
    });

    it('should return success if playersPerTeam is 0', async () => {
      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, 0, true);
      expect(result.success).toBe(true);
      expect(result.message).toBe('Players per team is 0 or less, no assignments made.');
      expect(supabaseMock.from).not.toHaveBeenCalled();
    });

    it('should not assign test players when includeTestPlayers is false', async () => {
      const result = await service.assignPlayersToAllTeamsInSeason(seasonId, 1, false);
      const nonTestPlayers = mockPlayers.filter(p => !p.name.includes('[test]'));
      
      expect(result.success).toBe(true);
      const createdRecords = result.data!.createdTeamPlayerRecords;
      expect(createdRecords.length).toBe(mockTeams.length * 1);

      const testPlayerIds = mockPlayers.filter(p => p.name.includes('[test]')).map(p => p.id);
      const assignedPlayerIds = createdRecords.map(r => r.player_id);

      const assignedTestPlayer = assignedPlayerIds.some(id => testPlayerIds.includes(id));
      expect(assignedTestPlayer).toBe(false);
    });
  });

});