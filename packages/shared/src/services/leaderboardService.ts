import { SupabaseClient } from '@supabase/supabase-js';
import { Database as SupabaseDatabase } from '../types/supabase';
import { 
  PlayerLeaderboardEntry, 
  TeamLeaderboardEntry, 
  LeaderboardPlayer
} from '../types/leaderboard';
import { TeamRepository } from './teamRepository';
// Removed ServiceFactory import to break circular dependency
// import { ServiceFactory } from './serviceFactory';
import { Season } from '../types';

type Database = SupabaseDatabase;

// Type for the raw database row from player_leaderboard_view
interface PlayerLeaderboardRow {
  player_id: string;
  player_name: string;
  player_index: number;
  team_id: string;
  team_name: string;
  team_position: number;
  matches_played: number;
  matches_won: number;
  total_points: number;
  average_points: number;
  average_gross_score: number;
  average_net_score: number;
  low_gross_score: number;
  low_net_score: number;
  player_position: number;
  overall_rank: number;
}


/**
 * Service for fetching and managing leaderboard data
 * using optimized database views
 */
export class LeaderboardService {
  private supabase: SupabaseClient<Database>;
  private teamRepository: TeamRepository;

  constructor(supabaseClient: SupabaseClient<Database>, teamRepository?: TeamRepository) {
    this.supabase = supabaseClient;
    // Accept TeamRepository as an optional dependency instead of creating it
    this.teamRepository = teamRepository || new TeamRepository(supabaseClient, null);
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
      return data as Season;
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
   * Uses the new player_season_statistics table for optimized performance
   */
  async getPlayerLeaderboard(seasonId?: string): Promise<PlayerLeaderboardEntry[]> {
    try {
      console.log('Fetching player leaderboard data from player_season_statistics...');
      
      // Build the query for player_season_statistics
      let query = this.supabase
        .from('player_season_statistics')
        .select('*')
        .order('final_rank', { ascending: true });
      
      // Filter by season if provided
      if (seasonId) {
        query = query.eq('season_id', seasonId);
      }
      
      const { data: seasonStats, error } = await query;

      if (error) {
        console.error('Error fetching player season statistics:', error);
        throw error;
      }
      
      if (!seasonStats || seasonStats.length === 0) {
        console.log('No player season statistics found');
        return [];
      }

      console.log(`Found ${seasonStats.length} player season statistics records`);
      
      // Transform the data to match PlayerLeaderboardEntry interface
      const leaderboardEntries: PlayerLeaderboardEntry[] = seasonStats.map((stat: any) => ({
        player_id: stat.player_id,
        player_name: stat.player_name,
        player_index: 0, // Handicap index - can be populated from players table if needed
        team_id: stat.team_id,
        team_name: stat.team_name,
        player_handicap: 0, // We'll need to get this from players table if needed
        team_position: null, // Not implemented in current schema
        player_position: stat.final_rank,
        matches_played: stat.matches_played,
        matches_won: stat.matches_won,
        total_points: stat.total_points,
        average_points: stat.average_points,
        average_gross_score: stat.average_gross_score,
        average_net_score: stat.average_net_score,
        low_gross_score: stat.low_gross_score,
        low_net_score: stat.low_net_score,
        overall_rank: stat.final_rank,
        rank: stat.final_rank // Adding rank property for compatibility
      }));
      
      console.log(`Generated leaderboard with ${leaderboardEntries.length} players`);
      console.log('Top 3 players:', leaderboardEntries.slice(0, 3).map(p => `${p.player_name}: ${p.total_points} pts`));
      
      return leaderboardEntries;
      console.log('Top 3 players:', leaderboardEntries.slice(0, 3).map(p => `${p.player_name}: ${p.total_points} pts`));
      
      return leaderboardEntries;
    } catch (error) {
      console.error('Error in getPlayerLeaderboard:', error);
      return []; // Return empty array on error to prevent crashing the UI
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
        position: index + 1,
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
        player_position: 0, // Not available in leaderboard_view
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

      if (!viewError) {
        // The view executed successfully, return its data (even if empty)
        return (leaderboardData || []) as unknown as TeamLeaderboardEntry[];
      }

      // The view failed, log a warning and fall back to manual calculation
      console.warn(
        'Team leaderboard view query failed, falling back to manual calculation. Error:',
        viewError
      );
      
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
