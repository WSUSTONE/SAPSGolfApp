import { SupabaseClient } from '@supabase/supabase-js';
import { TeamWithPlayers, TeamPlayerStats, Team } from '../types/team';
import { Player } from '../types/player';
import { CompletedMatch } from '../types';
import { TeamRepository } from './teamRepository';

interface TeamPlayerRow {
  id: string;
  player_id: string;
  position: number;
  players: Pick<Player, 'id' | 'name' | 'index'>;
}

interface TeamRow {
  team_players: TeamPlayerRow[];
}

export class TeamService {
  private supabase: SupabaseClient;
  private teamRepo: TeamRepository;
  constructor(supabase: SupabaseClient, teamRepo: TeamRepository) {
    this.supabase = supabase;
    this.teamRepo = teamRepo;
  }

  async getAllTeams(): Promise<TeamWithPlayers[]> {
    return this.teamRepo.getAllTeams();
  }

  async getPlayersTeam(playerId: string): Promise<Team> {
    return this.teamRepo.getPlayersTeam(playerId);
  }

  async getTeamById(teamId: string): Promise<TeamWithPlayers | null> {
    return this.teamRepo.getTeamById(teamId);
  }

  async getTeamWithPlayers(teamId: string): Promise<TeamWithPlayers | null> {
    return this.teamRepo.getTeamWithPlayers(teamId);
  }

  async getTeamMatchHistory(teamId: string): Promise<CompletedMatch[]> {
    return this.teamRepo.getTeamMatchHistory(teamId);
  }

  async getLeagueLeaderboard(): Promise<TeamPlayerStats[]> {
    return this.teamRepo.getLeagueLeaderboard();
  }

  async refreshLeaderboard(): Promise<boolean> {
    return this.teamRepo.refreshLeaderboard();
  }

  // Method expected by AdminService - returns teams in AdminOperationResult format
  async getTeams(): Promise<{ success: boolean; data: Team[] | null; error: any }> {
    try {
      const teams = await this.teamRepo.getAllTeams();
      // Convert TeamWithPlayers to basic Team objects for admin interface
      const basicTeams: Team[] = teams.map(team => ({
        id: team.id,
        name: team.name,
        season_id: team.season_id,
        created_at: team.created_at,
        updated_at: team.updated_at
      }));
      
      return {
        success: true,
        data: basicTeams,
        error: null
      };
    } catch (error) {
      console.error('Error fetching teams for admin:', error);
      return {
        success: false,
        data: null,
        error: error
      };
    }
  }

  async refreshAllStatistics(): Promise<boolean> {
    return this.teamRepo.refreshAllStatistics();
  }

  async updateTeamPlayerPositions(teamId: string, playerPositions: { player_id: string, position: number }[]): Promise<boolean> {
    return this.teamRepo.updateTeamPlayerPositions(teamId, playerPositions);
  }
  /**
   * Updates player ranks within teams based on their handicap index
   * @param seasonId Optional season ID to filter teams
   */
  async updateTeamPlayerRanks(seasonId?: string): Promise<{
    success: boolean;
    message: string;
    updatedTeams?: number;
    updatedPlayers?: number;
    error?: any;
  }> {
    try {
      // Get the active season if not provided
      let activeSeasonId = seasonId;
      if (!activeSeasonId) {
        const { data: seasonData, error: seasonError } = await this.supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true)
          .single();
        
        if (seasonError) throw seasonError;
        if (!seasonData) throw new Error('No active season found');
        
        activeSeasonId = seasonData.id;
      }
      
      // Get all teams for the season with their players
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select(`
          id,
          name,
          season_id,
          team_players (
            id,
            player_id,
            position,
            players (
              id,
              name,
              index
            )
          )
        `)
        .eq('season_id', activeSeasonId);
      
      if (teamsError) throw teamsError;
      if (!teams || teams.length === 0) {
        return {
          success: true,
          message: 'No teams found for the season',
          updatedTeams: 0,
          updatedPlayers: 0
        };
      }
      
      let updatedTeams = 0;
      let updatedPlayers = 0;
      
      // Cast the response to the correct type
      const typedTeams = teams as unknown as TeamRow[];
      
      // Process each team
      for (const team of typedTeams) {
        if (!team.team_players || team.team_players.length === 0) continue;
        
        // Sort players by index (lowest to highest)
        const sortedPlayers = [...team.team_players].sort((a, b) => {
          const indexA = a.players?.index ?? 999;
          const indexB = b.players?.index ?? 999;
          return indexA - indexB;
        });
        
        // Prepare updates for players whose position needs to change
        const updates: Array<{
          id: string;
          position: number;
          oldPosition: number;
        }> = [];
        
        // Determine which players need position updates
        for (let i = 0; i < sortedPlayers.length; i++) {
          const player = sortedPlayers[i];
          const newPosition = i + 1;
          
          if (player.position !== newPosition) {
            updates.push({
              id: player.id,
              position: newPosition,
              oldPosition: player.position
            });
          }
        }
        
        // Process updates if needed
        if (updates.length > 0) {
          // Two-phase update to avoid unique constraint violations
          // Phase 1: Set all positions to temporary negative values
          for (const update of updates) {
            const { error } = await this.supabase
              .from('team_players')
              .update({ position: -update.position })
              .eq('id', update.id);
              
            if (error) throw error;
          }
          
          // Phase 2: Set to final positive values
          for (const update of updates) {
            const { error } = await this.supabase
              .from('team_players')
              .update({ position: Math.abs(update.position) })
              .eq('id', update.id);
              
            if (error) throw error;
            updatedPlayers++;
          }
          
          updatedTeams++;
        }
      }
      
      return {
        success: true,
        message: `Successfully updated positions for ${updatedTeams} teams and ${updatedPlayers} players.`,
        updatedTeams,
        updatedPlayers
      };
      
    } catch (error: any) {
      console.error('Error updating team player positions:', error);
      return {
        success: false,
        message: 'Failed to update team player positions',
        error: error.message || 'Unknown error occurred',
        updatedTeams: 0,
        updatedPlayers: 0
      };
    }
  }
}
