import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AdminService, Team, TeamOrBye, TeamMatch } from '../../../shared/src/services/adminService';

// Mock AdminService with mocked supabase
vi.mock('../../../shared/src/services/adminService', () => ({ 
  AdminService: vi.fn().mockImplementation(() => ({ 
    supabase: { 
      from: vi.fn().mockReturnThis(), 
      select: vi.fn().mockReturnThis(), 
      ilike: vi.fn().mockReturnThis(), 
      or: vi.fn().mockReturnValue({ data: [{ id: 'blue-course-id', name: 'Heron Lakes Blue Course' }, { id: 'green-course-id', name: 'Heron Lakes Green Course' }], error: null }) 
    } 
  })) 
}));

describe('Schedule Generator', () => {
  let adminService: AdminService;
  let mockTeams: Team[];
  let mockSeason: { id: string; start_date: string };

  beforeEach(() => {
    vi.clearAllMocks();
    adminService = new AdminService({} as any); // Mocked instance, adjust if needed
    mockTeams = [
      { id: 'team1', name: 'Team 1', season_id: 'season1' },
      { id: 'team2', name: 'Team 2', season_id: 'season1' },
      { id: 'team3', name: 'Team 3', season_id: 'season1' },
      { id: 'team4', name: 'Team 4', season_id: 'season1' },
      { id: 'team5', name: 'Team 5', season_id: 'season1' },
      { id: 'team6', name: 'Team 6', season_id: 'season1' }
    ];
    mockSeason = { id: 'season1', start_date: '2025-05-01' };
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

  describe('createMatchesFromSchedule', () => {
    it('should create matches with correct Monday dates regardless of season start date', async () => {
      const testDates = ['2025-05-01', '2025-05-02', '2025-05-03', '2025-05-04', '2025-05-05', '2025-05-06', '2025-05-07'];
      for (const startDate of testDates) {
        const testSeason = { ...mockSeason, start_date: startDate };
        const matches = await adminService.createMatchesFromSchedule(testSeason, mockTeams);
        matches.forEach((match: TeamMatch) => {
          const matchDate = new Date(match.match_date);
          expect(matchDate.getDay()).toBe(1);
        });
        const firstMatchDate = new Date(matches[0].match_date);
        const seasonStartDate = new Date(startDate);
        expect(firstMatchDate.getTime()).toBeGreaterThanOrEqual(seasonStartDate.getTime());
        const dayDiff = (firstMatchDate.getTime() - seasonStartDate.getTime()) / (1000 * 60 * 60 * 24);
        expect(dayDiff).toBeLessThanOrEqual(7);
      }
    });

    it('should alternate between Blue and Green courses every two weeks', async () => {
      const matches = await adminService.createMatchesFromSchedule(mockSeason, mockTeams);
      const matchesByWeek: Record<number, TeamMatch[]> = {};
      matches.forEach((match: TeamMatch) => {
        if (!matchesByWeek[match.week_number]) {
          matchesByWeek[match.week_number] = [];
        }
        matchesByWeek[match.week_number].push(match);
      });
      Object.entries(matchesByWeek).forEach(([weekStr, weekMatches]) => {
        const week = parseInt(weekStr);
        const expectedCoursePattern = Math.floor((week - 1) / 2) % 2;
        const expectedCourseId = expectedCoursePattern === 0 ? 'blue-course-id' : 'green-course-id'; // Use mocked IDs from supabase mock
        weekMatches.forEach((match: TeamMatch) => {
          expect(match.course_id).toBe(expectedCourseId);
        });
      });
    });

    it('should generate consecutive week numbers starting from 1', async () => {
      const matches = await adminService.createMatchesFromSchedule(mockSeason, mockTeams);
      const weekNumbers = [...new Set(matches.map((m: TeamMatch) => m.week_number))].sort((a: number, b: number) => a - b);
      expect(weekNumbers[0]).toBe(1);
      for (let i = 1; i < weekNumbers.length; i++) {
        expect(weekNumbers[i]).toBe(weekNumbers[i-1] + 1);
      }
    });

    it('should generate a timestamp between 3pm and 6pm for tee_time', async () => {
      const matches = await adminService.createMatchesFromSchedule(mockSeason, mockTeams);
      matches.forEach((match: TeamMatch) => {
        if (match.tee_time) {
          const [hourStr] = match.tee_time.split(':');
          const hour = parseInt(hourStr);
          expect(hour).toBeGreaterThanOrEqual(15);
          expect(hour).toBeLessThanOrEqual(18);
        } else {
          expect(match.tee_time).toBeUndefined();
        }
      });
    });
  });
});
