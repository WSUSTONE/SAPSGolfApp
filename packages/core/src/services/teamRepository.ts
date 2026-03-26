import { SupabaseClient } from '@supabase/supabase-js';
import { Team, TeamPlayerStats, TeamWithPlayers } from '../types/team';
import { CompletedMatch, MatchStatus, PlayerMatchExtended } from '../types';
import { ServiceFactory } from './serviceFactory';


export class TeamRepository {
  private supabase: SupabaseClient;
  private factory?: ServiceFactory;
  
  constructor(supabaseClient: SupabaseClient, factory?: ServiceFactory | null) {
    this.supabase = supabaseClient;
    this.factory = factory || undefined;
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
      
      // Get upcoming matches for this team
      let players: any[] = [];
      let allPlayerMatches: PlayerMatchExtended[] = [];
      
      // Only attempt to get player matches if factory is available
      if (this.factory) {
        const playerRepo = this.factory.getPlayerRepository();
        const matchesService = this.factory.getMatchesService();
        players = await playerRepo.getPlayersByTeamId(teamId) || [];
        
        if (players.length > 0) {
          for (const player of players) {
            const matches = await matchesService.getPlayerMatchesByPlayerId(player.id);
            allPlayerMatches.push(...matches);
          }
        }
      }

      const upcomingMatches = Array.from(
        new Map(
          allPlayerMatches
            .filter(m => m.status === MatchStatus.Upcoming || m.status === MatchStatus.InProgress)
            .map(m => [m.id, m])
        ).values()
      );
      
      // Get match history for this team
      const matchHistory = await this.getTeamMatchHistory(teamId);
      
      return {
        ...teamResult.data,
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

  async getPlayersTeam(playerId: string): Promise<Team> {
        try {
          const { data, error } = await this.supabase
          .from('teams')
          .select('*')
          .eq('team_players.player_id', playerId)
          .single();
          if (error) {
            throw error;
          }
          return data;
        } catch (error) {
          throw error;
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
