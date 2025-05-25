// Core types
export * from './player';
export * from './team';

// Rename the TeamMatch from match.ts to avoid conflict with team.ts
import { TeamMatch as MatchTeamMatch, Match, HoleScore, MatchWithDetails } from './match';
export { Match, HoleScore, MatchWithDetails };
export { MatchTeamMatch }; // Export with a different name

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
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
