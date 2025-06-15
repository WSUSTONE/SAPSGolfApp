import { AdminService, Team, TeamOrBye } from '../services/adminService';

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

});
