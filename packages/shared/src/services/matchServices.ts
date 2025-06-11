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
  id: string; // player_match id
  match_id: string;
  player_id: string;
  player_name?: string;
  player_handicap?: number;
  team_id: string;
  team_name?: string;
  opponent_id?: string | null;
  opponent_name?: string | null;
  opponent_team_id?: string;
  opponent_team_name?: string;
  position: number;
  
  // Score details
  gross_score?: number | null;
  net_score?: number | null;
  points?: number | null;
  opponent_gross_score?: number | null;
  opponent_net_score?: number | null;
  opponent_points?: number | null;

  nine_played: 'front' | 'back';
}


/**
 * Interface for upcoming matches with player and opponent data
 */
export interface UpcomingMatch {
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
  status: string;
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
      // Ensure currentSeason is typed with the canonical Season type from '../types/team'
      const currentSeason: import('../types/team').Season | null = await this.playerService.getCurrentSeason();

      if (!currentSeason) {
        console.warn('No active season found, cannot fetch upcoming matches.');
        return [];
      }

      // Query team_players to get the team_id for the current season
      const { data: teamPlayerInfo, error: teamPlayerError } = await this.supabase
        .from('player_season_statistics') // Querying player_season_statistics table
        .select('team_id')    // We only need the team_id
        .eq('player_id', playerId)
        .eq('season_id', currentSeason.id) // Assuming team_players has season_id
        .single();

      if (teamPlayerError) {
        if (teamPlayerError.code === 'PGRST116') { // No row found
          console.warn(`Player ${playerId} not found in player_season_statistics for season ${currentSeason.id}.`);
        } else {
          console.error('Error fetching player team information from player_season_statistics:', teamPlayerError);
        }
        return [];
      }

      if (!teamPlayerInfo || !teamPlayerInfo.team_id) {
        console.warn(`No team_id found in player_season_statistics for player ${playerId} in season ${currentSeason.id}.`);
        return [];
      }

      const teamId = teamPlayerInfo.team_id;
      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await this.supabase
        .from('match_details_view')
        .select('*')
        .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
        .gte('match_date', today)
        .eq('status', 'scheduled') // Only show scheduled matches as upcoming
        .order('match_date', { ascending: true });

      if (error) {
        console.error('Error fetching upcoming matches:', error);
        return [];
      }

      return data as UpcomingMatch[] || [];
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
      // player_matches_extended is expected to have match_date, course_name etc.
      // but it's missing 'status'. We fetch it from the related 'matches' table.
      const { data, error } = await this.supabase
        .from('player_matches_extended')
        .select('*, matches!inner(status)') // Fetch status from the related matches table
        .eq('player_id', playerId)
        .eq('matches.status', 'completed') // Filter by status from the matches table
        .order('match_date', { ascending: false });

      if (error) {
        console.error('Error fetching completed matches:', error);
        return [];
      }

      // The 'data' items will now have a nested 'matches' object: { status: 'completed' }
      return data.map(match => ({
        id: match.id,
        match_id: match.match_id,
        date: match.match_date, // Assumed to be on player_matches_extended
        tee_time: match.tee_time || '', // Assumed to be on player_matches_extended
        course_id: match.course_id, // Assumed to be on player_matches_extended
        course_name: match.course_name, // Assumed to be on player_matches_extended
        home_team_id: match.home_team_id, // Assumed to be on player_matches_extended
        away_team_id: match.away_team_id, // Assumed to be on player_matches_extended
        home_team_name: match.home_team_id === match.team_id ? match.team_name : match.opponent_team_name,
        away_team_name: match.away_team_id === match.team_id ? match.team_name : match.opponent_team_name,
        player_id: match.player_id,
        player_name: match.player_name,
        team_id: match.team_id,
        team_name: match.team_name,
        opponent_id: match.opponent_id,
        opponent_name: match.opponent_name,
        opponent_team_id: match.opponent_team_id,
        opponent_team_name: match.opponent_team_name,
        nine_played: match.nine_played,
        player_points: match.points,
        opponent_points: match.opponent_points,
        player_gross_score: match.gross_score,
        player_net_score: match.net_score,
        opponent_gross_score: match.opponent_gross_score,
        opponent_net_score: match.opponent_net_score,
        status: match.matches.status, // Access status from the nested matches object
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
