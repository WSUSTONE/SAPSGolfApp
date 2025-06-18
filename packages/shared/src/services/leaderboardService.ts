import { PostgrestQueryBuilder } from '@supabase/postgrest-js';
import { SupabaseClient } from '@supabase/supabase-js';
import { Database as SupabaseDatabase } from '../types/supabase';
import { 
  PlayerLeaderboardEntry, 
  TeamLeaderboardEntry, 
  PositionLeaderboard,
  PlayerLeaderboardView,
  TeamLeaderboardView
} from '../types/leaderboard';

type Database = SupabaseDatabase;

// Type for the raw database row from player_leaderboard_view
interface PlayerLeaderboardRow {
  player_id: string;
  player_name: string;
  player_index: number;
  team_id: string | null;
  team_name: string | null;
  team_position: number | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score: number | null;
  low_net_score: number | null;
  position_rank: number;
  overall_rank: number;
}
import { PlayerRepository } from './playerRepository';
import { TeamRepository } from './teamRepository';

export interface LeaderboardPlayer {
  id: string;
  name: string;
  rank: number;
  player_handicap: number;
  team_id: string;
  team_name: string;
  team_position: number | null;
  matches_played: number;
  matches_won: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score: number | null;
  low_net_score: number | null;
  win_percentage: number;
  position_rank: number;
  overall_rank: number;
}

export interface LeaderboardTeam {
  id: string;
  name: string;
  total_points: number;
  average_points: number;
  matches_played: number;
  wins: number;
  losses: number;
  ties: number;
  win_percentage: number;
  player_count: number;
}

export interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string | null;
  is_active: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  created_by: string | null;
  creator: string | null;
}

/**
 * Service for fetching and managing leaderboard data
 * using optimized database views
 */
