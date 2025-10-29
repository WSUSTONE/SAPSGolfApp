export type { Database } from '../supabase';

// Core types
export type { Player } from './player';
export type { PlayerSideGames, PlayerPotGameEntry, PlayerPotGameWeekEntry } from './playerSideGames';

// Team types - export specific types to avoid naming conflicts
export type { Team, TeamMember, Season, TeamWithPlayers } from './team';

// Export types for type checking
export type { RoundType, RoundStatus } from './scoreTypes';

// Export RoundType as a const value for runtime use
export const RoundTypes = {
  front: 'front' as const,
  back: 'back' as const
} as const;

// Export types for type checking
export type { 
  Score, 
  Hole, 
  HoleScore, 
  MatchScore,
  PlayerRound,
  SetPlayerScoreRequest,
  GetPlayerRoundRequest,
  GetMatchScoresRequest,
  ScoreResponse
} from './scoreTypes';

// Match types
export * from './matchInterfaces';

// Leaderboard types
export * from './leaderboard';

// Tournament and course types
export * from './tournament';
export * from './course';
export * from './enums';

// Draft types
export * from './draft';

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
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
