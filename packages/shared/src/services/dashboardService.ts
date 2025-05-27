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
  phone?: string;
  date_of_birth?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
  years_active?: number;
}

/**
 * Season information for the dashboard
 */
export interface SeasonInfo {
  id: string;
  name: string;
  is_active?: boolean;
  start_date?: string;
  end_date?: string;
}


/**
 * Upcoming match information
 */
export interface UpcomingMatch {
  id: string;
  match_id: string;
  date: string;
  course: string;
  opponent_id: string;
  tee_time?: string;
  nine_played?: 'front' | 'back';
  season_id?: string;
  season_name?: string;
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

export interface TeamInfo{
  team_id: string,
  team_name: string,
  player_rank: number
}
/**
 * Recent round information
 */
export interface RecentRound {
  id: string;
  date: string;
  course: string;
  gross_score: number;
  net_score: number;
  points: number;
}

interface RpcPlayerResponse {
  id: string;
  name: string;
  index?: number;
  email?: string;
  phone?: string;
  date_of_birth?: string;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
  years_active?: number;
}

interface RpcMatchResponse {
  match_id: string;
  date: string;
  course: string;
  opponent_id: string;
  tee_time?: string;
  nine_played: 'front' | 'back';
}

interface AuthUser {
  id: string;
  email?: string;
}

interface PlayerMatchWithDetails {
  match_id: string;
  opponent_id: string;
  matches: {
    date: string;
    course: string;
    tee_time?: string;
  };
}

interface StandardMatchResponse {
  match_id: string;
  opponent_id: string;
  matches: {
    date: string;
    course: string;
    tee_time?: string;
    nine_played: 'front' | 'back';
  };
}

interface RecentRoundResponse {
  id: string;
  matches: {
    date: string;
    course: string;
  };
  gross_score: number;
  net_score: number;
  points: number;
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

      // First try simplified query with essential columns only
      const { data, error } = await this.supabase
        .from('players')
        .select('id, name, email, index, years_active')
        .eq('id', playerData.id)
        .maybeSingle<PlayerInfo>();

      if (!error && data) {
        return {
          ...data,
          phone: data.phone || '',
          date_of_birth: data.date_of_birth || '',
          is_active: data.is_active || true,
          created_at: data.created_at || new Date().toISOString(),
          updated_at: data.updated_at || new Date().toISOString()
        };
      }

      // Only attempt fallback if we haven't already
      if (!error?.message.includes('already attempted')) {
        console.log('Standard query failed, trying RPC fallback');
        const { data: rpcData, error: rpcError } = await this.supabase
          .rpc('get_player_by_id', { player_id_param: playerData.id })
          .single<RpcPlayerResponse>();

        if (rpcError) throw new Error(`RPC fallback failed: ${rpcError.message} (already attempted)`);
        
        if (rpcData) {
          return {
            id: rpcData.id,
            name: rpcData.name,
            email: rpcData.email,
            index: rpcData.index,
            years_active: rpcData.years_active,
            phone: rpcData.phone || '',
            date_of_birth: rpcData.date_of_birth || '',
            is_active: rpcData.is_active !== undefined ? rpcData.is_active : true,
            created_at: rpcData.created_at || new Date().toISOString(),
            updated_at: rpcData.updated_at || new Date().toISOString()
          };
        }
      }

      throw error || new Error('Failed to fetch player data');
    } catch (error) {
      console.error('Player fetch failed:', error);
      return null;
    }
  }

  async getPlayerIdByAuthEmail(email: string): Promise<string | null> {
    try {
      console.groupCollapsed('[Player Lookup] Finding player ID for auth email');
      
      const { data, error } = await this.supabase
        .from('players')
        .select('id')
        .eq('email', email)
        .maybeSingle();

      if (error) {
        console.error('Player lookup error:', error);
        console.groupEnd();
        return null;
      }
      if (!data) {
        console.warn('No player found for auth email');
        console.groupEnd();
        return null;
      }

      console.log(`Found player ID: ${data.id}`);
      console.groupEnd();
      return data.id;
    } catch (error) {
      console.error('Player ID lookup failed:', error);
      console.groupEnd();
      return null;
    }
  }

  async getPlayerTeamInfo(playerId: string): Promise<TeamInfo | null> {
  try {
    // First find which team the player is on
    const { data: teamPlayer, error: teamPlayerError } = await this.supabase
      .from('team_players')
      .select('team_id, rank')
      .eq('player_id', playerId)
      .maybeSingle();

    if (teamPlayerError || !teamPlayer?.team_id) {
      throw teamPlayerError || new Error('Player not on a team');
    }

    // Then get team details
    const { data: team, error: teamError } = await this.supabase
      .from('teams')
      .select('id, name')
      .eq('id', teamPlayer.team_id)
      .maybeSingle();

    if (teamError || !team) {
      throw teamError || new Error('Team not found');
    }

    return {
      team_id: team.id,
      team_name: team.name,
      player_rank: teamPlayer.rank
    };
  } catch (error) {
    console.error('Failed to get player team info:', error);
    return null;
  }
}

