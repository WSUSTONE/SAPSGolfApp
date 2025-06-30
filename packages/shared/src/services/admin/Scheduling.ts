import { SupabaseClient } from "@supabase/supabase-js";
import { Team } from "../../types/team";
import { Database } from "../../types/supabase";
import { TeamMatch, UpcomingMatch } from '../../types/match';
import { MatchStatus, NinePlayed } from '../../types/enums';
import { v4 as uuidv4 } from 'uuid';



/**
 * Scheduling class for generating round-robin schedules and creating player matches
 */
export class Scheduling {
    private supabase: SupabaseClient<Database>;

    constructor(supabaseClient: SupabaseClient<Database>) {
        this.supabase = supabaseClient;
    }

    /* Using the "circle method" where one team stays fixed and others rotate
    * @param teams Array of team objects
    * @returns Array of matchups for each round
    */
    async generateRoundRobinSchedule(teams: Team[]): Promise<Array<Array<{ home: Team; away: Team }>>> {
        const numTeams: number = teams.length;
        if (numTeams < 2) {
            return [];
        }
        const rounds: number = numTeams % 2 === 0 ? numTeams - 1 : numTeams;
        let teamList: Team[] = [...teams];  // Use teamList to avoid mutating original teams array
        const schedule: Array<Array<{ home: Team; away: Team }>> = [];

        for (let round: number = 0; round < rounds; round++) {
            const roundMatches: Array<{ home: Team; away: Team }> = [];
            const fixedTeam: Team = teamList[0];  // Fix the first team for standard rotation
            const rotatedTeams: Team[] = teamList.slice(1);
            const rotatedLength: number = rotatedTeams.length;

            if (numTeams % 2 === 0) {
                // Even number of teams: fixedTeam plays the first element of rotatedTeams (or by convention, the last after rotation for pairing)
                // Let's pair fixedTeam with the element that would be 'left over' if we paired from the ends of rotatedTeams.
                // Or, more simply, pair fixedTeam with rotatedTeams[0] and then pair the rest.
                roundMatches.push({ home: fixedTeam, away: rotatedTeams[0] });
                // Pair the rest of rotatedTeams (rotatedTeams[1] to rotatedTeams[rotatedLength-1])
                for (let i = 1; i <= (rotatedLength - 1) / 2; i++) {
                    const home: Team = rotatedTeams[i];
                    const away: Team = rotatedTeams[rotatedLength - i];
                    roundMatches.push({ home, away });
                }
            } else {
                // Odd number of teams: fixedTeam gets a bye, pair all elements in rotatedTeams
                for (let i: number = 0; i < rotatedLength / 2; i++) {
                    const home: Team = rotatedTeams[i];
                    const away: Team = rotatedTeams[rotatedLength - 1 - i];
                    roundMatches.push({ home, away });
                }
            }

            schedule.push(roundMatches);

            // Correct rotation for circle method:
            // Take the last element of teamList and insert it at the second position.
            // This effectively rotates all elements except the first one.
            if (teamList.length > 1) { // Ensure there's something to rotate
                const lastTeam = teamList.pop()!;
                teamList.splice(1, 0, lastTeam);
            }
        }

        return schedule;
    }

    /**
     * Generates tee times for a week of matches
     * Tee times range from 3:00 PM to 6:00 PM with 10-minute intervals
     * Each time slot has two matches - one on the front nine and one on the back nine
     * @returns Array of tee time objects with time and course details
     */
    async generateTeeTimesForWeek(): Promise<Array<{
        time: Date,
        nine: NinePlayed,
        teeTime: string, // Formatted time as string (e.g., "3:00 PM")
        available: boolean
    }>> {
        const teeTimesArray: Array<{
            time: Date,
            nine: NinePlayed,
            teeTime: string,
            available: boolean
        }> = [];

        // Start time: 3:00 PM (15:00)
        const startTime = new Date();
        startTime.setHours(15, 0, 0, 0); // Set to 3:00 PM

        // End time: 6:00 PM (18:00)
        const endTime = new Date();
        endTime.setHours(18, 0, 0, 0); // Set to 6:00 PM

        // Current time for iteration
        const currentTime = new Date(startTime);

        // Generate tee times in 10-minute intervals
        while (currentTime <= endTime) {
            // Format the time as a string (e.g., "3:00 PM")
            const formattedTime = currentTime.toLocaleTimeString('en-US', {
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
            });

            // Add a tee time for the front nine
            teeTimesArray.push({
                time: new Date(currentTime),
                nine: NinePlayed.Front,
                teeTime: formattedTime,
                available: true
            });

            // Add a tee time for the back nine at the same time
            teeTimesArray.push({
                time: new Date(currentTime),
                nine: NinePlayed.Back,
                teeTime: formattedTime,
                available: true
            });

            // Increment by 10 minutes
            currentTime.setMinutes(currentTime.getMinutes() + 10);
        }

        return teeTimesArray;
    }

