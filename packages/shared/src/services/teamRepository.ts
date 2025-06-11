import { SupabaseClient } from '@supabase/supabase-js';
import { Team, TeamWithPlayers } from '../types/team';
import { Player } from '../types/player';
import { MatchDetails } from './matchServices';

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

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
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
      .select('*, captains:captain_id(id, name)')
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
        .select('*, captains:captain_id(id, name)')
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
      const upcomingMatches = await this.getTeamUpcomingMatches(teamId);
      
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
   * Get upcoming matches for a team using match_details_view
   */
  async getTeamUpcomingMatches(teamId: string): Promise<MatchDetails[]> {
    const { data, error } = await this.supabase
      .from('match_details_view')
      .select('*')
      .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
      .gte('match_date', new Date().toISOString().split('T')[0])
      .order('match_date', { ascending: true });
      
    if (error) {
      console.error('Error fetching team upcoming matches:', error);
      return [];
    }
    
    return data as MatchDetails[];
  }
  
  /**
   * Get match history for a team using match_details_view
   */
  async getTeamMatchHistory(teamId: string): Promise<MatchDetails[]> {
    const { data, error } = await this.supabase
      .from('match_details_view')
      .select('*')
      .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
      .lt('date', new Date().toISOString().split('T')[0])
      .order('date', { ascending: false });
      
    if (error) {
      console.error('Error fetching team match history:', error);
      return [];
    }
    
    return data as MatchDetails[];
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

  /**
   * Get the direct opponent for a player in a specific match based on team position.
   */
  async getMatchOpponent(playerId: string, matchId: string): Promise<MatchOpponentInfo | null> {
    try {
      // 1. Get current player's team and position (position column is used for position)
      const { data: currentPlayerTeamInfo, error: playerTeamError } = await this.supabase
        .from('team_players')
        .select('team_id, position') // position is the 1-6 position
        .eq('player_id', playerId)
        .single();

      if (playerTeamError || !currentPlayerTeamInfo) {
        console.error(`Error fetching current player's team info or player not on a team: ${playerId}`, playerTeamError);
        return null;
      }
      const currentPlayerTeamId = currentPlayerTeamInfo.team_id;
      const currentPlayerPosition = currentPlayerTeamInfo.position;

      // 2. Get match details to find home and away teams
      const { data: match, error: matchError } = await this.supabase
        .from('match_details_view') 
        .select('home_team_id, away_team_id, home_team_name, away_team_name')
        .eq('id', matchId)
        .single();

      if (matchError || !match) {
        console.error(`Error fetching match details for matchId: ${matchId}`, matchError);
        return null;
      }

      // 3. Determine opponent team ID and name
      let opponentTeamId: string;
      let opponentTeamName: string;
      if (match.home_team_id === currentPlayerTeamId) {
        opponentTeamId = match.away_team_id;
        opponentTeamName = match.away_team_name || 'Opponent Team'; 
      } else if (match.away_team_id === currentPlayerTeamId) {
        opponentTeamId = match.home_team_id;
        opponentTeamName = match.home_team_name || 'Opponent Team'; 
      } else {
        console.error(`Player ${playerId}'s team ${currentPlayerTeamId} is not participating in match ${matchId}.`);
        return null;
      }

      // 4. Find opponent player on the opponent team with the same position
      const { data: opponentTeamPlayer, error: opponentPlayerError } = await this.supabase
        .from('team_players')
        .select('player_id, position') 
        .eq('team_id', opponentTeamId)
        .eq('position', currentPlayerPosition)
        .single();

      if (opponentPlayerError || !opponentTeamPlayer) {
        console.warn(`No opponent player found at position ${currentPlayerPosition} for team ${opponentTeamId} in match ${matchId}.`, opponentPlayerError);
        return null;
      }

      // 5. Get opponent player's name
      const { data: opponentPlayerDetails, error: opponentDetailsError } = await this.supabase
        .from('players')
        .select('name')
        .eq('id', opponentTeamPlayer.player_id)
        .single();

      if (opponentDetailsError || !opponentPlayerDetails) {
        console.warn(`Could not fetch opponent player name for ID: ${opponentTeamPlayer.player_id}`, opponentDetailsError);
        return null;
      }

      return {
        opponentPlayerId: opponentTeamPlayer.player_id,
        opponentPlayerName: opponentPlayerDetails.name,
        opponentPlayerPosition: opponentTeamPlayer.position, 
        opponentTeamId: opponentTeamId,
        opponentTeamName: opponentTeamName,
      };

    } catch (error) {
      console.error('Error in getMatchOpponent:', error);
      return null;
    }
  }
}

export default TeamRepository;
