import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { PlayerRepository } from './playerRepository';
import { TeamRepository } from './teamRepository';

export interface LeaderboardPlayer {
  id: string;
  name: string;
  rank: number;
  player_handicap: number;
  total_points: number;
  matches_played: number;
  average_points: number;
  wins: number;
  losses: number;
  ties: number;
  win_percentage: number;
  team_id: string;
  team_name: string;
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
  start_date?: string;
  end_date?: string;
  is_active: boolean;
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
      return data || [];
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
   * Get player leaderboard data using the leaderboard_view
   */
  async getPlayerLeaderboard(seasonId?: string): Promise<LeaderboardPlayer[]> {
    try {
      // Direct query to the materialized view
      let query = this.supabase
        .from('leaderboard_view')
        .select('*')
        .order('rank');

      // Filter by season if provided
      if (seasonId) {
        query = query.eq('season_id', seasonId);
      }

      const { data, error } = await query;

      if (error) throw error;
      
      return (data || []).map(player => ({
        id: player.player_id,
        name: player.player_name || '',
        rank: player.rank || 0,
        player_handicap: player.player_handicap || 0,
        total_points: player.total_points || 0,
        matches_played: player.matches_played || 0,
        average_points: player.average_points || 0,
        wins: player.wins || 0,
        losses: player.losses || 0,
        ties: player.ties || 0,
        win_percentage: player.win_percentage || 0,
        team_id: player.team_id || '',
        team_name: player.team_name || ''
      }));
    } catch (error) {
      console.error('Error fetching player leaderboard:', error);
      return [];
    }
  }

  /**
   * Get team leaderboard data aggregated from player stats
   */
  async getTeamLeaderboard(seasonId?: string): Promise<LeaderboardTeam[]> {
    try {
      // Get individual player stats from leaderboard view
      let playerLeaderboard = await this.getPlayerLeaderboard(seasonId);
      
      // Group players by team and aggregate team statistics
      const teamStats: Record<string, LeaderboardTeam> = {};
      
      playerLeaderboard.forEach(player => {
        if (!player.team_id) return;
        
        if (!teamStats[player.team_id]) {
          teamStats[player.team_id] = {
            id: player.team_id,
            name: player.team_name,
            total_points: 0,
            average_points: 0,
            matches_played: 0,
            wins: 0,
            losses: 0,
            ties: 0,
            win_percentage: 0,
            player_count: 0
          };
        }
        
        const team = teamStats[player.team_id];
        team.total_points += player.total_points;
        team.matches_played = Math.max(team.matches_played, player.matches_played);
        team.wins += player.wins;
        team.losses += player.losses;
        team.ties += player.ties;
        team.player_count += 1;
      });
      
      // Calculate averages and percentages
      const teamLeaderboard = Object.values(teamStats).map(team => {
        team.average_points = team.player_count > 0 
          ? team.total_points / team.player_count 
          : 0;
        
        const totalMatches = team.wins + team.losses + team.ties;
        team.win_percentage = totalMatches > 0 
          ? (team.wins / totalMatches) * 100 
          : 0;
          
        return team;
      });
      
      // Sort teams by total points
      return teamLeaderboard.sort((a, b) => b.total_points - a.total_points);
    } catch (error) {
      console.error('Error generating team leaderboard:', error);
      return [];
    }
  }
  
  /**
   * Refresh leaderboard statistics in the database
   */
  async refreshLeaderboardStats(): Promise<boolean> {
    try {
      // Use the team repository to refresh the leaderboard data
      await this.teamRepository.refreshLeaderboard();
      return true;
    } catch (error) {
      console.error('Error refreshing leaderboard:', error);
      return false;
    }
  }
  
  /**
   * Search players on the leaderboard
   */
  async searchPlayers(query: string, seasonId?: string): Promise<LeaderboardPlayer[]> {
    try {
      if (!query) return [];
      
      // Get all players from leaderboard
      const allPlayers = await this.getPlayerLeaderboard(seasonId);
      
      // Filter by name match (case insensitive)
      const lowerQuery = query.toLowerCase();
      return allPlayers.filter(player => 
        player.name.toLowerCase().includes(lowerQuery)
      );
    } catch (error) {
      console.error('Error searching players:', error);
      return [];
    }
  }
  
  /**
   * Filter players by team
   */
  async filterPlayersByTeam(teamId: string, seasonId?: string): Promise<LeaderboardPlayer[]> {
    try {
      if (!teamId) return [];
      
      // Get all players from leaderboard
      const allPlayers = await this.getPlayerLeaderboard(seasonId);
      
      // Filter by team ID
      return allPlayers.filter(player => player.team_id === teamId);
    } catch (error) {
      console.error('Error filtering players by team:', error);
      return [];
    }
  }
}
