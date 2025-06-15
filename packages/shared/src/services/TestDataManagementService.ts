import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { Player, Team, Season, Course, PlayerMatch, TeamPlayer } from '../types'; // Removed Match to avoid conflict, kept TeamPlayer for other methods
import { calculateNineHoleHandicapSlopeAndRating, getAllocatedDifferentialStrokes } from '../utils/scoreCalculations';

// Helper Interfaces for simulateMatchResultsForSeason
interface SimPlayer extends Player {
  team_id: string;
  position: number;
}

interface PlayerSelectResult {
  id: string;
  name: string;
  index: number; // Assuming 'index' is the handicap index field name in 'players' table
}

// Local interface for matches table inserts, based on db-schema.md
interface MatchInsert {
  id?: string; // UUID, default in DB
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course_id: string;
  course_name: string; // name of the course
  date: string; // ISO string
  status: string; // e.g., 'scheduled', 'completed'
  week_number: number;
  home_team_score?: number | null;
  away_team_score?: number | null;
  front_back_ind?: string | null; // 'front' or 'back'
  tee_time?: string | null;
  created_at?: string; // Default now()
  updated_at?: string; // Default now()
}

// Local interface for player_matches table inserts, based on db-schema.md
interface PlayerMatchInsert {
  id?: string; // UUID, default in DB
  match_id: string;
  player_id: string;
  opponent_id?: string | null;
  team_id: string;
  opponent_team_id?: string | null;
  player_score?: number | null;
  opponent_score?: number | null;
  player_gross_score?: number | null;
  player_net_score?: number | null;
  opponent_gross_score?: number | null;
  opponent_net_score?: number | null;
  holes_played?: number | null; // Default 9
  status?: string | null; // Default 'pending'
  notes?: string | null;
  created_at?: string; // Default now()
  updated_at?: string; // Default now()
  position?: number | null;
}

export interface TestDataOperationResult<T> {
  data: T | null;
  error: PostgrestError | Error | null;
  success: boolean;
  message: string;
}

