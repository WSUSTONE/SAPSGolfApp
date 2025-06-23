// optimizedMatchesService.ts
import { SupabaseClient } from '@supabase/supabase-js';
import { PlayerRepository } from './playerRepository';
import { PlayerService } from './playerService';
import { Season } from '../types/team';
import { Player } from '../types/player';
import { calculateNineHoleHandicapSlopeAndRating } from '../utils/scoreCalculations';
import { MatchService } from './admin/matches';
import { 
  MatchStatus,
  PlayerMatchView, 
  PlayerMatchExtended,
  UpcomingMatch, 
  CompletedMatch,
  isCompletedMatch,
  isUpcomingMatch,
  isTeamMatch,
  isScoredMatch,
  InProgressMatch
} from '../types/matchInterfaces';
import { NinePlayed } from '../types/enums';
import { CourseHole, Score } from '../types';

// Re-export types for backward compatibility
export type { 
  PlayerMatchView, 
  PlayerMatchExtended,
  UpcomingMatch, 
  CompletedMatch,
  InProgressMatch 
};

/**
 * Service for optimized match-related operations using database views and RPCs
 */
export class MatchesService {
  private supabase: SupabaseClient;
  private playerRepository: PlayerRepository;
  private playerService: PlayerService;

  constructor(supabase: SupabaseClient, playerRepository: PlayerRepository) {
    this.supabase = supabase;
    this.playerRepository = playerRepository;
    this.playerService = new PlayerService(supabase); // Instantiate PlayerService here
  }

