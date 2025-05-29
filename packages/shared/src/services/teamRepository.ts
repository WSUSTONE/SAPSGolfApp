import { SupabaseClient } from '@supabase/supabase-js';
import { Team, TeamWithPlayers } from '../types/team';
import { Player } from '../types/player';

export class TeamRepository {
  private supabase: SupabaseClient;

  constructor(supabaseClient: SupabaseClient) {
    this.supabase = supabaseClient;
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
   * Get a team with its players and stats (for TeamScreen)
   */
  async getTeamWithPlayers(teamId: string): Promise<TeamWithPlayers | null> {
    const { data, error } = await this.supabase
      .from('teams')
      .select(`*,
        team_players (
          id, rank, player:player_id (*, player_stats(*), recent_scores:scores(*))
        ),
        team_stats:team_statistics(*),
        captains:captain_id (id, name)
      `)
      .eq('id', teamId)
      .single();
    if (error) {
      console.error('Error fetching team with players:', error);
      return null;
    }
    // Map to TeamWithPlayers type
    // This assumes TeamWithPlayers has fields: members, season, upcoming_matches, match_history
    return {
      ...data,
      members: (data.team_players || []).map((tp: any) => ({
        ...tp,
        player: tp.player
      })),
      // Add additional mapping as needed for TeamScreen
      season: undefined,
      upcoming_matches: undefined,
      match_history: undefined
    } as TeamWithPlayers;
  }
}

export default TeamRepository;
