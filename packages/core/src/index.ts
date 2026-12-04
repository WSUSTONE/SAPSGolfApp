// Re-export SupabaseClient type to avoid monorepo type mismatches
export type { SupabaseClient } from '@supabase/supabase-js';

// Core type exports
export * from './types';
export type { LeagueConfig } from './types/leagueConfig';
export * from './types/debug';
export * from './types/matchInterfaces';
export * from './types/scoreTypes';
export * from './types/enums';
export * from './types/player';
export * from './types/team';
export * from './types/course';

// Export services directly to avoid resolution issues
export * from './services/matchesService';
export * from './services/teamService';
export * from './services/testDataManagementService';
export * from './services/adminService';
export { TeamService as AdminTeamService } from './services/admin/teams';
export type { TeamPlayerInput } from './services/admin/teams';
export type { PlayerMergeFieldOverrides, PlayerReferenceCounts, PlayerMergeResult } from './services/admin/player';
export * from './services/authService'; 
export * from './services/courseRepository';
export * from './services/dashboardService';
export * from './services/discordService';
export * from './services/draftService';
export * from './services/leaderboardService';
export * from './services/historicalDataService';
export * from './services/playerRepository';
export * from './services/playerService';
export * from './services/schedulerService';
export * from './services/serviceFactory';
export * from './services/playerSideGamesService';
export * from './services/supabase';
export * from './services/supabaseConfig';
export * from './services/supabaseFactory';
export * from './services/teamRepository';
export * from './services/tournamentRepository';
export * from './services/tournamentScoreService';
export * from './services/admin/courseImport';
export * from './services/logging';

// Export utilities
export * from './utils/b3o4';
export * from './utils/skins';
export * from './utils/randomDraw';
export * from './utils/draftOrder';
export * from './utils/osmCourseMapping';
export * from './utils/osmOverpass';
export * from './utils/nineAndNine/config';
export * from './utils/nineAndNine/scoring';
export * from './utils/scoreCalculations';
export * from './utils/scoreVsPar';
export * from './utils/dateUtils';
export * from './utils/teamNameUtils';
export * from './utils/authValidation';
export * from './utils/handicapDisplay';
export * from './utils/playerNameUtils';
export * from './api/golfCourse';

// Chatbot configuration
export * from './chatbot/personaConfig';

// Add version for debugging
export const version = '1.0.0';
