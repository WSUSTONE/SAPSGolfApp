import { SupabaseClient } from '@supabase/supabase-js';
import { TournamentService } from '../services/admin/tournament';
import { Database } from '../types/supabase';
import { Tournament, TournamentStatus, TournamentScoringType } from '../types/tournament';
import { ServiceFactory } from '../services/serviceFactory';

// Mock Supabase client
const mockSupabaseClient = {
  from: jest.fn(),
} as unknown as SupabaseClient<Database>;

// Mock ServiceFactory
const mockServiceFactory = {
  getPlayerRepository: jest.fn(),
  getTeamRepository: jest.fn(),
  getMatchRepository: jest.fn(),
  getTournamentRepository: jest.fn(),
  // Add other required methods if needed
} as unknown as ServiceFactory;

describe('TournamentService', () => {
  let tournamentService: TournamentService;

  beforeEach(() => {
    tournamentService = new TournamentService(mockSupabaseClient, mockServiceFactory);
    jest.clearAllMocks();
  });

  // Test suites for getTournamentById, getTournamentTeams, etc. will go here
  describe('getTournamentById', () => {
      let tournamentSelectMock: jest.Mock;
    let tournamentEqMock: jest.Mock;
    let tournamentMaybeSingleMock: jest.Mock;

    const mockTournamentId = 'tour-uuid-123';
    let mockTournamentData: Tournament;

    beforeEach(() => {
      tournamentMaybeSingleMock = jest.fn();
      tournamentEqMock = jest.fn().mockReturnValue({ maybeSingle: tournamentMaybeSingleMock });
      tournamentSelectMock = jest.fn().mockReturnValue({ eq: tournamentEqMock });

      (mockSupabaseClient.from as jest.Mock).mockImplementation((tableName: string) => {
        if (tableName === 'tournaments') {
          return { select: tournamentSelectMock };
        }
        return { select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), maybeSingle: jest.fn().mockReturnThis() }; // Fallback
      });

      // Basic mock tournament data
      mockTournamentData = {
        id: mockTournamentId,
        name: 'SAPS Championship 2025',
        season_id: 'season-uuid-456',
        start_date: '2025-07-01',
        end_date: '2025-07-05',
        status: 'upcoming' as TournamentStatus, // Cast to TournamentStatus
        scoring_type: 'stroke_play' as TournamentScoringType, // Cast to TournamentScoringType, adjust if 'stroke_play' is not a valid type
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        // Optional fields based on the select query in the service
        is_registration_open: true,
        season: {
          id: 'season-uuid-456',
          name: 'SAPS Tour 2025',
        },
        course: {
          id: 'course-uuid-789',
          name: 'Pebble Beach',
          city: 'Pebble Beach',
          state: 'CA',
          country: 'USA',
        },
      };
    });

    it('should return a tournament successfully by ID', async () => {
      tournamentMaybeSingleMock.mockResolvedValueOnce({ data: mockTournamentData, error: null });

      const result = await tournamentService.getTournamentById(mockTournamentId);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('tournaments');
      expect(tournamentSelectMock).toHaveBeenCalledWith(expect.stringContaining('*')); // Check if select is called with the expected fields
      expect(tournamentEqMock).toHaveBeenCalledWith('id', mockTournamentId);
      expect(tournamentMaybeSingleMock).toHaveBeenCalled();
      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockTournamentData);
      expect(result.error).toBeNull();
    });

    it('should return null data if tournament is not found', async () => {
      tournamentMaybeSingleMock.mockResolvedValueOnce({ data: null, error: null });

      const result = await tournamentService.getTournamentById('non-existent-id');

      expect(result.success).toBe(true); // Operation itself is successful
      expect(result.data).toBeNull();
      expect(result.error).toBeNull();
    });

    it('should return an error if Supabase fails to fetch the tournament', async () => {
      const dbError = { message: 'Supabase error fetching tournament', code: 'T001', details: '', hint: '' };
      tournamentMaybeSingleMock.mockResolvedValueOnce({ data: null, error: dbError });
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const result = await tournamentService.getTournamentById(mockTournamentId);

      expect(result.success).toBe(false);
      expect(result.data).toBeNull();
      expect(result.error).toEqual(dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith(`Error fetching tournament by ID ${mockTournamentId}:`, dbError);
      
      consoleErrorSpy.mockRestore();
    });
  });

});