export class LeaderboardService {
  private supabase: SupabaseClient<Database>;
  private playerRepository: PlayerRepository;
  private teamRepository: TeamRepository;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    this.playerRepository = new PlayerRepository(supabaseClient);
    this.teamRepository = new TeamRepository(supabaseClient);
  }

  /**
   * Get all seasons
   */
  async getSeasons(): Promise<Season[]> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .order('start_date', { ascending: false });

      if (error) throw error;
      // Map the data to ensure is_active is properly typed
      return (data || []).map(season => ({
        ...season,
        is_active: season.is_active ?? false // Provide default value
      }));
    } catch (error) {
      console.error('Error fetching seasons:', error);
      return [];
    }
  }

  /**
   * Get current season
   */
  async getCurrentSeason(): Promise<Season | null> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error fetching current season:', error);
      return null;
    }
  }

  /**
   * Get all teams
   */
  async getAllTeams(): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('teams')
        .select('*')
        .order('name');

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching teams:', error);
      return [];
    }
  }

  /**
   * Get the complete player leaderboard with detailed statistics
   * Uses the leaderboard_view which provides pre-calculated player statistics
   */
  async getPlayerLeaderboard(seasonId?: string): Promise<PlayerLeaderboardEntry[]> {
    try {
      // Build the base query using the leaderboard_view
      let query = this.supabase
        .from('leaderboard_view')
        .select('*')
        .order('total_points', { ascending: false });

      // Apply season filter if provided
      if (seasonId) {
        query = query.eq('season_id', seasonId);
      }

      const { data: players, error } = await query;

      if (error) throw error;
      if (!players || players.length === 0) return [];

      // Define the type for the leaderboard view row
      type LeaderboardViewRow = {
        player_id: string;
        player_name: string | null;
        player_email: string | null;
        team_id: string | null;
        team_name: string | null;
        season_id: string | null;
        matches_played: number | null;
        total_points: number | null;
        average_points: number | null;
        average_gross: number | null;
        average_net: number | null;
        low_gross: number | null;
        low_net: number | null;
        updated_at: string | null;
      };

      // Map the database rows to our PlayerLeaderboardEntry type
      return (players as unknown as LeaderboardViewRow[])
        .filter((player): player is LeaderboardViewRow & { player_id: string } => 
          !!player && player.player_id !== undefined && player.player_id !== null
        )
        .map((player, index) => ({
          player_id: player.player_id,
          player_name: player.player_name || 'Unknown Player',
          player_index: 0, // Not available in leaderboard_view
          team_id: player.team_id || null,
          team_name: player.team_name || null,
          team_position: null, // Not available in leaderboard_view
          matches_played: player.matches_played || 0,
          matches_won: 0, // Not available in leaderboard_view
          total_points: player.total_points || 0,
          average_points: player.average_points || 0,
          average_gross_score: player.average_gross || 0,
          average_net_score: player.average_net || 0,
          low_gross_score: player.low_gross,
          low_net_score: player.low_net,
          position_rank: 0, // Not available in leaderboard_view
          overall_rank: index + 1,
          rank: index + 1
        }));
    } catch (error) {
      console.error('Error in getPlayerLeaderboard:', error);
      throw error;
    }
  }

  async searchPlayers(query: string, seasonId?: string): Promise<LeaderboardPlayer[]> {
    try {
      if (!query.trim()) return [];

      // Use the leaderboard view for searching players
      let queryBuilder = this.supabase
        .from('leaderboard_view')
        .select('*')
        .ilike('player_name', `%${query}%`)
        .order('total_points', { ascending: false });

      // Apply season filter if provided
      if (seasonId) {
        queryBuilder = queryBuilder.eq('season_id', seasonId);
      }

      const { data: players, error } = await queryBuilder;

      if (error) throw error;
      if (!players || players.length === 0) return [];

      // Map the results to the LeaderboardPlayer type
      return players.map((player, index) => ({
        id: player.player_id || '',
        name: player.player_name || 'Unknown Player',
        rank: index + 1,
        player_handicap: 0, // Not available in leaderboard_view
        team_id: player.team_id || '',
        team_name: player.team_name || 'No Team',
        team_position: null, // Not available in leaderboard_view
        matches_played: player.matches_played || 0,
        matches_won: 0, // Not available in leaderboard_view
        total_points: player.total_points || 0,
        average_points: player.average_points || 0,
        average_gross_score: player.average_gross || 0,
        average_net_score: player.average_net || 0,
        low_gross_score: player.low_gross,
        low_net_score: player.low_net,
        win_percentage: 0, // Not available in leaderboard_view
        position_rank: 0, // Not available in leaderboard_view
        overall_rank: index + 1
      }));
    } catch (error) {
      console.error('Error searching players:', error);
      return [];
    }
  }

  /**
   * Get the team leaderboard with team statistics
   * @param seasonId Optional season ID to filter by
   * @returns Array of team leaderboard entries
   */
  async getTeamLeaderboard(seasonId?: string): Promise<TeamLeaderboardEntry[]> {
    try {
      // First try to use the optimized view if available
      let query = this.supabase
        .from('team_leaderboard_view' as any)  // Type assertion to bypass type checking
        .select('*')
        .order('rank', { ascending: true });

      if (seasonId) {
        query = query.eq('season_id', seasonId);
      }

      const { data: leaderboardData, error: viewError } = await query;
      
      if (leaderboardData && leaderboardData.length > 0 && !viewError) {
        return leaderboardData as unknown as TeamLeaderboardEntry[];
      }
      
      // Fallback to manual calculation if view is not available or empty
      console.warn('Team leaderboard view not available, falling back to manual calculation');
      
      // Get all teams for the season
      const { data: teamsData, error: teamsError } = await this.supabase
        .from('teams')
        .select('*')
        .order('name');
        
      if (teamsError) throw teamsError;
      
      const teams = teamsData || [];
      if (teams.length === 0) {
        return [];
      }
      
      // Get all players for the season using the leaderboard view
      let playerQuery = this.supabase
        .from('leaderboard_view')
        .select('*');
        
      if (seasonId) {
        playerQuery = playerQuery.eq('season_id', seasonId);
      }
      
      const { data: playersData, error: playersError } = await playerQuery;
      if (playersError) throw playersError;
      
      // Cast the raw player data to a more permissive type first, then map to our view type
      const players = (playersData || []) as Array<{
        player_id: string;
        player_name: string | null;
        team_id: string | null;
        team_name: string | null;
        matches_played: number | null;
        total_points: number | null;
        average_points: number | null;
        average_gross: number | null;
        average_net: number | null;
        low_gross: number | null;
        low_net: number | null;
      }>;
      
      if (players.length === 0) {
        return [];
      }
      
      // Get all matches for the season
      let matchesQuery = this.supabase
        .from('matches')
        .select('id, home_team_id, away_team_id, home_team_score, away_team_score, status, season_id')
        .eq('status', 'completed');
        
      if (seasonId) {
        matchesQuery = matchesQuery.eq('season_id', seasonId);
      }
      
      const { data: matches, error: matchesError } = await matchesQuery;
      if (matchesError) throw matchesError;
      
      // Calculate team statistics
      const teamStats = teams.map(team => {
        const teamMatches = matches?.filter(match => 
          match.home_team_id === team.id || match.away_team_id === team.id
        ) || [];
        
        const matchesPlayed = teamMatches.length;
        const matchesWon = teamMatches.filter(match => {
          if (match.home_team_id === team.id) {
            return (match.home_team_score ?? 0) > (match.away_team_score ?? 0);
          } else {
            return (match.away_team_score ?? 0) > (match.home_team_score ?? 0);
          }
        }).length;
        
        const totalPoints = teamMatches.reduce((sum, match) => {
          if (match.home_team_id === team.id) {
            return sum + (match.home_team_score ?? 0);
          } else {
            return sum + (match.away_team_score ?? 0);
          }
        }, 0);
        
        // Get player count by counting players in this team
        const playerCount = players.filter(p => p.team_id === team.id).length;
        const winPercentage = matchesPlayed > 0 
          ? Math.round((matchesWon / matchesPlayed) * 100 * 100) / 100 
          : 0;
        
        return {
          team_id: team.id,
          team_name: team.name,
          season_id: team.season_id as string | null,
          matches_played: matchesPlayed,
          matches_won: matchesWon,
          total_points: totalPoints,
          player_count: playerCount,
          win_percentage: winPercentage,
          rank: 0 // Will be calculated after sorting
        } as TeamLeaderboardEntry;
      });
      
      // Sort by total points and assign ranks
      const sortedTeams = [...teamStats].sort((a: TeamLeaderboardEntry, b: TeamLeaderboardEntry) => 
        b.total_points - a.total_points
      );
      
      return sortedTeams.map((team, index) => ({
        ...team,
        rank: index + 1
      }));
    } catch (error) {
      console.error('Error in getTeamLeaderboard:', error);
      throw error;
    }
  }
  /**
   * Refresh leaderboard statistics in the database
   */
  /**
   * Refresh leaderboard statistics in the database
   * @returns Promise that resolves to true if successful, false otherwise
   */
  async refreshLeaderboardStats(): Promise<boolean> {
    try {
      // Use the team repository to refresh the leaderboard data
      await this.teamRepository.refreshLeaderboard();
      
      // Refresh materialized views if needed
      await this.supabase.rpc('refresh_leaderboard');
      
      return true;
    } catch (error) {
      console.error('Error refreshing leaderboard stats:', error);
      return false;
    }
  }
}

// ... (rest of the code remains the same)
