import { SupabaseClient } from '@supabase/supabase-js';
import { 
  Tournament, 
  TournamentRound, 
  TournamentPlayer,
  TournamentTeam,
  PlayerScore
} from '../types/tournament';
import { CourseHole } from '../types/course';
import { ServiceFactory } from './serviceFactory';

/**
 * Repository for tournament-related database operations
 */
export class TournamentRepository {
  private supabase: SupabaseClient;
  private factory?: ServiceFactory;

  constructor(supabaseClient: SupabaseClient, factory?: ServiceFactory | null) {
    this.supabase = supabaseClient;
    this.factory = factory || undefined;
  }

  /**
   * Get a tournament by ID
   */
  async getTournamentById(id: string): Promise<Tournament | null> {
    const { data, error } = await this.supabase
      .from('tournaments')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('Error fetching tournament:', error);
      return null;
    }

    return data as Tournament;
  }

  /**
   * Get a tournament round by ID
   */
  async getTournamentRoundById(id: string): Promise<TournamentRound | null> {
    const { data, error } = await this.supabase
      .from('tournament_rounds')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('Error fetching tournament round:', error);
      return null;
    }

    const round = data as TournamentRound & { course_id?: string | null };

    if (round.course_id) {
      const { data: courseData, error: courseError } = await this.supabase
        .from('courses')
        .select('name, city, state, country')
        .eq('id', round.course_id)
        .maybeSingle();

      if (!courseError && courseData) {
        return {
          ...round,
          course: {
            name: courseData.name ?? 'Unnamed Course',
            city: courseData.city ?? undefined,
            state: courseData.state ?? undefined,
            country: courseData.country ?? undefined,
          },
        };
      }
    }

    return round;
  }

  /**
   * Get all players for a tournament
   */
  async getTournamentPlayers(tournamentId: string): Promise<TournamentPlayer[]> {
    const { data, error } = await this.supabase
      .from('tournament_players')
      .select(`
        *,
        player:player_id (*)
      `)
      .eq('tournament_id', tournamentId);

    if (error) {
      console.error('Error fetching tournament players:', error);
      return [];
    }

    return data as TournamentPlayer[];
  }

  /**
   * Get all teams for a tournament
   */
  async getTournamentTeams(tournamentId: string): Promise<TournamentTeam[]> {
    const { data, error } = await this.supabase
      .from('tournament_teams')
      .select('*')
      .eq('tournament_id', tournamentId);

    if (error) {
      console.error('Error fetching tournament teams:', error);
      return [];
    }

    return data as TournamentTeam[];
  }

  /**
   * Get course holes for a specific course
   */
  async getCourseHoles(courseId: string): Promise<CourseHole[]> {
    const { data, error } = await this.supabase
      .from('course_holes')
      .select('*')
      .eq('course_id', courseId)
      .order('hole_number', { ascending: true });

    if (error) {
      console.error('Error fetching course holes:', error);
      return [];
    }

    return data as CourseHole[];
  }

  /**
   * Get scores for a specific tournament round
   */
  async getTournamentRoundScores(roundId: string): Promise<PlayerScore[]> {
    const { data, error } = await this.supabase
      .from('tournament_scores')
      .select('*')
      .eq('round_id', roundId);

    if (error) {
      console.error('Error fetching tournament scores:', error);
      return [];
    }

    return data as PlayerScore[];
  }

  /**
   * Save a tournament score (create or update)
   */
  async savePlayerScore(score: PlayerScore): Promise<PlayerScore | null> {
    if (score.id) {
      // Update existing score
      const { data, error } = await this.supabase
        .from('tournament_scores')
        .update({
          gross_score: score.gross_score,
          net_score: score.net_score,
          hole_scores: score.hole_scores,
          dnf: score.dnf
        })
        .eq('id', score.id)
        .select();

      if (error) {
        console.error('Error updating tournament score:', error);
        return null;
      }

      return data?.[0] as PlayerScore;
    } else {
      // Insert new score
      const insertPayload: Record<string, unknown> = {
        tournament_id: score.tournament_id,
        round_id: score.round_id,
        player_id: score.player_id,
        gross_score: score.gross_score,
        net_score: score.net_score,
        hole_scores: score.hole_scores,
        dnf: score.dnf,
      };
      if (score.team_id) {
        insertPayload.team_id = score.team_id;
      }
      const { data, error } = await this.supabase
        .from('tournament_scores')
        .insert([insertPayload])
        .select();

      if (error) {
        console.error('Error creating tournament score:', error);
        return null;
      }

      return data?.[0] as PlayerScore;
    }
  }

  /**
   * Save multiple player scores for a tournament round
   */
  async savePlayerScores(scores: PlayerScore[]): Promise<{ success: boolean, error?: any }> {
    try {
      // Process each score
      for (const score of scores) {
        await this.savePlayerScore(score);
      }
      return { success: true };
    } catch (error) {
      console.error('Error saving tournament scores:', error);
      return { success: false, error };
    }
  }
}
