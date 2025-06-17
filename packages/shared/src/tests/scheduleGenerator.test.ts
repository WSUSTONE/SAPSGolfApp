import { AdminService, Team, TeamOrBye } from '../services/adminService';
import { MatchStatus, TeamMatch, PlayerMatch } from '../types/match'; // Added import for MatchStatus, TeamMatch, and PlayerMatch
import { Scheduling } from '../services/admin/scheduling';
import * as sinon from 'sinon'; // Added sinon import

// Mock AdminService and its dependencies
const mockSupabaseClient = {
  from: jest.fn().mockReturnThis(),
  select: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(), // Default to resolving with empty data
  insert: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
  update: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
  delete: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
  rpc: jest.fn(() => Promise.resolve({ data: null, error: null })).mockReturnThis(),
  ilike: jest.fn().mockReturnThis(), // Chained, does not directly return promise
  or: jest.fn().mockReturnValue({ data: [{ id: 'blue-course-id', name: 'Heron Lakes Blue Course' }, { id: 'green-course-id', name: 'Heron Lakes Green Course' }], error: null }), // Synchronous return for the specific case in createTeamMatchesFromSchedule
  eq: jest.fn().mockReturnThis(), // Chained
  order: jest.fn().mockReturnThis(), // Chained
  limit: jest.fn().mockReturnThis(), // Chained
  range: jest.fn().mockReturnThis(), // Chained
  // Terminal methods that return promises
  single: jest.fn().mockResolvedValue({ data: {}, error: null }),
  maybeSingle: jest.fn().mockResolvedValue({ data: {}, error: null }),
  // Ensure that if select() itself is awaited, it resolves. Specific chained calls like .or() can override.
  then: jest.fn((resolve) => resolve({ data: [], error: null })) // Make the object thenable by default
};

// Specific override for the 'courses' query used in createTeamMatchesFromSchedule
mockSupabaseClient.from = jest.fn((table: string) => {
  if (table === 'courses') {
    return {
      select: jest.fn().mockReturnThis(), // Keep it chainable
      or: jest.fn().mockResolvedValue({ 
        data: [{ id: 'blue-course-id', name: 'Heron Lakes Blue Course' }, { id: 'green-course-id', name: 'Heron Lakes Green Course' }], 
        error: null 
      }),
      // Add other methods chained off from('courses') if necessary
      then: jest.fn((resolve) => resolve({ data: [], error: null })) // Default thenable for from('courses')
    };
  }
  // Default behavior for other tables
  return {
    select: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
    insert: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
    update: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
    delete: jest.fn(() => Promise.resolve({ data: [], error: null })).mockReturnThis(),
    rpc: jest.fn(() => Promise.resolve({ data: null, error: null })).mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    // ... other chained methods ...
    then: jest.fn((resolve) => resolve({ data: [], error: null }))
  };
});

// Re-assign the specific 'or' mock after defining 'from'
// This ensures the courses query gets its specific mock for 'or'
const coursesFromChain = mockSupabaseClient.from('courses');
if (coursesFromChain && typeof coursesFromChain.or === 'function') {
  (coursesFromChain.or as jest.Mock).mockResolvedValue({ 
    data: [{ id: 'blue-course-id', name: 'Heron Lakes Blue Course' }, { id: 'green-course-id', name: 'Heron Lakes Green Course' }], 
    error: null 
  });
}

jest.mock('../services/adminService', () => {
  const actualModule = jest.requireActual('../services/adminService');
  return {
    __esModule: true, // Important for modules with default exports or mixed exports
    ...actualModule, // Spread all actual exports (includes types like Team, TeamMatch, TeamOrBye)
    AdminService: jest.fn().mockImplementation((supabaseClient?: any) => {
      // mockSupabaseClient must be defined in the scope accessible to this factory, which it is.
      return new actualModule.AdminService(supabaseClient || mockSupabaseClient);
    }),
  };
});

// Import Team, TeamOrBye, TeamMatch if they are not automatically available or for clarity
// import { Team, TeamOrBye, TeamMatch } from '../services/adminService'; // Already imported above if AdminService is the source

