// optimizedMatchesService.ts
import { SupabaseClient } from '@supabase/supabase-js';
import { PlayerRepository } from './playerRepository';
import { PlayerService } from './playerService';
import { Season } from '../types/team'; // Canonical Season type
import { Player } from '../types'; // Assuming Player type is in types/index.ts or similar


export interface MatchDetails {
  id: string;
  date: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course_id: string;
  course_name?: string;
  tee_time?: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  week_number: number;
  home_team_score?: number;
  away_team_score?: number;
  home_team_name?: string;
  away_team_name?: string;
  nine_played?: 'front' | 'back';
  created_at?: string;
  updated_at?: string;
}

export interface PlayerMatchExtended {
  // Core match identifiers
  id: string; // player_match id
  match_id: string;
  player_id: string;
  
  // Player information
  player_name: string;
  player_handicap?: number;
  
  // Team information
  team_id: string;
  team_name: string;
  
  // Opponent information
  opponent_id: string;
  opponent_name: string;
  opponent_team_id: string;
  opponent_team_name: string;
  
  // Match details
  position: number;
  date: string;
  tee_time?: string;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  week_number?: number;
  
  // Score details
  gross_score: number | null;
  net_score: number | null;
  points: number;
  opponent_gross_score: number | null;
  opponent_net_score: number | null;
  opponent_points: number;
  
  // Course information
  course_id?: string;
  course_name: string;
  
  // Match play details
  nine_played: 'front' | 'back';
  
  // Timestamps
  created_at?: string;
  updated_at?: string;
}


/**
 * Interface for upcoming matches with player and opponent data
 */
export interface UpcomingMatch {
  id: string;
  match_id: string;
  date: string;
  tee_time?: string;
  course_id: string;
  course_name: string;
  home_team_id: string;
  away_team_id: string;
  home_team_name: string;
  away_team_name: string;
  player_id: string;
  player_name: string;
  player_position: number;
  team_id: string;
  team_name: string;
  opponent_id: string | null;
  opponent_name: string | null;
  opponent_team_id: string;
  opponent_team_name: string;
  nine_played: 'front' | 'back';
  week_number: number;
}

/**
 * Interface for completed matches with score information
 */
