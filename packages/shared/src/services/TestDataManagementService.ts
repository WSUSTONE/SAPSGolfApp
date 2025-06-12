import { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import { Database } from '../types/supabase';
import { Player, Team, Season, Course, PlayerMatch, TeamPlayer } from '../types'; // Removed Match to avoid conflict, kept TeamPlayer for other methods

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
      } else if (orphanPlayerMatches && orphanPlayerMatches.length > 0) {
        const idsToDelete = orphanPlayerMatches.map((pm: any) => pm.id);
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
      } else if (orphanScores && orphanScores.length > 0) {
        const idsToDelete = orphanScores.map((s: any) => s.id);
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
      } else if (orphanPlayerStats && orphanPlayerStats.length > 0) {
        const idsToDelete = orphanPlayerStats.map((ps: any) => ps.id);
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
      } else if (orphanTeamStats && orphanTeamStats.length > 0) {
        const idsToDelete = orphanTeamStats.map((ts: any) => ts.id);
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
  
  /**
   * Generates a specified number of test golf courses with default tee configurations
   * 
   * @param count The number of test courses to generate
   * @returns Operation result with the created courses
   */
  async generateTestCourses(count: number = 2): Promise<TestDataOperationResult<Course[]>> {
    try {
      const courses: Course[] = [];
      
      // Sample course data with realistic values
      const courseTemplates = [
        {
          name: 'Pine Valley Test Course',
          slope_front: 133,
          slope_back: 135,
          rating_front: 36.1,
          rating_back: 36.4,
          par_front: 36,
          par_back: 36,
          tee_color: 'Blue',
          hole_data: [
            { hole_number: 1, par: 4, yardage: 410, stroke_index: 7 },
            { hole_number: 2, par: 5, yardage: 535, stroke_index: 3 },
            { hole_number: 3, par: 3, yardage: 180, stroke_index: 15 },
            { hole_number: 4, par: 4, yardage: 430, stroke_index: 1 },
            { hole_number: 5, par: 4, yardage: 390, stroke_index: 9 },
            { hole_number: 6, par: 3, yardage: 210, stroke_index: 17 },
            { hole_number: 7, par: 4, yardage: 415, stroke_index: 5 },
            { hole_number: 8, par: 5, yardage: 550, stroke_index: 11 },
            { hole_number: 9, par: 4, yardage: 425, stroke_index: 13 },
            { hole_number: 10, par: 4, yardage: 405, stroke_index: 8 },
            { hole_number: 11, par: 3, yardage: 175, stroke_index: 16 },
            { hole_number: 12, par: 5, yardage: 545, stroke_index: 4 },
            { hole_number: 13, par: 4, yardage: 440, stroke_index: 2 },
            { hole_number: 14, par: 4, yardage: 395, stroke_index: 10 },
            { hole_number: 15, par: 3, yardage: 200, stroke_index: 18 },
            { hole_number: 16, par: 4, yardage: 420, stroke_index: 6 },
            { hole_number: 17, par: 5, yardage: 560, stroke_index: 12 },
            { hole_number: 18, par: 4, yardage: 430, stroke_index: 14 }
          ]
        },
        {
          name: 'Oakmont Test Course',
          slope_front: 138,
          slope_back: 140,
          rating_front: 37.2,
          rating_back: 37.5,
          par_front: 36,
          par_back: 36,
          tee_color: 'White',
          hole_data: [
            { hole_number: 1, par: 4, yardage: 400, stroke_index: 8 },
            { hole_number: 2, par: 4, yardage: 420, stroke_index: 4 },
            { hole_number: 3, par: 3, yardage: 170, stroke_index: 16 },
            { hole_number: 4, par: 5, yardage: 530, stroke_index: 2 },
            { hole_number: 5, par: 4, yardage: 380, stroke_index: 10 },
            { hole_number: 6, par: 4, yardage: 410, stroke_index: 6 },
            { hole_number: 7, par: 3, yardage: 190, stroke_index: 18 },
            { hole_number: 8, par: 4, yardage: 440, stroke_index: 12 },
            { hole_number: 9, par: 5, yardage: 520, stroke_index: 14 },
            { hole_number: 10, par: 4, yardage: 395, stroke_index: 9 },
            { hole_number: 11, par: 4, yardage: 425, stroke_index: 5 },
            { hole_number: 12, par: 3, yardage: 175, stroke_index: 17 },
            { hole_number: 13, par: 5, yardage: 540, stroke_index: 3 },
            { hole_number: 14, par: 4, yardage: 385, stroke_index: 11 },
            { hole_number: 15, par: 4, yardage: 415, stroke_index: 7 },
            { hole_number: 16, par: 3, yardage: 195, stroke_index: 1 },
            { hole_number: 17, par: 4, yardage: 450, stroke_index: 13 },
            { hole_number: 18, par: 5, yardage: 525, stroke_index: 15 }
          ]
        },
        {
          name: 'Pebble Beach Test Course',
          slope_front: 136,
          slope_back: 138,
          rating_front: 36.8,
          rating_back: 37.0,
          par_front: 36,
          par_back: 36,
          tee_color: 'Gold',
          hole_data: [
            { hole_number: 1, par: 4, yardage: 380, stroke_index: 9 },
            { hole_number: 2, par: 5, yardage: 510, stroke_index: 5 },
            { hole_number: 3, par: 3, yardage: 160, stroke_index: 17 },
            { hole_number: 4, par: 4, yardage: 400, stroke_index: 3 },
            { hole_number: 5, par: 4, yardage: 370, stroke_index: 11 },
            { hole_number: 6, par: 3, yardage: 180, stroke_index: 1 },
            { hole_number: 7, par: 4, yardage: 390, stroke_index: 7 },
            { hole_number: 8, par: 5, yardage: 525, stroke_index: 13 },
            { hole_number: 9, par: 4, yardage: 410, stroke_index: 15 },
            { hole_number: 10, par: 4, yardage: 375, stroke_index: 10 },
            { hole_number: 11, par: 5, yardage: 515, stroke_index: 6 },
            { hole_number: 12, par: 3, yardage: 165, stroke_index: 18 },
            { hole_number: 13, par: 4, yardage: 405, stroke_index: 4 },
            { hole_number: 14, par: 4, yardage: 365, stroke_index: 12 },
            { hole_number: 15, par: 3, yardage: 185, stroke_index: 2 },
            { hole_number: 16, par: 4, yardage: 395, stroke_index: 8 },
            { hole_number: 17, par: 5, yardage: 530, stroke_index: 14 },
            { hole_number: 18, par: 4, yardage: 415, stroke_index: 16 }
          ]
        }
      ];
      
      // Create the specified number of courses
      for (let i = 0; i < count; i++) {
        // Select a template, cycling through available templates
        const template = courseTemplates[i % courseTemplates.length];
        
        // Create a unique name by adding a number if we're creating more than the templates available
        const courseName = count <= courseTemplates.length 
          ? template.name 
          : `${template.name} ${Math.floor(i / courseTemplates.length) + 1}`;
        
        // Insert the course
        const { data: courseData, error: courseError } = await this.supabase
          .from('courses')
          .insert({
            name: courseName,
            slope_front: template.slope_front,
            slope_back: template.slope_back,
            rating_front: template.rating_front,
            rating_back: template.rating_back,
            par_front: template.par_front,
            par_back: template.par_back,
            tee_color: template.tee_color
          })
          .select('*')
          .single();
        
        if (courseError) {
          throw courseError;
        }
        
        // Insert the hole data for this course
        const { error: holeError } = await this.supabase
          .from('course_data')
          .insert(
            template.hole_data.map(hole => ({
              course_id: courseData.id,
              hole_number: hole.hole_number,
              par: hole.par,
              yardage: hole.yardage,
              stroke_index: hole.stroke_index
            }))
          );
        
        if (holeError) {
          throw holeError;
        }
        
        courses.push(courseData as Course);
      }
      
      return {
        success: true,
        data: courses,
        error: null,
        message: `Successfully created ${courses.length} test courses`
      };
    } catch (error: any) {
      console.error('Error generating test courses:', error);
      return {
        success: false,
        data: null,
        error: error,
        message: `Failed to generate test courses: ${error.message || error}`
      };
    }
  }

  async simulateMatchResultsForSeason(
    seasonId: string,
    numWeeksToSimulate: number = 1 // Default to simulating a week
  ): Promise<TestDataOperationResult<{ matchesCreated: number; playerMatchesCreated: number }>> {
    try {
      interface SimPlayer {
        id: string;
        name: string;
        index: number; // handicap
        team_id: string;
        position: number;
      }

      interface PlayerSelectResult {
        id: string;
        name: string;
        index: number;
      }

      // 1. Fetch all teams for the season
      const { data: teamsData, error: teamsError } = await this.supabase
        .from('teams')
        .select('id, name, season_id') // Ensure Team type matches schema
        .eq('season_id', seasonId);

      if (teamsError || !teamsData || teamsData.length === 0) {
        return {
          success: false,
          message: `No teams found for season ${seasonId} or error fetching teams.`,
          error: teamsError as PostgrestError | Error,
          data: null,
        };
      }
      const teams: Team[] = teamsData as Team[];
      console.log(`Found ${teams.length} teams for season ${seasonId}.`);

      // 2. Fetch players for these teams, including their handicap index and position
      const teamIds = teams.map(t => t.id);
      const { data: fetchedTeamPlayersRaw, error: teamPlayersError } = await this.supabase
        .from('team_players')
        .select(`
          team_id,
          position,
          players (
            id,
            name,
            index
          )
        `)
        .in('team_id', teamIds);

      if (teamPlayersError) {
        return {
          success: false,
          message: 'Failed to fetch team players with their details.',
          error: teamPlayersError as PostgrestError | Error,
          data: null,
        };
      }

      // Transform fetchedTeamPlayersRaw to the structure expected by playersByTeam reduce
      // PlayerSelectResult is { id: string; name: string; index: number; }
      const teamPlayersData = (fetchedTeamPlayersRaw || []).map((tp_raw: any) => {
        // Based on TS error, tp_raw.players might be an array from the join.
        const playersArrayFromJoin = tp_raw.players as PlayerSelectResult[] | null;
        const playerRecord = (playersArrayFromJoin && playersArrayFromJoin.length > 0) ? playersArrayFromJoin[0] : null;
        return {
          team_id: tp_raw.team_id as string,
          position: tp_raw.position as number,
          players: playerRecord ? [playerRecord] : [] // Ensure 'players' is PlayerSelectResult[] or [] for the reduce logic
        };
      });
      console.log(`Processed ${teamPlayersData.length} team player entries.`);

    // 3. Organize players by team and position (existing logic)
    const playersByTeam = teamPlayersData.reduce((
      acc: Record<string, SimPlayer[]>,
      tp: { team_id: string; position: number; players: PlayerSelectResult[] }
    ) => {
      if (!tp.players) return acc; 
      const playersArray = tp.players as PlayerSelectResult[];
      if (!playersArray || playersArray.length === 0) return acc; 
      const playerData = playersArray[0]; 
      const playerWithDetails: SimPlayer = {
        id: playerData.id,
        name: playerData.name,
        index: playerData.index, 
        team_id: tp.team_id,
        position: tp.position,
      } as SimPlayer;

      if (!acc[tp.team_id]) {
        acc[tp.team_id] = [];
      }
      acc[tp.team_id].push(playerWithDetails);
      acc[tp.team_id].sort((a: SimPlayer, b: SimPlayer) => (a.position || 0) - (b.position || 0));
      return acc;
    }, {} as Record<string, SimPlayer[]>);

    // 4. Fetch available Courses (select one as default for now)
    const { data: courses, error: coursesError } = await this.supabase
      .from('courses')
      .select('*')
      .limit(1);

    if (coursesError || !courses || courses.length === 0) {
      return {
        success: false,
        message: 'No courses found in the database.',
        error: coursesError,
        data: null,
      };
    }
    const defaultCourse = courses[0];

    // 5. Generate Match Schedule & Create Matches
    const matchesToInsert: MatchInsert[] = [];
    const numTeams = teams.length;


    const scheduleTeams = [...teams];
    if (numTeams % 2 !== 0) {
      scheduleTeams.push({ id: 'bye', name: 'BYE' } as Team);
    }
    const actualNumTeamsForScheduling = scheduleTeams.length;

    for (let week = 0; week < numWeeksToSimulate; week++) {
      for (let i = 0; i < actualNumTeamsForScheduling / 2; i++) {
        const homeTeam = scheduleTeams[i];
        const awayTeam = scheduleTeams[actualNumTeamsForScheduling - 1 - i];

        if (homeTeam.id === 'bye' || awayTeam.id === 'bye') {
          continue; 
        }

        const matchDate = new Date(); 
        matchDate.setDate(matchDate.getDate() + week * 7);

        matchesToInsert.push({
          season_id: seasonId,
          home_team_id: homeTeam.id,
          away_team_id: awayTeam.id,
          course_id: defaultCourse.id,
          course_name: defaultCourse.name,
          date: matchDate.toISOString(),
          status: 'scheduled',
          week_number: week + 1,
          front_back_ind: (week % 2 === 0) ? 'front' : 'back',
        });
      }
      if (actualNumTeamsForScheduling > 1) {
        const lastTeam = scheduleTeams.pop();
        if (lastTeam) scheduleTeams.splice(1, 0, lastTeam);
      }
    }

    let matchesCreatedCount = 0;
    let playerMatchesCreatedCount = 0; 
    let createdMatchIds: string[] = [];
    let insertedMatchesData: ({ id: string; home_team_id: string; away_team_id: string; })[] | null = null;

    if (matchesToInsert.length > 0) {
      const { data, error: insertError } = await this.supabase
        .from('matches')
        .insert(matchesToInsert)
        .select('id, home_team_id, away_team_id'); 
      insertedMatchesData = data;

      if (insertError) {
        return {
          success: false,
          message: 'Failed to insert matches into the database.',
          error: insertError,
          data: null,
        };
      }
      matchesCreatedCount = insertedMatchesData?.length || 0;
      createdMatchIds = insertedMatchesData?.map(m => m.id) || [];
      console.log(`Successfully created ${matchesCreatedCount} matches for season ${seasonId}.`);
    } else {
      return {
        success: true,
        message: 'No matches needed to be scheduled based on the parameters.',
        data: { matchesCreated: 0, playerMatchesCreated: 0 },
        error: null,
      };
    }

    // 6. Fetch Tee-Specific Course Data for Simulation
    const { data: courseHoles, error: courseHolesError } = await this.supabase
      .from('course_data')
      .select('hole_number, par, stroke_index')
      .eq('course_id', defaultCourse.id)
      .eq('tee_id', defaultCourse.default_tee_id)
      .order('hole_number');

    if (courseHolesError || !courseHoles || courseHoles.length < 18) {
      return {
        success: false,
        message: `Failed to fetch complete course data for ${defaultCourse.name} (Tee ID: ${defaultCourse.default_tee_id}). Needed 18 holes, found ${courseHoles?.length || 0}.`,
        error: courseHolesError,
        data: null,
      };
    }

    const playerMatchesToInsert: PlayerMatchInsert[] = [];
    const matchUpdates: { id: string; home_team_score: number; away_team_score: number; status: string }[] = [];

    // 7. Simulate each match
    for (const match of insertedMatchesData!) {
      const homePlayers = playersByTeam[match.home_team_id] || [];
      const awayPlayers = playersByTeam[match.away_team_id] || [];
      const matchDetails = matchesToInsert.find(m => m.home_team_id === match.home_team_id && m.away_team_id === match.away_team_id && m.week_number === (matchesToInsert.find(mti => mti.home_team_id === match.home_team_id)?.week_number));

      if (!matchDetails) continue;

      const nineToPlay = matchDetails.front_back_ind === 'front' ? { start: 1, end: 9 } : { start: 10, end: 18 };
      const holesForThisNine = courseHoles.filter(h => h.hole_number >= nineToPlay.start && h.hole_number <= nineToPlay.end);
      const nineHolePar = holesForThisNine.reduce((sum, h) => sum + h.par, 0);
      const nineHoleRating = nineToPlay.start === 1 ? defaultCourse.rating_front9! : defaultCourse.rating_back9!;
      const nineHoleSlope = nineToPlay.start === 1 ? defaultCourse.slope_front9! : defaultCourse.slope_back9!;

      let teamMatchPoints = { home: [] as number[], away: [] as number[] };

      const numPlayerPairs = Math.min(homePlayers.length, awayPlayers.length);
      for (let i = 0; i < numPlayerPairs; i++) {
        const homePlayer = homePlayers[i];
        const awayPlayer = awayPlayers[i];

        const homeCH9 = this._calculate9HoleCourseHandicap(homePlayer.index, nineHoleSlope, nineHoleRating, nineHolePar);
        const awayCH9 = this._calculate9HoleCourseHandicap(awayPlayer.index, nineHoleSlope, nineHoleRating, nineHolePar);

        const homeStrokes = this._getAllocatedStrokes(homeCH9, holesForThisNine);
        const awayStrokes = this._getAllocatedStrokes(awayCH9, holesForThisNine);

        let homePlayerTotals = { gross: 0, net: 0, points: 0 };
        let awayPlayerTotals = { gross: 0, net: 0, points: 0 };

        for (const hole of holesForThisNine) {
          const homeGross = this._simulateHoleScore(homePlayer.index, hole.par);
          const awayGross = this._simulateHoleScore(awayPlayer.index, hole.par);

          const homeNet = homeGross - (homeStrokes.get(hole.hole_number) || 0);
          const awayNet = awayGross - (awayStrokes.get(hole.hole_number) || 0);

          homePlayerTotals.gross += homeGross;
          awayPlayerTotals.gross += awayGross;
          homePlayerTotals.net += homeNet;
          awayPlayerTotals.net += awayNet;

          if (homeNet < awayNet) homePlayerTotals.points += 1;
          else if (awayNet < homeNet) awayPlayerTotals.points += 1;
          else { homePlayerTotals.points += 0.5; awayPlayerTotals.points += 0.5; }
        }

        if (homePlayerTotals.net < awayPlayerTotals.net) homePlayerTotals.points += 2;
        else if (awayPlayerTotals.net < homePlayerTotals.net) awayPlayerTotals.points += 2;
        else { homePlayerTotals.points += 1; awayPlayerTotals.points += 1; }

        teamMatchPoints.home.push(homePlayerTotals.points);
        teamMatchPoints.away.push(awayPlayerTotals.points);

        // Add reciprocal player_match records
        playerMatchesToInsert.push({ match_id: match.id, player_id: homePlayer.id, opponent_id: awayPlayer.id, team_id: homePlayer.team_id, opponent_team_id: awayPlayer.team_id, position: homePlayer.position, player_gross_score: homePlayerTotals.gross, player_net_score: homePlayerTotals.net, player_score: homePlayerTotals.points, opponent_gross_score: awayPlayerTotals.gross, opponent_net_score: awayPlayerTotals.net, opponent_score: awayPlayerTotals.points, status: 'completed', holes_played: 9 });
        playerMatchesToInsert.push({ match_id: match.id, player_id: awayPlayer.id, opponent_id: homePlayer.id, team_id: awayPlayer.team_id, opponent_team_id: homePlayer.team_id, position: awayPlayer.position, player_gross_score: awayPlayerTotals.gross, player_net_score: awayPlayerTotals.net, player_score: awayPlayerTotals.points, opponent_gross_score: homePlayerTotals.gross, opponent_net_score: homePlayerTotals.net, opponent_score: homePlayerTotals.points, status: 'completed', holes_played: 9 });
      }

      const homeTop4 = teamMatchPoints.home.sort((a, b) => b - a).slice(0, 4);
      const awayTop4 = teamMatchPoints.away.sort((a, b) => b - a).slice(0, 4);
      const finalHomeScore = homeTop4.reduce((sum, pts) => sum + pts, 0);
      const finalAwayScore = awayTop4.reduce((sum, pts) => sum + pts, 0);

      matchUpdates.push({ id: match.id, home_team_score: finalHomeScore, away_team_score: finalAwayScore, status: 'completed' });
    }

    // 8. Batch insert player_matches and update matches
    if (playerMatchesToInsert.length > 0) {
      const { error } = await this.supabase.from('player_matches').insert(playerMatchesToInsert);
      if (error) throw new Error(`Failed to insert player_matches: ${error.message}`);
      playerMatchesCreatedCount = playerMatchesToInsert.length;
    }

    if (matchUpdates.length > 0) {
      const { error } = await this.supabase.from('matches').upsert(matchUpdates);
      if (error) throw new Error(`Failed to update matches with scores: ${error.message}`);
    }

    console.log(`Successfully simulated ${matchesCreatedCount} matches, creating ${playerMatchesCreatedCount} player match records.`);

    return {
      success: true,
      message: `Successfully simulated ${matchesCreatedCount} matches and created ${playerMatchesCreatedCount} player match records.`,
      data: { matchesCreated: matchesCreatedCount, playerMatchesCreated: playerMatchesCreatedCount },
      error: null,
    };
  } catch (error: any) {
    console.error(`Error in simulateMatchResultsForSeason:`, error);
    return {
      success: false,
      message: error.message || 'An unknown error occurred during match simulation.',
      error,
      data: null,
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