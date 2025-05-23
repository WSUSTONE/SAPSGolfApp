import { describe, it, expect, beforeEach, vi } from 'vitest';
import { generateRoundRobinSchedule, createMatchesFromSchedule } from '../utils/scheduleGenerator';
import { supabase } from '../utils/supabaseClient';

// Mock supabase client
vi.mock('../utils/supabaseClient', () => ({
  supabase: {
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnValue({
      data: [
        { id: 'blue-course-id', name: 'Heron Lakes Blue Course' },
        { id: 'green-course-id', name: 'Heron Lakes Green Course' }
      ],
      error: null
    })
  }
}));

describe('Schedule Generator', () => {
  let mockTeams: any[];
  let mockSeason: any;

  beforeEach(() => {
    // Reset mocks
    vi.clearAllMocks();
    
    // Sample teams for testing
    mockTeams = [
      { id: 'team1', name: 'Team 1', season_id: 'season1' },
      { id: 'team2', name: 'Team 2', season_id: 'season1' },
      { id: 'team3', name: 'Team 3', season_id: 'season1' },
      { id: 'team4', name: 'Team 4', season_id: 'season1' },
      { id: 'team5', name: 'Team 5', season_id: 'season1' },
      { id: 'team6', name: 'Team 6', season_id: 'season1' }
    ];
    
    // Sample season
    mockSeason = {
      id: 'season1',
      start_date: '2025-05-01' // A Wednesday
    };
  });

  describe('generateRoundRobinSchedule', () => {
    it('should generate correct number of rounds for even number of teams', () => {
      const schedule = generateRoundRobinSchedule(mockTeams);
      expect(schedule.length).toBe(mockTeams.length - 1);
    });

    it('should generate correct number of rounds for odd number of teams', () => {
      const oddTeams = mockTeams.slice(0, 5);
      const schedule = generateRoundRobinSchedule(oddTeams);
      expect(schedule.length).toBe(oddTeams.length);
    });

    it('should generate correct number of matches per round for even teams', () => {
      const schedule = generateRoundRobinSchedule(mockTeams);
      schedule.forEach(round => {
        expect(round.length).toBe(mockTeams.length / 2);
      });
    });

    it('should generate matches where each team plays against every other team', () => {
      const schedule = generateRoundRobinSchedule(mockTeams);
      const matchups = new Set<string>();
      
      schedule.forEach(round => {
        round.forEach(match => {
          // Create a unique identifier for each matchup (sorted team IDs)
          const teams = [match.home.id, match.away.id].sort();
          const matchupId = teams.join('-vs-');
          matchups.add(matchupId);
        });
      });
      
      // Each team should play against every other team
      const expectedMatchups = (mockTeams.length * (mockTeams.length - 1)) / 2;
      expect(matchups.size).toBe(expectedMatchups);
    });
  });

  describe('createMatchesFromSchedule', () => {
    it('should create matches with correct Monday dates regardless of season start date', async () => {
      // Test with different season start dates
      const testDates = [
        '2025-05-01', // Thursday
        '2025-05-02', // Friday
        '2025-05-03', // Saturday
        '2025-05-04', // Sunday
        '2025-05-05', // Monday
        '2025-05-06', // Tuesday
        '2025-05-07'  // Wednesday
      ];
      
      for (const startDate of testDates) {
        const testSeason = { ...mockSeason, start_date: startDate };
        const matches = await createMatchesFromSchedule(testSeason, mockTeams);
        
        // Verify all match dates are Mondays
        matches.forEach(match => {
          const matchDate = new Date(match.date);
          // Day of week should be 1 (Monday)
          expect(matchDate.getDay()).toBe(1);
        });
        
        // Check that the first match is on the first Monday on or after the season start
        const firstMatchDate = new Date(matches[0].date);
        const seasonStartDate = new Date(startDate);
        
        // First match should be on or after the season start date
        expect(firstMatchDate.getTime()).toBeGreaterThanOrEqual(seasonStartDate.getTime());
        
        // The difference should be at most 7 days (if start date is Tuesday)
        const dayDiff = (firstMatchDate.getTime() - seasonStartDate.getTime()) / (1000 * 60 * 60 * 24);
        expect(dayDiff).toBeLessThanOrEqual(7);
      }
    });

    it('should alternate between Blue and Green courses every two weeks', async () => {
      const matches = await createMatchesFromSchedule(mockSeason, mockTeams);
      
      // Group matches by week
      const matchesByWeek: Record<number, any[]> = {};
      matches.forEach(match => {
        if (!matchesByWeek[match.week_number]) {
          matchesByWeek[match.week_number] = [];
        }
        matchesByWeek[match.week_number].push(match);
      });
      
      // Check course assignments
      Object.entries(matchesByWeek).forEach(([weekStr, weekMatches]) => {
        const week = parseInt(weekStr);
        const expectedCoursePattern = Math.floor((week - 1) / 2) % 2;
        const expectedCourseName = expectedCoursePattern === 0 ? 'Heron Lakes Blue Course' : 'Heron Lakes Green Course';
        
        weekMatches.forEach(match => {
          expect(match.course).toBe(expectedCourseName);
        });
      });
    });

    it('should generate consecutive week numbers starting from 1', async () => {
      const matches = await createMatchesFromSchedule(mockSeason, mockTeams);
      
      // Extract week numbers and sort them
      const weekNumbers = [...new Set(matches.map(m => m.week_number))].sort((a, b) => a - b);
      
      // Check that we have consecutive weeks starting from 1
      expect(weekNumbers[0]).toBe(1);
      for (let i = 1; i < weekNumbers.length; i++) {
        expect(weekNumbers[i]).toBe(weekNumbers[i-1] + 1);
      }
    });

    it('should generate a timestamp between 3pm and 6pm for tee_time', async () => {
      const matches = await createMatchesFromSchedule(mockSeason, mockTeams);
      
      matches.forEach(match => {
        const [hourStr] = match.tee_time.split(':');
        const hour = parseInt(hourStr);
        expect(hour).toBeGreaterThanOrEqual(15); // 3pm
        expect(hour).toBeLessThanOrEqual(18); // 6pm
      });
    });
  });
});