export interface CompletedMatch {
  id: string;
  match_id: string;
  date: string;
  tee_time: string;
  course_id: string;
  course_name: string;
  home_team_id: string;
  away_team_id: string;
  home_team_name: string;
  away_team_name: string;
  player_id: string;
  player_name: string;
  team_id: string;
  team_name: string;
  opponent_id: string;
  opponent_name: string;
  opponent_team_id: string;
  opponent_team_name: string;
  nine_played: 'front' | 'back';
  player_points: number;
  opponent_points: number;
  player_gross_score: number;
  player_net_score: number;
  opponent_gross_score: number;
  opponent_net_score: number;
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
}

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

  /**
   * Get upcoming matches for a player using player_upcoming_matches view
   * 
   * @param playerId Player ID
   * @returns Array of upcoming matches with opponent information
   */
  async getUpcomingMatchesForPlayer(playerId: string): Promise<UpcomingMatch[]> {
    try {
      // Use the player_upcoming_matches view which is already filtered for the player
      const { data, error } = await this.supabase
        .from('player_upcoming_matches')
        .select('*')
        .eq('player_id', playerId)
        .order('date', { ascending: true });

      if (error) {
        console.error('Error fetching upcoming matches:', error);
        return [];
      }

      if (!data || data.length === 0) {
        return [];
      }

      // Map the view data to the UpcomingMatch interface
      return data.map(match => ({
        id: match.match_id,
        match_id: match.match_id,
        date: match.date,
        tee_time: match.tee_time || '',
        course_id: '', // Not available in the view, consider updating the view if needed
        course_name: match.course || 'Course TBD',
        home_team_id: match.home_team_id || '', // Not directly available in the view
        away_team_id: match.away_team_id || '', // Not directly available in the view
        home_team_name: match.home_team_name || '',
        away_team_name: match.away_team_name || '',
        player_id: playerId,
        player_name: '', // Not available in the view, consider updating the view
        player_position: 0, // Not available in the view, consider updating the view
        team_id: match.team_id || '', // Not directly available in the view
        team_name: match.team_name || '', // Not directly available in the view
        opponent_id: match.opponent_id || null,
        opponent_name: match.opponent_name || null,
        opponent_team_id: match.opponent_team_id || '',
        opponent_team_name: match.opponent_team_name || '',
        nine_played: (match.nine_played as 'front' | 'back') || 'front',
        week_number: 0 // Not available in the view, consider updating the view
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
  async getCompletedMatchesForPlayer(playerId: string): Promise<CompletedMatch[]> {
    try {
      // Query the player_matches_extended view for completed matches
      const { data, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'completed')
        .order('date', { ascending: false });

      if (error) {
        console.error('Error fetching completed matches:', error);
        return [];
      }

      if (!data || data.length === 0) {
        return [];
      }

      // Map the view data to the CompletedMatch interface
      return data.map(match => ({
        id: match.id,
        match_id: match.match_id,
        date: match.date,
        tee_time: match.tee_time || '',
        course_id: match.course_id || '',
        course_name: match.course_name || 'Course TBD',
        home_team_id: match.home_team_id || '',
        away_team_id: match.away_team_id || '',
        home_team_name: match.home_team_name || '',
        away_team_name: match.away_team_name || '',
        player_id: playerId,
        player_name: match.player_name || '',
        team_id: match.team_id || '',
        team_name: match.team_name || '',
        opponent_id: match.opponent_id || '',
        opponent_name: match.opponent_name || '',
        opponent_team_id: match.opponent_team_id || '',
        opponent_team_name: match.opponent_team_name || '',
        nine_played: (match.nine_played as 'front' | 'back') || 'front',
        player_points: match.points || 0,
        opponent_points: match.opponent_points || 0,
        player_gross_score: match.gross_score || 0,
        player_net_score: match.net_score || 0,
        opponent_gross_score: match.opponent_gross_score || 0,
        opponent_net_score: match.opponent_net_score || 0,
        status: 'completed'
      }));
    } catch (error) {
      console.error('Error in getCompletedMatchesForPlayer:', error);
      return [];
    }
  }

  /**
   * Get match details by ID using match_details_view
   * 
   * @param matchId Match ID
   * @returns Match details or null if not found
   */
  async getMatchDetails(matchId: string): Promise<MatchDetails | null> {
    try {
      const { data, error } = await this.supabase
        .from('match_details_view')
        .select('*')
        .eq('id', matchId)
        .single();

      if (error) {
        console.error('Error fetching match details:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error in getMatchDetails:', error);
      return null;
    }
  }

  /**
   * Get player matches for a specific match using player_matches_extended view
   * 
   * @param matchId Match ID
   * @returns Array of player matches for the specified match
   */
  async getPlayerMatchesForMatch(matchId: string): Promise<PlayerMatchExtended[]> {
    try {
      const { data, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('match_id', matchId);

      if (error) {
        console.error('Error fetching player matches for match:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getPlayerMatchesForMatch:', error);
      return []; // Ensure this path returns the correct type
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
    team: any; 
    upcomingMatches: UpcomingMatch[];
    completedMatches: CompletedMatch[];
  }> {
    try {
      if (!playerId) { 
        console.warn('getPlayerMatchesData called with no playerId');
        return {
          player: null,
          team: null,
          upcomingMatches: [],
          completedMatches: []
        };
      }
      const player = await this.playerRepository.getPlayerById(playerId); 
      if (!player || !player.id) { 
        return {
          player: null,
          team: null,
          upcomingMatches: [],
          completedMatches: []
        };
      }

      // Ensure player.id is used for subsequent calls if player object itself is complex
      const effectivePlayerId = player.id;

      const [team, upcomingMatches, completedMatches] = await Promise.all([
        this.getPlayerTeam(effectivePlayerId),
        this.getUpcomingMatchesForPlayer(effectivePlayerId),
        this.getCompletedMatchesForPlayer(effectivePlayerId)
      ]);

      return {
        player,
        team,
        upcomingMatches,
        completedMatches
      };
    } catch (error) {
      console.error('Error in getPlayerMatchesData:', error);
      return {
        player: null,
        team: null,
        upcomingMatches: [],
        completedMatches: []
      };
    }
  }
}