    async createPlayerMatchesForDate(
        matchWeek: number,
    ): Promise<TeamMatch[]> {
        try {
            const { data: allMatchesData, error: matchesError } = await this.supabase
                .from('matches')
                .select('id, home_team_id, away_team_id, date, course_id, week_number, course')
                .eq('week_number', matchWeek);

            if (matchesError) {
                console.error(`Error fetching matches for week ${matchWeek}:`, matchesError);
                throw new Error(`Error fetching matches for week ${matchWeek}`);
            }

            if (!allMatchesData || allMatchesData.length === 0) {
                console.warn(`No matches found for week ${matchWeek}. Returning empty array.`);
                return [];
            }

            const allPlayerMatchesGenerated: TeamMatch[] = [];

            for (const match of allMatchesData) {
                // Ensure all required fields from the match record are present and valid
                if (!match.home_team_id || 
                    !match.away_team_id || 
                    !match.date || 
                    !match.course_id || 
                    match.week_number === null || match.week_number === undefined) { 
                    console.error('Incomplete or invalid match data, skipping player match creation for match ID:', match.id, match);
                    // Depending on desired behavior, you might want to throw an error here
                    // or collect problematic match IDs to report later.
                    continue; 
                }

                let isPositions1to3OnFront: boolean;
                const weekMod4 = match.week_number % 4;
                // Weeks 1, 2 (and 5, 6 etc.) -> Ranks 1-3 Front (isPositions1to3OnFront = true)
                // Weeks 3, 0 (effectively 4) (and 7, 8 etc.) -> Ranks 1-3 Back (isPositions1to3OnFront = false)
                if (weekMod4 === 1 || weekMod4 === 2) {
                    isPositions1to3OnFront = true;
                } else { 
                    isPositions1to3OnFront = false;
                }

                // Optional: Log the determined rotation for debugging
                // console.log(`Match ID: ${match.id}, Week: ${match.week_number}, Course: ${match.course}, Calculated isPositions1to3OnFront: ${isPositions1to3OnFront}`);

                const playerMatchesForThisGame = await this.createPlayerMatches(
                    match.home_team_id,
                    match.away_team_id,
                    match.date,
                    match.course_id,
                    isPositions1to3OnFront, // Pass the calculated value
                    match.week_number // Add weekNumber parameter
                );
                allPlayerMatchesGenerated.push(...playerMatchesForThisGame);
            }
            
            return allPlayerMatchesGenerated;

        } catch (error) {
            console.error(`Error in createPlayerMatchesForDate for week ${matchWeek}:`, error);
            if (error instanceof Error) {
                 throw new Error(`Failed to create player matches for week ${matchWeek}: ${error.message}`);
            }
            throw new Error(`An unknown error occurred while creating player matches for week ${matchWeek}`);
        }
    }

    /**
     * Creates player match objects for a team matchup
     * @param homeTeamId - ID of the home team
     * @param awayTeamId - ID of the away team
     * @param matchDate - Date of the match
     * @param courseName - Name of the course
     * @param courseId - ID of the course
     * @param weekNumber - Week number in the season
     * @param seasonId - ID of the season
     * @param isPositions1to3OnFront - Boolean indicating if positions 1-3 play on front nine (positions 4-6 will play the opposite nine)
     * @param teeTimeList - List of available tee times generated by generateTeeTimesForWeek
     * @returns Array of player match objects ready to be inserted into the database
     */
     async createTeamMatches(
        homeTeamId: string,
        awayTeamId: string, 
        matchDate: string,
        courseId: string,
        courseName: string, // Re-added courseName
        weekNumber: number,
        seasonId: string,
    ): Promise<UpcomingMatch[]> {
        try {
            // Define the object to insert, ensuring it matches columns in the 'matches' table
            // and includes fields required by TeamMatch type where appropriate for a new match.
            const newMatchData = {
                home_team_id: homeTeamId,
                away_team_id: awayTeamId,
                date: matchDate,
                course_id: courseId,
                course: courseName, // Added course name, as it's in 'matches' table and TeamMatch type
                week_number: weekNumber,
                season_id: seasonId,
                status: MatchStatus.Scheduled, // 'matches' table has a default, but good to be explicit
                // home_team_score and away_team_score have defaults in DB (0)
            };

            const { data, error } = await this.supabase
                .from('matches') // Corrected to 'matches' table
                .insert(newMatchData)
                .select(); // insert().select() typically returns an array of the inserted records

            if (error) {
                console.error('Error creating team match:', error);
                // Throw a new error with a more specific message
                throw new Error(`Failed to create team match: ${error.message}`);
            }

            //create player matches for this team match 
            const currentDate = new Date().toISOString();
            return (data || []).map(match => ({
              id: uuidv4(),
              match_id: match.id,
              home_team_id: match.home_team_id,
              away_team_id: match.away_team_id,
              date: match.date,
              course_id: match.course_id,
              course: match.course,
              week_number: match.week_number,
              season_id: match.season_id,
              status: match.status,
              home_team_score: 0,
              away_team_score: 0,
              created_at: currentDate, //Matches are created prior to player_matches
              updated_at: currentDate, //Matches are created prior to player_matches
            })) as unknown as UpcomingMatch[];
        } catch (error) {
            // Log the error and rethrow a new error with context
            console.error('Exception in createTeamMatches:', error);
            if (error instanceof Error && error.message.startsWith('Failed to create team match:')) {
                throw error; // Re-throw the specific error from above
            }
            throw new Error(`An unexpected error occurred while creating team match: ${(error as Error).message}`);
        }
    }     



