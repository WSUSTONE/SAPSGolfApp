// Export all types
export * from './types';

// Export services
export * from './services/supabase';
export * from './services/authService';
export * from './services/tournamentRepository';
export * from './services/serviceFactory';
export * from './services/dashboardService';
export * from './services/teamRepository';
export * from './services/TeamService';
export * from './services/playerRepository';
export * from './services/leaderboardService';
export * from './services/playerService';
export * from './services/MatchesService';
export * from './services/adminService';
// Export utilities
export * from './utils/scoreCalculations';
export * from './api/golfCourse';
export * from './types/enums';

// Add version for debugging
export const version = '1.0.0';