describe('Schedule Generator', () => {
  let adminService: AdminService;
  let mockTeams: Team[];

  beforeEach(() => {
    jest.clearAllMocks();
    // Instantiate AdminService. It should pick up the mocked constructor or use the mockSupabaseClient.
    // The mock above is designed so that new AdminService() will use mockSupabaseClient via ActualAdminService(mockSupabaseClient)
    adminService = new AdminService(mockSupabaseClient as any);
    mockTeams = [
      { id: 'team1', name: 'Team 1', season_id: 'season1' },
      { id: 'team2', name: 'Team 2', season_id: 'season1' },
      { id: 'team3', name: 'Team 3', season_id: 'season1' },
      { id: 'team4', name: 'Team 4', season_id: 'season1' },
      { id: 'team5', name: 'Team 5', season_id: 'season1' },
      { id: 'team6', name: 'Team 6', season_id: 'season1' }
    ];
  });

  describe('generateRoundRobinSchedule', () => {
    it('should generate correct number of rounds for even number of teams', async () => {
      const schedule = await adminService.generateRoundRobinSchedule(mockTeams);
      expect(schedule.length).toBe(mockTeams.length - 1);
    });

    it('should generate correct number of rounds for odd number of teams', async () => {
      const oddTeams = mockTeams.slice(0, 5);
      const schedule = await adminService.generateRoundRobinSchedule(oddTeams);
      expect(schedule.length).toBe(oddTeams.length);
    });

    it('should generate correct number of matches per round for even teams', async () => {
      const schedule = await adminService.generateRoundRobinSchedule(mockTeams);
      schedule.forEach((round: Array<{ home: Team; away: TeamOrBye }>) => {
        expect(round.length).toBe(mockTeams.length / 2);
      });
    });

    it('should generate matches where each team plays against every other team', async () => {
      const schedule = await adminService.generateRoundRobinSchedule(mockTeams);
      const matchups = new Set<string>();
      schedule.forEach((round: Array<{ home: Team; away: TeamOrBye }>) => {
        round.forEach((match: { home: Team; away: TeamOrBye }) => {
          const teams = [match.home.id, match.away.id].sort((a, b) => a.localeCompare(b));
          const matchupId = teams.join('-vs-');
          matchups.add(matchupId);
        });
      });
      const expectedMatchups = (mockTeams.length * (mockTeams.length - 1)) / 2;
      expect(matchups.size).toBe(expectedMatchups);
    });
  });

  describe('generateTeeTimesForWeek', () => {
    let scheduling: Scheduling;

    beforeEach(() => {
      scheduling = new Scheduling(mockSupabaseClient as any);
    });

    it('should generate the correct number of tee times', async () => {
      const teeTimes = await scheduling.generateTeeTimesForWeek();
      // 3:00 PM to 6:00 PM inclusive, 10-min intervals: (18 - 15) * 6 + 1 = 19 time slots
      // Each time slot has front and back nine: 19 * 2 = 38 tee times
      expect(teeTimes.length).toBe(38);
    });

    it('should generate tee times starting at 3:00 PM and ending at 6:00 PM', async () => {
      const teeTimes = await scheduling.generateTeeTimesForWeek();
      const firstTime = new Date(teeTimes[0].time);
      const lastTime = new Date(teeTimes[teeTimes.length - 1].time);

      expect(firstTime.getHours()).toBe(15);
      expect(firstTime.getMinutes()).toBe(0);
      expect(lastTime.getHours()).toBe(18);
      expect(lastTime.getMinutes()).toBe(0);
    });

    it('should generate tee times at 10-minute intervals', async () => {
      const teeTimes = await scheduling.generateTeeTimesForWeek();
      for (let i = 0; i < teeTimes.length - 2; i += 2) { // Check pairs for front/back
        const time1 = new Date(teeTimes[i].time).getTime();
        const time2 = new Date(teeTimes[i + 2].time).getTime(); // Next distinct time slot
        expect(time2 - time1).toBe(10 * 60 * 1000); // 10 minutes in milliseconds
      }
    });

    it('should include front and back nine for each time slot', async () => {
      const teeTimes = await scheduling.generateTeeTimesForWeek();
      for (let i = 0; i < teeTimes.length; i += 2) {
        expect(teeTimes[i].time.toISOString()).toBe(teeTimes[i+1].time.toISOString());
        expect([teeTimes[i].nine, teeTimes[i+1].nine].sort()).toEqual(['back', 'front']);
      }
    });

    it('should format teeTime string correctly (e.g., H:MM AM/PM)', async () => {
      const teeTimes = await scheduling.generateTeeTimesForWeek();
      // Example: 3:00 PM, 3:10 PM
      const timeRegex = /^\d{1,2}:\d{2} (AM|PM)$/;
      teeTimes.forEach(tt => {
        expect(tt.teeTime).toMatch(timeRegex);
      });
      expect(teeTimes[0].teeTime).toBe('3:00 PM');
      expect(teeTimes[teeTimes.length -1].teeTime).toBe('6:00 PM');
    });

    it('should mark all generated tee times as available', async () => {
      const teeTimes = await scheduling.generateTeeTimesForWeek();
      teeTimes.forEach(tt => {
        expect(tt.available).toBe(true);
      });
    });
  });

  describe('createTeamMatches', () => {
    let scheduling: Scheduling;
    const mockTeamMatchInput = {
      homeTeamId: 'ht1',
      awayTeamId: 'at1',
      matchDate: '2024-01-15',
      courseId: 'c1',
      courseName: 'Heron Lakes Blue',
      weekNumber: 1,
      seasonId: 's1',
    };
    const mockExpectedTeamMatch: TeamMatch = {
      id: 'matchGeneratedId123',
      home_team_id: mockTeamMatchInput.homeTeamId,
      away_team_id: mockTeamMatchInput.awayTeamId,
      date: mockTeamMatchInput.matchDate,
      course: mockTeamMatchInput.courseName,
      course_id: mockTeamMatchInput.courseId,
      week_number: mockTeamMatchInput.weekNumber,
      season_id: mockTeamMatchInput.seasonId,
      status: MatchStatus.Scheduled,
    };

    let insertMock: jest.Mock;
    let selectMock: jest.Mock;

    beforeEach(() => {
      scheduling = new Scheduling(mockSupabaseClient as any);
      // Reset and configure the mock for this specific test suite
      insertMock = jest.fn().mockReturnThis(); 
      selectMock = jest.fn().mockResolvedValue({ data: [mockExpectedTeamMatch], error: null }); 

      mockSupabaseClient.from = jest.fn((table: string) => {
        if (table === 'matches') {
          return {
            insert: insertMock,
            select: selectMock,
          };
        }
        // Default return for other tables to prevent errors if 'from' is called with unexpected table names
        return {
          insert: jest.fn().mockReturnThis(),
          select: jest.fn().mockResolvedValue({ data: [], error: null }),
          update: jest.fn().mockReturnThis(),
          delete: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
        };
      });
    });

    it('should call Supabase insert with the correct payload and return the new team match', async () => {
      const result = await scheduling.createTeamMatches(
        mockTeamMatchInput.homeTeamId,
        mockTeamMatchInput.awayTeamId,
        mockTeamMatchInput.matchDate,
        mockTeamMatchInput.courseId,
        mockTeamMatchInput.courseName,
        mockTeamMatchInput.weekNumber,
        mockTeamMatchInput.seasonId
      );

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(insertMock).toHaveBeenCalledWith(expect.objectContaining({
        home_team_id: mockTeamMatchInput.homeTeamId,
        away_team_id: mockTeamMatchInput.awayTeamId,
        date: mockTeamMatchInput.matchDate,
        course_id: mockTeamMatchInput.courseId,
        course: mockTeamMatchInput.courseName,
        week_number: mockTeamMatchInput.weekNumber,
        season_id: mockTeamMatchInput.seasonId,
        status: MatchStatus.Scheduled,
      }));
      expect(selectMock).toHaveBeenCalled();
      expect(result).toEqual([mockExpectedTeamMatch]);
    });

    it('should throw an error if Supabase insert fails and log errors', async () => {
      const errorMessage = 'Supabase insert error';
      const dbError = { message: errorMessage, details: '', hint: '', code: '12345' };
      // Override the selectMock for this specific test case to simulate an error
      selectMock.mockResolvedValueOnce({ data: null, error: dbError });

      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      await expect(scheduling.createTeamMatches(
        mockTeamMatchInput.homeTeamId,
        mockTeamMatchInput.awayTeamId,
        mockTeamMatchInput.matchDate,
        mockTeamMatchInput.courseId,
        mockTeamMatchInput.courseName,
        mockTeamMatchInput.weekNumber,
        mockTeamMatchInput.seasonId
      )).rejects.toThrow(`Failed to create team match: ${errorMessage}`);

      expect(consoleErrorSpy).toHaveBeenCalledWith('Error creating team match:', dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith('Exception in createTeamMatches:', expect.any(Error));
      // Check if the second console.error was called with an error object whose message matches the expected one
      expect(consoleErrorSpy.mock.calls[1][1].message).toBe(`Failed to create team match: ${errorMessage}`);

      consoleErrorSpy.mockRestore();
    });
  });

  describe('Scheduling Service - createPlayerMatchesForDate', () => {
    let schedulingInstance: Scheduling;
    let createPlayerMatchesSpy: jest.SpyInstance;

    const mockPlayerMatch1: PlayerMatch = {
      id: 'pm-uuid-1',
      match_id: 'tm-uuid-1',
      player_id: 'player-1-uuid',
      opponent_id: 'player-2-uuid',
      points: 0,
      opponent_points: 0,
      nine_played: 'front',
      tee_time: '3:00 PM',
    };
    const mockPlayerMatch2: PlayerMatch = {
      id: 'pm-uuid-2',
      match_id: 'tm-uuid-1',
      player_id: 'player-3-uuid',
      opponent_id: 'player-4-uuid',
      points: 0,
      opponent_points: 0,
      nine_played: 'front',
      tee_time: '3:10 PM',
    };

    const mockTeamMatchForWeek1_1: Partial<TeamMatch> & { id: string; home_team_id: string; away_team_id: string; date: string; course_id: string; course: string; week_number: number; } = {
      id: 'tm-uuid-1',
      home_team_id: 'teamA-uuid',
      away_team_id: 'teamB-uuid',
      date: '2024-07-15',
      course_id: 'course-blue-uuid',
      course: 'Heron Lakes Blue',
      week_number: 1,
    };

    beforeEach(() => {
      jest.clearAllMocks();
      schedulingInstance = new Scheduling(mockSupabaseClient as any);
      createPlayerMatchesSpy = jest.spyOn(schedulingInstance, 'createPlayerMatches');
      createPlayerMatchesSpy.mockResolvedValue([]); 
    });

    afterEach(() => {
      // jest.clearAllMocks() is in beforeEach, so not strictly needed here unless there's a reason
    });

    it('should successfully generate player matches for a given week', async () => {
      const weekNumber = 1;
      const eqMock = jest.fn().mockResolvedValue({ data: [mockTeamMatchForWeek1_1], error: null });
      const selectFnMock = jest.fn().mockReturnThis(); 
      
      mockSupabaseClient.from = jest.fn().mockReturnValue({
        select: selectFnMock, 
        eq: eqMock, 
      });

      createPlayerMatchesSpy.mockImplementation(async (homeTeamId: string, awayTeamId: string, matchDate: string, courseId: string, isFront: boolean) => {
        if (
          homeTeamId === mockTeamMatchForWeek1_1.home_team_id &&
          awayTeamId === mockTeamMatchForWeek1_1.away_team_id &&
          matchDate === mockTeamMatchForWeek1_1.date &&
          courseId === mockTeamMatchForWeek1_1.course_id &&
          isFront === true
        ) {
          return [mockPlayerMatch1, mockPlayerMatch2];
        }
        return [];
      });

      const result = await schedulingInstance.createPlayerMatchesForDate(weekNumber);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      const fromReturnValue = mockSupabaseClient.from.mock.results[0].value;
      expect(fromReturnValue.select).toHaveBeenCalledWith('id, home_team_id, away_team_id, date, course_id, week_number, course');
      expect(fromReturnValue.eq).toHaveBeenCalledWith('week_number', weekNumber);
      expect(createPlayerMatchesSpy).toHaveBeenCalledTimes(1);
      expect(result).toEqual([mockPlayerMatch1, mockPlayerMatch2]);
    });

    it('should return an empty array if no team matches are found for the week', async () => {
      const weekNumber = 2;
      const eqMock = jest.fn().mockResolvedValue({ data: [], error: null });
      mockSupabaseClient.from = jest.fn().mockReturnValue({ select: jest.fn().mockReturnThis(), eq: eqMock });

      createPlayerMatchesSpy.mockClear();
      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      const result = await schedulingInstance.createPlayerMatchesForDate(weekNumber);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('matches');
      expect(eqMock).toHaveBeenCalledWith('week_number', weekNumber);
      expect(createPlayerMatchesSpy).not.toHaveBeenCalled();
      expect(result).toEqual([]);
      expect(consoleWarnSpy).toHaveBeenCalledWith(`No matches found for week ${weekNumber}. Returning empty array.`);

      consoleWarnSpy.mockRestore();
    });

    it('should throw an error if fetching team matches fails', async () => {
      const weekNumber = 3;
      const dbError = { message: 'Database connection failed' };
      const eqMock = jest.fn().mockResolvedValue({ data: null, error: dbError });
      mockSupabaseClient.from = jest.fn().mockReturnValue({ select: jest.fn().mockReturnThis(), eq: eqMock });

      createPlayerMatchesSpy.mockClear();
      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      await expect(schedulingInstance.createPlayerMatchesForDate(weekNumber))
        .rejects
        .toThrow(`Failed to create player matches for week ${weekNumber}: Error fetching matches for week ${weekNumber}`); // Adjusted to match the actual error thrown by the service
        
      expect(createPlayerMatchesSpy).not.toHaveBeenCalled();
      expect(consoleErrorSpy).toHaveBeenCalledWith(`Error fetching matches for week ${weekNumber}:`, dbError);
      expect(consoleErrorSpy).toHaveBeenCalledWith(`Error in createPlayerMatchesForDate for week ${weekNumber}:`, expect.any(Error));
      // Check the message of the error object passed to the second console.error call
      const actualError = consoleErrorSpy.mock.calls[1][1] as Error;
      expect(actualError.message).toBe(`Error fetching matches for week ${weekNumber}`);

      consoleErrorSpy.mockRestore();
    });

    it('should handle incomplete team match data by skipping and logging an error', async () => {
      const weekNumber = 4;
      const incompleteMatch: Partial<TeamMatch> = { id: 'tm-uuid-incomplete', week_number: weekNumber };
      const validMatch = { ...mockTeamMatchForWeek1_1, id: 'tm-uuid-valid', week_number: weekNumber };
      
      const eqMock = jest.fn().mockResolvedValue({ data: [incompleteMatch, validMatch], error: null });
      mockSupabaseClient.from = jest.fn().mockReturnValue({ select: jest.fn().mockReturnThis(), eq: eqMock });

      createPlayerMatchesSpy.mockImplementation(async (homeTeamId: string, awayTeamId: string, matchDate: string, courseId: string, isFront: boolean) => {
        if (
          homeTeamId === validMatch.home_team_id &&
          awayTeamId === validMatch.away_team_id &&
          matchDate === validMatch.date &&
          courseId === validMatch.course_id &&
          isFront === false
        ) {
          return [mockPlayerMatch1];
        }
        return [];
      });

      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const result = await schedulingInstance.createPlayerMatchesForDate(weekNumber);

      expect(consoleErrorSpy).toHaveBeenCalledWith('Incomplete or invalid match data, skipping player match creation for match ID:', 'tm-uuid-incomplete', incompleteMatch);
      expect(createPlayerMatchesSpy).toHaveBeenCalledTimes(1);
      expect(createPlayerMatchesSpy).toHaveBeenCalledWith(validMatch.home_team_id, validMatch.away_team_id, validMatch.date, validMatch.course_id, false);
      expect(result).toEqual([mockPlayerMatch1]);

      consoleErrorSpy.mockRestore();
    });
  });
}); 
