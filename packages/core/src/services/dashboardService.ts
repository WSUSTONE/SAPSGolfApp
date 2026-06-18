import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { NinePlayed, MatchStatus } from '../types/enums';
import { ServiceFactory } from './serviceFactory';
import { PlayerLeaderboardEntry, TeamLeaderboardEntry } from '../types';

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
  year_joined?: number;
  skipped_years?: number[];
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
export interface DashboardUpcomingMatch {
  id: string;
  match_id: string;
  date: string;
  course: string;
  opponent_id: string; // Could be player_id or team_id depending on match type
  opponent_team_name?: string;
  opponent_player_name?: string; // For singles or if one primary opponent
  // opponent_players?: { id: string; name: string }[]; // For team matches if multiple opponents listed
  tee_time?: string;
  nine_played: NinePlayed;
  season_id?: string;
  season_name?: string;
}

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
  index?: number;
  team_id?: string;
  team_name?: string;
  error_info?: string;
}

export interface TeamInfo {
  team_id: string;
  team_name: string;
  player_position: number; 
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
  // email?: string; // Email is no longer used for dashboard data fetching, ID is primary
}

/**
 * Optimized service for fetching dashboard-related data 
 * using database views and SQL functions
 */
export class DashboardService {
  private supabase: SupabaseClient<Database>;
  private factory: ServiceFactory;
  constructor(supabaseClient: SupabaseClient<Database>, factory: ServiceFactory) {
    this.supabase = supabaseClient;
    this.factory = factory;
  }

  /**
   * Get player information for the dashboard using optimized repository
   */
  async getPlayerInfo(authUser: AuthUser): Promise<PlayerInfo | null> {
    try {
      // authUser.id is guaranteed by the interface, direct use is fine.
      // if (!authUser.id) { // This check is redundant if AuthUser interface only has id
      //   console.error('No authUser ID available for player lookup');
      //   return null;
      // }


      // Use the optimized player repository, fetching by ID
      const player = await this.factory.getPlayerRepository().getPlayerById(authUser.id);
      if (!player) {
        return null;
      }

      return {
        id: player.id,
        name: player.name,
        email: player.email,
        index: player.index,
        year_joined: player.year_joined || undefined,
        skipped_years: player.skipped_years || undefined,
        phone: player.phone || '',
        date_of_birth: player.date_of_birth || '',
        is_active: player.is_active !== undefined ? player.is_active : true,
        created_at: player.created_at || new Date().toISOString(),
        updated_at: player.updated_at || new Date().toISOString()
      };
    } catch (error) {
      console.error('Error getting player info:', error);
      return null;
    }
  }

  /**
   * Get player's team information using RPC function with proper filtering
   */
  async getPlayerTeamInfo(playerId: string): Promise<TeamInfo | null> {
    try {
      if (!playerId) {
        console.warn('getPlayerTeamInfo called with no playerId');
        return null;
      }

      const { data, error } = await this.supabase
        .rpc('get_player_team_info', { p_player_id: playerId });

      if (error) {
        console.error(`Error fetching team info for player ${playerId}:`, error);
        return null;
      }

      return data && Array.isArray(data) && data.length > 0 ? data[0] as any : null;
    } catch (error) {
      console.error('Unexpected error in getPlayerTeamInfo:', error);
      return null;
    }
  }

