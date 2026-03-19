import { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../types/supabase";
import { MatchStatus, NinePlayed } from '../../types/enums';
import { Team } from "../../types/team";
import { calculateNineHoleHandicap } from '../../utils/scoreCalculations';

// Define type for team player with joined player data
type TeamPlayerWithPlayer = Database['public']['Tables']['team_players']['Row'] & {
    player: {
        id: string;
        index: number;
    };
};

/**
 * Service class for handling scheduling logic, including generating round-robin
 * schedules and creating all necessary match records in the database.
 */
export class SchedulingService {
    private supabase: SupabaseClient<Database>;

    constructor(supabaseClient: SupabaseClient<Database>) {
        this.supabase = supabaseClient;
    }

    /**
     * Generates a round-robin schedule using the 'circle method'.
     * One team remains fixed while the others rotate around it.
     * @param teams - An array of team objects to be scheduled.
     * @returns A promise that resolves to a nested array representing rounds of matches.
     */
    async generateRoundRobinSchedule(teams: Team[]): Promise<Array<Array<{ home: Team; away: Team }>>> {
        const numTeams = teams.length;
        if (numTeams < 2) {
            return [];
        }

        // If odd number of teams, a dummy team can be added for byes. For now, we handle as is.
        const rounds = numTeams % 2 === 0 ? numTeams - 1 : numTeams;
        const schedule: Array<Array<{ home: Team; away: Team }>> = [];
        let teamList = [...teams];

        for (let round = 0; round < rounds; round++) {
            const roundMatches: Array<{ home: Team; away: Team }> = [];
            for (let i = 0; i < numTeams / 2; i++) {
                const home = teamList[i];
                const away = teamList[numTeams - 1 - i];
                if (home && away) { // Ensure pairs are valid
                    // To alternate home/away, we can check the round number
                    if (round % 2 === 0) {
                        roundMatches.push({ home, away });
                    } else {
                        roundMatches.push({ home: away, away: home });
                    }
                }
            }
            schedule.push(roundMatches);

            // Rotate teams for the next round, keeping the first team fixed.
            const lastTeam = teamList.pop();
            if (lastTeam) {
                teamList.splice(1, 0, lastTeam);
            }
        }
        return schedule;
    }

    /**
     * Creates a single team match record in the 'matches' table.
     * @returns The created match record.
     */
    async createTeamMatch(
        homeTeamId: string,
        awayTeamId: string,
        matchDate: string,
        courseId: string,
        weekNumber: number,
        seasonId: string,
    ): Promise<Database['public']['Tables']['matches']['Row']> {
        // Use RPC to get course info instead of direct query to handle RLS properly
        const rpcClient = this.supabase as SupabaseClient<any>;
        const { data: courseDataRaw, error: courseError } = await rpcClient.rpc('get_course_by_id', { course_id: courseId });
        const courseData = Array.isArray(courseDataRaw) ? courseDataRaw[0] : courseDataRaw;
        if (courseError || !courseData) {
            throw new Error(`Could not find course with id ${courseId}`);
        }

        // Use RPC to create match instead of direct insert to handle RLS properly
        const { data, error } = await rpcClient.rpc('create_team_match', {
            p_home_team_id: homeTeamId,
            p_away_team_id: awayTeamId,
            p_date: matchDate,
            p_course_id: courseId,
            p_course: (courseData as any).name,
            p_week_number: weekNumber,
            p_season_id: seasonId,
            p_status: MatchStatus.Scheduled,
        })
            .single();

        if (error) {
            console.error('Error creating team match:', error);
            throw new Error(`Failed to create team match: ${error.message}`);
        }
        return data as any;
    }

    /**
     * Creates all player-level matches for a given team match.
     * This involves fetching players, assigning tee times and nines, and inserting
     * records into the 'player_matches' table.
     */
    async createPlayerMatches(
        homeTeamId: string,
        awayTeamId: string,
        matchId: string,
        matchDate: string,
        courseId: string,
        isPositions1to3OnFront: boolean,
        weekNumber: number,
        seasonId: string
    ): Promise<void> {
        // 1. Fetch team names and course data
        const { data: homeTeamData, error: homeTeamError } = await this.supabase.from('teams').select('name').eq('id', homeTeamId).single();
        const { data: awayTeamData, error: awayTeamError } = await this.supabase.from('teams').select('name').eq('id', awayTeamId).single();
        // Use RPC to get course info instead of direct query to handle RLS properly
        const rpcClient = this.supabase as SupabaseClient<any>;
        const { data: courseDataRaw, error: courseError } = await rpcClient.rpc('get_course_by_id', { course_id: courseId });
        const courseData = Array.isArray(courseDataRaw) ? courseDataRaw[0] : courseDataRaw;

        // Note: Using get_course_tees as a fallback since get_blue_tee is not yet in TypeScript definitions
        // In production, this should be properly typed with updated definitions
        const { data: teesRaw, error: teeError } = await rpcClient
            .rpc('get_course_tees', { p_course_id: courseId });
        const tees = Array.isArray(teesRaw) ? teesRaw : [];
            
        // Process the returned tee data to find a suitable blue tee or alternative
        let teeData = null;
        if (tees && Array.isArray(tees) && tees.length > 0) {
            // First try to find a tee by name instead of color
            const blueTee = tees.find(tee => tee.name?.toLowerCase().includes('blue'));
            
            // If no blue tee, use the first available tee
            const selectedTee = blueTee || tees[0];
            
            // Extract just the data we need (slope and id)
            teeData = { 
                slope: selectedTee.slope || 113, // Default to 113 if missing
                id: selectedTee.id 
            };
        }

        if (homeTeamError || awayTeamError || courseError || teeError || !homeTeamData || !awayTeamData || !courseData || !teeData) {
            throw new Error('Failed to fetch team, course, or tee data.');
        }

        // Get the course slope for handicap calculation (default to standard 113 if somehow missing)
        const courseSlope = teeData.slope || 113;
        const teeId = teeData.id;

        // 2. Fetch players for both teams (including player info for handicap calculation)
        const { data: homePlayers, error: homePlayersError } = await this.supabase
            .from('team_players')
            .select('*, player:player_id(id, index)')
            .eq('team_id', homeTeamId);
        const { data: awayPlayers, error: awayPlayersError } = await this.supabase
            .from('team_players')
            .select('*, player:player_id(id, index)')
            .eq('team_id', awayTeamId);

        if (homePlayersError || awayPlayersError || !homePlayers || !awayPlayers) {
            throw new Error('Failed to fetch players for one or both teams.');
        }

        // Cast to the correct type that includes the joined player data
        const homePlayersMap = new Map<number, TeamPlayerWithPlayer>(
            (homePlayers as TeamPlayerWithPlayer[]).map(p => [p.position, p])
        );
        
        const awayPlayersMap = new Map<number, TeamPlayerWithPlayer>(
            (awayPlayers as TeamPlayerWithPlayer[]).map(p => [p.position, p])
        );

        // 3. Define tee times and nine played based on position and week rotation
        const frontPositions = [1, 2, 3];
        const backPositions = [4, 5, 6];
        const frontTeeTimes = ["3:00 PM", "3:10 PM", "3:20 PM"];
        const backTeeTimes = ["3:00 PM", "3:10 PM", "3:20 PM"];

        // Make sure we include all the fields we need for player matches including handicaps
        type PlayerMatchInsert = {
            match_id: string;
            player_id: string;
            opponent_id: string;
            nine_played: string;
            tee_id: string;
            player_handicap: number;
            opponent_handicap: number;
        };

        const playerMatchesData: PlayerMatchInsert[] = [];

        // 4. Create match details for each player position
        for (let position = 1; position <= 6; position++) {
            const homePlayer = homePlayersMap.get(position);
            const awayPlayer = awayPlayersMap.get(position);

            if (!homePlayer || !awayPlayer) {
                console.warn(`Skipping match for position ${position} due to missing player.`);
                continue;
            }

            const isFrontNinePlayer = isPositions1to3OnFront ? frontPositions.includes(position) : !backPositions.includes(position);
            const ninePlayed = isFrontNinePlayer ? NinePlayed.Front : NinePlayed.Back;
            const teeTimeIndex = isFrontNinePlayer ? frontPositions.indexOf(position) : backPositions.indexOf(position);
            const teeTime = isFrontNinePlayer ? frontTeeTimes[teeTimeIndex] : backTeeTimes[teeTimeIndex];

            // The object being inserted should only contain columns that exist in the 'player_matches' table.
            // By creating a clean object, we avoid type errors and ensure we're not sending unnecessary data.
            // Get player indexes from the players table (or default to 0 if missing)
            const homePlayerIndex = homePlayer.player?.index || 0;
            const awayPlayerIndex = awayPlayer.player?.index || 0;

            // Calculate proper 9-hole handicaps using the course slope and player index
            const homePlayerHandicap = calculateNineHoleHandicap(homePlayerIndex, courseSlope);
            const awayPlayerHandicap = calculateNineHoleHandicap(awayPlayerIndex, courseSlope);

            console.log(`Calculating handicaps for match ${matchId}:`);
            console.log(`Home player ${homePlayer.player_id}: index=${homePlayerIndex}, slope=${courseSlope}, handicap=${homePlayerHandicap}`);
            console.log(`Away player ${awayPlayer.player_id}: index=${awayPlayerIndex}, slope=${courseSlope}, handicap=${awayPlayerHandicap}`);

            // Create player match records with calculated handicaps
            // Note: Using actual database column names (player_handicap, opponent_handicap) with type assertion
            playerMatchesData.push(
                {
                    match_id: matchId,
                    player_id: homePlayer.player_id,
                    opponent_id: awayPlayer.player_id,
                    nine_played: ninePlayed,
                    tee_id: teeId,
                    player_handicap: homePlayerHandicap,
                    opponent_handicap: awayPlayerHandicap,
                } as any,
                {
                    match_id: matchId,
                    player_id: awayPlayer.player_id,
                    opponent_id: homePlayer.player_id,
                    nine_played: ninePlayed,
                    tee_id: teeId,
                    player_handicap: awayPlayerHandicap,
                    opponent_handicap: homePlayerHandicap,
                } as any
            );
        }

        // 5. Insert all player matches into the database using RPC to handle RLS properly
        if (playerMatchesData.length > 0) {
            for (const playerMatch of playerMatchesData) {
                // Use type assertion to bypass TypeScript checking for RPC call and property access
                const { error: insertError } = await (this.supabase as any).rpc('create_player_match', {
                    p_match_id: (playerMatch as any).match_id,
                    p_player_id: (playerMatch as any).player_id,
                    p_opponent_id: (playerMatch as any).opponent_id,
                    p_nine_played: (playerMatch as any).nine_played,
                    p_tee_id: (playerMatch as any).tee_id,
                    p_player_handicap: (playerMatch as any).player_handicap,
                    p_opponent_handicap: (playerMatch as any).opponent_handicap,
                });
                
                if (insertError) {
                    throw new Error(`Failed to insert player match: ${insertError.message}`);
                }
            }
        }
    }

    /**
     * Orchestrates the creation of a full schedule for a season.
     * It generates the schedule, then iterates through each round and match,
     * creating the team match and then the associated player matches.
     */
    async createTeamMatchesFromSchedule(season: { id: string; start_date: string }, teams: Team[]): Promise<void> {
        // Use the get_courses_by_name RPC function to retrieve courses with proper RLS handling
        const rpcClient = this.supabase as SupabaseClient<any>;
        const { data: coursesDataRaw, error: coursesError } = await rpcClient
            .rpc('get_courses_by_name', {
                course_names: ['Herron Lakes - Greenback (2026)', 'Herron Lakes - Great Blue (2026)']
            });
        const coursesData = Array.isArray(coursesDataRaw) ? coursesDataRaw : [];

        if (coursesError || coursesData.length < 2) {
            throw new Error('Could not find both Green and Blue courses. Error: ' + (coursesError?.message || 'No courses returned'));
        }

        const schedule = await this.generateRoundRobinSchedule(teams);
        const greenCourse = coursesData.find((c: any) => typeof c.name === 'string' && c.name.includes('Greenback'));
        const blueCourse = coursesData.find((c: any) => typeof c.name === 'string' && c.name.includes('Great Blue'));

        if (!greenCourse || !blueCourse) {
            throw new Error('Could not identify both Green and Blue courses.');
        }

        for (const [roundIndex, round] of schedule.entries()) {
            const weekNumber = roundIndex + 1;
            const matchDate = new Date(season.start_date);
            matchDate.setDate(matchDate.getDate() + roundIndex * 7);
            const matchDateString = matchDate.toISOString().split('T')[0];

            const useGreenCourse = weekNumber % 2 !== 0; // Odd weeks on Green
            const course = useGreenCourse ? greenCourse : blueCourse;
            const isPositions1to3OnFront = Math.floor(roundIndex / 2) % 2 === 0;

            for (const match of round) {
                try {
                    const createdTeamMatch = await this.createTeamMatch(match.home.id, match.away.id, matchDateString, course.id, weekNumber, season.id);
                } catch (error) {
                    console.error(`Error creating team match for ${match.home.name} vs ${match.away.name} in week ${weekNumber}:`, error);
                    continue;
                }
            }
            
            // Player matches will be populated separately week by week through admin tools
            console.log(`Team matches created for week ${weekNumber} - player matches can be populated separately`);
        }
    }
}
