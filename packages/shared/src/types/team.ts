import { Player } from './player';

export interface Team {
  id: string;
  name: string;
  seasonId: string;
  totalPoints: number;
  rank: number;
  created_at?: string;
  updated_at?: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  playerId: string;
  rank: number; // 1-6 ranking within the team
  player?: Player;
  created_at?: string;
  updated_at?: string;
}

export interface TeamMatch {
  id: string;
  date: string;
  seasonId: string;
  team1Id: string;
  team2Id: string;
  team1Score: number;
  team2Score: number;
  isCompleted: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface Season {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TeamWithPlayers extends Team {
  members: TeamMember[];
}
