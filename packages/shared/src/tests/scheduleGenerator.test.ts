import { Team } from '../types/team';
import { MatchStatus, TeamMatchDetails, UpcomingMatch, TeamMatch } from '../types/match';
import { Course } from '../types/course';
import { Scheduling } from '../services/admin/scheduling';
import { AdminService } from '../services/adminService';
import { NinePlayed } from '../types/enums';



// Test Constants - Add these at the top of the file, after imports but before test suites
const TEST_SEASON = {
  id: 'test-season-1',
  name: '2025 Season',
  start_date: '2025-04-01',
  end_date: '2025-10-31',
  is_active: true
};

const TEST_COURSES = [
  { 
    id: 'blue-course-id', 
    name: 'Heron Lakes Blue Course',
    address: '3500 N Victory Blvd, Portland, OR 97217',
    phone: '(503) 289-1818'
  },
  { 
    id: 'green-course-id', 
    name: 'Heron Lakes Green Course',
    address: '3500 N Victory Blvd, Portland, OR 97217',
    phone: '(503) 289-1818'
  }
];

const TEST_TEAMS = [
  { id: 'team1', name: 'Team 1', season_id: 'test-season-1' },
  { id: 'team2', name: 'Team 2', season_id: 'test-season-1' },
  { id: 'team3', name: 'Team 3', season_id: 'test-season-1' },
  { id: 'team4', name: 'Team 4', season_id: 'test-season-1' }
];

const TEST_PLAYERS = [
  { id: 'player1', name: 'Player 1', email: 'player1@example.com', phone: '555-0101' },
  { id: 'player2', name: 'Player 2', email: 'player2@example.com', phone: '555-0102' },
  { id: 'player3', name: 'Player 3', email: 'player3@example.com', phone: '555-0103' },
  { id: 'player4', name: 'Player 4', email: 'player4@example.com', phone: '555-0104' }
];

const TEST_TEAM_PLAYERS = [
  // Team 1 players
  { id: 'tp1', team_id: 'team1', player_id: 'player1', position: 1 },
  { id: 'tp2', team_id: 'team1', player_id: 'player2', position: 2 },
  // ... add more team players as needed
];

const TEST_TEES = [
  { id: 'blue-tee', course_id: 'blue-course-id', color: 'blue', slope: 120, rating: 70.0 },
  { id: 'white-tee', course_id: 'blue-course-id', color: 'white', slope: 115, rating: 68.0 },
  { id: 'green-tee', course_id: 'green-course-id', color: 'green', slope: 118, rating: 69.0 }
];
