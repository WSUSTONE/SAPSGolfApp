import { SupabaseClient } from '@supabase/supabase-js';
import { TournamentRepository } from './tournamentRepository';
import { PlayerRepository } from './playerRepository';
import { CourseRepository } from './courseRepository';

/**
 * Service factory to create repository instances
 * This provides a central place to manage all repositories
 * and ensures we only create each repository once
 */
export class ServiceFactory {
  private supabase: SupabaseClient;
  private tournamentRepo?: TournamentRepository;
  private playerRepo?: PlayerRepository;
  private courseRepo?: CourseRepository;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
  }

  /**
   * Get the tournament repository instance
   */
  getTournamentRepository(): TournamentRepository {
    if (!this.tournamentRepo) {
      this.tournamentRepo = new TournamentRepository(this.supabase);
    }
    return this.tournamentRepo;
  }

  /**
   * Get the player repository instance
   */
  getPlayerRepository(): PlayerRepository {
    if (!this.playerRepo) {
      this.playerRepo = new PlayerRepository(this.supabase);
    }
    return this.playerRepo;
  }

  /**
   * Get the course repository instance
   */
  getCourseRepository(): CourseRepository {
    if (!this.courseRepo) {
      this.courseRepo = new CourseRepository(this.supabase);
    }
    return this.courseRepo;
  }

  /**
   * Create a service factory with the given Supabase client
   */
  static create(supabaseClient: SupabaseClient): ServiceFactory {
    return new ServiceFactory(supabaseClient);
  }
}
