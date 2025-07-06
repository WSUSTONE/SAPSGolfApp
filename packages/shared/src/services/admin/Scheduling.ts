import { SupabaseClient } from "@supabase/supabase-js";
import { v4 as uuidv4 } from 'uuid';
import { Database } from "../../types/supabase";
import { TeamMatch } from '../../types/match';
import { MatchStatus, NinePlayed } from '../../types/enums';
import { Team } from "../../types/team";
import { calculateNineHoleHandicap } from '../../utils/scoreCalculations';

type TeamPlayer = Database['public']['Tables']['team_players']['Row'];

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
        const { data: courseData, error: courseError } = await this.supabase.from('courses').select('name').eq('id', courseId).single();
        if (courseError || !courseData) {
            throw new Error(`Could not find course with id ${courseId}`);
        }

        const newMatchData = {
            home_team_id: homeTeamId,
            away_team_id: awayTeamId,
            date: matchDate,
            course_id: courseId,
            course: courseData.name,
            week_number: weekNumber,
            season_id: seasonId,
            status: MatchStatus.Scheduled,
        };

        const { data, error } = await this.supabase
            .from('matches')
            .insert(newMatchData)
            .select()
            .single();

        if (error) {
            console.error('Error creating team match:', error);
            throw new Error(`Failed to create team match: ${error.message}`);
        }
        return data;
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
        const { data: courseData, error: courseError } = await this.supabase.from('courses').select('name').eq('id', courseId).single();

        // Fetch the standard tee data (blue tees) to get the slope
        const { data: teeData, error: teeError } = await this.supabase
            .from('tees')
            .select('slope, id')
            .eq('course_id', courseId)
            .eq('color', 'Blue')
            .single();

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

        // Define a type that matches the columns in the 'player_matches' table for insertion.
        // Make sure we include all the fields we need for player matches including handicaps
        type PlayerMatchInsert = Database['public']['Tables']['player_matches']['Insert'] & {
            player_hcp?: number;
            opponent_hcp?: number;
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
            playerMatchesData.push(
                {
                    match_id: matchId,
                    player_id: homePlayer.player_id,
                    opponent_id: awayPlayer.player_id,
                    nine_played: ninePlayed,
                    tee_id: teeId,
                    player_hcp: homePlayerHandicap,
                    opponent_hcp: awayPlayerHandicap,
                },
                {
                    match_id: matchId,
                    player_id: awayPlayer.player_id,
                    opponent_id: homePlayer.player_id,
                    nine_played: ninePlayed,
                    tee_id: teeId,
                    player_hcp: awayPlayerHandicap,
                    opponent_hcp: homePlayerHandicap,
                }
            );
        }

        // 5. Insert all player matches into the database
        if (playerMatchesData.length > 0) {
            const { error: insertError } = await this.supabase.from('player_matches').insert(playerMatchesData);
            if (insertError) {
                throw new Error(`Failed to insert player matches: ${insertError.message}`);
            }
        }
    }

    /**
     * Orchestrates the creation of a full schedule for a season.
     * It generates the schedule, then iterates through each round and match,
     * creating the team match and then the associated player matches.
     */
    async createTeamMatchesFromSchedule(season: { id: string; start_date: string }, teams: Team[]): Promise<void> {
        const { data: coursesData, error: coursesError } = await this.supabase
            .from('courses')
            .select('id, name')
            .in('name', ['Heron Lakes - Greenback', 'Heron Lakes - Great Blue']);

        if (coursesError || !coursesData || coursesData.length < 2) {
            throw new Error('Could not find both Green and Blue courses.');
        }

        const schedule = await this.generateRoundRobinSchedule(teams);
        const greenCourse = coursesData.find(c => c.name.includes('Green'));
        const blueCourse = coursesData.find(c => c.name.includes('Blue'));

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
                    await this.createPlayerMatches(match.home.id, match.away.id, createdTeamMatch.id, matchDateString, course.id, isPositions1to3OnFront, weekNumber, season.id);
                } catch (error) {
                    console.error(`Error creating matches for ${match.home.name} vs ${match.away.name} in week ${weekNumber}:`, error);
                    continue;
                }
            }
        }
    }
}