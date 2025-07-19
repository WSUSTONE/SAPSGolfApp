import { SupabaseClient } from '@supabase/supabase-js';
import { TournamentRepository } from './tournamentRepository';
import { PlayerRepository } from './playerRepository';
import { CourseRepository } from './courseRepository';
import { AdminService } from './adminService';
import { AuthService, createAuthService } from './authService';
import { DashboardService } from './dashboardService';
import { MatchesService } from './MatchesService';
import { LeaderboardService } from './leaderboardService';
import { TeamService } from './TeamService';
import { TeamRepository } from './teamRepository';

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
  private leaderboardServiceInstance?: LeaderboardService;
  private adminServiceInstance?: AdminService;
  private authServiceInstance?: AuthService;
  private teamServiceInstance?: TeamService;
  private tournamentServiceInstance?: any; // Will be TournamentService once implemented
  
  // Repositories (private implementation details)
  private tournamentRepo?: TournamentRepository;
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
   * Get the admin service instance
   */
  getAdminService(): AdminService {
    if (!this.adminServiceInstance) {
      this.adminServiceInstance = new AdminService(this.supabase);
    }
    return this.adminServiceInstance;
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

  /**
   * Get the leaderboard service instance
   */
  getLeaderboardService(): LeaderboardService {
    if (!this.leaderboardServiceInstance) {
      this.leaderboardServiceInstance = new LeaderboardService(this.supabase);
    }
    return this.leaderboardServiceInstance;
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
   * Get the tournament repository instance
   */
  getTournamentRepository(): TournamentRepository {
    if (!this.tournamentRepo) {
      this.tournamentRepo = new TournamentRepository(this.supabase, this);
    }
    return this.tournamentRepo;
  }

  /**
   * Get the tournament service instance
   */
  getTournamentService(): any {
    if (!this.tournamentServiceInstance) {
      const tournamentRepo = this.getTournamentRepository();
      // TODO: Implement TournamentService that wraps TournamentRepository
      this.tournamentServiceInstance = tournamentRepo;
    }
    return this.tournamentServiceInstance;
  }
}
