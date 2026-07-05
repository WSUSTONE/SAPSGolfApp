import { SupabaseClient } from '@supabase/supabase-js';
import { Database as SupabaseDatabase } from '../types/supabase';
import {
  PlayerLeaderboardEntry,
  TeamLeaderboardEntry,
  LeaderboardPlayer
} from '../types/leaderboard';
import { TeamRepository } from './teamRepository';
import { ServiceFactory } from './serviceFactory';
import { Season } from '../types';
import { PlayerSideGamesService } from './playerSideGamesService';
import { PlayerPotGameEntry, PlayerPotGameWeekEntry } from '../types/playerSideGames';
import { MatchesService } from './matchesService';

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
  private playerSideGamesService: PlayerSideGamesService;
  private matchesService: MatchesService;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
    const factory = new ServiceFactory(supabaseClient);
    this.teamRepository = new TeamRepository(supabaseClient, factory);
    this.playerSideGamesService = factory.getPlayerSideGamesService();
    this.matchesService = factory.getMatchesService();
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
      })) as Season[];
    } catch (error) {
      console.error('Error fetching seasons:', error);
      return [];
    }
  }

  /**
   * Get current season (defaults to team_based type for leaderboard)
   */
  async getCurrentSeason(seasonType: string = 'team_based'): Promise<Season | null> {
    try {
      const { data, error } = await this.supabase
        .from('seasons')
        .select('*')
        .eq('is_active', true)
        .eq('season_type', seasonType)
        .limit(1);

      if (error) throw error;
      
      // Return the first active season of the specified type if any exist, otherwise null
      return data && data.length > 0 ? data[0] as Season : null;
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
   * Get the complete player leaderboard with detailed statistics.
   * Builds from team_players (all roster members) + player_matches (completed stats).
   * This ensures all players appear even if they have no completed matches yet.
   */
  async getPlayerLeaderboard(seasonId?: string): Promise<PlayerLeaderboardEntry[]> {
    try {
      // Step 1: Get all teams for this season
      let teamsQuery = this.supabase.from('teams').select('id, name');
      if (seasonId) teamsQuery = teamsQuery.eq('season_id', seasonId);
      const { data: seasonTeams, error: teamsError } = await teamsQuery;
      if (teamsError) throw teamsError;

      const seasonTeamIds = (seasonTeams || []).map(t => t.id);
      const teamNameMap = new Map<string, string>((seasonTeams || []).map(t => [t.id, t.name]));

      // Step 2: Get all players on those teams with their position and handicap index
      const { data: teamPlayers, error: tpError } = seasonTeamIds.length > 0
        ? await this.supabase
            .from('team_players')
            .select('player_id, team_id, position, players!inner(id, name, index, year_joined, profile_photo_url)')
            .in('team_id', seasonTeamIds)
        : { data: [], error: null };
      if (tpError) throw tpError;

      // Build a map of player_id -> team/position/name/index
      const rosterMap = new Map<string, {
        player_id: string; player_name: string; player_index: number; year_joined: number | null;
        team_id: string; team_name: string; team_position: number; profile_photo_url: string | null;
      }>();
      (teamPlayers || []).forEach((row: any) => {
        const player = row.players as { id: string; name: string; index: number; year_joined: number | null; profile_photo_url: string | null } | null;
        const teamName = teamNameMap.get(row.team_id);
        if (player && teamName) {
          rosterMap.set(row.player_id, {
            player_id: row.player_id,
            player_name: player.name,
            player_index: player.index ?? 0,
            year_joined: player.year_joined ?? null,
            team_id: row.team_id,
            team_name: teamName,
            team_position: row.position ?? 0,
            profile_photo_url: player.profile_photo_url ?? null,
          });
        }
      });

      // Step 3a: Fetch split_week_number for this season (0 = no split)
      let splitWeek = 0;
      if (seasonId) {
        const { data: seasonRow } = await this.supabase
          .from('seasons')
          .select('split_week_number')
          .eq('id', seasonId)
          .single();
        splitWeek = seasonRow?.split_week_number ?? 0;
      }

      // Step 3b: Get completed match stats for the season in one query
      let matchQuery = this.supabase
        .from('player_matches')
        .select('player_id, opponent_id, points, opponent_points, gross_score, net_score, opponent_gross_score, opponent_net_score, player_absent, opponent_absent, matches!inner(season_id, status, week_number)')
        .eq('matches.status', 'completed');
      if (seasonId) matchQuery = matchQuery.eq('matches.season_id', seasonId);
      const { data: matchRows, error: matchError } = await matchQuery;
      if (matchError) throw matchError;

      // Aggregate stats per player
      const statsMap = new Map<string, {
        total_points: number; matches_played: number; matches_won: number;
        gross_scores: number[]; net_scores: number[];
        times_absent: number; first_half_absences: number; second_half_absences: number;
      }>();

      const ensureStats = (pid: string) => {
        if (!statsMap.has(pid)) {
          statsMap.set(pid, { total_points: 0, matches_played: 0, matches_won: 0, gross_scores: [], net_scores: [], times_absent: 0, first_half_absences: 0, second_half_absences: 0 });
        }
        return statsMap.get(pid)!;
      };

      (matchRows || []).forEach((row: any) => {
        if (row.player_id) {
          const s = ensureStats(row.player_id);
          s.matches_played++;
          s.total_points += row.points ?? 0;
          if ((row.points ?? 0) > (row.opponent_points ?? 0)) s.matches_won++;
          if (row.gross_score) s.gross_scores.push(row.gross_score);
          if (row.net_score) s.net_scores.push(row.net_score);
          if (row.player_absent) {
            s.times_absent++;
            const wk = row.matches?.week_number ?? 0;
            if (splitWeek > 0 && wk >= splitWeek) s.second_half_absences++;
            else s.first_half_absences++;
          }
        }
        if (row.opponent_id) {
          const s = ensureStats(row.opponent_id);
          s.matches_played++;
          s.total_points += row.opponent_points ?? 0;
          if ((row.opponent_points ?? 0) > (row.points ?? 0)) s.matches_won++;
          if (row.opponent_gross_score) s.gross_scores.push(row.opponent_gross_score);
          if (row.opponent_net_score) s.net_scores.push(row.opponent_net_score);
          if (row.opponent_absent) {
            s.times_absent++;
            const wk = row.matches?.week_number ?? 0;
            if (splitWeek > 0 && wk >= splitWeek) s.second_half_absences++;
            else s.first_half_absences++;
          }
        }
      });

      // Step 4: Build leaderboard entries for every roster player
      const entries: PlayerLeaderboardEntry[] = Array.from(rosterMap.values()).map(roster => {
        const stats = statsMap.get(roster.player_id);
        const grossScores = stats?.gross_scores ?? [];
        const netScores = stats?.net_scores ?? [];
        return {
          player_id: roster.player_id,
          player_name: roster.player_name,
          player_index: roster.player_index,
          year_joined: roster.year_joined,
          team_id: roster.team_id,
          team_name: roster.team_name,
          team_position: roster.team_position,
          matches_played: stats?.matches_played ?? 0,
          matches_won: stats?.matches_won ?? 0,
          total_points: stats?.total_points ?? 0,
          times_absent: stats?.times_absent ?? 0,
          first_half_absences: stats?.first_half_absences ?? 0,
          second_half_absences: stats?.second_half_absences ?? 0,
          average_points: stats && stats.matches_played > 0
            ? Math.round((stats.total_points / stats.matches_played) * 100) / 100 : 0,
          average_gross_score: grossScores.length > 0
            ? Math.round((grossScores.reduce((a, b) => a + b, 0) / grossScores.length) * 100) / 100 : 0,
          average_net_score: netScores.length > 0
            ? Math.round((netScores.reduce((a, b) => a + b, 0) / netScores.length) * 100) / 100 : 0,
          low_gross_score: grossScores.length > 0 ? Math.min(...grossScores) : null,
          low_net_score: netScores.length > 0 ? Math.min(...netScores) : null,
          player_position: roster.team_position,
          overall_rank: 0,
          profile_photo_url: roster.profile_photo_url,
        };
      });

      // Sort by total_points desc, then average_points desc, then player_name asc
      entries.sort((a, b) => {
        if (b.total_points !== a.total_points) return b.total_points - a.total_points;
        if (b.average_points !== a.average_points) return b.average_points - a.average_points;
        return a.player_name.localeCompare(b.player_name);
      });

      // Assign ranks
      entries.forEach((e, i) => { e.overall_rank = i + 1; });

      console.log(`✅ Leaderboard built: ${entries.length} players`);
      return entries;
    } catch (error) {
      console.error('Error in getPlayerLeaderboard, using legacy fallback:', error);
      return await this.getPlayerLeaderboardLegacy(seasonId);
    }
  }

  /**
   * LEGACY METHOD - kept for reference but not used
   * This was the old N+1 query approach that caused 6+ second load times
   */
  private async getPlayerLeaderboardLegacy(seasonId?: string): Promise<PlayerLeaderboardEntry[]> {
    try {
      console.log('Using LEGACY leaderboard method (slow)...');
      
      // Get all active players first
      const { data: players, error: playersError } = await this.supabase
        .from('players')
        .select('id, name, index')
        .eq('is_active', true);

      if (playersError) {
        console.error('Error fetching players:', playersError);
        throw playersError;
      }

      if (!players || players.length === 0) {
        console.log('No active players found');
        return [];
      }

      console.log(`Found ${players.length} active players`);

      // Get matches for each player using RLS function
      const allPlayerMatches = [];
      for (const player of players) {
        const { data: matches, error: matchError } = await this.supabase
          .rpc('get_player_matches_by_id', { p_player_id: player.id });
          
        if (!matchError && matches) {
          // Add player info to each match
          matches.forEach((match: any) => {
            match.player_name = player.name;
            match.player_handicap_index = player.index;
          });
          allPlayerMatches.push(...matches);
        }
      }

      if (allPlayerMatches.length === 0) {
        console.log('No player match data found');
        return [];
      }

      console.log(`Found ${allPlayerMatches.length} total player match records`);

      // Group data by player and calculate statistics
      const playerStats = new Map<string, {
        player_id: string;
        player_name: string;
        team_id: string | null;
        team_name: string | null;
        player_handicap: number;
        team_position: number | null;
        player_position: number;
        matches_played: number;
        matches_completed: number;
        total_points: number;
        gross_scores: number[];
        net_scores: number[];
      }>();

      // Process each player match record - include both player and opponent
      allPlayerMatches.forEach((match: any) => {
        // Process the main player
        if (match.player_id) {
          const playerId = match.player_id;
          const playerName = match.player_name || match.name || 'Unknown Player';
          
          if (!playerStats.has(playerId)) {
            playerStats.set(playerId, {
              player_id: playerId,
              player_name: playerName,
              team_id: match.team_id || null,
              team_name: match.team_name || null,
              player_handicap: match.player_handicap || match.player_hcp || 0,
              team_position: match.position || 0, // Player position on team (1-6)
              player_position: match.position || 0,  //player position 
              matches_played: 0,
              matches_completed: 0,
              total_points: 0,
              gross_scores: [],
              net_scores: []
            });
          }
          
          const stats = playerStats.get(playerId)!;
          stats.matches_played++;
          
          // Only include completed matches in statistics
          const matchStatus = match.status || match.match_status || 'in_progress';
          if (matchStatus === 'completed') {
            stats.matches_completed++;
            stats.total_points += match.points || 0;
            
            if (match.gross_score && match.gross_score > 0) {
              stats.gross_scores.push(match.gross_score);
            }
            
            if (match.net_score && match.net_score > 0) {
              stats.net_scores.push(match.net_score);
            }
          }
        }
        
        // Process the opponent as a separate player entry
        if (match.opponent_id) {
          const opponentId = match.opponent_id;
          const opponentName = match.opponent_name || 'Unknown Opponent';
          
          if (!playerStats.has(opponentId)) {
            playerStats.set(opponentId, {
              player_id: opponentId,
              player_name: opponentName,
              team_id: match.opponent_team_id || null,
              team_name: match.opponent_team_name || null,
              player_handicap: match.opponent_handicap || match.opponent_hcp || 0,
              team_position: match.position || 0, // Player position on team (1-6)
              player_position: match.position || 0, // Player position on team
              matches_played: 0,
              matches_completed: 0,
              total_points: 0,
              gross_scores: [],
              net_scores: []
            });
          }
          
          const opponentStats = playerStats.get(opponentId)!;
          opponentStats.matches_played++;
          
          // Only include completed matches in statistics
          const matchStatus = match.status || match.match_status || 'in_progress';
          if (matchStatus === 'completed') {
            opponentStats.matches_completed++;
            opponentStats.total_points += match.opponent_points || 0;
            
            if (match.opponent_gross_score && match.opponent_gross_score > 0) {
              opponentStats.gross_scores.push(match.opponent_gross_score);
            }
            
            if (match.opponent_net_score && match.opponent_net_score > 0) {
              opponentStats.net_scores.push(match.opponent_net_score);
            }
          }
        }
      });

      // Convert to leaderboard entries and calculate derived statistics
      const leaderboardEntries: PlayerLeaderboardEntry[] = Array.from(playerStats.values())
        .map(stats => {
          const averagePoints = stats.matches_completed > 0 ? stats.total_points / stats.matches_completed : 0;
          const averageGross = stats.gross_scores.length > 0 ? 
            stats.gross_scores.reduce((sum, score) => sum + score, 0) / stats.gross_scores.length : 0;
          const averageNet = stats.net_scores.length > 0 ? 
            stats.net_scores.reduce((sum, score) => sum + score, 0) / stats.net_scores.length : 0;
          const lowGross = stats.gross_scores.length > 0 ? Math.min(...stats.gross_scores) : null;
          const lowNet = stats.net_scores.length > 0 ? Math.min(...stats.net_scores) : null;
          
          return {
            player_id: stats.player_id,
            player_name: stats.player_name,
            player_index: stats.team_position || 0, // Use team position instead of handicap index
            year_joined: null,
            team_id: stats.team_id,
            team_name: stats.team_name,
            team_position: stats.team_position, // Show team position (1-6)
            matches_played: stats.matches_completed, // Only count completed matches
            matches_won: 0, // Could be calculated by counting matches where points > opponent points
            total_points: stats.total_points,
            average_points: Math.round(averagePoints * 100) / 100, // Round to 2 decimal places
            average_gross_score: Math.round(averageGross * 100) / 100,
            average_net_score: Math.round(averageNet * 100) / 100,
            low_gross_score: lowGross,
            low_net_score: lowNet,
            player_position: stats.player_position, // Show player position (1-6)
            overall_rank: 0, // Will be set after sorting
            rank: 0 // Will be set after sorting
          };
        })
        // Sort by total points (descending), then by average points, then by matches played
        .sort((a, b) => {
          if (b.total_points !== a.total_points) {
            return b.total_points - a.total_points;
          }
          if (b.average_points !== a.average_points) {
            return b.average_points - a.average_points;
          }
          return b.matches_played - a.matches_played;
        })
        // Assign ranks
        .map((entry, index) => ({
          ...entry,
          overall_rank: index + 1,
          rank: index + 1
        }));

      console.log(`Generated leaderboard with ${leaderboardEntries.length} players`);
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
        .from('leaderboard_view' as any)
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
      return players.map((player, index) => {
        const p = player as any;
        return {
          id: p.player_id || '',
          name: p.player_name || 'Unknown Player',
          position: index + 1,
          player_handicap: 0, // Not available in leaderboard_view
          team_id: p.team_id || '',
          team_name: p.team_name || 'No Team',
          team_position: null, // Not available in leaderboard_view
          matches_played: p.matches_played || 0,
          matches_won: 0, // Not available in leaderboard_view
          total_points: p.total_points || 0,
          average_points: p.average_points || 0,
          average_gross_score: p.average_gross || 0,
          average_net_score: p.average_net || 0,
          low_gross_score: p.low_gross,
          low_net_score: p.low_net,
          win_percentage: 0, // Not available in leaderboard_view
          player_position: 0, // Not available in leaderboard_view
          overall_rank: index + 1
        };
      });
    } catch (error) {
      console.error('Error searching players:', error);
      return [];
    }
  }

  /**
   * Get the team leaderboard with team statistics.
   * Uses team_leaderboard_view which calculates best-4-of-6 from player_matches.points.
   * Teams with no completed matches are included with zero stats.
   */
  async getTeamLeaderboard(seasonId?: string): Promise<TeamLeaderboardEntry[]> {
    try {
      // Get all teams for this season (to include teams with no matches yet)
      let teamsQuery = this.supabase.from('teams').select('id, name, season_id').order('name');
      if (seasonId) teamsQuery = teamsQuery.eq('season_id', seasonId);
      const { data: teamsData, error: teamsError } = await teamsQuery;
      if (teamsError) throw teamsError;
      const teams = teamsData || [];
      if (teams.length === 0) return [];

      // Query the view for teams with completed matches
      let viewQuery = this.supabase
        .from('team_leaderboard_view' as any)
        .select(`
          team_id, team_name, season_id, 
          total_points, matches_won, matches_played, rank,
          has_split,
          first_half_points, first_half_wins, first_half_matches, first_half_rank,
          second_half_points, second_half_wins, second_half_matches, second_half_rank
        `);
      if (seasonId) viewQuery = viewQuery.eq('season_id', seasonId);
      const { data: viewRows, error: viewError } = await viewQuery;
      if (viewError) throw viewError;

      // Build a map from view results
      const viewMap = new Map<string, any>();
      (viewRows || []).forEach((row: any) => viewMap.set(row.team_id, row));

      // Build team stats from view data (use rank directly from team_leaderboard_view)
      const teamStats: TeamLeaderboardEntry[] = teams.map(team => {
        const v = viewMap.get(team.id);
        const totalPoints = v ? parseFloat(v.total_points) : 0;
        const matchesWon = v ? parseInt(v.matches_won) : 0;
        const matchesPlayed = v ? parseInt(v.matches_played) : 0;
        // Use the rank from the view if available, otherwise 0
        const rank = v ? parseInt(v.rank) : 0;
        return {
          team_id: team.id,
          team_name: team.name,
          season_id: team.season_id as string | null,
          matches_played: matchesPlayed,
          matches_won: matchesWon,
          total_points: totalPoints,
          player_count: 0,
          win_percentage: matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 10000) / 100 : 0,
          rank: rank,
          // Split-season fields
          has_split: v?.has_split ?? false,
          first_half_points: v?.first_half_points ? parseFloat(v.first_half_points) : 0,
          first_half_wins: v?.first_half_wins ? parseInt(v.first_half_wins) : 0,
          first_half_matches: v?.first_half_matches ? parseInt(v.first_half_matches) : 0,
          first_half_rank: v?.first_half_rank ? parseInt(v.first_half_rank) : 0,
          second_half_points: v?.second_half_points ? parseFloat(v.second_half_points) : 0,
          second_half_wins: v?.second_half_wins ? parseInt(v.second_half_wins) : 0,
          second_half_matches: v?.second_half_matches ? parseInt(v.second_half_matches) : 0,
          second_half_rank: v?.second_half_rank ? parseInt(v.second_half_rank) : 0,
        } as TeamLeaderboardEntry;
      });

      // Sort by the view's rank to maintain consistent ordering
      teamStats.sort((a, b) => a.rank - b.rank);

      return teamStats;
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
      await this.supabase.rpc('refresh_leaderboard' as any);
      
      return true;
    } catch (error) {
      console.error('Error refreshing leaderboard stats:', error);
      return false;
    }
  }

  async getPlayerPotGameEntries(seasonId?: string): Promise<PlayerPotGameEntry[]> {
    try {
      const sideGames = await this.playerSideGamesService.getAllPlayerSideGames(seasonId);

      if (!sideGames.length) {
        return [];
      }

      let teamPlayersQuery = this.supabase
        .from('team_players')
        .select(`
          player_id,
          position,
          team:teams (
            id,
            name,
            season_id
          )
        `);

      if (seasonId) {
        teamPlayersQuery = teamPlayersQuery.eq('team.season_id', seasonId);
      }

      const { data: teamPlayers, error: teamPlayersError } = await teamPlayersQuery;

      if (teamPlayersError) {
        console.error('Error fetching team player data for pot games:', teamPlayersError);
        return [];
      }

      const teamMap = new Map<string, { team_id: string | null; team_name: string | null; season_id: string | null; position: number | null }>();

      (teamPlayers || []).forEach((row: any) => {
        const team = row.team as { id: string; name: string; season_id: string | null } | null;
        if (!seasonId || (team && team.season_id === seasonId)) {
          teamMap.set(row.player_id, {
            team_id: team?.id ?? null,
            team_name: team?.name ?? null,
            season_id: team?.season_id ?? null,
            position: row.position ?? null
          });
        }
      });

      const { data: players, error: playersError } = await this.supabase
        .from('players')
        .select('id, name');

      if (playersError) {
        console.error('Error fetching player names for pot games:', playersError);
        return [];
      }

      const playerNameMap = new Map<string, string>();
      (players || []).forEach(player => {
        playerNameMap.set(player.id, player.name);
      });

      const entries: PlayerPotGameEntry[] = sideGames
        .flatMap(record => {
          const teamInfo = teamMap.get(record.player_id);
          const playerName = playerNameMap.get(record.player_id) ?? 'Unknown Player';

          if (seasonId && (!teamInfo || teamInfo.season_id !== seasonId)) {
            return [];
          }

          if (!record.in_pot_game) {
            return [];
          }

          return [{
            player_id: record.player_id,
            player_name: playerName,
            team_id: teamInfo?.team_id ?? null,
            team_name: teamInfo?.team_name ?? null,
            team_position: teamInfo?.position ?? null,
            season_id: teamInfo?.season_id ?? null,
            in_pot_game: record.in_pot_game,
            in_kp_game: record.in_kp_game,
            has_paid: record.has_paid,
            amount_paid: record.amount_paid,
            updated_at: record.updated_at
          } satisfies PlayerPotGameEntry];
        });

      return entries;
    } catch (error) {
      console.error('Error generating player pot game entries:', error);
      return [];
    }
  }

  async getSeasonWeeks(seasonId: string): Promise<{ week_number: number; label: string; match_date: string | null; status: string | null }[]> {
    try {
      const { data, error } = await this.supabase
        .from('matches')
        .select('week_number, date, status')
        .eq('season_id', seasonId)
        .order('week_number', { ascending: true });

      if (error) {
        console.error('Error fetching weeks for season:', error);
        return [];
      }

      const seenWeeks = new Map<number, { date: string | null; status: string | null }>();
      (data || []).forEach((match: any) => {
        if (match.week_number != null && !seenWeeks.has(match.week_number)) {
          seenWeeks.set(match.week_number, { date: match.date ?? null, status: match.status ?? null });
        }
      });

      return Array.from(seenWeeks.entries()).map(([weekNumber, { date, status }]) => ({
        week_number: weekNumber,
        label: `Week ${weekNumber}`,
        match_date: date,
        status,
      }));
    } catch (error) {
      console.error('Unexpected error fetching season weeks:', error);
      return [];
    }
  }

  async getPlayerPotGameWeekEntries(
    seasonId: string,
    weekNumber: number
  ): Promise<PlayerPotGameWeekEntry[]> {
    try {
      const [potPlayers, matchesByWeek] = await Promise.all([
        this.getPlayerPotGameEntries(seasonId),
        this.matchesService.getPlayerMatchesByWeek(seasonId, weekNumber),
      ]);

      if (!potPlayers.length) {
        return [];
      }

      const matchData = matchesByWeek.success ? matchesByWeek.data || [] : [];
      if (!matchData.length) {
        return [];
      }

      const potPlayerIds = new Set(potPlayers.map(player => player.player_id));

      return matchData
        .filter(match => potPlayerIds.has(match.player_id))
        .map(match => {
          const player = potPlayers.find(p => p.player_id === match.player_id);
          return {
            match_id: match.match_id,
            player_id: match.player_id,
            player_name: match.player_name,
            opponent_id: match.opponent_id ?? null,
            opponent_name: match.opponent_name ?? null,
            team_name: player?.team_name ?? null,
            team_position: player?.team_position ?? null,
            week_number: match.week_number,
            week_label: `Week ${match.week_number}`,
            match_date: match.date,
            course_name: match.course_name ?? null,
            gross_score: match.gross_score ?? null,
            net_score: match.net_score ?? null,
            kp_awarded: false,
          } satisfies PlayerPotGameWeekEntry;
        });
    } catch (error) {
      console.error('Error fetching pot game week entries:', error);
      return [];
    }
  }
}

// ... (rest of the code remains the same)
