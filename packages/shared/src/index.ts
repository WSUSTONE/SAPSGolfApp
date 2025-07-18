export * from './types';

// Export services directly to avoid resolution issues
export * from './services/MatchesService';
export * from './services/TeamService';
export * from './services/TestDataManagementService';
export * from './services/adminService';
export type { TeamPlayerInput } from './services/admin/teams';
export * from './services/authService';
export * from './services/courseRepository';
export * from './services/dashboardService';
export * from './services/leaderboardService';
export * from './services/playerRepository';
export * from './services/playerService';
export * from './services/schedulerService';
export * from './services/serviceFactory';
export * from './services/supabase';
export * from './services/teamRepository';
export * from './services/tournamentRepository';

// Export utilities
export * from './utils/scoreCalculations';
export * from './api/golfCourse';

// Add version for debugging
export const version = '1.0.0';
