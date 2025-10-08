import { Season, SeasonType } from '../types/season';
import { Team } from '../types/team';
import { Player } from '../types/player';
/**
 * Service for managing individual (head-to-head) seasons
 * Uses existing team infrastructure with single-player teams
 */
export class IndividualSeasonService {
  private supabase: any;

  constructor(supabaseClient: any) {
    this.supabase = supabaseClient;
  }

  /**
   * Create a new individual season with single-player teams
   */
  async createIndividualSeason(seasonData: any, players: Player[]) {
    // 1. Create season with season_type='individual'
    const season = await this.createSeason({
      ...seasonData,
      season_type: 'individual'
    });
    const teams: Team[] = [];
    for (const player of players) {
      const team = await this.createTeam({
        name: player.name,
        season_id: season.id
      });

      await this.addPlayerToTeam({
        team_id: team.id,
        player_id: player.id,
        position: 1
      });

      teams.push(team);
    }

    return { season, teams };
  }

  /**
   * Create head-to-head matches for individual season
   */
  async createHeadToHeadMatches(
    seasonId: string,
    weekNumber: number,
    pairings: Array<{ player1_id: string; player2_id: string }>
  ) {
    const matches = [];

    for (const pairing of pairings) {
      // Get single-player teams for each player
      const player1Team = await this.getPlayerTeamInSeason(pairing.player1_id, seasonId);
      const player2Team = await this.getPlayerTeamInSeason(pairing.player2_id, seasonId);

      const match = await this.createMatch({
        home_team_id: player1Team.id,
        away_team_id: player2Team.id,
        season_id: seasonId,
        week_number: weekNumber,
        status: 'scheduled'
      });

      matches.push(match);
    }

    return matches;
  }

  /**
   * Get leaderboard for individual season (player-based instead of team-based)
   */
  async getIndividualLeaderboard(seasonId: string) {
    // Query player_matches but display as individual results
    const results = await this.supabase
      .from('player_matches_extended')
      .select('*')
      .eq('season_id', seasonId)
      .order('total_points', { ascending: false });

    return results.data?.map((player: any) => ({
      ...player,
      // For individual seasons, player name = team name
      display_name: player.player_name,
      rank: player.rank
    }));
  }

  /**
   * Generate round-robin pairings for individual season
   */
  generateRoundRobinPairings(players: Player[], totalWeeks: number) {
    const pairings: Array<Array<{ player1_id: string; player2_id: string }>> = [];
    
    // Implement round-robin algorithm
    // Each player plays every other player once over the season
    
    for (let week = 0; week < totalWeeks; week++) {
      const weekPairings: Array<{ player1_id: string; player2_id: string }> = [];
      // Round-robin pairing logic here
      pairings.push(weekPairings);
    }
    
    return pairings;
  }

  private async createSeason(data: any): Promise<any> {
    // Implementation using existing season service
    throw new Error('Not implemented');
  }

  private async createTeam(data: any): Promise<any> {
    // Implementation using existing team service
    throw new Error('Not implemented');
  }

  private async addPlayerToTeam(data: any): Promise<void> {
    // Implementation using existing team service
    throw new Error('Not implemented');
  }

  private async createMatch(data: any): Promise<any> {
    // Implementation using existing match service
    throw new Error('Not implemented');
  }

  private async getPlayerTeamInSeason(playerId: string, seasonId: string): Promise<any> {
    // Get the single-player team for this player in this season
    throw new Error('Not implemented');
  }
}
