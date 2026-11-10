// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js';
import { Database as SupabaseDatabase } from '../types/supabase';
import { Season } from '../types';

type Database = SupabaseDatabase;

export interface PlayerSeasonRecap {
  id: string;
  season_id: string;
  player_id: string;
  player_name: string;
  team_id: string;
  team_name: string;
  position: number;
  matches_played: number;
  total_points: number;
  first_half_points: number;
  second_half_points: number;
  first_half_matches_played: number;
  second_half_matches_played: number;
  points_per_match: number;
  avg_gross: number;
  avg_net?: number | null;
  low_gross?: number | null;
  low_net?: number | null;
  high_points_in_match?: number | null;
  wins: number;
  losses: number;
  ties: number;
  forfeits?: number;
  starting_index?: number | null;
  ending_index?: number | null;
  index_performance_ratio?: number | null;
  final_rank_overall?: number | null;
  final_rank_by_position?: number | null;
  // Tournament stats (populated by finalize_season_recap v2)
  tournament_rounds_played?: number;
  tournament_avg_gross?: number | null;
  tournament_low_gross?: number | null;
  tournament_avg_net?: number | null;
  tournament_low_net?: number | null;
  tournament_best_diff?: number | null;
  tournament_index?: number | null;
  last_tournament_scores?: Array<{ date: string | null; name: string; gross: number; net: number | null; diff: number }> | null;
  tournament_season_scores?: Array<{ date: string | null; name: string; gross: number | null; diff: number | null; mult: number }> | null;
  last20?: Array<{ date: string; gross: number; net: number; points: number }> | null;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface TeamSeasonRecap {
  id: string;
  season_id: string;
  team_id: string;
  team_name: string;
  roster: Array<{
    player_id: string;
    name: string;
    position: number;
    handicap: number;
  }>;
  total_points: number;
  first_half_points: number;
  second_half_points: number;
  first_half_matches_played: number;
  second_half_matches_played: number;
  matches_played: number;
  final_rank?: number;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface SeasonSummary {
  season: Season;
  player_count: number;
  team_count: number;
  total_matches: number;
  top_player: PlayerSeasonRecap | null;
  top_team: TeamSeasonRecap | null;
}

/**
 * Service for accessing historical season recap data
 */
export class HistoricalDataService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Get all seasons with basic info
   */
  async getSeasons(): Promise<Season[]> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .order('start_date', { ascending: false });

      if (error) throw error;
      return (data || []).map(season => ({
        ...season,
        is_active: season.is_active ?? false
      }));
    } catch (error) {
      console.error('Error fetching seasons:', error);
      return [];
    }
  }

  /**
   * Get season summary with key statistics
   */
  async getSeasonSummary(seasonId: string): Promise<SeasonSummary | null> {
    try {
      // Get season info
      const { data: season, error: seasonError } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('id', seasonId)
        .single();

      if (seasonError) throw seasonError;

      // Get player and team counts
      const [playerRecaps, teamRecaps] = await Promise.all([
        this.getPlayerSeasonRecaps(seasonId),
        this.getTeamSeasonRecaps(seasonId)
      ]);

      // Calculate total matches (sum of all player matches / 2 since each match has 2 players)
      const totalMatches = Math.floor(
        playerRecaps.reduce((sum, player) => sum + player.matches_played, 0) / 2
      );

      // Find top player and team
      const topPlayer = playerRecaps.length > 0 
        ? playerRecaps.reduce((prev, current) => 
            (current.total_points > prev.total_points) ? current : prev
          )
        : null;

      const topTeam = teamRecaps.length > 0
        ? teamRecaps.reduce((prev, current) => 
            (current.total_points > prev.total_points) ? current : prev
          )
        : null;

      return {
        season: { ...season, is_active: season.is_active ?? false },
        player_count: playerRecaps.length,
        team_count: teamRecaps.length,
        total_matches: totalMatches,
        top_player: topPlayer,
        top_team: topTeam
      };
    } catch (error) {
      console.error('Error fetching season summary:', error);
      return null;
    }
  }

  /**
   * Get player season recaps for a specific season
   */
  async getPlayerSeasonRecaps(seasonId: string): Promise<PlayerSeasonRecap[]> {
    try {
      const { data, error } = await this.supabase
        .from('player_season_recap')
        .select('*')
        .eq('season_id', seasonId)
        .order('total_points', { ascending: false });

      if (error) throw error;
      return (data as unknown as PlayerSeasonRecap[]) || [];
    } catch (error) {
      console.error('Error fetching player season recaps:', error);
      return [];
    }
  }

  /**
   * Get team season recaps for a specific season
   */
  async getTeamSeasonRecaps(seasonId: string): Promise<TeamSeasonRecap[]> {
    try {
      const { data, error } = await this.supabase
        .from('team_season_recap')
        .select('*')
        .eq('season_id', seasonId)
        .order('total_points', { ascending: false });

      if (error) throw error;
      return (data as TeamSeasonRecap[]) || [];
    } catch (error) {
      console.error('Error fetching team season recaps:', error);
      return [];
    }
  }

  /**
   * Get a specific player's historical data across seasons
   */
  async getPlayerHistory(playerId: string): Promise<PlayerSeasonRecap[]> {
    try {
      const { data, error } = await this.supabase
        .from('player_season_recap')
        .select(`
          *,
          seasons!inner(year, name, start_date, end_date)
        `)
        .eq('player_id', playerId)
        .order('seasons.start_date', { ascending: false });

      if (error) throw error;
      return (data as unknown as TeamSeasonRecap[]) || [];
    } catch (error) {
      console.error('Error fetching player history:', error);
      return [];
    }
  }

  /**
   * Get a specific team's historical data across seasons
   */
  async getTeamHistory(teamName: string): Promise<TeamSeasonRecap[]> {
    try {
      const { data, error } = await this.supabase
        .from('team_season_recap')
        .select(`
          *,
          seasons!inner(year, name, start_date, end_date)
        `)
        .eq('team_name', teamName)
        .order('seasons.start_date', { ascending: false });

      if (error) throw error;
      return (data as unknown as TeamSeasonRecap[]) || [];
    } catch (error) {
      console.error('Error fetching team history:', error);
      return [];
    }
  }

  /**
   * Search players across all seasons
   */
  async searchPlayersAcrossSeasons(query: string): Promise<PlayerSeasonRecap[]> {
    try {
      if (!query.trim()) return [];

      const { data, error } = await this.supabase
        .from('player_season_recap')
        .select(`
          *,
          seasons!inner(year, name, start_date, end_date)
        `)
        .ilike('player_name', `%${query}%`)
        .order('total_points', { ascending: false })
        .limit(50);

      if (error) throw error;
      return (data as unknown as TeamSeasonRecap[]) || [];
    } catch (error) {
      console.error('Error searching players across seasons:', error);
      return [];
    }
  }

  /**
   * Get leaderboard data for historical season (compatible with existing leaderboard component)
   */
  async getHistoricalPlayerLeaderboard(seasonId: string): Promise<any[]> {
    try {
      const playerRecaps = await this.getPlayerSeasonRecaps(seasonId);
      
      // Convert to format expected by leaderboard component
      return playerRecaps.map((recap, index) => ({
        player_id: recap.player_id,
        player_name: recap.player_name,
        player_index: recap.position,
        team_id: recap.team_id,
        team_name: recap.team_name,
        team_position: recap.position,
        matches_played: recap.matches_played,
        matches_won: recap.wins,
        total_points: recap.total_points,
        average_points: recap.points_per_match,
        average_gross_score: recap.avg_gross,
        average_net_score: null, // Not available in historical data
        low_gross_score: null, // Not available in historical data
        low_net_score: null, // Not available in historical data
        player_position: recap.position,
        overall_rank: recap.final_rank_overall || (index + 1),
        rank: recap.final_rank_overall || (index + 1),
        // Additional historical fields
        wins: recap.wins,
        losses: recap.losses,
        ties: recap.ties,
        first_half_points: recap.first_half_points,
        second_half_points: recap.second_half_points,
        win_percentage: recap.matches_played > 0 
          ? Math.round((recap.wins / recap.matches_played) * 100 * 100) / 100 
          : 0
      }));
    } catch (error) {
      console.error('Error fetching historical player leaderboard:', error);
      return [];
    }
  }

  /**
   * Get historical team leaderboard
   */
  async getHistoricalTeamLeaderboard(seasonId: string): Promise<any[]> {
    try {
      const teamRecaps = await this.getTeamSeasonRecaps(seasonId);
      
      // Convert to format expected by leaderboard component
      return teamRecaps.map((recap, index) => ({
        team_id: recap.team_id,
        team_name: recap.team_name,
        season_id: recap.season_id,
        matches_played: recap.matches_played,
        matches_won: 0, // Not directly available, could be calculated
        total_points: recap.total_points,
        player_count: recap.roster.length,
        win_percentage: 0, // Not directly available
        rank: recap.final_rank || (index + 1),
        // Additional historical fields
        first_half_points: recap.first_half_points,
        second_half_points: recap.second_half_points,
        roster: recap.roster
      }));
    } catch (error) {
      console.error('Error fetching historical team leaderboard:', error);
      return [];
    }
  }
}
