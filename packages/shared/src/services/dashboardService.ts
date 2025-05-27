import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';

/**
 * Player information for the dashboard
 */
export interface PlayerInfo {
  id: string;
  name: string;
  index?: number;
  email?: string;
  years_active?: number;
}

/**
 * Season information for the dashboard
 */
export interface SeasonInfo {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
}

/**
 * Team information for the dashboard
 */
export interface TeamInfo {
  id: string;
  name: string;
  team_rank: number;
}

/**
 * Upcoming match information
 */
export interface UpcomingMatch {
  id: string;
  player_team: TeamInfo;
  opponent_team: TeamInfo;
  date: string;
  course_name: string;
  tee_time?: string;
}

/**
 * Current standings information
 */
export interface CurrentStandings {
  id: string;
  number_of_points: number;
  overall_place: number;
  ranked_place: number; //depending on you team ranking you are placed against your peers on other teams
  team_place: number;
}

interface RpcPlayerResponse {
  id: string;
  name: string;
  index?: number;
  email?: string;
  years_active?: number;
}

interface AuthUser {
  id: string;
  email?: string;
}

/**
 * Service for fetching dashboard-related data
 */
export class DashboardService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Verify the schema of the players table
   */
  async verifyPlayerSchema(): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('players')
        .select('id')
        .limit(1);
      return !error;
    } catch (err) {
      console.error('Schema verification failed:', err);
      return false;
    }
  }

  /**
   * Get player information for the dashboard
   */
  async getPlayerInfo(authUser: AuthUser): Promise<PlayerInfo | null> {
    try {
      if (!authUser.email) {
        console.error('No email available for player lookup');
        return null;
      }

      // First get player ID by email
      console.log(`Looking up player by email: ${authUser.email}`);
      const { data: playerData, error: lookupError } = await this.supabase
        .rpc('get_player_by_email', { email_param: authUser.email })
        .single<{id: string}>();

      if (lookupError || !playerData?.id) {
        console.error('Player lookup failed:', lookupError);
        return null;
      }

      // Now fetch full player info
      console.log(`Fetching player data for ID: ${playerData.id}`);
      const { data, error } = await this.supabase
        .from('players')
        .select('id, name, index, email, years_active')
        .eq('id', playerData.id)
        .maybeSingle<PlayerInfo>();

      if (error || !data) {
        console.error('Player data fetch failed:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Player fetch failed:', error);
      return null;
    }
  }

  /**
   * Get upcoming matches for a player
   */
  async getUpcomingMatches(playerId: string, limit: number = 5): Promise<UpcomingMatch[]> {
    try {
      // First check if the function exists
      const { data: funcExists } = await this.supabase.rpc('function_exists', {
        function_name: 'get_upcoming_matches'
      });

      if (!funcExists) {
        console.warn('get_upcoming_matches function does not exist in database');
        return [];
      }

      const { data, error } = await this.supabase
        .rpc('get_upcoming_matches', {
          p_player_id: playerId,
          p_limit: limit
        });

      if (error) {
        console.error('Error calling get_upcoming_matches:', error);
        return [];
      }

      return data || [];
    } catch (error) {
      console.error('Error in getUpcomingMatches:', error);
      return [];
    }
  }

  /**
   * Get recent rounds for a player
   */
  async getRecentRounds(playerId: string, limit: number = 3): Promise<CurrentStandings[]> {
    try {
      const { data, error } = await this.supabase
        .from('player_standings')
        .select('id, date, course_name, score, differential')
        .eq('player_id', playerId)
        .order('date', { ascending: false })
        .limit(limit) as { data: CurrentStandings[] | null; error: any };

      if (error || !data) {
        console.error('Error fetching recent rounds:', error);
        return [];
      }

      return data;
    } catch (error) {
      console.error('Error in getRecentRounds:', error);
      return [];
    }
  }
}

export default DashboardService;
