import { SupabaseClient } from '@supabase/supabase-js';
import { MatchService } from '../services/admin/matches';
import { TeamMatch, MatchStatus } from '../types/match';
import { Database } from '../types/supabase';

// Mock Supabase client
const mockSupabaseClient = {
  from: jest.fn(),
  // Add other Supabase methods if needed by MatchService, e.g., rpc
} as unknown as SupabaseClient<Database>;

describe('MatchService', () => {
  let matchService: MatchService;

  beforeEach(() => {
    jest.clearAllMocks();
    matchService = new MatchService(mockSupabaseClient);
  });

  // Test suites for each method will go here
  describe('getMatchesBySeason', () => {
    const mockSeasonId = 'season-123';
    const mockRawSupabaseMatch = {
      id: 'match-1',
      season_id: mockSeasonId,
      home_team_id: 'team-h1',
      away_team_id: 'team-a1',
      course: "", // Added empty string for course
      course_id: 'course-c1',
      date: '2024-07-01',
      week_number: 1,
      home_team_score: null,
      away_team_score: null,
      status: MatchStatus.Scheduled,
      tee_time: '10:00',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      home_team: { id: 'team-h1', name: 'Home Team 1', season_id: mockSeasonId },
      away_team: { id: 'team-a1', name: 'Away Team 1', season_id: mockSeasonId },
    };

    const mockExpectedTeamMatch: TeamMatch = {
      id: 'match-1',
      season_id: mockSeasonId,
      home_team_id: 'team-h1',
      away_team_id: 'team-a1',
      course: "", // Added empty string for course
      course_id: 'course-c1',
      date: '2024-07-01',
      week_number: 1,
      home_team_score: null,
      away_team_score: null,
      status: MatchStatus.Scheduled,
      tee_time: '10:00',
      created_at: mockRawSupabaseMatch.created_at,
      updated_at: mockRawSupabaseMatch.updated_at,
      home_team: { id: 'team-h1', name: 'Home Team 1', season_id: mockSeasonId },
      away_team: { id: 'team-a1', name: 'Away Team 1', season_id: mockSeasonId },
    };

    let selectMock_GS: jest.Mock;
    let eqMock_GS: jest.Mock;
    let firstOrderMock_GS: jest.Mock;
    let secondOrderMock_GS: jest.Mock; // Renamed from finalOrderMock for clarity

    beforeEach(() => {
      secondOrderMock_GS = jest.fn(); // This mock is for the second .order() and resolves the promise
      firstOrderMock_GS = jest.fn().mockReturnValue({ order: secondOrderMock_GS }); // First .order() returns obj with the second .order()
      eqMock_GS = jest.fn().mockReturnValue({ order: firstOrderMock_GS });
      selectMock_GS = jest.fn().mockReturnValue({ eq: eqMock_GS });
      
      // Reset from for this suite to ensure it uses selectMock_GS
      const fromMock = mockSupabaseClient.from as jest.Mock;
      if (fromMock.mockClear) {
        fromMock.mockClear();
      }
      mockSupabaseClient.from = jest.fn().mockReturnValue({ select: selectMock_GS });
    });

    it('should fetch matches for a given season successfully', async () => {
      secondOrderMock_GS.mockResolvedValueOnce({ data: [mockRawSupabaseMatch], error: null });

      const result = await matchService.getMatchesBySeason(mockSeasonId);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(selectMock_GS).toHaveBeenCalledWith(expect.stringContaining('home_team:home_team_id(id, name, season_id)'));
      expect(eqMock_GS).toHaveBeenCalledWith('season_id', mockSeasonId);
      expect(firstOrderMock_GS).toHaveBeenCalledWith('week_number', { ascending: true });
      expect(secondOrderMock_GS).toHaveBeenCalledWith('date', { ascending: true });
      expect(result.success).toBe(true);
      expect(result.data).toEqual([mockExpectedTeamMatch]);
      expect(result.error).toBeNull();
    });

    it('should return an error if Supabase fails to fetch matches', async () => {
      const dbError = { message: 'Supabase error', details: 'details', hint: 'hint', code: '123' };
      secondOrderMock_GS.mockResolvedValueOnce({ data: null, error: dbError });
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const result = await matchService.getMatchesBySeason(mockSeasonId);

      expect(result.success).toBe(false);
      expect(result.data).toEqual([]);
      expect(result.error).toEqual(dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error getting matches by season:', dbError);
      consoleErrorSpy.mockRestore();
    });

    it('should return an empty array if no matches are found for the season', async () => {
      secondOrderMock_GS.mockResolvedValueOnce({ data: [], error: null });

      const result = await matchService.getMatchesBySeason(mockSeasonId);

      expect(result.success).toBe(true);
      expect(result.data).toEqual([]);
      expect(result.error).toBeNull();
    });

    it('should return an error if no season ID is provided', async () => {
      const result = await matchService.getMatchesBySeason('');

      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
      expect(result.success).toBe(false);
      expect(result.data).toEqual([]);
      expect(result.error).toEqual(new Error('No season ID provided'));
    });
  });

  describe('saveMatchesToDatabase', () => {
    const mockTeamMatch1: TeamMatch = {
      id: 'match-s1',
      season_id: 'season-s123',
      home_team_id: 'team-sh1',
      away_team_id: 'team-sa1',
      course_id: 'course-sc1',
      date: '2024-07-10',
      week_number: 2,
      status: MatchStatus.Scheduled,
      course: 'Course S1',
      home_team: { id: 'team-sh1', name: 'Home Save Team 1', season_id: 'season-s123' },
      away_team: { id: 'team-sa1', name: 'Away Save Team 1', season_id: 'season-s123' },
    };
    const mockTeamMatch2: TeamMatch = {
      id: 'match-s2',
      season_id: 'season-s123',
      home_team_id: 'team-sh2',
      away_team_id: 'team-sa2',
      course_id: 'course-sc2',
      date: '2024-07-11',
      week_number: 2,
      status: MatchStatus.Scheduled,
      course: 'Course S2',
      home_team: { id: 'team-sh2', name: 'Home Save Team 2', season_id: 'season-s123' },
      away_team: { id: 'team-sa2', name: 'Away Save Team 2', season_id: 'season-s123' },
    };
    const mockMatchesToSave: TeamMatch[] = [mockTeamMatch1, mockTeamMatch2];

    let insertMock: jest.Mock;
    let selectMockForSave: jest.Mock;

    beforeEach(() => {
      selectMockForSave = jest.fn();
      insertMock = jest.fn().mockReturnValue({ select: selectMockForSave });
      // Ensure 'from' is reset for this describe block if it was mocked differently before
      // Cast to jest.Mock to access mockClear
      const fromMock = mockSupabaseClient.from as jest.Mock;
      if (fromMock.mockClear) {
        fromMock.mockClear();
      }
      mockSupabaseClient.from = jest.fn().mockReturnValue({ insert: insertMock });
    });

    it('should save matches to the database successfully', async () => {
      selectMockForSave.mockResolvedValueOnce({ data: mockMatchesToSave, error: null });

      const result = await matchService.saveMatchesToDatabase(mockMatchesToSave);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(insertMock).toHaveBeenCalledWith(mockMatchesToSave);
      expect(selectMockForSave).toHaveBeenCalledTimes(1);
      expect(result).toEqual(mockMatchesToSave);
    });

    it('should throw an error if Supabase fails to save matches', async () => {
      const dbError = { message: 'Supabase insert error', details: 'details', hint: 'hint', code: '456' };
      selectMockForSave.mockResolvedValueOnce({ data: null, error: dbError });
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      await expect(matchService.saveMatchesToDatabase(mockMatchesToSave)).rejects.toEqual(dbError);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(insertMock).toHaveBeenCalledWith(mockMatchesToSave);
      expect(consoleErrorSpy).toHaveBeenCalledWith('Error creating matches:', dbError);
      consoleErrorSpy.mockRestore();
    });

    it('should handle an empty array of matches successfully', async () => {
      const emptyMatches: TeamMatch[] = [];
      selectMockForSave.mockResolvedValueOnce({ data: [], error: null });

      const result = await matchService.saveMatchesToDatabase(emptyMatches);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(insertMock).toHaveBeenCalledWith(emptyMatches);
      expect(selectMockForSave).toHaveBeenCalledTimes(1);
      expect(result).toEqual([]);
    });
  });

  describe('deleteMatchesForSeason', () => {
    const mockSeasonId = 'season-d123';

    let deleteMock: jest.Mock;
    let eqMockForDelete: jest.Mock;

    beforeEach(() => {
      eqMockForDelete = jest.fn();
      deleteMock = jest.fn().mockReturnValue({ eq: eqMockForDelete });
      // Ensure 'from' is reset for this describe block
      const fromMock = mockSupabaseClient.from as jest.Mock;
      if (fromMock.mockClear) {
        fromMock.mockClear();
      }
      mockSupabaseClient.from = jest.fn().mockReturnValue({ delete: deleteMock });
    });

    it('should delete matches for a season successfully', async () => {
      eqMockForDelete.mockResolvedValueOnce({ error: null });

      const result = await matchService.deleteMatchesForSeason(mockSeasonId);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(deleteMock).toHaveBeenCalledTimes(1);
      expect(eqMockForDelete).toHaveBeenCalledWith('season_id', mockSeasonId);
      expect(result.success).toBe(true);
      expect(result.data).toBeNull();
      expect(result.error).toBeNull();
    });

    it('should return an error if Supabase fails to delete matches', async () => {
      const dbError = { message: 'Supabase delete error', details: 'details', hint: 'hint', code: '789' };
      eqMockForDelete.mockResolvedValueOnce({ error: dbError });
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const result = await matchService.deleteMatchesForSeason(mockSeasonId);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(deleteMock).toHaveBeenCalledTimes(1);
      expect(eqMockForDelete).toHaveBeenCalledWith('season_id', mockSeasonId);
      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith(`Error deleting matches for season ${mockSeasonId}:`, dbError);
      consoleErrorSpy.mockRestore();
    });
  });
});

