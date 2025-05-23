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

export interface Course {
  id: string;
  name: string; // Blue or Green at Heron Lakes
  holes: Hole[];
  created_at?: string;
  updated_at?: string;
}

export interface Hole {
  id: string;
  courseId: string;
  holeNumber: number;
  par: number;
  strokeIndex: number; // Used for handicap calculations
  created_at?: string;
  updated_at?: string;
}

export interface Tee {
  id: string;
  courseId: string;
  name: string; // e.g., "Blue", "White", etc.
  slope: number;
  rating: number;
  created_at?: string;
  updated_at?: string;
}

export interface TeeDistance {
  id: string;
  teeId: string;
  holeId: string;
  distance: number;
  created_at?: string;
  updated_at?: string;
}
