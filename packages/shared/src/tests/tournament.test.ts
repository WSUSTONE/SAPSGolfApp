import { SupabaseClient } from '@supabase/supabase-js';
import { TournamentService } from '../services/admin/tournament';
import { Database } from '../types/supabase';
import {
  CreateTournamentInput,
  Tournament,
  TournamentStatus,
  TournamentScoringType,
} from '../types/tournament';
import { ServiceFactory } from '../services/serviceFactory';

// Mock Supabase client
const supabaseFromMock = jest.fn();
const supabaseRpcMock = jest.fn();

const mockSupabaseClient = {
  from: supabaseFromMock,
  rpc: supabaseRpcMock,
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

      supabaseFromMock.mockImplementation((tableName: string) => {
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
        format_category: 'individual',
        format_subtype: 'stroke_play',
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

  describe('createTournament', () => {
    it('creates a tournament with configs and schedule via RPCs', async () => {
      const input: CreateTournamentInput = {
        name: 'Team Cup Event',
        season_id: 'season-uuid-456',
        start_date: '2025-08-01',
        end_date: '2025-08-02',
        scoring_type: 'net',
        status: 'scheduled',
        format_category: 'team',
        format_subtype: 'team_cup_play',
        team_size: 4,
        course_id: 'course-uuid-789',
        is_registration_open: true,
        max_participants: 48,
        entry_fee: 20000,
        registration_deadline: '2025-07-20',
        team_config: {
          team_size: 4,
          total_teams: 2,
          roster_type: 'fixed',
          points_rule: { win: 2, tie: 1 },
          allow_substitutions: false,
        },
        individual_config: {
          tee_time_interval_minutes: 10,
          cut_line: null,
          handicap_adjustment_rule: 'none',
          notes: 'Standard play',
        },
        schedule: [
          {
            day_number: 1,
            date: '2025-08-01',
            sessions: [
              {
                session_number: 1,
                name: 'Morning Foursomes',
                match_format: 'foursomes',
                is_team_format: true,
                max_matches: 6,
                points_per_match: 1,
              },
              {
                session_number: 2,
                name: 'Afternoon Fourball',
                match_format: 'fourball',
                is_team_format: true,
                max_matches: 6,
                points_per_match: 1,
              },
            ],
          },
        ],
      };

      const createdTournament: Tournament = {
        id: 'tour-uuid-001',
        name: input.name,
        season_id: input.season_id,
        start_date: input.start_date,
        end_date: input.end_date,
        status: 'scheduled',
        scoring_type: input.scoring_type,
        team_size: input.team_size,
        course_id: input.course_id,
        is_registration_open: input.is_registration_open,
        max_participants: input.max_participants,
        entry_fee: input.entry_fee,
        registration_deadline: input.registration_deadline,
        format_category: 'team',
        format_subtype: 'team_cup_play',
        created_at: '2025-01-01T00:00:00.000Z',
        updated_at: '2025-01-01T00:00:00.000Z',
      };

      supabaseRpcMock.mockImplementation(async (fnName: string, payload: Record<string, unknown>) => {
        switch (fnName) {
          case 'create_tournament':
            return { data: createdTournament, error: null };
          case 'upsert_tournament_team_config':
            return {
              data: {
                tournament_id: createdTournament.id,
                team_size: payload.p_team_size,
                total_teams: payload.p_total_teams,
                roster_type: payload.p_roster_type,
                points_rule: payload.p_points_rule,
                allow_substitutions: payload.p_allow_substitutions,
                created_at: '2025-01-01T00:00:00.000Z',
                updated_at: '2025-01-01T00:00:00.000Z',
              },
              error: null,
            };
          case 'upsert_tournament_individual_config':
            return {
              data: {
                tournament_id: createdTournament.id,
                tee_time_interval_minutes: payload.p_tee_time_interval_minutes,
                cut_line: payload.p_cut_line,
                handicap_adjustment_rule: payload.p_handicap_adjustment_rule,
                notes: payload.p_notes,
                created_at: '2025-01-01T00:00:00.000Z',
                updated_at: '2025-01-01T00:00:00.000Z',
              },
              error: null,
            };
          case 'upsert_tournament_day_with_sessions':
            return {
              data: {
                day_id: `day-${payload.p_day_number}`,
                tournament_id: createdTournament.id,
                day_number: payload.p_day_number,
                date: payload.p_date,
                created_at: '2025-01-01T00:00:00.000Z',
                updated_at: '2025-01-01T00:00:00.000Z',
                sessions: (payload.p_sessions as any[]).map((session, index) => ({
                  id: `session-${payload.p_day_number}-${index + 1}`,
                  tournament_day_id: `day-${payload.p_day_number}`,
                  session_number: session.session_number,
                  name: session.name,
                  match_format: session.match_format,
                  is_team_format: session.is_team_format,
                  max_matches: session.max_matches ?? null,
                  points_per_match: session.points_per_match,
                  created_at: '2025-01-01T00:00:00.000Z',
                  updated_at: '2025-01-01T00:00:00.000Z',
                })),
              },
              error: null,
            };
          default:
            return { data: null, error: null };
        }
      });

      const result = await tournamentService.createTournament(input);

      expect(result.success).toBe(true);
      expect(result.data).toEqual(createdTournament);
      expect(supabaseRpcMock).toHaveBeenCalledWith(
        'create_tournament',
        expect.objectContaining({
          p_name: input.name,
          p_format_category: input.format_category,
          p_format_subtype: input.format_subtype,
        })
      );
      expect(supabaseRpcMock).toHaveBeenCalledWith(
        'upsert_tournament_team_config',
        expect.objectContaining({ p_team_size: input.team_config?.team_size })
      );
      expect(supabaseRpcMock).toHaveBeenCalledWith(
        'upsert_tournament_individual_config',
        expect.objectContaining({ p_tee_time_interval_minutes: 10 })
      );
      expect(supabaseRpcMock).toHaveBeenCalledWith(
        'upsert_tournament_day_with_sessions',
        expect.objectContaining({ p_day_number: 1, p_sessions: expect.any(Array) })
      );
    });
  });

  describe('getTournamentSchedule', () => {
    it('deserializes day/session rows from the view RPC', async () => {
      const rpcResponse = [
        {
          day_id: 'day-1',
          tournament_id: 'tour-uuid-001',
          day_number: 1,
          date: '2025-08-01',
          created_at: '2025-08-01T00:00:00.000Z',
          updated_at: '2025-08-01T00:00:00.000Z',
          sessions: [
            {
              id: 'session-1',
              tournament_day_id: 'day-1',
              session_number: 1,
              name: 'Morning Foursomes',
              match_format: 'foursomes',
              is_team_format: true,
              max_matches: 6,
              points_per_match: 1,
              created_at: '2025-08-01T00:00:00.000Z',
              updated_at: '2025-08-01T00:00:00.000Z',
            },
            {
              id: 'session-2',
              tournament_day_id: 'day-1',
              session_number: 2,
              name: 'Afternoon Fourball',
              match_format: 'fourball',
              is_team_format: true,
              max_matches: 6,
              points_per_match: 1,
              created_at: '2025-08-01T00:00:00.000Z',
              updated_at: '2025-08-01T00:00:00.000Z',
            },
          ],
        },
      ];

      supabaseRpcMock.mockResolvedValueOnce({ data: rpcResponse, error: null });

      const result = await tournamentService.getTournamentSchedule('tour-uuid-001');

      expect(supabaseRpcMock).toHaveBeenCalledWith(
        'get_tournament_days_with_sessions',
        { p_tournament_id: 'tour-uuid-001' }
      );
      expect(result.success).toBe(true);
      expect(result.data).toEqual([
        {
          id: 'day-1',
          tournament_id: 'tour-uuid-001',
          day_number: 1,
          date: '2025-08-01',
          course_id: null,
          course_name: null,
          created_at: '2025-08-01T00:00:00.000Z',
          updated_at: '2025-08-01T00:00:00.000Z',
          sessions_count: 2,
          sessions: rpcResponse[0].sessions,
        },
      ]);
    });
  });

  describe('getTournamentFormatConfig', () => {
    it('returns combined team and individual configs from RPC', async () => {
      const teamConfig = {
        tournament_id: 'tour-uuid-001',
        team_size: 4,
        total_teams: 2,
        roster_type: 'fixed',
        points_rule: { win: 2 },
        allow_substitutions: false,
        notes: null,
        created_at: '2025-01-01T00:00:00.000Z',
        updated_at: '2025-01-01T00:00:00.000Z',
      };
      const individualConfig = {
        tournament_id: 'tour-uuid-001',
        tee_time_interval_minutes: 10,
        cut_line: null,
        handicap_adjustment_rule: 'none',
        notes: null,
        created_at: '2025-01-01T00:00:00.000Z',
        updated_at: '2025-01-01T00:00:00.000Z',
      };

      supabaseRpcMock.mockResolvedValueOnce({
        data: [{ team_config: teamConfig, individual_config: individualConfig }],
        error: null,
      });

      const result = await tournamentService.getTournamentFormatConfig('tour-uuid-001');

      expect(supabaseRpcMock).toHaveBeenCalledWith('get_tournament_format_config', {
        p_tournament_id: 'tour-uuid-001',
      });
      expect(result.success).toBe(true);
      expect(result.data).toEqual({ team_config: teamConfig, individual_config: individualConfig });
    });
  });
});