    /**
     * Creates player match objects for a team matchup
     * @param homeTeamId - ID of the home team
     * @param awayTeamId - ID of the away team
     * @param matchDate - Date of the match
     * @param courseName - Name of the course
     * @param courseId - ID of the course
     * @param isPositions1to3OnFront - Boolean indicating if positions 1-3 play on front nine (positions 4-6 will play the opposite nine)
     * @param teeTimeList - List of available tee times generated by generateTeeTimesForWeek
     * @returns Array of player match objects ready to be inserted into the database
     */
    async createPlayerMatches(
        homeTeamId: string,
        awayTeamId: string, 
        matchDate: string,
        courseId: string,
        isPositions1to3OnFront: boolean,
        weekNumber: number,
    ): Promise<TeamMatch[]> {
        try {        
            // Look up match_id from team_matches for this week and hometeamID
            const { data: matchData, error: matchError } = await this.supabase
                .from('matches')
                .select('id')
                .eq('home_team_id', homeTeamId)
                .eq('date', matchDate)
                .single();
                
            if (matchError) {
                console.error(`Error fetching match_id for home team ${homeTeamId} on date ${matchDate}:`, matchError);
                throw new Error(`Match not found for home team ${homeTeamId} on date ${matchDate}`);
            }
            
            if (!matchData) {
                throw new Error(`No match data returned for home team ${homeTeamId} on date ${matchDate}`);
            }
            
            const match_id = matchData.id;
      
            const { data: courseData, error: courseError } = await this.supabase
                .from('courses')
                .select('id')
                .eq('id', courseId)
                .single();
                
            if (courseError) {
                console.error(`Error fetching course_id for course ${courseId}:`, courseError);
                throw new Error(`Course not found for course ${courseId}`);
            }
            
            if (!courseData) {
                throw new Error(`No course data returned for course ${courseId}`);
            }

            // Get players from both teams with their positions
            const { data: homePlayers, error: homeError } = await this.supabase
                .from('team_players')
                .select('player_id, position')
                .eq('team_id', homeTeamId)
                .order('position');
            
            if (homeError) throw homeError;
            
            const { data: awayPlayers, error: awayError } = await this.supabase
                .from('team_players')
                .select('player_id, position')
                .eq('team_id', awayTeamId)
                .order('position');
            
            if (awayError) throw awayError;
            
            // Create matches based on positions
            const playerMatchesData: TeamMatch[] = [];
            
            // Create a map to track which positions go on which nine
            const frontPositions = isPositions1to3OnFront ? [1, 2, 3] : [4, 5, 6];
            
            // Assign matches for front and back nines
            const frontMatches: TeamMatch[] = [];
            const backMatches: TeamMatch[] = [];
            
            // Match players by position
            for (let position = 1; position <= 6; position++) {
                const homePlayer = homePlayers.find(p => p.position === position);
                const awayPlayer = awayPlayers.find(p => p.position === position);
                
                if (!homePlayer || !awayPlayer) {
                    console.warn(`Missing player at position ${position} for one of the teams`);
                    continue;
                }
                
                // Look up tee data for players. Blue for position 1-3 and white for 4-6
                const teeColor = position <= 3 ? 'blue' : 'white';
                const { data: teeData, error: teeError } = await this.supabase
                    .from('tees')
                    .select('id')
                    .eq('course_id', courseId)
                    .eq('color', teeColor)
                    .single();
                    
                if (teeError || !teeData) {
                    console.error(`Error fetching tee_id for course ${courseId}, color ${teeColor}:`, teeError);
                    throw new Error(`Tee not found for course ${courseId}, color ${teeColor}`);
                }
                
                const tee_id = teeData.id;
                const isFrontNine = frontPositions.includes(position);
                
                const matchDetails: TeamMatch = {
                    id: uuidv4(),
                    match_id: match_id,
                    player_id: homePlayer.player_id,
                    opponent_id: awayPlayer.player_id,
                    team_id: homeTeamId,
                    opponent_team_id: awayTeamId,
                    course_id: courseId,
                    course_name: '', // Will be set by the database
                    date: matchDate,
                    team_name: '', // Will be set by the database
                    opponent_team_name: '', // Will be set by the database
                    season_id: '', // Will be set by the caller
                    week_number: weekNumber,
                    status: MatchStatus.Scheduled,
                    tee_time: '', // Will be set by the caller
                    position: position,
                    player_index: 0, // Will be set by the database
                    opponent_index: 0, // Will be set by the database
                    nine_played: isFrontNine ? NinePlayed.Front : NinePlayed.Back,
                    tee_id: tee_id,
                    player_hcp: 0,
                    opponent_hcp: 0,
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                };
                
                if (isFrontNine) {
                    frontMatches.push(matchDetails);
                } else {
                    backMatches.push(matchDetails);
                }
                
                // Also create the reverse match for the away player
                const awayMatchDetails: TeamMatch = {
                    ...matchDetails,
                    id: uuidv4(),
                    player_id: awayPlayer.player_id,
                    opponent_id: homePlayer.player_id,
                    team_id: awayTeamId,
                    opponent_team_id: homeTeamId,
                };
                
                if (isFrontNine) {
                    frontMatches.push(awayMatchDetails);
                } else {
                    backMatches.push(awayMatchDetails);
                }
            }
            
            // Combine all matches
            playerMatchesData.push(...frontMatches, ...backMatches);
            
            return playerMatchesData;
            
        } catch (error) {
            console.error('Error creating player matches:', error);
            throw error;
        }
    }

