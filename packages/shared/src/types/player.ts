export interface Player {
  id: string;
  name: string;
  email: string;
  phone: string;
  index: number;
  dateOfBirth: string;
  yearsActive: number;
  isActive: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface PlayerWithTeam extends Player {
  teamName?: string;
  teamId?: string;
  rank?: number;
}

export interface PlayerStats {
  id: string;
  playerId: string;
  seasonId: string;
  totalPoints: number;
  matchesPlayed: number;
  averageGrossScore: number;
  averageNetScore: number;
  lastTenRounds: RoundSummary[];
  created_at?: string;
  updated_at?: string;
}

export interface RoundSummary {
  id: string;
  date: string;
  grossScore: number;
  netScore: number;
  pointsEarned: number;
  matchId: string;
}

export type PlayerWithStats = Player & PlayerStats;
