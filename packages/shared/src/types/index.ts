// Core types
export * from './player';

// Team types - export specific types to avoid naming conflicts
export type { Team, TeamMember, Season, TeamWithPlayers, TeamMatch } from './team';

// Match and scoring types - export specific types to avoid naming conflicts
export type { Match, HoleScore, MatchWithDetails, TeamMatchDetails } from './match';
export type { Score, PlayerMatch, Hole, MatchScore } from './scoreTypes';
export type { MatchResult } from './matchResult';

// Tournament and course types
export * from './tournament';
export * from './course';

// API response types
export interface ApiResponse<T> {
  data?: T;
  error?: {
    message: string;
    code?: string;
  };
  success: boolean;
}

// Common props
export type WithId<T> = T & { id: string };
export type Timestamp = {
  created_at: string;
  updated_at: string;
};

// Pagination

// Represents a player's assignment to a team
export interface TeamPlayer {
  id: string;
  team_id: string;
  player_id: string;
  position: number; // Player's position or rank within the team
  created_at?: string; 
  updated_at?: string; 
}
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