    /**
     * Creates match objects from a round-robin schedule
     * @param season Season object with id and start_date
     * @param teams Array of team objects
     * @returns Array of match objects ready to be inserted into the database
     */
    async createTeamMatchesFromSchedule(season: { id: string; start_date: string }, teams: Team[]): Promise<UpcomingMatch[]> {
        try {
            const allTeamMatches: UpcomingMatch[] = [];
            
            // Fetch courses data
            const { data: coursesData, error: coursesError } = await this.supabase
                .from('courses')
                .select('id, name')
                .ilike('name', '%Heron Lakes%')
                .or('name.ilike.%Blue%,name.ilike.%Green%');
            
            if (coursesError) {
                console.error('Error fetching courses:', coursesError);
                throw coursesError;
            }
            
            // Generate the round-robin schedule
            const schedule = await this.generateRoundRobinSchedule(teams);
            
            // Find the green and blue courses
            const greenCourse = coursesData?.find(course => course.name.includes('Green'));
            const blueCourse = coursesData?.find(course => course.name.includes('Blue'));
            
            if (!greenCourse || !blueCourse) {
                throw new Error('Could not find both Green and Blue courses');
            }
            
            // Generate tee times for the week
            await this.generateTeeTimesForWeek();
            
            // Process each round in the schedule
            for (const [roundIndex, round] of schedule.entries()) {
                const monday = new Date(season.start_date);
                monday.setDate(monday.getDate() + roundIndex * 7);
                const weekNumber = roundIndex + 1;
                
                // Determine course and nine rotation based on the week number
                const useGreenCourse = weekNumber % 2 === 0;
                const course = useGreenCourse ? greenCourse : blueCourse;
                
                // Rotates every two weeks: Weeks 1-2 front, 3-4 back, etc.
                const isPositions1to3OnFront = Math.floor(roundIndex / 2) % 2 === 0;
                
                // Process each match in the round
                for (const match of round) {
                    try {
                        // Create the TeamMatch record in the 'matches' table
                        const createdTeamMatches = await this.createTeamMatches(
                            match.home.id,
                            match.away.id,
                            monday.toISOString().split('T')[0], // matchDate
                            course.id,   // courseId
                            course.name, // courseName
                            weekNumber,
                            season.id
                        );
                        
                        if (createdTeamMatches && createdTeamMatches.length > 0) {
                            allTeamMatches.push(...createdTeamMatches);
                            
                            // Create player matches for this team match
                            await this.createPlayerMatches(
                                match.home.id,
                                match.away.id,
                                monday.toISOString().split('T')[0],
                                course.id,
                                isPositions1to3OnFront,
                                weekNumber
                            );
                        }
                    } catch (error) {
                        console.error(`Error creating matches for ${match.home.name} vs ${match.away.name}:`, error);
                        // Continue with the next match even if one fails
                        continue;
                    }
                }
            }
            
            return allTeamMatches;
        } catch (error) {
            console.error('Error in createTeamMatchesFromSchedule:', error);
            throw error;
        }
    }
}