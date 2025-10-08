import { SupabaseClient } from '@supabase/supabase-js';
import { MatchesService } from './matchesService';
import { 
  BasicMatchData, 
  PlayerMatchData, 
  PlayerMatchExtendedData,
  MatchCreationState,
  MatchManagementResult,
  TeeOption,
  CourseOption,
  PlayerOption
} from '../types/matchManagement';

/**
 * Service for comprehensive match management including two-step creation process
 */
export class MatchManagementService {
  private supabase: SupabaseClient;
  private matchesService: MatchesService;

  constructor(supabaseClient: SupabaseClient, matchesService: MatchesService) {
    this.supabase = supabaseClient;
    this.matchesService = matchesService;
  }

  /**
   * Step 1: Create a basic team match
   */
  async createBasicMatch(matchData: BasicMatchData): Promise<MatchManagementResult> {
    try {
      const result = await this.matchesService.createBasicMatch(matchData);
      
      if (!result.success) {
        return { success: false, error: result.error };
      }

      return { success: true, data: result.data };
    } catch (error) {
      console.error('Error in createBasicMatch:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Step 2: Get the current state of a match including player assignments
   */
  async getMatchState(matchId: string): Promise<MatchCreationState | null> {
    try {
      // Get basic match details
      const matchDetails = await this.matchesService.getMatchDetails(matchId);
      if (!matchDetails) {
        return null;
      }

      // Get player matches for this match
      const playerMatchesResult = await this.matchesService.getPlayerMatchesForMatch(matchId);
      const playerMatches = playerMatchesResult.success ? playerMatchesResult.data || [] : [];

      // Get season type to determine workflow
      const { data: seasonData } = await this.supabase
        .from('seasons')
        .select('season_type')
        .eq('id', matchDetails.season_id)
        .single();

      const seasonType = seasonData?.season_type || 'team_based';

      // Determine current step
      const hasPlayerMatches = playerMatches.length > 0;
      const currentStep = hasPlayerMatches ? 'player_assignments' : 'basic';

      return {
        currentStep,
        basicMatch: matchDetails,
        playerMatches: playerMatches as PlayerMatchExtendedData[],
        seasonType
      };
    } catch (error) {
      console.error('Error getting match state:', error);
      return null;
    }
  }

  /**
   * Step 3: Create or update a player match
   */
  async createOrUpdatePlayerMatch(playerMatchData: PlayerMatchData): Promise<MatchManagementResult> {
    try {
      const result = await this.matchesService.createOrUpdatePlayerMatch(playerMatchData);
      return result;
    } catch (error) {
      console.error('Error in createOrUpdatePlayerMatch:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Auto-populate player matches based on team rosters
   */
  async autoPopulatePlayerMatches(matchId: string): Promise<MatchManagementResult> {
    try {
      const result = await this.matchesService.autoPopulatePlayerMatches(matchId);
      return result;
    } catch (error) {
      console.error('Error in autoPopulatePlayerMatches:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Delete a player match
   */
  async deletePlayerMatch(playerMatchId: string): Promise<MatchManagementResult> {
    try {
      const result = await this.matchesService.deletePlayerMatch(playerMatchId);
      return result;
    } catch (error) {
      console.error('Error in deletePlayerMatch:', error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Get available courses with tees for match setup
   */
  async getCoursesWithTees(): Promise<CourseOption[]> {
    try {
      const { data, error } = await this.supabase
        .from('courses')
        .select(`
          id,
          name,
          tees (
            id,
            name,
            slope,
            rating
          )
        `)
        .order('name');

      if (error) {
        console.error('Error loading courses:', error);
        return [];
      }

      return (data || []).map(course => ({
        id: course.id,
        name: course.name,
        tees: (course.tees || []).map((tee: any) => ({
          id: tee.id,
          name: tee.name,
          slope: tee.slope,
          rating: tee.rating
        }))
      }));
    } catch (error) {
      console.error('Error in getCoursesWithTees:', error);
      return [];
    }
  }

  /**
   * Get available players for a season (for individual matches)
   */
  async getPlayersForSeason(seasonId: string): Promise<PlayerOption[]> {
    try {
      const { data, error } = await this.supabase
        .from('team_players')
        .select(`
          players (
            id,
            name,
            index
          ),
          teams (
            name
          )
        `)
        .eq('teams.season_id', seasonId)
        .order('players.name');

      if (error) {
        console.error('Error loading players for season:', error);
        return [];
      }

      return (data || []).map((item: any) => ({
        id: item.players.id,
        name: item.players.name,
        index: item.players.index,
        team_name: item.teams.name
      }));
    } catch (error) {
      console.error('Error in getPlayersForSeason:', error);
      return [];
    }
  }

  /**
   * Get teams for a season
   */
  async getTeamsForSeason(seasonId: string): Promise<{ id: string; name: string }[]> {
    try {
      const { data, error } = await this.supabase
        .from('teams')
        .select('id, name')
        .eq('season_id', seasonId)
        .order('name');

      if (error) {
        console.error('Error loading teams for season:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getTeamsForSeason:', error);
      return [];
    }
  }

  /**
   * Calculate handicaps for players in a match
   */
  async calculateMatchHandicaps(
    playerId: string, 
    opponentId: string, 
    courseId: string, 
    teeId: string,
    ninePlayed: 'front' | 'back'
  ): Promise<{ playerHandicap: number; opponentHandicap: number } | null> {
    try {
      // Get player indexes
      const { data: players, error: playersError } = await this.supabase
        .from('players')
        .select('id, index')
        .in('id', [playerId, opponentId]);

      if (playersError || !players || players.length !== 2) {
        console.error('Error loading player indexes:', playersError);
        return null;
      }

      const player = players.find(p => p.id === playerId);
      const opponent = players.find(p => p.id === opponentId);

      if (!player?.index || !opponent?.index) {
        console.warn('Missing player indexes');
        return null;
      }

      // Get tee information for handicap calculation
      const { data: teeData, error: teeError } = await this.supabase
        .from('tees')
        .select('slope, rating, front_nine_slope, front_nine_rating, back_nine_slope, back_nine_rating')
        .eq('id', teeId)
        .single();

      if (teeError || !teeData) {
        console.error('Error loading tee data:', teeError);
        return null;
      }

      // Calculate 9-hole handicaps based on which nine is being played
      const slope = ninePlayed === 'front' 
        ? (teeData.front_nine_slope || Math.round(teeData.slope / 2))
        : (teeData.back_nine_slope || Math.round(teeData.slope / 2));

      const rating = ninePlayed === 'front'
        ? (teeData.front_nine_rating || teeData.rating / 2)
        : (teeData.back_nine_rating || teeData.rating / 2);

      // Calculate course handicaps for 9 holes
      const playerHandicap = Math.round((player.index * slope) / 113 / 2);
      const opponentHandicap = Math.round((opponent.index * slope) / 113 / 2);

      return {
        playerHandicap,
        opponentHandicap
      };
    } catch (error) {
      console.error('Error calculating match handicaps:', error);
      return null;
    }
  }

  /**
   * Validate match data before creation
   */
  validateBasicMatchData(matchData: BasicMatchData): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!matchData.season_id) errors.push('Season is required');
    if (!matchData.home_team_id) errors.push('Home team is required');
    if (!matchData.away_team_id) errors.push('Away team is required');
    if (matchData.home_team_id === matchData.away_team_id) {
      errors.push('Home and away teams must be different');
    }
    if (!matchData.status) errors.push('Match status is required');

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Validate player match data before creation
   */
  validatePlayerMatchData(playerMatchData: PlayerMatchData): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!playerMatchData.match_id) errors.push('Match ID is required');
    if (!playerMatchData.player_id) errors.push('Player is required');
    if (!playerMatchData.opponent_id) errors.push('Opponent is required');
    if (playerMatchData.player_id === playerMatchData.opponent_id) {
      errors.push('Player and opponent must be different');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}