  /**
   * Get player team information using a single query with proper joins
   * 
   * @param playerId Player ID
   * @returns Team information with players or null if not found
   */
  async getPlayerTeam(playerId: string): Promise<any> {
    try {
      const { data, error } = await this.supabase
        .from('team_players')
        .select(`
          team_id,
          position,
          teams:team_id!inner(
            id,
            name,
            team_players(
              player_id,
              position,
              players:player_id(
                id,
                name,
                email
              )
            )
          )
        `)
        .eq('player_id', playerId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // Player is not on a team, or multiple entries (though single() should prevent this part for multiple)
          // This is an expected case, so no console.error needed.
          return null;
        }
        console.error('Error fetching player team:', error);
        return null;
      }

      return data?.teams || null;
    } catch (error) {
      console.error('Error in getPlayerTeam:', error);
      return null;
    }
  }


  async getCourseHoles(courseId: string, teeId: string, ninePlayed: NinePlayed): Promise<CourseHole[]> {
    try {
      console.log('Fetching course holes for course:', courseId);
      
      const { data: holes, error } = await this.supabase
        .from('course_holes')
        .select('*')
        .eq('course_id', courseId)
        .eq('tee_id', teeId)
        .order('hole_number', { ascending: true });

      if (error) {
        console.error('Error fetching course holes:', error);
        return [];
      }

      console.log('Course holes:', holes);
      
      if (!holes || holes.length === 0) {
        console.log('No course holes found for course:', courseId);
        return [];
      }
      
      if (ninePlayed === NinePlayed.Front) {
        console.log('Fetching front nine holes for course:', courseId);
        return holes.slice(1, 9);
      }else{
        console.log('Fetching back nine holes for course:', courseId);
        return holes.slice(9, 18);
      }
    } catch (error) {
      console.error('Error in getCourseHoles:', error);
      return [];
    }
  }
  
  async getUpcomingMatchesForTeam(teamId: string): Promise<UpcomingMatch[]> {
    try {
      console.log('Fetching upcoming matches for team:', teamId);
      
      // Define the type for the database response
      type TeamMatchRow = {
        id: string;
        match_id: string;
        date: string;
        season_id: string;
        course_id?: string | null;
        course_name?: string | null;
        week_number?: number;
        status: MatchStatus;
        tee_time?: string | null;
        tee_id: string;
        player_id: string;
        player_name?: string | null;
        player_index?: number;
        opponent_index?: number;
        player_handicap?: number;
        opponent_handicap?: number;
        position?: number;
        team_id: string;
        opponent_team_id: string;
        team_name?: string | null;
        opponent_team_name?: string | null;
        opponent_id: string;
        opponent_name?: string | null;
        nine_played: NinePlayed;
      };

      // Fetch matches from the view
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('team_id', teamId)
        .or('status.eq.pending,status.eq.scheduled,status.eq.in_progress')
        .order('date', { ascending: true });
      
      if (error) {
        console.error('Error fetching upcoming matches:', error);
        return [];
      }

      console.log('Upcoming matches:', matches);
      
      if (!matches || matches.length === 0) {
        console.log('No upcoming matches found for team:', teamId);
        return [];
      }

      // Map the data to the UpcomingMatch interface with all required properties
      return (matches as TeamMatchRow[]).map((match): UpcomingMatch => ({
        id: match.id,
        match_id: match.match_id,
        date: match.date,
        season_id: match.season_id,
        course_id: match.course_id || '',
        tee_id: match.tee_id,
        course_name: match.course_name || 'Course TBD',
        week_number: match.week_number || 1,
        status: match.status as MatchStatus.Scheduled,
        tee_time: match.tee_time || '',
        player_id: match.player_id,
        player_name: match.player_name || '',
        player_index: match.player_index || 0,
        opponent_index: match.opponent_index || 0,
        player_hcp: match.player_handicap || 0,
        opponent_hcp: match.opponent_handicap || 0,
        position: match.position || 0,
        team_id: match.team_id,
        opponent_team_id: match.opponent_team_id,
        player_points: 0,
        opponent_points: 0,
        player_gross_score: 0,
        player_net_score: 0,
        opponent_gross_score: 0,
        opponent_net_score: 0,
        team_name: match.team_name || '',
        opponent_team_name: match.opponent_team_name || '',
        opponent_id: match.opponent_id,
        opponent_name: match.opponent_name || '',
        nine_played: match.nine_played,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }));
    } catch (error) {
      console.error('Error in getUpcomingMatchesForTeam:', error);
      return [];
    }
  }
  /**
   * Get upcoming matches for a player using player_upcoming_matches view
   * 
   * @param playerId Player ID
   * @returns Array of upcoming matches with opponent information
   */
  async getPlayerUpcomingMatches(playerId: string): Promise<UpcomingMatch[]> {
    try {
      console.log('Fetching upcoming matches for player:', playerId);
      
      // Fetch matches from the view
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .or('status.eq.pending,status.eq.scheduled,status.eq.in_progress')
        .order('date', { ascending: true });
      
      if (error) {
        console.error('Error fetching upcoming matches:', error);
        return [];
      }

      console.log('Upcoming matches:', matches);
      
      if (!matches || matches.length === 0) {
        console.log('No upcoming matches found for player:', playerId);
        return [];
      }

        // Map the data to the UpcomingMatch interface with all required properties
      return matches.map((match: any) => ({
        id: match.id,
        match_id: match.match_id,
        date: match.date,
        season_id: match.season_id,
        course_id: match.course_id || '',
        course_name: match.course_name || 'Course TBD',
        week_number: match.week_number || 1,
        status: match.status || MatchStatus.Scheduled,
        tee_time: match.tee_time || '',
        tee_id: match.tee_id,
        player_id: match.player_id,
        player_name: match.player_name || '',
        player_index: match.player_index || 0,
        opponent_index: match.opponent_index || 0,
        player_hcp: match.player_handicap || 0,
        opponent_hcp: match.opponent_handicap || 0,
        position: match.position || 0,
        team_id: match.team_id || '',
        opponent_team_id: match.opponent_team_id || '',
        player_points: 0,
        opponent_points: 0,
        player_gross_score: 0,
        player_net_score: 0,
        opponent_gross_score: 0,
        opponent_net_score: 0,
        home_team_id: match.team_id || '',
        away_team_id: match.opponent_team_id || '',
        home_team_name: match.team_name || '',
        away_team_name: match.opponent_team_name || '',
        home_team_score: 0,
        away_team_score: 0,
        team_name: match.team_name || '',
        opponent_team_name: match.opponent_team_name || '',
        opponent_id: match.opponent_id || '',
        opponent_name: match.opponent_name || '',
        nine_played: match.nine_played,
      }));
    } catch (error) {
      console.error('Error in getUpcomingMatchesForPlayer:', error);
      return [];
    }
  }

  /**
   * Get completed matches for a player using player_matches_extended view
   * 
   * @param playerId Player ID
   * @returns Array of completed matches with score information
   */
  async getPlayerCompletedMatches(playerId: string): Promise<CompletedMatch[]> {
    try {
      console.log('Fetching completed matches for player:', playerId);
      
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', MatchStatus.Completed)
        .order('date', { ascending: false });

      if (error) {
        console.error('Error fetching completed matches:', error);
        return [];
      }

      console.log('Completed matches:', matches);
      
      if (!matches || matches.length === 0) {
        console.log('No completed matches found for player:', playerId);
        return [];
      }

      return matches.map((match: any) => ({
          id: match.id,
          season_id: match.season_id,
          match_id: match.match_id,
          date: match.date,
          tee_time: match.tee_time || '',
          course_id: match.course_id || '',
          course_name: match.course_name || 'Course TBD',
          home_team_id: match.home_team_id || '',
          away_team_id: match.away_team_id || '',
          home_team_name: match.home_team_name || '',
          away_team_name: match.away_team_name || '',
          player_id: match.player_id,
          player_name: match.player_name || '',
          position: match.position || 0,
          player_index: match.player_index || 0,
          player_hcp: match.player_hcp || 0,  
          opponent_index: match.opponent_index || 0,
          opponent_hcp: match.opponent_hcp || 0,
          team_id: match.team_id || '',
          team_name: match.team_name || '',
          opponent_id: match.opponent_id || '',
          opponent_name: match.opponent_name || '',
          opponent_team_id: match.opponent_team_id || '',
          opponent_team_name: match.opponent_team_name || '',
          nine_played: match.nine_played,
          tee_id: match.tee_id,
          player_points: match.points || 0,
          opponent_points: match.opponent_points || 0,
          player_gross_score: match.gross_score || 0,
          player_net_score: match.net_score || 0,
          opponent_gross_score: match.opponent_gross_score || 0,
          opponent_net_score: match.opponent_net_score || 0,
          status: MatchStatus.Completed,
          week_number: match.week_number || 0
        }));
    } catch (error) {
      console.error('Error in getCompletedMatchesForPlayer:', error);
      return [];
    }
  }

  /**
   * Get match details for a player in progress using player_matches_extended view
   * 
   * @param matchId Match ID
   * @param playerId Player ID
   * @returns Match details or null if not found
   */
  async getPlayerInProgressMatch(playerId: string): Promise<InProgressMatch[]> {
    try {
      console.log('Fetching in progress matches for player:', playerId);
      
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', MatchStatus.InProgress)
        .order('date', { ascending: false });

      if (error) {
        console.error('Error fetching in progress matches:', error);
        return [];
      }

      console.log('In progress matches:', matches);
      
      if (!matches || matches.length === 0) {
        console.log('No in progress matches found for player:', playerId);
        return [];
      }
      
      return matches.map((match: any) => ({
        id: match.id,
        season_id: match.season_id,
        match_id: match.match_id,
        date: match.date,
        tee_time: match.tee_time || '',
        course_id: match.course_id || '',
        course_name: match.course_name || 'Course TBD',
        home_team_id: match.home_team_id || '',
        away_team_id: match.away_team_id || '',
        home_team_name: match.home_team_name || '',
        away_team_name: match.away_team_name || '',
        player_id: match.player_id,
        player_name: match.player_name || '',
        position: match.position || 0,
        player_index: match.player_index || 0,
        player_hcp: match.player_handicap || 0,
        opponent_index: match.opponent_index || 0,
        opponent_hcp: match.opponent_handicap || 0,
        team_id: match.team_id || '',
        team_name: match.team_name || '',
        opponent_id: match.opponent_id || '',
        opponent_name: match.opponent_name || '',
        opponent_team_id: match.opponent_team_id || '',
        opponent_team_name: match.opponent_team_name || '',
        nine_played: match.nine_played,
        tee_id: match.tee_id,
        player_points: match.points || 0,
        opponent_points: match.opponent_points || 0,
        player_gross_score: match.gross_score || 0,
        player_net_score: match.net_score || 0,
        opponent_gross_score: match.opponent_gross_score || 0,
        opponent_net_score: match.opponent_net_score || 0,
        status: MatchStatus.InProgress,
        week_number: match.week_number || 0
      }));
    }  catch (error) {
      console.error('Error in getPlayerInProgressMatch:', error);
      return [];
    }
  }

  async getScoresByMatchId(matchId: string, playerId: string): Promise<Score[]> {
    try {
      const { data, error } = await this.supabase
        .from('scores')
        .select('*')
        .eq('match_id', matchId)
        .eq('player_id', playerId);
      
      if (error) {
        console.error('Error fetching scores:', error);
        return [];
      }
      
      return data as Score[];
    } catch (error) {
      console.error('Error in getScoresByMatchId:', error);
      return [];
    }
  }
  /**
   * Get all player and match data needed for the matches page in a single call
   * 
   * @param playerId Player ID (Auth User ID)
   * @returns Object containing player, team, upcoming matches, and completed matches
   */
  async getPlayerMatchesData(playerId: string): Promise<{
    player: Player | null;
    team: any; // You might want to type this more specifically
    upcomingMatches: UpcomingMatch[];
    completedMatches: CompletedMatch[];
    inProgressMatches: InProgressMatch[];
  }> {
    try {
      // Get player info
      const player = await this.playerRepository.getPlayerById(playerId);
      
      if (!player) {
        throw new Error('Player not found');
      }

      // Get team info
      const team = await this.getPlayerTeam(playerId);
      
      // Get matches in parallel
      const [upcomingMatches, completedMatches, inProgressMatches] = await Promise.all([
        this.getPlayerUpcomingMatches(playerId),
        this.getPlayerCompletedMatches(playerId),
        this.getPlayerInProgressMatch(playerId)
      ]);

      return {
        player,
        team,
        upcomingMatches,
        completedMatches,
        inProgressMatches
      };
    } catch (error) {
      console.error('Error in getPlayerMatchesData:', error);
      throw error; // Re-throw to be handled by the caller
    }
  }
}
