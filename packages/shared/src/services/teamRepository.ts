import { SupabaseClient } from '@supabase/supabase-js';
import { Team, TeamWithPlayers } from '../types/team';
import { CompletedMatch, MatchStatus } from '../types';
import { MatchesService } from './matchServices';
import { PlayerRepository } from './playerRepository';

export interface MatchOpponentInfo {
  opponentPlayerId: string;
  opponentPlayerName: string;
  opponentPlayerPosition: number;
  opponentTeamId: string;
  opponentTeamName: string;
}

interface TeamPlayerStats {
  player_id: string;
  team_id: string;
  player_name: string;
  team_name: string;
  matches_played: number;
  total_points: number;
  average_points: number;
  win_percentage: number;
  rank: number; 
  [key: string]: any;
}

export class TeamRepository {
  private supabase: SupabaseClient;
  private matchService: MatchesService;
  private playerRepository: PlayerRepository;
  
  constructor(supabaseClient: SupabaseClient, playerRepository: PlayerRepository) {
    this.supabase = supabaseClient;
    this.playerRepository = playerRepository;
    this.matchService = new MatchesService(this.supabase, this.playerRepository);
  }
  
  /**
   * Get all teams
   */
  async getAllTeams(): Promise<Team[]> {
    const { data, error } = await this.supabase
      .from('teams')
      .select('*')
      .order('name');
      
    if (error) {
      console.error('Error fetching teams:', error);
      return [];
    }
      
    return data as Team[];
  }

  /**
   * Get a team by ID
   */
  async getTeamById(teamId: string): Promise<Team | null> {
    const { data, error } = await this.supabase
      .from('teams')
      .select('*')
      .eq('id', teamId)
      .single();
      
    if (error) {
      console.error('Error fetching team:', error);
      return null;
    }
    
    return data as Team;
  }

  /**
   * Get a team with its players and stats using optimized views
   */
  async getTeamWithPlayers(teamId: string): Promise<TeamWithPlayers | null> {
    try {
      // Get base team data
      const teamResult = await this.supabase
        .from('teams')
        .select('*')
        .eq('id', teamId)
        .single();
        
      if (teamResult.error) throw teamResult.error;
      
      // Get players and their statistics from leaderboard view
      const statsResult = await this.supabase
        .from('leaderboard_view')
        .select('*')
        .eq('team_id', teamId)
        .order('rank');
        
      if (statsResult.error) throw statsResult.error;
      
      // Map player stats to team_players structure
      const members = statsResult.data.map(playerStat => ({
        id: `${teamId}_${playerStat.player_id}`,  // Generate a team_players ID
        rank: playerStat.rank,
        player_id: playerStat.player_id,
        player: {
          id: playerStat.player_id,
          name: playerStat.player_name,
          ...playerStat  // Include all stats
        }
      }));
      
      // Get upcoming matches for this team
      const upcomingMatches = await this.matchService.getUpcomingMatchesForTeam(teamId);
      
      // Get match history for this team
      const matchHistory = await this.getTeamMatchHistory(teamId);
      
      return {
        ...teamResult.data,
        members,
        season: undefined,
        upcoming_matches: upcomingMatches,
        match_history: matchHistory
      } as TeamWithPlayers;
    } catch (error) {
      console.error('Error fetching team with players:', error);
      return null;
    }
  }
  
  
  /**
   * Get match history for a team using match_details_view
   */
  async getTeamMatchHistory(teamId: string): Promise<CompletedMatch[]> {
    const { data, error } = await this.supabase
      .from('match_details_view')
      .select('*')
      .eq('team_id', teamId)
      .is('status', MatchStatus.Completed)
      .order('date', { ascending: false });
      
    if (error) {
      console.error('Error fetching team match history:', error);
      return [];
    }
    
    return data as CompletedMatch[];
  }

  /**
   * Update team player position and refresh all related matches
   */
  async updateTeamPlayerPositions(teamId: string, playerPositions: { player_id: string, position: number }[]): Promise<boolean> {
    try {
      // Update positions in team_players table
      for (const player of playerPositions) {
        const { error } = await this.supabase
          .from('team_players')
          .update({ position: player.position })
          .eq('team_id', teamId)
          .eq('player_id', player.player_id);
          
        if (error) throw error;
      }
      
      // Call the update_player_matches_for_team function
      const { error } = await this.supabase.rpc(
        'update_player_matches_for_team',
        { team_id_param: teamId }
      );
      
      if (error) throw error;
      
      // Refresh statistics
      await this.supabase.rpc('refresh_all_statistics');
      
      return true;
    } catch (error) {
      console.error('Error updating team player positions:', error);
      return false;
    }
  }

  /**
   * Get team statistics from the leaderboard view
   */
  async getTeamLeaderboard(teamId: string): Promise<TeamPlayerStats[]> {
    const { data, error } = await this.supabase
      .from('leaderboard_view')
      .select('*')
      .eq('team_id', teamId)
      .order('rank');
      
    if (error) {
      console.error('Error fetching team leaderboard:', error);
      return [];
    }
    
    return data as TeamPlayerStats[];
  }
  
  /**
   * Get overall league leaderboard from materialized view
   */
  async getLeagueLeaderboard(): Promise<TeamPlayerStats[]> {
    const { data, error } = await this.supabase
      .from('leaderboard_view')
      .select('*')
      .order('total_points', { ascending: false });
      
    if (error) {
      console.error('Error fetching league leaderboard:', error);
      return [];
    }
    
    return data as TeamPlayerStats[];
  }
  
  /**
   * Refresh the materialized leaderboard view
   */
  async refreshLeaderboard(): Promise<boolean> {
    try {
      const { error } = await this.supabase.rpc('refresh_leaderboard');
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error refreshing leaderboard view:', error);
      return false;
    }
  }
  
  /**
   * Refresh all statistics including materialized views
   */
  async refreshAllStatistics(): Promise<boolean> {
    try {
      const { error } = await this.supabase.rpc('refresh_all_statistics');
      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error refreshing all statistics:', error);
      return false;
    }
  }
}

export default TeamRepository;
