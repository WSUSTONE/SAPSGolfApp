import { Course } from './course';

export interface Match {
  id: string;
  teamMatchId: string;
  player1Id: string;
  player2Id: string;
  player1Handicap: number;
  player2Handicap: number;
  player1Points: number;
  player2Points: number;
  courseId: string;
  teeId: string;
  date: string;
  isCompleted: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface HoleScore {
  id: string;
  matchId: string;
  holeNumber: number;
  player1Score: number;
  player2Score: number;
  player1NetScore: number;
  player2NetScore: number;
  player1Points: number;
  player2Points: number;
  player1GetsStroke: boolean;
  player2GetsStroke: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TeamMatch {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  date: string;
  teeTime: string;
  course: string;
  homeTeamScore: number;
  awayTeamScore: number;
  status: 'scheduled' | 'in_progress' | 'completed';
  seasonId?: string;
  created_at?: string;
  updated_at?: string;
}

export interface MatchWithDetails extends Match {
  teamMatch: TeamMatch;
  course: Course;
  holeScores: HoleScore[];
  player1Name: string;
  player2Name: string;
}