export class TestDataManagementService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  /**
   * Generates a specified number of test players with random realistic names.
   */
  async generateTestPlayers(count: number): Promise<TestDataOperationResult<Player[]>> {
    try {
      // Arrays of first and last names for generating random player names
      const firstNames = [
        'John', 'Mike', 'David', 'Robert', 'James', 'William', 'Thomas', 'Charles', 'Daniel', 'Matthew',
        'Richard', 'Joseph', 'Christopher', 'Paul', 'Mark', 'Donald', 'George', 'Kenneth', 'Steven', 'Edward',
        'Sarah', 'Jessica', 'Jennifer', 'Amanda', 'Ashley', 'Elizabeth', 'Linda', 'Patricia', 'Mary', 'Susan',
        'Margaret', 'Karen', 'Nancy', 'Lisa', 'Betty', 'Dorothy', 'Sandra', 'Carol', 'Ruth', 'Sharon'
      ];
      
      const lastNames = [
        'Smith', 'Johnson', 'Williams', 'Jones', 'Brown', 'Davis', 'Miller', 'Wilson', 'Moore', 'Taylor',
        'Anderson', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Garcia', 'Martinez', 'Robinson',
        'Clark', 'Rodriguez', 'Lewis', 'Lee', 'Walker', 'Hall', 'Allen', 'Young', 'Hernandez', 'King',
        'Wright', 'Lopez', 'Hill', 'Scott', 'Green', 'Adams', 'Baker', 'Gonzalez', 'Nelson', 'Carter'
      ];
      
      const playersToInsert: Omit<Player, 'id' | 'created_at' | 'updated_at'>[] = [];
      for (let i = 0; i < count; i++) {
        // Generate random first and last name
        const randomFirstName = firstNames[Math.floor(Math.random() * firstNames.length)];
        const randomLastName = lastNames[Math.floor(Math.random() * lastNames.length)];
        const fullName = `[test] ${randomFirstName} ${randomLastName}`;
        
        // Create email from name (lowercase, no spaces)
        const emailName = `${randomFirstName.toLowerCase()}.${randomLastName.toLowerCase()}`;
        
        // Calculate handicap index properly (Math.random() * 25.9 gives a value between 0 and 25.9)
        // Note: % is modulo in JavaScript, not the right operator for this calculation
        const handicapIndex = parseFloat((Math.random() * 25.9).toFixed(1));
        
        const player = {
          name: fullName,
          email: `test.${emailName}.${Date.now() + i}@saps.golf`,
          phone: '555-555-5555',
          index: handicapIndex,
          date_of_birth: '1990-01-01',
          years_active: Math.floor(Math.random() * 10) + 1,
        };
        
        playersToInsert.push(player);
      }

      const { data, error } = await this.supabase
        .from('players')
        .insert(playersToInsert)
        .select();
        
      if (error) {
        console.error('Error inserting players:', error);
      } else {
        console.log(`Successfully inserted ${data?.length || 0} players`);
      }

      if (error) throw error;

      return { data: data as Player[], error: null, success: true, message: `${count} test players created.` };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      return { data: null, error: error as PostgrestError | Error, success: false, message: errorMessage };
    }
  }

  /**
   * Generates a specified number of test teams for a season.
   */
  async generateTestTeams(seasonId: string, count: number): Promise<TestDataOperationResult<Team[]>> {
    try {
      const teamsToInsert: Omit<Team, 'id' | 'created_at' | 'updated_at'>[] = [];
      for (let i = 0; i < count; i++) {
        const team = {
          name: `[test] Team ${Date.now() + i}`,
          season_id: seasonId,
        };
        teamsToInsert.push(team);
      }

      const { data, error } = await this.supabase
        .from('teams')
        .insert(teamsToInsert)
        .select();

      if (error) throw error;

      return { data: data as Team[], error: null, success: true, message: `${count} test teams created.` };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      return { data: null, error: error as PostgrestError | Error, success: false, message: errorMessage };
    }
  }

  async removeOrphanedData(): Promise<TestDataOperationResult<{
    deletedPlayerMatches: number;
    deletedScores: number;
    deletedPlayerStats: number;
    deletedTeamStats: number;
  }>> {
    console.log('Starting orphan data removal process...');
    let deletedPlayerMatches = 0;
    let deletedScores = 0;
    let deletedPlayerStats = 0;
    let deletedTeamStats = 0;

    try {
      // 1. Remove orphan player_matches
      const { data: orphanPlayerMatches, error: rpcPmError } = await this.supabase
        .rpc('get_orphan_player_matches'); // Assuming this RPC exists
      if (rpcPmError) {
        console.warn('Could not fetch orphan player_matches (RPC might not exist or failed):', rpcPmError.message);
      } else if (orphanPlayerMatches && (orphanPlayerMatches as any[]).length > 0) {
        const idsToDelete = (orphanPlayerMatches as any[]).map((pm: any) => pm.id);
        const { count, error: deletePmError } = await this.supabase
          .from('player_matches')
          .delete()
          .in('id', idsToDelete);
        if (deletePmError) throw new Error(`Failed to delete orphan player_matches: ${deletePmError.message}`);
        deletedPlayerMatches = count || 0;
        console.log(`Deleted ${deletedPlayerMatches} orphan player_matches.`);
      }

      // 2. Remove orphan scores
      const { data: orphanScores, error: rpcScoresError } = await this.supabase
        .rpc('get_orphan_scores'); // Assuming this RPC exists
      if (rpcScoresError) {
        console.warn('Could not fetch orphan scores (RPC might not exist or failed):', rpcScoresError.message);
      } else if (orphanScores && (orphanScores as any[]).length > 0) {
        const idsToDelete = (orphanScores as any[]).map((s: any) => s.id);
        const { count, error: deleteScoresError } = await this.supabase
          .from('scores')
          .delete()
          .in('id', idsToDelete);
        if (deleteScoresError) throw new Error(`Failed to delete orphan scores: ${deleteScoresError.message}`);
        deletedScores = count || 0;
        console.log(`Deleted ${deletedScores} orphan scores.`);
      }

      // 3. Remove orphan player_statistics_base
      const { data: orphanPlayerStats, error: rpcPlayerStatsError } = await this.supabase
        .rpc('get_orphan_player_statistics'); // Assuming this RPC exists
      if (rpcPlayerStatsError) {
        console.warn('Could not fetch orphan player_statistics (RPC might not exist or failed):', rpcPlayerStatsError.message);
      } else if (orphanPlayerStats && (orphanPlayerStats as any[]).length > 0) {
        const idsToDelete = (orphanPlayerStats as any[]).map((ps: any) => ps.id);
        const { count, error: deletePlayerStatsError } = await this.supabase
          .from('player_statistics_base')
          .delete()
          .in('id', idsToDelete);
        if (deletePlayerStatsError) throw new Error(`Failed to delete orphan player_statistics_base: ${deletePlayerStatsError.message}`);
        deletedPlayerStats = count || 0;
        console.log(`Deleted ${deletedPlayerStats} orphan player_statistics_base.`);
      }
      
      // 4. Remove orphan team_statistics_base
      const { data: orphanTeamStats, error: rpcTeamStatsError } = await this.supabase
        .rpc('get_orphan_team_statistics'); // Assuming this RPC exists
      if (rpcTeamStatsError) {
        console.warn('Could not fetch orphan team_statistics (RPC might not exist or failed):', rpcTeamStatsError.message);
      } else if (orphanTeamStats && (orphanTeamStats as any[]).length > 0) {
        const idsToDelete = (orphanTeamStats as any[]).map((ts: any) => ts.id);
        const { count, error: deleteTeamStatsError } = await this.supabase
          .from('team_statistics_base')
          .delete()
          .in('id', idsToDelete);
        if (deleteTeamStatsError) throw new Error(`Failed to delete orphan team_statistics_base: ${deleteTeamStatsError.message}`);
        deletedTeamStats = count || 0;
        console.log(`Deleted ${deletedTeamStats} orphan team_statistics_base.`);
      }

      const message = `Orphan data removal complete. PlayerMatches: ${deletedPlayerMatches}, Scores: ${deletedScores}, PlayerStats: ${deletedPlayerStats}, TeamStats: ${deletedTeamStats}.`;
      console.log(message);
      return {
        data: { deletedPlayerMatches, deletedScores, deletedPlayerStats, deletedTeamStats },
        error: null,
        success: true,
        message
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during orphan data removal.';
      console.error('Error removing orphan data:', errorMessage, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
        message: errorMessage
      };
    }
  }

  async removeOrphanPlayersForSeason(seasonId: string): Promise<TestDataOperationResult<{
    deletedPlayersCount: number;
    deletedPlayerStatsCount: number;
  }>> {
    console.log(`Starting orphan player removal process for season ${seasonId}...`);
    let deletedPlayersCount = 0;
    let deletedPlayerStatsCount = 0;

    try {
      // Get all teams for the specified season
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select('id')
        .eq('season_id', seasonId);

      if (teamsError) {
        throw new Error(`Failed to fetch teams for season ${seasonId}: ${teamsError.message}`);
      }
      if (!teams || teams.length === 0) {
        return { 
            data: { deletedPlayersCount, deletedPlayerStatsCount }, 
            error: null, 
            success: true, 
            message: `No teams found for season ${seasonId}. No players to check for orphanage.` 
        };
      }
      const teamIds = teams.map(team => team.id);

      // Get all players assigned to teams in this season
      const { data: teamPlayers, error: teamPlayersError } = await this.supabase
        .from('team_players')
        .select('player_id')
        .in('team_id', teamIds);

      if (teamPlayersError) {
        throw new Error(`Failed to fetch team players for season ${seasonId}: ${teamPlayersError.message}`);
      }
      const assignedPlayerIds = new Set((teamPlayers || []).map(tp => tp.player_id));

      // Get all players
      const { data: allPlayers, error: playersError } = await this.supabase
        .from('players')
        .select('id, name');

      if (playersError) {
        throw new Error(`Failed to fetch all players: ${playersError.message}`);
      }
      if (!allPlayers || allPlayers.length === 0) {
        return { 
            data: { deletedPlayersCount, deletedPlayerStatsCount }, 
            error: null, 
            success: true, 
            message: 'No players found in the database.' 
        };
      }

      // Find orphan players (not assigned to any team in the active season)
      const orphanPlayers = allPlayers.filter(player => !assignedPlayerIds.has(player.id));

      if (orphanPlayers.length === 0) {
        return { 
            data: { deletedPlayersCount, deletedPlayerStatsCount }, 
            error: null, 
            success: true, 
            message: 'No orphan players found for this season. All players are assigned to teams.' 
        };
      }
      
      const orphanPlayerIds = orphanPlayers.map(p => p.id);
      console.log(`Found ${orphanPlayers.length} orphan players for season ${seasonId}: ${orphanPlayers.map(p=>p.name).join(', ')}`);

      // Delete from player_statistics_base first (due to potential FK constraints)
      const { count: statsCount, error: deleteStatsError } = await this.supabase
        .from('player_statistics_base')
        .delete()
        .in('player_id', orphanPlayerIds);

      if (deleteStatsError) {
        console.warn(`Warning: Failed to delete some orphan player_statistics_base records for season ${seasonId}: ${deleteStatsError.message}. Continuing with player deletion.`);
      } else {
        deletedPlayerStatsCount = statsCount || 0;
        console.log(`Deleted ${deletedPlayerStatsCount} player_statistics_base records for orphan players.`);
      }

      // Then delete the orphan players
      const { count: playerCount, error: deletePlayersError } = await this.supabase
        .from('players')
        .delete()
        .in('id', orphanPlayerIds);

      if (deletePlayersError) {
        throw new Error(`Failed to delete orphan players for season ${seasonId}: ${deletePlayersError.message}`);
      }
      deletedPlayersCount = playerCount || 0;
      console.log(`Deleted ${deletedPlayersCount} orphan players.`);
      
      const message = `Orphan player removal for season ${seasonId} complete. Players deleted: ${deletedPlayersCount}, Player Stats deleted: ${deletedPlayerStatsCount}.`;
      console.log(message);
      return {
        data: { deletedPlayersCount, deletedPlayerStatsCount },
        error: null,
        success: true,
        message
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during orphan player removal.';
      console.error(`Error removing orphan players for season ${seasonId}:`, errorMessage, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
        message: errorMessage
      };
    }
  }

  async assignPlayersToAllTeamsInSeason(
    seasonId: string,
    playersPerTeam: number, // Simplified to a single number for all teams for now
    includeTestPlayers: boolean
  ): Promise<TestDataOperationResult<{ createdTeamPlayerRecords: TeamPlayer[] }>> {
    try {
      console.log(`Assigning players to all teams in season ${seasonId}. Players per team: ${playersPerTeam}, Include test players: ${includeTestPlayers}`);

      // 1. Get teams for this season
      const { data: teams, error: teamsError } = await this.supabase
        .from('teams')
        .select('id, name, season_id') // Ensure Team type matches
        .eq('season_id', seasonId);

      if (teamsError) {
        throw new Error(`Failed to fetch teams for season ${seasonId}: ${teamsError.message}`);
      }
      if (!teams || teams.length === 0) {
        return {
          success: true, // Not an error, just no teams to assign to
          message: `No teams found for season ${seasonId}. No players assigned.`,
          data: { createdTeamPlayerRecords: [] },
          error: null,
        };
      }

      // 2. Get players
      let playerQuery = this.supabase.from('players').select('id, name, email, index'); // Ensure Player type matches
      if (!includeTestPlayers) {
        playerQuery = playerQuery.not('name', 'ilike', '%[test]%');
      }
      const { data: allPlayers, error: playersError } = await playerQuery;

      if (playersError) {
        throw new Error(`Failed to fetch players: ${playersError.message}`);
      }
      if (!allPlayers || allPlayers.length === 0) {
        return {
          success: true, // Not an error, just no players to assign
          message: 'No players found to assign.',
          data: { createdTeamPlayerRecords: [] },
          error: null,
        };
      }
      
      // 3. Prepare team_players records (logic from TestDataTools.assignPlayersToTeams)
      const teamPlayerRecordsToInsert: Omit<TeamPlayer, 'id'>[] = []; // Use Omit as 'id' is auto-generated
      let playerIndex = 0;

      const shuffledPlayers = [...allPlayers];
      for (let i = shuffledPlayers.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledPlayers[i], shuffledPlayers[j]] = [shuffledPlayers[j], shuffledPlayers[i]];
      }

      for (const team of teams) {
        for (let currentPosition = 1; currentPosition <= playersPerTeam && playerIndex < shuffledPlayers.length; currentPosition++) {
          const player = shuffledPlayers[playerIndex++];
          teamPlayerRecordsToInsert.push({
            team_id: team.id,
            player_id: player.id,
            position: currentPosition,
          });
        }
      }

      // 4. Insert the team player associations
      if (teamPlayerRecordsToInsert.length > 0) {
        const { data: createdRecords, error: insertError } = await this.supabase
          .from('team_players')
          .insert(teamPlayerRecordsToInsert)
          .select();

        if (insertError) {
          throw new Error(`Error creating team player associations: ${insertError.message}`);
        }
        
        const message = `Successfully assigned ${createdRecords?.length || 0} players to ${teams.length} teams in season ${seasonId}.`;
        console.log(message);
        return {
          success: true,
          message,
          data: { createdTeamPlayerRecords: createdRecords as TeamPlayer[] || [] },
          error: null,
        };
      } else {
        const message = `No player-team associations to create for season ${seasonId}. This might be due to insufficient players or teams.`;
        console.log(message);
        return {
          success: true,
          message,
          data: { createdTeamPlayerRecords: [] },
          error: null,
        };
      }
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during player assignment.';
      console.error('Error assigning players to teams in season:', errorMessage, error);
      return {
        success: false,
        message: errorMessage,
        data: null,
        error: error as PostgrestError | Error,
      };
    }
  }

  // Private helper methods for score simulation
  private _calculate9HoleCourseHandicap(handicapIndex: number, slope: number, rating: number, par: number): number {
    // Using the formula: (HI / 2) * (9-hole Slope / 56.5) + (9-hole Rating - 9-hole Par)
    const handicap = (handicapIndex / 2) * (slope / 56.5) + (rating - par);
    return Math.round(handicap);
  }

  private _getAllocatedStrokes(courseHandicap: number, holesForNine: any[]): Map<number, number> {
    const strokeAllocation = new Map<number, number>();
    if (courseHandicap <= 0) {
        return strokeAllocation;
    }

    const sortedHoles = [...holesForNine].sort((a, b) => a.stroke_index - b.stroke_index);
    
    for (let i = 0; i < courseHandicap; i++) {
        const hole = sortedHoles[i % 9]; 
        if (hole) {
            const currentStrokes = strokeAllocation.get(hole.hole_number) || 0;
            strokeAllocation.set(hole.hole_number, currentStrokes + 1);
        }
    }
    return strokeAllocation;
  }

  private _simulateHoleScore(handicapIndex: number, holePar: number): number {
    let deviation = 0;
    const rand = Math.random();

    if (handicapIndex <= 5) { // Low handicap
        if (rand < 0.15) deviation = -1; // 15% Birdie
        else if (rand < 0.75) deviation = 0;  // 60% Par
        else if (rand < 0.95) deviation = 1;  // 20% Bogey
        else deviation = 2;                   // 5% Double
    } else if (handicapIndex <= 15) { // Mid handicap
        if (rand < 0.05) deviation = -1; // 5% Birdie
        else if (rand < 0.30) deviation = 0;  // 25% Par
        else if (rand < 0.80) deviation = 1;  // 50% Bogey
        else if (rand < 0.95) deviation = 2;  // 15% Double
        else deviation = 3;                   // 5% Triple
    } else { // High handicap
        if (rand < 0.25) deviation = 1;  // 25% Bogey
        else if (rand < 0.75) deviation = 2;  // 50% Double
        else if (rand < 0.95) deviation = 3;  // 20% Triple
        else deviation = 4;                   // 5% Quad
    }

    const score = holePar + deviation;
    return Math.min(score, holePar + 5);
  }

  async exampleMethod(): Promise<TestDataOperationResult<string>> {
    try {
      // This is just an example method
      console.log('Example method called');
      
      return { data: 'Example success', error: null, success: true, message: 'Example method executed successfully.' };
    } catch (error) {
      console.error('Error in exampleMethod:', error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
        message: error instanceof Error ? error.message : 'An unknown error occurred in example method.'
      };
    }
  }

  /**
   * Generates a specific number of teams with random names for a given season.
   * Supports creating 2, 4, 8, 12, or 16 teams.
   * 
   * @param seasonId The ID of the season to create teams for
   * @param teamCount The number of teams to create (must be 2, 4, 8, 12, or 16)
   * @returns Operation result with created teams
   */
  /**
   * Assigns a specified number of players to a single team, ensuring players are unique to that team.
   * Players are sorted by their index into positions 1-6 with the lowest index as position 1.
   * 
   * @param teamId The ID of the team to assign players to
   * @param playerCount The number of players to assign to the team (default: 6)
   * @param includeTestPlayers Whether to include test players in the assignment (default: true)
   * @returns Operation result with created team player records
   */
  async assignPlayersToTeam(
    teamId: string,
    playerCount: number = 6,
    includeTestPlayers: boolean = true
  ): Promise<TestDataOperationResult<TeamPlayer[]>> {
    try {
      // 1. Get the team to verify it exists
      const { data: team, error: teamError } = await this.supabase
        .from('teams')
        .select('id, name, season_id')
        .eq('id', teamId)
        .single();

      if (teamError) {
        throw new Error(`Team with ID ${teamId} not found: ${teamError.message}`);
      }

      // 2. Check if the team already has players assigned
      const { data: existingPlayers, error: existingPlayersError } = await this.supabase
        .from('team_players')
        .select('player_id')
        .eq('team_id', teamId);

      if (existingPlayersError) {
        throw new Error(`Failed to check existing players for team ${teamId}: ${existingPlayersError.message}`);
      }

      // Get the set of player IDs already assigned to this team
      const existingPlayerIds = new Set(existingPlayers?.map(tp => tp.player_id) || []);

      // 3. Get players from other teams in the same season to exclude them
      const { data: otherTeamPlayers, error: otherTeamPlayersError } = await this.supabase
        .from('team_players')
        .select('player_id, teams!inner(season_id)')
        .eq('teams.season_id', team.season_id)
        .neq('team_id', teamId);

      if (otherTeamPlayersError) {
        throw new Error(`Failed to fetch players from other teams in the season: ${otherTeamPlayersError.message}`);
      }

      // Get the set of player IDs already assigned to other teams in this season
      const otherTeamPlayerIds = new Set(otherTeamPlayers?.map(tp => tp.player_id) || []);

      // 4. Get available players not assigned to any team in this season
      let playerQuery = this.supabase.from('players').select('id, name, email, index');
      
      if (!includeTestPlayers) {
        playerQuery = playerQuery.not('name', 'ilike', '%[test]%');
      }

      const { data: allPlayers, error: playersError } = await playerQuery;

      if (playersError) {
        throw new Error(`Failed to fetch players: ${playersError.message}`);
      }

      // Filter out players already assigned to any team in this season
      const availablePlayers = allPlayers.filter(player => 
        !existingPlayerIds.has(player.id) && !otherTeamPlayerIds.has(player.id)
      );

      if (availablePlayers.length < playerCount) {
        // Not enough players available, create more test players
        const playersNeeded = playerCount - availablePlayers.length;
        console.log(`Not enough available players. Creating ${playersNeeded} new test players.`);
        
        const { data: newPlayers, error: newPlayersError } = await this.generateTestPlayers(playersNeeded);
        
        if (newPlayersError) {
          throw new Error(`Failed to create new test players: ${newPlayersError.message}`);
        }
        
        availablePlayers.push(...(newPlayers || []));
      }

      // Sort players by index (ascending) to assign positions correctly
      availablePlayers.sort((a, b) => (a.index || 0) - (b.index || 0));

      // Take only the number of players we need
      const playersToAssign = availablePlayers.slice(0, playerCount);

      // 5. Create team_players records
      const teamPlayerRecords = playersToAssign.map((player, idx) => ({
        team_id: teamId,
        player_id: player.id,
        position: idx + 1, // Position 1-6 based on sorted index
      }));

      const { data: createdTeamPlayers, error: insertError } = await this.supabase
        .from('team_players')
        .insert(teamPlayerRecords)
        .select();

      if (insertError) {
        throw new Error(`Failed to assign players to team ${teamId}: ${insertError.message}`);
      }

      const message = `Successfully assigned ${createdTeamPlayers.length} players to team ${team.name} (${teamId}).`;
      console.log(message);

      return {
        data: createdTeamPlayers as TeamPlayer[],
        error: null,
        success: true,
        message
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred during player assignment.';
      console.error('Error assigning players to team:', errorMessage, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
        message: errorMessage
      };
    }
  }

  async generateTeamsWithRandomNames(
    seasonId: string,
    teamCount: 2 | 4 | 8 | 12 | 16
  ): Promise<TestDataOperationResult<Team[]>> {
    try {
      // Validate team count
      if (![2, 4, 8, 12, 16].includes(teamCount)) {
        throw new Error('Team count must be 2, 4, 8, 12, or 16');
      }

      // Check if season exists
      const { data: seasonData, error: seasonError } = await this.supabase
        .from('seasons')
        .select('id, name')
        .eq('id', seasonId)
        .single();

      if (seasonError) {
        throw new Error(`Season with ID ${seasonId} not found: ${seasonError.message}`);
      }

      // List of fun golf-related team name prefixes
      const prefixes = [
        'Birdie', 'Eagle', 'Albatross', 'Bogey', 'Par', 'Slice', 'Hook', 'Bunker', 'Fairway', 'Green',
        'Rough', 'Hazard', 'Mulligan', 'Divot', 'Putt', 'Chip', 'Drive', 'Wedge', 'Iron', 'Wood',
        'Hybrid', 'Tee', 'Flag', 'Caddy', 'Cart', 'Club', 'Swing', 'Links', 'Ace', 'Approach',
        'Backspin', 'Dogleg', 'Fade', 'Draw', 'Flop', 'Fore', 'Gimme', 'Golfer', 'Grip', 'Hole-in-One',
        'Lob', 'Pin', 'Pitch', 'Putter', 'Sand', 'Scratch', 'Shank', 'Stance', 'Stroke', 'Trap'
      ];

      // List of team name suffixes
      const suffixes = [
        'Masters', 'Champions', 'Pros', 'Legends', 'All-Stars', 'Aces', 'Sharks', 'Tigers', 'Eagles', 'Hawks',
        'Bandits', 'Crushers', 'Swingers', 'Strikers', 'Putters', 'Drivers', 'Irons', 'Woods', 'Wedges', 'Hybrids',
        'Squad', 'Crew', 'Team', 'Gang', 'Club', 'Posse', 'Troop', 'Bunch', 'Pack', 'Herd',
        'Wizards', 'Ninjas', 'Warriors', 'Knights', 'Titans', 'Giants', 'Legends', 'Heroes', 'Outlaws', 'Rebels'
      ];

      // Create teams with random names
      const teamsToInsert: Omit<Team, 'id' | 'created_at' | 'updated_at'>[] = [];
      const usedNames = new Set<string>();

      for (let i = 0; i < teamCount; i++) {
        let teamName = '';
        let attempts = 0;
        
        // Generate a unique team name
        while (attempts < 100) { // Prevent infinite loop
          const prefix = prefixes[Math.floor(Math.random() * prefixes.length)];
          const suffix = suffixes[Math.floor(Math.random() * suffixes.length)];
          teamName = `${prefix} ${suffix}`;
          
          if (!usedNames.has(teamName)) {
            usedNames.add(teamName);
            break;
          }
          attempts++;
        }

        // If we couldn't generate a unique name after many attempts, add a number
        if (attempts >= 100) {
          teamName = `${prefixes[Math.floor(Math.random() * prefixes.length)]} ${suffixes[Math.floor(Math.random() * suffixes.length)]} ${i + 1}`;
        }

        const team = {
          name: teamName,
          season_id: seasonId,
          description: `Team ${i + 1} for ${seasonData.name}`,
          is_active: true
        };
        teamsToInsert.push(team);
      }

      const { data, error } = await this.supabase
        .from('teams')
        .insert(teamsToInsert)
        .select();

      if (error) throw error;

      return { 
        data: data as Team[], 
        error: null, 
        success: true, 
        message: `${teamCount} teams with random names created for season ${seasonId}.` 
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
      console.error('Error generating teams with random names:', errorMessage, error);
      return {
        data: null,
        error: error as PostgrestError | Error,
        success: false,
        message: errorMessage
      };
    }
  }

  async simulateMatchWeekResultsForSeason(
    seasonId: string,
    weekNumber: number = 1
  ): Promise<TestDataOperationResult<{ matchesSimulated: number; playerMatchesUpdated: number; scoresCreated: number }>> {
    try {
      let matchesSimulatedCount = 0;
      let playerMatchesUpdatedCount = 0;
      let scoresCreatedCount = 0;

      // 1. Fetch all matches for the given season and week number
      const { data: matchesData, error: matchesError } = await this.supabase
        .from('matches')
        .select('id, course_id, home_team_id, away_team_id')
        .eq('season_id', seasonId)
        .eq('week_number', weekNumber);

      if (matchesError) throw matchesError;

      if (!matchesData || matchesData.length === 0) {
        return {
          success: true,
          message: `No matches found for season ${seasonId}, week ${weekNumber}. Nothing to simulate.`,
          data: { matchesSimulated: 0, playerMatchesUpdated: 0, scoresCreated: 0 },
          error: null,
        };
      }

      const allScoresToInsert: any[] = [];
      const allPlayerMatchUpdates: any[] = [];
      const allMatchUpdates: any[] = [];

      for (const match of matchesData) {
        // 2. Fetch all player_matches for this match, including player and opponent details
        const { data: playerMatchesData, error: pmError } = await this.supabase
          .from('player_matches')
          .select(`
            id,
            player_id,
            opponent_id,
            tee_id,
            nine_played,
            player:players!player_matches_player_id_fkey!inner (id, index, name),
            opponent:players!player_matches_opponent_id_fkey!inner (id, index, name)
          `)
          .eq('match_id', match.id);

        if (pmError) {
          console.error(`Error fetching player_matches for match ${match.id}:`, pmError);
          continue; // Skip this match
        }

        if (!playerMatchesData || playerMatchesData.length === 0) {
          console.warn(`No player_matches found for match ${match.id}. Skipping.`);
          continue;
        }

        // Fetch all team players for the two teams in this match to create a player -> team map
        const { data: teamPlayersData, error: tpError } = await this.supabase
          .from('team_players')
          .select('player_id, team_id')
          .in('team_id', [match.home_team_id, match.away_team_id]);

        if (tpError) {
          console.error(`Error fetching team_players for match ${match.id}:`, tpError);
          continue;
        }

        const playerTeamMap = new Map((teamPlayersData || []).map(p => [p.player_id, p.team_id]));

        const processedPlayerMatchIds = new Set<string>();
        const teamScoresForMatch: { [teamId: string]: number[] } = {
          [match.home_team_id]: [],
          [match.away_team_id]: [],
        };

        for (const pm of playerMatchesData) {
          if (processedPlayerMatchIds.has(pm.id)) continue;

          const playerTeamId = playerTeamMap.get(pm.player_id);

          // Ensure we have all the data needed for simulation
          if (!pm.player || !pm.opponent || typeof pm.player.index !== 'number' || typeof pm.opponent.index !== 'number' || !pm.tee_id || !pm.nine_played || !playerTeamId) {
            console.warn(`Skipping player_match ${pm.id} due to missing critical data (player, opponent, index, tee, nine, or team).`);
            continue;
          }

          const player = pm.player as { id: string; index: number; name: string };
          const opponent = pm.opponent as { id: string; index: number; name: string };

          // 3. Fetch tee data (slope and rating)
          const { data: teeData, error: teeError } = await this.supabase
            .from('tees')
            .select('slope, rating') // Using single slope/rating as per schema
            .eq('id', pm.tee_id)
            .single();

          if (teeError || !teeData) {
            console.error(`Error fetching tee data for tee_id ${pm.tee_id}:`, teeError);
            continue;
          }

          // 4. Fetch hole data for the specific nine to calculate par and get stroke indexes
          const startHole = pm.nine_played === 'front' ? 1 : 10;
          const endHole = pm.nine_played === 'front' ? 9 : 18;

          const { data: holesData, error: holesError } = await this.supabase
            .from('course_data')
            .select('par, hole_number, stroke_index')
            .eq('course_id', match.course_id)
            .gte('hole_number', startHole)
            .lte('hole_number', endHole)
            .order('hole_number');

          if (holesError || !holesData || holesData.length !== 9) {
            console.error(`Error fetching hole data for match ${match.id}, nine ${pm.nine_played}:`, holesError);
            continue;
          }

          const ninePar = holesData.reduce((sum, hole) => sum + hole.par, 0);

          const nineDetails = {
            slope: teeData.slope,
            rating: teeData.rating / 2, // Halving rating for 9 holes
            par: ninePar,
            startHole,
            endHole,
          };

          if (nineDetails.slope === null || nineDetails.rating === null || nineDetails.par === null) {
            console.warn(`Skipping player_match ${pm.id} due to missing slope/rating/par for ${pm.nine_played} nine on tee ${pm.tee_id}.`);
            continue;
          }

          // 5. Calculate course handicap for each player
          const playerHandicap = calculateNineHoleHandicapSlopeAndRating(player.index, nineDetails.rating, nineDetails.slope, nineDetails.par);
          const opponentHandicap = calculateNineHoleHandicapSlopeAndRating(opponent.index, nineDetails.rating, nineDetails.slope, nineDetails.par);

          // 6. Simulate scores for each hole on the nine
          // Initialize totals for this player_match
          const playerTotals = { gross: 0, net: 0, points: 0 };
          const opponentTotals = { gross: 0, net: 0, points: 0 };

          // Calculate differential handicap strokes for the match.
          let playerStrokesMap: Map<number, number>;
          let opponentStrokesMap: Map<number, number>;

          const handicapDifference = playerHandicap - opponentHandicap;

          if (handicapDifference > 0) {
            // Player gets strokes
            playerStrokesMap = getAllocatedDifferentialStrokes(Math.round(handicapDifference), holesData);
            opponentStrokesMap = new Map<number, number>();
          } else if (handicapDifference < 0) {
            // Opponent gets strokes
            opponentStrokesMap = getAllocatedDifferentialStrokes(Math.round(Math.abs(handicapDifference)), holesData);
            playerStrokesMap = new Map<number, number>();
          } else {
            // No strokes given
            playerStrokesMap = new Map<number, number>();
            opponentStrokesMap = new Map<number, number>();
          }
          
          for (const hole of holesData) {
            // Simulate gross scores for the current hole
            let playerGrossScoreForHole = this._simulateHoleScore(player.index, hole.par);
            let opponentGrossScoreForHole = this._simulateHoleScore(opponent.index, hole.par);

            // Calculate net scores for the hole
            let playerNetScoreForHole = playerGrossScoreForHole - (playerStrokesMap.get(hole.hole_number) || 0);
            let opponentNetScoreForHole = opponentGrossScoreForHole - (opponentStrokesMap.get(hole.hole_number) || 0);

            // Apply Net Double Bogey cap
            if (playerNetScoreForHole > hole.par + 2) {
              playerNetScoreForHole = hole.par + 2;
              playerGrossScoreForHole = playerNetScoreForHole + (playerStrokesMap.get(hole.hole_number) || 0);
            }
            if (opponentNetScoreForHole > hole.par + 2) {
              opponentNetScoreForHole = hole.par + 2;
              opponentGrossScoreForHole = opponentNetScoreForHole + (opponentStrokesMap.get(hole.hole_number) || 0);
            }

            // Accumulate gross and net scores for the nine
            playerTotals.gross += playerGrossScoreForHole;
            opponentTotals.gross += opponentGrossScoreForHole;
            playerTotals.net += playerNetScoreForHole;
            opponentTotals.net += opponentNetScoreForHole;

            // Award hole points
            if (playerNetScoreForHole < opponentNetScoreForHole) {
              playerTotals.points += 1;
            } else if (opponentNetScoreForHole < playerNetScoreForHole) {
              opponentTotals.points += 1;
            } else { // Tied hole
              playerTotals.points += 0.5;
              opponentTotals.points += 0.5;
            }

            // Add scores for both players for this hole to the batch insert array
            allScoresToInsert.push(
              { match_id: match.id, player_id: player.id, opponent_id: opponent.id, hole_number: hole.hole_number, gross_score: playerGrossScoreForHole },
              { match_id: match.id, player_id: opponent.id, opponent_id: player.id, hole_number: hole.hole_number, gross_score: opponentGrossScoreForHole }
            );
          }

          // Add overall match points (SAPS rules: 3 points for low net, total 12 points for the match including hole points)
          if (playerTotals.net < opponentTotals.net) {
            playerTotals.points += 3;
          } else if (opponentTotals.net < playerTotals.net) {
            opponentTotals.points += 3;
          } else { // Tied net overall
            playerTotals.points += 1.5;
            opponentTotals.points += 1.5;
          }

          // Ensure total points for the match sum to 12
          const currentTotalPoints = playerTotals.points + opponentTotals.points;
          if (currentTotalPoints !== 12) {
            console.warn(`Match ${match.id}, Player ${player.id} vs ${opponent.id}: Total points ${currentTotalPoints} is not 12. Adjusting opponent points to ${12 - playerTotals.points}. Player points: ${playerTotals.points}`);
            opponentTotals.points = 12 - playerTotals.points;
            if (opponentTotals.points < 0) opponentTotals.points = 0; // Ensure opponent points are not negative
          }

          // Find the reciprocal player_match record
          const opponentPm = playerMatchesData.find(p => p.player_id === opponent.id && p.opponent_id === player.id);
          
          // 5. Prepare updates for both player_match records
          allPlayerMatchUpdates.push({
            id: pm.id,
            points: playerTotals.points,
            gross_score: playerTotals.gross,
            net_score: playerTotals.net,
            opponent_points: opponentTotals.points,
            opponent_gross_score: opponentTotals.gross,
            opponent_net_score: opponentTotals.net,
          });
          playerMatchesUpdatedCount++;
          processedPlayerMatchIds.add(pm.id);

          if (opponentPm) {
            allPlayerMatchUpdates.push({
              id: opponentPm.id,
              points: opponentTotals.points,
              gross_score: opponentTotals.gross,
              net_score: opponentTotals.net,
              opponent_points: playerTotals.points,
              opponent_gross_score: playerTotals.gross,
              opponent_net_score: playerTotals.net,
            });
            playerMatchesUpdatedCount++;
            processedPlayerMatchIds.add(opponentPm.id);
          }
          
          // Add player points to their respective teams for later calculation
          const opponentTeamId = playerTeamMap.get(opponent.id);
          if (playerTeamId && teamScoresForMatch[playerTeamId]) {
            teamScoresForMatch[playerTeamId].push(playerTotals.points);
          }
          if (opponentTeamId && teamScoresForMatch[opponentTeamId]) {
             teamScoresForMatch[opponentTeamId].push(opponentTotals.points);
          }
        }

        // 6. Calculate and prepare match-level updates (team scores)
        const homeTeamScore = (teamScoresForMatch[match.home_team_id] || []).sort((a, b) => b - a).slice(0, 4).reduce((sum, pts) => sum + pts, 0);
        const awayTeamScore = (teamScoresForMatch[match.away_team_id] || []).sort((a, b) => b - a).slice(0, 4).reduce((sum, pts) => sum + pts, 0);

        allMatchUpdates.push({
          id: match.id,
          home_team_score: homeTeamScore,
          away_team_score: awayTeamScore,
          status: 'completed',
        });
        matchesSimulatedCount++;
      }

      // 7. Execute all database operations in batches
      if (allScoresToInsert.length > 0) {
        const { error: scoresError } = await this.supabase.from('scores').insert(allScoresToInsert);
        if (scoresError) throw new Error(`Failed to insert scores: ${scoresError.message}`);
        scoresCreatedCount = allScoresToInsert.length;
      }

      if (allPlayerMatchUpdates.length > 0) {
        const { error: pmUpdateError } = await this.supabase.from('player_matches').upsert(allPlayerMatchUpdates);
        if (pmUpdateError) throw new Error(`Failed to update player_matches: ${pmUpdateError.message}`);
      }

      if (allMatchUpdates.length > 0) {
        const { error: matchUpdateError } = await this.supabase.from('matches').upsert(allMatchUpdates);
        if (matchUpdateError) throw new Error(`Failed to update matches: ${matchUpdateError.message}`);
      }

      return {
        success: true,
        message: `Successfully simulated ${matchesSimulatedCount} matches. Updated ${playerMatchesUpdatedCount} player matches and created ${scoresCreatedCount} score entries.`,
        data: { matchesSimulated: matchesSimulatedCount, playerMatchesUpdated: playerMatchesUpdatedCount, scoresCreated: scoresCreatedCount },
        error: null,
      };
    } catch (error: any) {
      console.error('Error simulating match results:', error);
      return {
        success: false,
        data: null,
        error: error,
        message: `Failed to simulate match results: ${error.message || error}`,
      };
    }
  }
/**
 * Reorders team positions based on player handicap index.
 * Players with lower index (better golfers) should have lower position numbers.
 */
async reorderTeamPositionsByIndex(teamId: string): Promise<TestDataOperationResult<{ updatedCount: number }>> {
  try {
    console.log(`Starting reorderTeamPositionsByIndex for team: ${teamId}`);
    
    // 1. Get all players for this team with their indices
    const { data: teamPlayers, error: fetchError } = await this.supabase
      .from('team_players')
      .select('id, player_id, position, team_id')
      .eq('team_id', teamId);

    if (fetchError) {
      console.error('Error fetching team players:', fetchError);
      throw fetchError;
    }
    
    console.log(`Found ${teamPlayers?.length || 0} team players:`, teamPlayers);
    
    if (!teamPlayers || teamPlayers.length === 0) {
      console.log('No players found for this team');
      return { 
        data: { updatedCount: 0 }, 
        error: null, 
        success: true, 
        message: 'No players found for this team.' 
      };
    }

    // 2. Get player details with handicap indices
    const playerIds = teamPlayers.map(tp => tp.player_id);
    console.log('Player IDs to fetch:', playerIds);
    
    const { data: players, error: playersError } = await this.supabase
      .from('players')
      .select('id, name, index')
      .in('id', playerIds);

    if (playersError) {
      console.error('Error fetching players:', playersError);
      throw playersError;
    }
    
    console.log(`Found ${players?.length || 0} players with indices:`, players);
    
    if (!players || players.length === 0) {
      console.log('No player data found');
      return { 
        data: { updatedCount: 0 }, 
        error: null, 
        success: true, 
        message: 'No player data found.' 
      };
    }

    // 3. Create a map of player_id to index for easy lookup
    const playerIndexMap = new Map();
    players.forEach(player => {
      playerIndexMap.set(player.id, player.index);
      console.log(`Player ${player.id} (${player.name}) has index: ${player.index}`);
    });

    // 4. Sort team players by index (ascending - lower index = better golfer)
    const sortedTeamPlayers = [...teamPlayers].sort((a, b) => {
      const indexA = playerIndexMap.get(a.player_id) || 999;
      const indexB = playerIndexMap.get(b.player_id) || 999;
      console.log(`Comparing: Player ${a.player_id} (index ${indexA}) vs Player ${b.player_id} (index ${indexB})`);
      return indexA - indexB;
    });
    
    console.log('Sorted team players:', sortedTeamPlayers);

    // 5. Update positions if they've changed
    const updates = [];
    let updatedCount = 0;

    for (let i = 0; i < sortedTeamPlayers.length; i++) {
      const newPosition = i + 1; // Positions start at 1
      const teamPlayer = sortedTeamPlayers[i];
      
      console.log(`Player ${teamPlayer.player_id}: Current position ${teamPlayer.position}, New position ${newPosition}`);
      
      if (teamPlayer.position !== newPosition) {
        updates.push({
          id: teamPlayer.id,
          position: newPosition
        });
        updatedCount++;
        console.log(`Position change needed for player ${teamPlayer.player_id}: ${teamPlayer.position} -> ${newPosition}`);
      } else {
        console.log(`No position change needed for player ${teamPlayer.player_id}`);
      }
    }

    console.log(`Total updates needed: ${updates.length}`);
    console.log('Updates to apply:', updates);
    
    // 6. Perform the updates if needed
    if (updates.length > 0) {
      // Use update instead of upsert since we're only updating existing records
      for (const update of updates) {
        const { error: updateError } = await this.supabase
          .from('team_players')
          .update({ position: update.position })
          .eq('id', update.id);

        if (updateError) {
          console.error(`Error updating team player position for ID ${update.id}:`, updateError);
          throw updateError;
        }
        console.log(`Successfully updated position for team_player ID ${update.id} to position ${update.position}`);
      }
      
      console.log(`Successfully updated ${updates.length} team player positions`);
    } else {
      console.log('No position updates needed');
    }

    return { 
      data: { updatedCount }, 
      error: null, 
      success: true, 
      message: `Updated positions for ${updatedCount} players on team.` 
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    return { 
      data: null, 
      error: error as PostgrestError | Error, 
      success: false, 
      message: `Failed to reorder team positions: ${errorMessage}` 
    };
  }
}

/**
 * Reorders team positions for all teams in a season based on player handicap index.
 * Players with lower index (better golfers) should have lower position numbers.
 */
async reorderAllTeamPositionsInSeason(seasonId: string): Promise<TestDataOperationResult<{ teamsUpdated: number, playersUpdated: number }>> {
  try {
    console.log(`Starting reorderAllTeamPositionsInSeason for season: ${seasonId}`);
    
    // 1. Get all teams for this season
    const { data: teams, error: teamsError } = await this.supabase
      .from('teams')
      .select('id, name')
      .eq('season_id', seasonId);

    if (teamsError) {
      console.error('Error fetching teams:', teamsError);
      throw teamsError;
    }
    
    console.log(`Found ${teams?.length || 0} teams in season ${seasonId}:`, teams);
    
    if (!teams || teams.length === 0) {
      console.log('No teams found for this season');
      return { 
        data: { teamsUpdated: 0, playersUpdated: 0 }, 
        error: null, 
        success: true, 
        message: 'No teams found for this season.' 
      };
    }

    // 2. Reorder positions for each team
    let totalTeamsUpdated = 0;
    let totalPlayersUpdated = 0;

    for (const team of teams) {
      console.log(`Processing team: ${team.id} (${team.name})`);
      
      const result = await this.reorderTeamPositionsByIndex(team.id);
      
      if (result.success && result.data && result.data.updatedCount > 0) {
        totalTeamsUpdated++;
        totalPlayersUpdated += result.data.updatedCount;
        console.log(`Updated ${result.data.updatedCount} player positions for team ${team.id}`);
      } else if (!result.success) {
        console.warn(`Failed to update team ${team.id}: ${result.message}`);
      } else {
        console.log(`No position changes needed for team ${team.id}`);
      }
    }

    console.log(`Completed reordering. Updated ${totalPlayersUpdated} player positions across ${totalTeamsUpdated} teams.`);
    
    return { 
      data: { teamsUpdated: totalTeamsUpdated, playersUpdated: totalPlayersUpdated }, 
      error: null, 
      success: true, 
      message: `Updated positions for ${totalPlayersUpdated} players across ${totalTeamsUpdated} teams.` 
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'An unknown error occurred.';
    console.error('Error in reorderAllTeamPositionsInSeason:', error);
    return { 
      data: null, 
      error: error as PostgrestError | Error, 
      success: false, 
      message: `Failed to reorder team positions: ${errorMessage}` 
    };
  }
}
}