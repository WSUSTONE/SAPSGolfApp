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
  message?: string;
}

export class TestDataManagementService {
  private supabase: SupabaseClient<Database>;

  constructor(supabaseClient: SupabaseClient<Database>) {
    this.supabase = supabaseClient;
  }

  // Methods will be added here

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
    // Example implementation
    try {
      // const { data, error } = await this.supabase.rpc('some_rpc_function');
      // if (error) throw error;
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

  async simulateMatchResultsForSeason(
    seasonId: string,
    numWeeksToSimulate: number = 5 // Default to simulating a few weeks
  ): Promise<TestDataOperationResult<{ matchesCreated: number; playerMatchesCreated: number }>> {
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
      const teamPlayersData = (fetchedTeamPlayersRaw || []).map(tp_raw => {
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
