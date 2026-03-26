import { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/supabase';
import { PlayerRepository } from './playerRepository';
import { CourseRepository } from './courseRepository';
// Remove direct imports of AdminService and LeaderboardService to break circular dependencies
// import { AdminService } from './adminService';
import { AuthService, createAuthService } from './authService';
import { DashboardService } from './dashboardService';
import { MatchesService } from './matchesService';
import { extendMatchesService } from './matchesService.additions';
// import { LeaderboardService } from './leaderboardService';
import { TeamService } from './teamService';
import { TeamRepository } from './teamRepository';
import { ScoreService } from './scoreService';
import { SeasonResetService } from './testdatahelpers/seasonResetService';
import { HistoricalDataService } from './historicalDataService';
import { PlayerSideGamesService } from './playerSideGamesService';
import { TournamentCupService } from './admin/tournamentCup';
import { TournamentService } from './admin/tournament';
import { DiscordService } from './discordService';

// Apply extensions to service prototypes
extendMatchesService();

/**
 * Service factory to create service instances
 * This provides a central place to manage all services
 * and ensures we only create each service once
 */
export class ServiceFactory {
  private supabase: SupabaseClient;
  // Services (public interface)
  private playerServiceInstance?: any; // Will be PlayerService once implemented
  private courseServiceInstance?: any; // Will be CourseService once implemented
  private dashboardServiceInstance?: DashboardService;
  private matchesServiceInstance?: MatchesService;
  private leaderboardServiceInstance?: any; // Use any to avoid circular dependency
  private adminServiceInstance?: any; // Use any to avoid circular dependency
  private authServiceInstance?: AuthService;
  private teamServiceInstance?: TeamService;
  private scoreServiceInstance?: ScoreService;
  private seasonResetServiceInstance?: SeasonResetService;
  private playerSideGamesServiceInstance?: PlayerSideGamesService;
  private historicalDataServiceInstance?: HistoricalDataService;
  private tournamentCupServiceInstance?: TournamentCupService;
  private discordServiceInstance?: DiscordService;
  
  // Repositories (private implementation details)
  private playerRepo?: PlayerRepository;
  private courseRepo?: CourseRepository;
  private teamRepo?: TeamRepository;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  /**
   * Static factory method to create a ServiceFactory instance
   * @param supabaseClient The Supabase client instance
   * @returns A new ServiceFactory instance
   */
  static create(supabaseClient: SupabaseClient): ServiceFactory {
    return new ServiceFactory(supabaseClient);
  }

  /**
   * Get the auth service instance
   */
  getAuthService(): AuthService {
    if (!this.authServiceInstance) {
      this.authServiceInstance = createAuthService(this.supabase);
    }
    return this.authServiceInstance;
  }



  /**
   * Get the team service instance
   */
  getTeamService(): TeamService {
    if (!this.teamServiceInstance) {
      const teamRepo = this.getTeamRepository();
      this.teamServiceInstance = new TeamService(this.supabase, teamRepo);
    }
    return this.teamServiceInstance;
  }

  /**
   * Get the player service instance
   */
  getPlayerService(): any {
    if (!this.playerServiceInstance) {
      const repo = this.getPlayerRepository();
      // TODO: Implement PlayerService that wraps PlayerRepository
      this.playerServiceInstance = repo;
    }
    return this.playerServiceInstance;
  }

  /**
   * Get the course service instance
   */
  getCourseService(): any {
    if (!this.courseServiceInstance) {
      const repo = this.getCourseRepository();
      // TODO: Implement CourseService that wraps CourseRepository
      this.courseServiceInstance = repo;
    }
    return this.courseServiceInstance;
  }

  /**
   * Get the dashboard service instance
   */
  getDashboardService(): DashboardService {
    if (!this.dashboardServiceInstance) {
      this.dashboardServiceInstance = new DashboardService(this.supabase, this);
    }
    return this.dashboardServiceInstance;
  }

  /**
   * Get the matches service instance
   */
  getMatchesService(): MatchesService {
    if (!this.matchesServiceInstance) {
      this.matchesServiceInstance = new MatchesService(this.supabase, this);
    }
    return this.matchesServiceInstance;
  }

  getPlayerSideGamesService(): PlayerSideGamesService {
    if (!this.playerSideGamesServiceInstance) {
      this.playerSideGamesServiceInstance = new PlayerSideGamesService(this.supabase as SupabaseClient<Database>);
    }
    return this.playerSideGamesServiceInstance;
  }

  getTournamentCupService(): TournamentCupService {
    if (!this.tournamentCupServiceInstance) {
      const tournamentService = new TournamentService(this.supabase as SupabaseClient<Database>);
      this.tournamentCupServiceInstance = new TournamentCupService(
        this.supabase as SupabaseClient<Database>,
        tournamentService
      );
    }
    return this.tournamentCupServiceInstance;
  }

  // Public repository getters
  getPlayerRepository(): PlayerRepository {
    if (!this.playerRepo) {
      this.playerRepo = new PlayerRepository(this.supabase, this);
    }
    return this.playerRepo;
  }

  getCourseRepository(): CourseRepository {
    if (!this.courseRepo) {
      this.courseRepo = new CourseRepository(this.supabase);
    }
    return this.courseRepo;
  }

  getTeamRepository(): TeamRepository {
    if (!this.teamRepo) {
      this.teamRepo = new TeamRepository(this.supabase, this);
    }
    return this.teamRepo;
  }



  /**
   * Get the score service instance for handling score-related operations
   * @returns The score service instance
   */
  getScoreService(): ScoreService {
    if (!this.scoreServiceInstance) {
      this.scoreServiceInstance = new ScoreService(this.supabase, this);
    }
    return this.scoreServiceInstance;
  }

  /**
   * Get the admin service instance for handling admin operations
   * Creates a new instance during development to avoid stale cached instances
   * Uses dynamic imports to avoid circular dependencies
   * @returns The admin service instance
   */
  async getAdminService(): Promise<any> {
    const instantiateAdminService = async () => {
      const { AdminService } = await import('./adminService');
      const tournamentService = new TournamentService(this.supabase as SupabaseClient<Database>);
      const tournamentCupService = new TournamentCupService(
        this.supabase as SupabaseClient<Database>,
        tournamentService
      );
      return new AdminService(this.supabase, tournamentService, tournamentCupService);
    };

    try {
      // For development, always create a fresh instance to pick up code changes
      if (process.env.NODE_ENV !== 'production') {
        return instantiateAdminService();
      }
      
      // For production, cache the instance for better performance
      if (!this.adminServiceInstance) {
        this.adminServiceInstance = await instantiateAdminService();
      }
      
      return this.adminServiceInstance;
    } catch (error) {
      console.error('Error initializing AdminService:', error);
      throw error;
    }
  }

  /**
   * Get the leaderboard service instance for handling leaderboard operations
   * Uses dependency injection to avoid circular dependencies
   * @returns The leaderboard service instance
   */
  async getLeaderboardService(): Promise<any> {
    if (!this.leaderboardServiceInstance) {
      // Use dynamic import to avoid circular dependency
      const { LeaderboardService } = await import('./leaderboardService');
      this.leaderboardServiceInstance = new LeaderboardService(this.supabase);
    }
    return this.leaderboardServiceInstance;
  }


  /**
   * Get the season reset service instance for handling test season resets
   * @returns The season reset service instance
   */
  getSeasonResetService(): SeasonResetService {
    if (!this.seasonResetServiceInstance) {
      this.seasonResetServiceInstance = new SeasonResetService(this.supabase);
    }
    return this.seasonResetServiceInstance;
  }

  /**
   * Get the historical data service instance for handling historical season data
   * @returns The historical data service instance
   */
  getHistoricalDataService(): HistoricalDataService {
    if (!this.historicalDataServiceInstance) {
      this.historicalDataServiceInstance = new HistoricalDataService(this.supabase);
    }
    return this.historicalDataServiceInstance;
  }

  getDiscordService(): DiscordService {
    if (!this.discordServiceInstance) {
      this.discordServiceInstance = new DiscordService(this.supabase as SupabaseClient<Database>);
    }
    return this.discordServiceInstance;
  }

  /**
   * Clear cached service instances (useful for development/debugging)
   */
  clearCache(): void {
    this.adminServiceInstance = undefined;
    this.leaderboardServiceInstance = undefined;
    this.playerServiceInstance = undefined;
    this.courseServiceInstance = undefined;
    this.dashboardServiceInstance = undefined;
    this.matchesServiceInstance = undefined;
    this.authServiceInstance = undefined;
    this.teamServiceInstance = undefined;
    this.scoreServiceInstance = undefined;
    this.seasonResetServiceInstance = undefined;
    this.playerSideGamesServiceInstance = undefined;
    this.historicalDataServiceInstance = undefined;
  }


}
