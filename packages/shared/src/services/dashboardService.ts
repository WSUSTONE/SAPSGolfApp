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
/**
 * Leaderboard statistics for a player
 */
export interface LeaderboardStats {
  player_id: string;
  rank: number;
  points: number;
  total_players: number;
  team_rank?: number;
  position_in_team?: number;
  handicap?: number;
  team_id?: string;
  team_name?: string;
  error_info?: string; // Added to store error information when stats retrieval fails
}


export interface TeamInfo {
  team_id: string;
  team_name: string;
  player_rank: number;
  season_id?: string;
  season_name?: string;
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

interface AuthUser {
  id: string;
  email?: string;
}

interface PlayerMatchWithMatchDetails {
  id: string;
  match_id: string;
  opponent_id: string;
  nine_played: 'front' | 'back';
  matches: {
    date: string;
    course: string;
    tee_time?: string;
    season_id?: string;
    season_name?: string;
  };
}

interface MatchWithSeason {
  id: string;
  date: string;
  course: string;
  tee_time?: string;
  season_id?: string;
  seasons: { name: string }[];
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
          .single<{id: string; name: string; index?: number; email?: string; phone?: string; date_of_birth?: string; is_active?: boolean; created_at?: string; updated_at?: string; years_active?: number}>();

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

  /**
   * Get player's current leaderboard statistics
   */
  async getPlayerLeaderboardStats(playerId: string): Promise<LeaderboardStats | null> {
    try {
      console.groupCollapsed('[Leaderboard Stats] Fetching player stats');
      console.log(`Player ID: ${playerId}`);
      
      if (!playerId) {
        console.error('Invalid player ID (null or empty)');
        console.groupEnd();
        return null;
      }
      
      // Get total player count first
      const { count: totalPlayers, error: countError } = await this.supabase
        .from('player_statistics_base')
        .select('count', { count: 'exact', head: true });
        
      if (countError) {
        console.error('Error fetching total player count:', countError);
      }
      
      // Try to get player stats
      const { data: statsData, error: statsError } = await this.supabase
        .from('player_statistics_base')
        .select('*')
        .eq('player_id', playerId)
        .maybeSingle();
      
      // Log detailed information about the query result
      console.log('Stats query result:', { 
        hasData: !!statsData, 
        error: statsError,
        dataType: statsData ? typeof statsData : 'N/A',
        isArray: Array.isArray(statsData)
      });
      
      // Create default stats with minimal data
      const defaultStats: LeaderboardStats = {
        player_id: playerId,
        rank: 0,
        points: 0,
        total_players: totalPlayers || 0,
        team_id: undefined,
        team_name: undefined,
        position_in_team: undefined,
        handicap: undefined
      };
      
      // If we got an error or no data, try a fallback approach
      if (statsError || !statsData) {
        console.log('Stats query failed or returned no data, trying fallback');
        console.error('Stats query error:', statsError);
        
        // Calculate points from player_matches as a fallback
        const { data: matchData, error: matchError } = await this.supabase
          .from('player_matches')
          .select('points')
          .eq('player_id', playerId);
        
        if (matchError) {
          console.error('Error fetching player_matches data:', matchError);
        }
        
        if (matchData && matchData.length > 0) {
          console.log(`Found ${matchData.length} player_matches records`);
          // Calculate points from match data
          const totalPoints = matchData.reduce((sum, match) => sum + (match.points || 0), 0);
          defaultStats.points = totalPoints;
          console.log(`Calculated total points: ${totalPoints}`);
          
          // Get player's team info
          const teamInfo = await this.getPlayerTeamInfo(playerId);
          if (teamInfo) {
            defaultStats.team_id = teamInfo.team_id;
            defaultStats.team_name = teamInfo.team_name;
            console.log(`Found team info: ${teamInfo.team_name}`);
          }
          
          // Get player's handicap
          const { data: playerData, error: playerError } = await this.supabase
            .from('players')
            .select('index')
            .eq('id', playerId)
            .single();
          
          if (playerError) {
            console.error('Error fetching player handicap:', playerError);
          }
          
          if (playerData && playerData.index !== null && playerData.index !== undefined) {
            defaultStats.handicap = playerData.index;
            console.log(`Found player handicap: ${playerData.index}`);
          }
        } else {
          console.log('No player_matches data found for fallback calculation');
        }
        
        console.log('Returning fallback stats data:', defaultStats);
        console.groupEnd();
        return defaultStats;
      }
      
      // If we got here, we have stats data
      console.log('Successfully retrieved stats data from player_statistics_base');
      
      // Extract data, handling different column names
      const points = statsData.points || statsData.total_points || 0;
      const rank = statsData.rank || 0;
      const teamId = statsData.team_id;
      
      console.log('Extracted base stats:', { points, rank, hasTeamId: !!teamId });
      
      // Get team information if team_id exists
      let teamName: string | undefined = undefined;
      let positionInTeam: number | undefined = undefined;
      
      if (teamId) {
        // Get team name
        const { data: team, error: teamError } = await this.supabase
          .from('teams')
          .select('name')
          .eq('id', teamId)
          .maybeSingle();
          
        if (teamError) {
          console.error('Error fetching team data:', teamError);
        }
          
        if (team) {
          teamName = team.name;
          console.log(`Found team name: ${teamName}`);
        } else {
          console.log('No team found with ID:', teamId);
        }
        
        // Also get player's position within their team
        const { data: teamRankings, error: rankingsError } = await this.supabase
          .from('player_statistics_base')
          .select('player_id, rank')
          .eq('team_id', teamId)
          .order('rank', { ascending: true });
          
        if (rankingsError) {
          console.error('Error fetching team rankings:', rankingsError);
        }
          
        if (teamRankings && teamRankings.length > 0) {
          console.log(`Found ${teamRankings.length} players in team rankings`);
          // Find this player's position in the team rankings
          const playerIndex = teamRankings.findIndex(p => p.player_id === playerId);
          if (playerIndex !== -1) {
            positionInTeam = playerIndex + 1; // 1-based position
            console.log(`Player position in team: ${positionInTeam}`);
          } else {
            console.log('Player not found in team rankings');
          }
        } else {
          console.log('No team rankings found');
        }
      } else {
        console.log('No team ID available, skipping team info lookup');
      }
      
      // Extract handicap (handling different column names)
      let handicap: number | undefined = undefined;
      if (typeof statsData.handicap === 'number') {
        handicap = statsData.handicap;
        console.log(`Found handicap in stats data: ${handicap}`);
      } else if (typeof statsData.handicap_index === 'number') {
        handicap = statsData.handicap_index;
        console.log(`Found handicap_index in stats data: ${handicap}`);
      } else if (typeof statsData.index === 'number') {
        handicap = statsData.index;
        console.log(`Found index in stats data: ${handicap}`);
      } else {
        console.log('No handicap found in stats data, trying players table');
        // Try to get handicap from players table as fallback
        const { data: playerData, error: playerError } = await this.supabase
          .from('players')
          .select('index')
          .eq('id', playerId)
          .single();
          
        if (playerError) {
          console.error('Error fetching player handicap data:', playerError);
        }
          
        if (playerData && typeof playerData.index === 'number') {
          handicap = playerData.index;
          console.log(`Found handicap in players table: ${handicap}`);
        } else {
          console.log('No handicap found in players table');
        }
      }
      
      const result = {
        player_id: playerId,
        rank,
        points,
        total_players: totalPlayers || 0,
        team_id: teamId,
        team_name: teamName,
        position_in_team: positionInTeam,
        handicap
      };
      
      console.log('Successfully fetched player stats:', result);
      console.groupEnd();
      
      return result;
    } catch (error) {
      // Provide more detailed error logging
      console.error('Error fetching player leaderboard stats:', error);
      
      // Log error details if available
      if (error instanceof Error) {
        console.error(`Error name: ${error.name}, message: ${error.message}`);
        console.error(`Stack trace: ${error.stack}`);
      }
      
      // Create minimal stats object with error info
      const errorStats: LeaderboardStats = {
        player_id: playerId,
        rank: 0,
        points: 0,
        total_players: 0,
        team_id: undefined,
        team_name: undefined,
        position_in_team: undefined,
        handicap: undefined,
        error_info: error instanceof Error ? error.message : 'Unknown error'
      };
      
      console.log('Returning error stats:', errorStats);
      console.groupEnd();
      
      // Return the error stats instead of null to prevent UI crashes
      return errorStats;
    }
  }

/**
 * Get the next upcoming match for a given team (future match, not relying on player_matches)
 */
async getNextUpcomingMatchByTeam(teamId: string): Promise<UpcomingMatch | null> {
    try {
      if (!teamId) return null;

      // Find the next match for this team after today
      const { data: matchData, error } = await this.supabase
        .from('matches')
        .select('id, date, course, tee_time, home_team_id, away_team_id')
        .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
        .gt('date', new Date().toISOString())
        .order('date', { ascending: true })
        .limit(1)
        .maybeSingle();

      if (error || !matchData) return null;

      // Get the team name for display
      let teamName = '';
      if (matchData.home_team_id === teamId) {
        teamName = 'Home';
      } else if (matchData.away_team_id === teamId) {
        teamName = 'Away';
      } else {
        teamName = 'Unknown';
      }

      return {
        id: matchData.id,
        match_id: matchData.id,
        date: matchData.date,
        course: matchData.course || 'Unknown Course',
        tee_time: matchData.tee_time || '',
        opponent_id: '', // Not fetched here, can be added if needed
        nine_played: undefined,
        season_id: undefined,
        season_name: undefined,
        // Optionally add: team_name: teamName
      };
    } catch (error) {
      console.error('Error fetching next team match:', error);
      return null;
    }
  }
}
export default DashboardService;
