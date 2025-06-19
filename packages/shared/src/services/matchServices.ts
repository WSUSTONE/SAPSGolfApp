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
  course_id: string;
  course_name?: string;
  tee_time?: string;
  status: 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  week_number: number;
  player_team_score?: number;
  opponent_team_score?: number;
  player_team_name?: string;
  opponent_team_name?: string;
  player_team_id?: string;
  opponent_team_id?: string;  
  player_id: string;
  opponent_id: string;
  player_name: string;
  opponent_name: string;
  player_index: number;
  opponent_index: number;
  player_points: number;
  opponent_points: number;
  player_gross_score: number;
  player_net_score: number;
  opponent_gross_score: number;
  opponent_net_score: number;
  position: number; // both players have the same postion in at match
  nine_played: 'front' | 'back';
  created_at?: string;
  updated_at?: string;
}

export interface PlayerMatchExtended {
  // Core match identifiers
  id: string; // player_match id
  season_id: string;
  match_id: string;
  player_id: string;
  
  // Player information
  player_name: string;
  player_index: number;
  
  // Team information
  team_id: string;
  team_name: string;
  
  // Opponent information
  opponent_id: string;
  opponent_name: string;
  opponent_team_id: string;
  opponent_team_name: string;
  opponent_index: number;
  
  // Match details
  position: number;
  date: string;
  tee_time?: string;
  status: 'pending' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  week_number: number;
  
  // Score details
  gross_score: number;
  net_score: number;
  points: number;
  opponent_gross_score: number;
  opponent_net_score: number;
  opponent_points: number;
  
  // Course information
  course_id: string;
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
  season_id: string;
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
  team_id: string;
  team_name: string;
  opponent_id: string;
  opponent_name: string;
  opponent_team_id: string;
  opponent_team_name: string;
  position: number;
  nine_played: 'front' | 'back';
  week_number: number;
}

/**
 * Interface for completed matches with score information
 */
export interface CompletedMatch {
  id: string;
  season_id: string;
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
  position: number;
  nine_played: 'front' | 'back';
  player_points: number;
  opponent_points: number;
  player_gross_score: number;
  player_net_score: number;
  opponent_gross_score: number;
  opponent_net_score: number;
  status: 'pending' |'scheduled' | 'in_progress' | 'completed' | 'cancelled';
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

      // Map the data to the UpcomingMatch interface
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
        player_id: playerId,
        player_name: match.player_name || '',
        position: match.position || 0,
        team_id: match.team_id || '',
        team_name: match.team_name || '',
        opponent_id: match.opponent_id || null,
        opponent_name: match.opponent_name || null,
        opponent_team_id: match.opponent_team_id || '',
        opponent_team_name: match.opponent_team_name || '',
        nine_played: (match.nine_played as 'front' | 'back') || 'front',
        week_number: match.week_number || 0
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
      console.log('Fetching completed matches for player:', playerId);
      
      const { data: matches, error } = await this.supabase
        .from('player_matches_extended')
        .select('*')
        .eq('player_id', playerId)
        .eq('status', 'completed')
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
        player_id: playerId,
        player_name: match.player_name || '',
        position: match.position || 0,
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
        status: match.status as 'completed'
      }));
    } catch (error) {
      console.error('Error in getCompletedMatchesForPlayer:', error);
      return [];
    }
  }

  /**
 * Get match details by ID using player_matches_extended view
 * 
 * @param matchId Match ID
 * @returns Match details or null if not found
 */