  /**
   * Get leaderboard statistics for a player
   */
  async getPlayerLeaderboardStats(playerId: string): Promise<LeaderboardStats | null> {
    try {
      if (!playerId) {
        console.warn('getPlayerLeaderboardStats called with no playerId');
        return null;
      }

      // Get the leaderboard service to fetch player leaderboard data
      const leaderboardService = await this.factory.getLeaderboardService();
      
      // Get active season for filtering
      const { data: activeSeason } = await this.supabase
        .from('seasons')
        .select('id, split_week_number')
        .eq('is_active', true)
        .single();
      const activeSeasonId = activeSeason?.id;
      const splitWeek = activeSeason?.split_week_number ?? 0;
      
      const playerLeaderboard = await leaderboardService.getPlayerLeaderboard(activeSeasonId);
      
      if (!playerLeaderboard || playerLeaderboard.length === 0) {
        console.warn('No leaderboard data available');
        return null;
      }

      // Find the current player in the leaderboard
      const playerEntry = playerLeaderboard.find((entry: PlayerLeaderboardEntry) => entry.player_id === playerId);
      
      if (!playerEntry) {
        console.warn(`Player ${playerId} not found in leaderboard`);
        return null;
      }

      // Get team standing from team leaderboard (filtered by active season)
      let teamRank: number | undefined;
      
      // Get the player's current team from team_players (source of truth)
      const { data: playerTeam } = await this.supabase
        .from('team_players')
        .select('team_id, position')
        .eq('player_id', playerId)
        .limit(1)
        .maybeSingle();
      
      const currentTeamId = playerTeam?.team_id;

      if (currentTeamId) {
        const teamLeaderboard = await leaderboardService.getTeamLeaderboard(activeSeasonId);
        const teamEntry = teamLeaderboard.find((t: TeamLeaderboardEntry) => t.team_id === currentTeamId);

        // Determine which half of the season is current
        let currentHalfRank = teamEntry?.rank;
        if (splitWeek > 0 && teamEntry?.has_split && activeSeasonId) {
          // Get max completed week number to determine current half
          const { data: maxWeekRow } = await this.supabase
            .from('matches')
            .select('week_number')
            .eq('season_id', activeSeasonId)
            .eq('status', 'completed')
            .order('week_number', { ascending: false })
            .limit(1)
            .maybeSingle();
          const maxWeek = maxWeekRow?.week_number ?? 0;
          const isSecondHalf = maxWeek >= splitWeek;

          currentHalfRank = isSecondHalf
            ? (teamEntry.second_half_rank || teamEntry.rank)
            : (teamEntry.first_half_rank || teamEntry.rank);
        }

        teamRank = currentHalfRank;
      }

      return {
        player_id: playerId,
        rank: playerEntry.overall_rank || 0,
        points: playerEntry.total_points || 0,
        total_players: playerLeaderboard.length,
        team_rank: teamRank,
        position_in_team: playerEntry.team_position || undefined,
        team_id: playerEntry.team_id || undefined,
        team_name: playerEntry.team_name || undefined
      };
    } catch (error) {
      console.error('Error getting player leaderboard stats:', error);
      return null;
    }
  }

  /**
   * Get next upcoming match for a player's team
   */
  async getNextUpcomingMatch(
    playerId: string
  ): Promise<DashboardUpcomingMatch | null> {
    try {
      if (!playerId) return null;

      const { data, error } = await this.supabase
        .rpc('get_next_upcoming_match', { p_player_id: playerId });

      if (error) {
        // PGRST116: "The result contains 0 rows" - this is not an error, just no match found.
        if (error.code !== 'PGRST116') {
          console.error('Error fetching next upcoming match:', error);
        }
        return null;
      }

      const match = data && data.length > 0 ? data[0] : null;

      if (!match) {
        return null;
      }

      return {
        ...match,
        nine_played: match.nine_played as NinePlayed,
      };
    } catch (error) {
      console.error('Unexpected error in getNextUpcomingMatch:', error);
      return null;
    }
  }


  /**
   * Get dashboard data for a player in a single combined call
   */
  async getPlayerDashboardData(authUser: AuthUser) {
    try {
      // Get player info first
      const player = await this.getPlayerInfo(authUser);
      if (!player) {
        throw new Error('Player profile not found');
      }

      // Then load all other data in parallel
      const [teamInfo, allMatches, leaderboardStats] = await Promise.all([
        this.getPlayerTeamInfo(player.id),
        this.factory.getMatchesService().getPlayerMatchesByPlayerId(player.id),
        this.getPlayerLeaderboardStats(player.id)
      ]);
      
      // Filter for completed matches from the result
      const completedMatches = allMatches.filter(m => m.status === MatchStatus.Completed);

      // If team info exists, get upcoming match
      const upcomingMatch = await this.getNextUpcomingMatch(player.id);

      return { player, teamInfo, completedMatches, upcomingMatch, leaderboardStats };
    } catch (error) {
      console.error('Error getting player dashboard data:', error);
      throw error;
    }
  }
}
