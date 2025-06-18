import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { PlayerRepository } from './playerRepository';
import { TeamRepository } from './teamRepository';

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
  nine_played?: 'front' | 'back';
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
  handicap?: number;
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
  private playerRepository: PlayerRepository;
  private teamRepository: TeamRepository;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    this.playerRepository = new PlayerRepository(supabaseClient);
    this.teamRepository = new TeamRepository(supabaseClient);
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
      const player = await this.playerRepository.getPlayerById(authUser.id);
      if (!player) {
        return null;
      }

      return {
        id: player.id,
        name: player.name,
        email: player.email,
        index: player.index,
        years_active: player.years_active || undefined,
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
   * Get player's team information using optimized repository
   */
  async getPlayerTeamInfo(playerId: string): Promise<TeamInfo | null> {
    try {
      if (!playerId) {
        console.warn('getPlayerTeamInfo called with no playerId');
        return null;
      }

      // 1. Get player's team_id and position from team_players table
      const { data: teamPlayerData, error: teamPlayerError } = await this.supabase
        .from('team_players')
        .select('team_id, position') // position is player_position
        .eq('player_id', playerId)
        .single(); // Use single as player should be on one team, or it's an issue

      if (teamPlayerError || !teamPlayerData) {
        console.warn(`Player ${playerId} not found in team_players or error fetching:`, teamPlayerError);
        return null;
      }

      if (!teamPlayerData.team_id || typeof teamPlayerData.position !== 'number') {
        console.error(`Incomplete data for player ${playerId} in team_players: team_id or position missing.`);
        return null;
      }

      // 2. Get team_name from the teams table using the team_id
      const { data: teamData, error: teamError } = await this.supabase
        .from('teams')
        .select('name')
        .eq('id', teamPlayerData.team_id)
        .single();

      if (teamError || !teamData) {
        console.error(`Could not fetch team name for team_id ${teamPlayerData.team_id}:`, teamError);
        // Return with team_id and position, but name will be missing/defaulted by UI
        return {
          team_id: teamPlayerData.team_id,
          team_name: 'Team Name Unavailable',
          player_position: teamPlayerData.position,
        };
      }

      return {
        team_id: teamPlayerData.team_id,
        team_name: teamData.name,
        player_position: teamPlayerData.position,
      };
    } catch (error) {
      console.error('Unexpected error in getPlayerTeamInfo:', error);
      return null;
    }
  }

  /**
   * Get recent rounds for a player using player_matches_extended view
   */
  async getRecentRounds(playerId: string, limit: number = 5): Promise<RecentRound[]> {
    try {
      if (!playerId) return [];
      
      // Query player_matches and join with matches and courses to get the required data
      const { data, error } = await this.supabase
        .from('player_matches')
        .select(`
          id,
          match_id,
          gross_score,
          net_score,
          points,
          match:matches!inner(
            date,
            course:course_id (name)
          )`)
        .eq('player_id', playerId)
        .lt('matches.date', new Date().toISOString())
        .order('matches.date', { ascending: false })
        .limit(limit);

      if (error) {
        console.error('Supabase error:', error);
        return [];
      }

      if (!data) return [];
      
      return data.map(round => ({
        id: round.id,
        date: round.match?.date ? new Date(round.match.date).toISOString() : '',
        course: round.match?.course?.name || 'Unknown Course',
        gross_score: round.gross_score || 0,
        net_score: round.net_score || 0,
        points: round.points || 0
      }));
    } catch (error) {
      console.error('Error getting recent rounds:', error);
      return [];
    }
  }

  /**
   * Get player's leaderboard statistics using leaderboard_view
   */
  async getPlayerLeaderboardStats(playerId: string): Promise<LeaderboardStats | null> {
    try {
      if (!playerId) return null;

      // Use the leaderboard_view directly
      const playerStats = await this.playerRepository.getPlayerStatistics(playerId);
      if (!playerStats) {
        return null;
      }

      // Get total player count for relative ranking
      const { count, error: countError } = await this.supabase
        .from('leaderboard_view')
        .select('*', { count: 'exact', head: true });

      if (countError) {
        throw countError;
      }

      return {
        player_id: playerId,
        rank: playerStats.rank || 0,
        points: playerStats.total_points || 0,
        total_players: count || 0,
        team_id: playerStats.team_id,
        team_name: playerStats.team_name,
        handicap: playerStats.player_handicap || 0
      };
    } catch (error) {
      console.error('Error getting player leaderboard stats:', error);
      return {
        player_id: playerId,
        rank: 0,
        points: 0,
        total_players: 0,
        error_info: 'Failed to load stats'
      };
    }
  }

  /**
   * Get next upcoming match for a player's team
   */
  async getNextUpcomingMatchByTeam(playerId: string, teamId: string, playerPosition: number): Promise<DashboardUpcomingMatch | null> {
    try {
      if (!teamId) return null;

      // Use match_details_view to get upcoming matches for team
      const matches = await this.teamRepository.getTeamUpcomingMatches(teamId);
      
      if (!matches || matches.length === 0) {
        return null;
      }

      // Get the next match (first in the already sorted array)
      const nextMatch = matches[0];
      
      // Get opponent team name
      const opponentTeamId = nextMatch.home_team_id === teamId 
        ? nextMatch.away_team_id 
        : nextMatch.home_team_id;

        const opponentTeamName = nextMatch.home_team_id === teamId 
        ? nextMatch.away_team_name 
        : nextMatch.home_team_name;

      const opponentInfo = await this.teamRepository.getMatchOpponent(playerId, nextMatch.id);
        
      return {
        id: nextMatch.id,
        match_id: nextMatch.id,
        date: nextMatch.date,
        course: nextMatch.course_name ?? 'Course TBD',
        opponent_id: opponentInfo?.opponentTeamId || opponentTeamId, // opponentTeamId from match as fallback
        tee_time: nextMatch.tee_time,
        season_id: nextMatch.season_id,
        opponent_team_name: opponentInfo?.opponentTeamName || opponentTeamName, // opponentTeamName from match as fallback
        nine_played: nextMatch.nine_played,
        opponent_player_name: opponentInfo?.opponentPlayerName
      };
    } catch (error) {
      console.error('Error getting next upcoming match:', error);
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
      const [teamInfo, leaderboardStats, recentRounds] = await Promise.all([
        this.getPlayerTeamInfo(player.id),
        this.getPlayerLeaderboardStats(player.id),
        this.getRecentRounds(player.id)
      ]);

      // If team info exists, get upcoming match
      let upcomingMatch = null;
      if (teamInfo && typeof teamInfo.player_position === 'number' && player.id) {
        upcomingMatch = await this.getNextUpcomingMatchByTeam(player.id, teamInfo.team_id, teamInfo.player_position);
      }

      return { player, teamInfo, leaderboardStats, recentRounds, upcomingMatch };
    } catch (error) {
      console.error('Error getting player dashboard data:', error);
      throw error;
    }
  }
}