async getMatchDetails(matchId: string, playerId: string): Promise<MatchDetails | null> {
  try {
    // First get all player matches for this match
    const playerMatches = await this.getPlayerMatchesForMatch(matchId);
    if (playerMatches.length === 0) {
      return null;
    }

    // Find the current player's match details
    const playerMatch = playerMatches.find(pm => pm.player_id === playerId);
    if (!playerMatch) {
      return null;
    }


    // Construct the match details object
    const matchDetails: MatchDetails = {
      id: playerMatch.match_id,
      player_id: playerMatch.player_id,
      opponent_id: playerMatch.opponent_id,
      player_name: playerMatch.player_name,
      opponent_name: playerMatch.opponent_name,
      date: playerMatch.date,
      season_id: playerMatch.season_id,
      course_id: playerMatch.course_id,
      course_name: playerMatch.course_name,
      tee_time: playerMatch.tee_time,
      status: playerMatch.status,
      week_number: playerMatch.week_number,
      player_team_id: playerMatch.team_id,
      opponent_team_id: playerMatch.opponent_team_id,
      player_team_name: playerMatch.team_name,
      opponent_team_name: playerMatch.opponent_team_name,
      player_points: playerMatch.points,
      opponent_points: playerMatch.opponent_points,
      player_gross_score: playerMatch.gross_score,
      player_net_score: playerMatch.net_score,
      opponent_gross_score: playerMatch.opponent_gross_score,
      opponent_net_score: playerMatch.opponent_net_score,
      nine_played: playerMatch.nine_played as 'front' | 'back',
      position: playerMatch.position,
      player_index: playerMatch.player_index,
      opponent_index: playerMatch.opponent_index,
    };

    return matchDetails;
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
        .eq('match_id', matchId)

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

    /**
     * Get all head-to-head matches between two teams
     * 
     * @param team1Id First team ID
     * @param team2Id Second team ID
     * @param seasonId Optional season ID to filter by season
     * @returns Array of completed matches between the two teams
     */
    async getHeadToHeadMatchesCompleted(
      matchId: string
    ): Promise<CompletedMatch[]> {
      try {
        let query = this.supabase
          .from('player_matches_extended')
          .select('*')
          .eq('match_id', matchId)
          .eq('status', 'completed')
          .order('date', { ascending: false });

        const { data, error } = await query;

        if (error) {
          console.error('Error fetching head-to-head matches:', error);
          return [];
        }

        return data.map((match: any) => ({
          id: match.id,
          season_id: match.season_id,
          match_id: match.match_id,
          date: match.date,
          tee_time: match.tee_time || '',
          course_id: match.course_id || '',
          course_name: match.course_name || 'Course TBD',
          home_team_id: match.team_id,
          away_team_id: match.opponent_team_id,
          home_team_name: match.team_name || '',
          away_team_name: match.opponent_team_name || '',
          player_id: match.player_id,
          player_name: match.player_name || '',
          team_id: match.team_id || '',
          team_name: match.team_name || '',
          opponent_id: match.opponent_id || '',
          opponent_name: match.opponent_name || '',
          opponent_team_id: match.opponent_team_id || '',
          opponent_team_name: match.opponent_team_name || '',
          nine_played: match.nine_played as 'front' | 'back',
          player_points: match.points || 0,
          opponent_points: match.opponent_points || 0,
          player_gross_score: match.gross_score || 0,
          player_net_score: match.net_score || 0,
          opponent_gross_score: match.opponent_gross_score || 0,
          opponent_net_score: match.opponent_net_score || 0,
          position: match.position || 0,
          status: 'completed' as const
        }));
      } catch (error) {
        console.error('Error in getHeadToHeadMatches:', error);
        return [];
      }
    }

    /**
     * Get all upcoming head-to-head matches between two teams
     * 
     * @param team1Id First team ID
     * @param team2Id Second team ID
     * @param seasonId Optional season ID to filter by season
     * @returns Array of upcoming matches between the two teams
     */
    async getHeadToHeadMatchesUpcoming(
      matchId: string,  
    ): Promise<UpcomingMatch[]> {
      try {
        let query = this.supabase
          .from('player_upcoming_matches')
          .select('*')
          .eq('match_id', matchId)
          .in('status', ['scheduled', 'pending'])
          .order('date', { ascending: true });

        const { data, error } = await query;

        if (error) {
          console.error('Error fetching upcoming head-to-head matches:', error);
          return [];
        }

        return data.map((match: any) => ({
          id: match.id,
          season_id: match.season_id,
          match_id: match.match_id,
          date: match.date,
          tee_time: match.tee_time || '',
          course_id: match.course_id || '',
          course_name: match.course_name || 'Course TBD',
          home_team_id: match.team_id,
          away_team_id: match.opponent_team_id,
          home_team_name: match.team_name || '',
          away_team_name: match.opponent_team_name || '',
          player_id: match.player_id,
          player_name: match.player_name || '',
          team_id: match.team_id || '',
          team_name: match.team_name || '',
          opponent_id: match.opponent_id || '',
          opponent_name: match.opponent_name || '',
          opponent_team_id: match.opponent_team_id || '',
          opponent_team_name: match.opponent_team_name || '',
          nine_played: match.nine_played as 'front' | 'back',
          position: match.position || 0,
          week_number: match.week_number || 0
        }));
      } catch (error) {
        console.error('Error in getHeadToHeadMatchesUpcoming:', error);
        return [];
      }
    }
}