async getNextUpcomingMatch(playerId: string): Promise<UpcomingMatch | null> {
    try {
      // First find upcoming match IDs
      const { data: upcomingMatches, error: matchesError } = await this.supabase
        .from('matches')
        .select('id')
        .order('date', { ascending: true })
        .limit(1);

      if (matchesError || !upcomingMatches?.length) return null;

      // Then get the player's match record
      const { data: playerMatch, error: pmError } = await this.supabase
        .from('player_matches')
        .select('id, match_id, opponent_id, nine_played')
        .eq('player_id', playerId)
        .eq('match_id', upcomingMatches[0].id)
        .maybeSingle();

      if (pmError || !playerMatch) return null;

      // Get match details
      const { data: match, error: matchError } = await this.supabase
        .from('matches')
        .select('date, course, tee_time, season_id, season_name')
        .eq('id', playerMatch.match_id)
        .maybeSingle();

      if (matchError || !match) return null;

      return {
        id: playerMatch.id,
        match_id: playerMatch.match_id,
        date: match.date || '',
        course: match.course || 'Unknown Course',
        tee_time: match.tee_time || '',
        opponent_id: playerMatch.opponent_id || '',
        nine_played: playerMatch.nine_played || 'front',
        season_id: match.season_id,
        season_name: match.season_name
      };
    } catch (error) {
      console.error('Error fetching next upcoming match:', error);
      return null;
    }
  }

  async getRecentRounds(playerId: string, limit: number = 5): Promise<RecentRound[]> {
    try {
      if (!playerId) return [];
      
      const { data, error } = await this.supabase
        .from('player_matches')
        .select('id, match_id, matches ( date, course ), gross_score, net_score, points')
        .eq('player_id', playerId)
        .lt('matches.date', new Date().toISOString())
        .order('date', { referencedTable: 'matches', ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error:', error);
        return [];
      }

      if (!data) return [];
      
      return data.map(round => {
        const match = Array.isArray(round.matches) ? round.matches[0] : round.matches;
        return {
          id: round.id,
          date: match?.date || '',
          course: match?.course || '',
          gross_score: round.gross_score || 0,
          net_score: round.net_score || 0,
          points: round.points || 0
        };
      });
    } catch (error) {
      console.error('Error fetching recent rounds:', error);
      return [];
    }
  }

  /**
   * Get the current season
   */
  async getCurrentSeason(): Promise<SeasonInfo | null> {
    try {
      console.groupCollapsed('[Season Query] Fetching current season');
      
      const { data, error } = await this.supabase
        .from('seasons')
        .select('id, name, is_active, start_date, end_date')
        .eq('is_active', true)
        .maybeSingle();

      if (error) {
        console.error('Season query error:', error);
        console.groupEnd();
        return null;
      }
      if (!data) {
        console.warn('No active season found');
        console.groupEnd();
        return null;
      }

      console.log(`Found active season: ${data.name} (${data.id})`);
      console.log(`Dates: ${data.start_date} to ${data.end_date}`);
      console.groupEnd();
      
      return {
        id: data.id,
        name: data.name,
        is_active: data.is_active,
        start_date: data.start_date,
        end_date: data.end_date
      };
    } catch (error) {
      console.error('Season lookup error:', error);
      console.groupEnd();
      return null;
    }
  }

  async getCurrentUser(): Promise<{ user: PlayerInfo | null; error: Error | null }> {
    try {
      const { data: { user: authUser }, error: authError } = await this.supabase.auth.getUser();
      
      if (authError || !authUser) {
        return { user: null, error: authError || new Error('No authenticated user') };
      }

      const { data: playerInfo, error: playerError } = await this.supabase
        .from('players')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle<PlayerInfo>();

      if (playerError || !playerInfo) {
        return { user: null, error: playerError || new Error('Player not found') };
      }

      return { 
        user: {
          ...playerInfo,
          email: authUser.email
        }, 
        error: null 
      };
    } catch (error) {
      console.error('Error fetching current user:', error);
      return { user: null, error: error instanceof Error ? error : new Error('Unknown error') };
    }
  }
}

export default DashboardService;
