import { v4 as uuidv4 } from 'uuid';
import { supabase } from './supabaseClient';

// Types
interface Team {
  id: string;
  name: string;
  season_id: string;
  [key: string]: any;
}

interface Match {
  id: string;
  date: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course: string;
  tee_time: string;
  status: string;
  week_number: number;
  // Note: The database schema doesn't include metadata or comments fields
}

/**
 * Generates a round-robin schedule for teams
 * Using the "circle method" where one team stays fixed and others rotate
 * @param teams Array of team objects
 * @returns Array of matchups for each round
 */
export const generateRoundRobinSchedule = (teams: Team[]) => {
  // If odd number of teams, add a "bye" team
  const teamsCount = teams.length;
  const rounds = teamsCount - 1;
  const matchesPerRound = Math.floor(teamsCount / 2);
  
  // Create a copy of teams to work with
  let teamsCopy = [...teams];
  
  // If odd number of teams, add a dummy team for "bye" weeks
  if (teamsCount % 2 !== 0) {
    teamsCopy.push({ id: 'bye', name: 'BYE', season_id: teams[0].season_id });
  }
  
  const totalTeams = teamsCopy.length;
  const schedule: Array<Array<{home: Team, away: Team}>> = [];
  
  // Generate rounds
  for (let round = 0; round < totalTeams - 1; round++) {
    const roundMatches: Array<{home: Team, away: Team}> = [];
    
    // First team is fixed
    const firstTeam = teamsCopy[0];
    
    // Generate matches for this round
    for (let match = 0; match < totalTeams / 2; match++) {
      const homeTeamIndex = match;
      const awayTeamIndex = totalTeams - 1 - match;
      
      // Skip matches involving the "bye" team
      if (teamsCopy[homeTeamIndex].id !== 'bye' && teamsCopy[awayTeamIndex].id !== 'bye') {
        // Alternate home/away to ensure fairness
        if (round % 2 === 0) {
          roundMatches.push({
            home: teamsCopy[homeTeamIndex],
            away: teamsCopy[awayTeamIndex]
          });
        } else {
          roundMatches.push({
            home: teamsCopy[awayTeamIndex],
            away: teamsCopy[homeTeamIndex]
          });
        }
      }
    }
    
    schedule.push(roundMatches);
    
    // Rotate teams (except the first team)
    const teamsToRotate = teamsCopy.slice(1);
    teamsCopy = [
      teamsCopy[0],
      teamsToRotate[teamsToRotate.length - 1],
      ...teamsToRotate.slice(0, teamsToRotate.length - 1)
    ];
  }
  
  return schedule;
};

/**
 * Creates match objects from a round-robin schedule
 * @param season Season object with id and start_date
 * @param teams Array of team objects
 * @returns Array of match objects ready to be inserted into the database
 */
export const createMatchesFromSchedule = async (
  season: { id: string, start_date: string },
  teams: Team[]
): Promise<Match[]> => {
  const matches: Match[] = [];
  
  // Fetch Heron Lakes courses from the database
  const { data: coursesData, error: coursesError } = await supabase
    .from('courses')
    .select('id, name')
    .ilike('name', '%Heron Lakes%')
    .or('name.ilike.%Blue%,name.ilike.%Green%');
  
  if (coursesError) {
    console.error('Error fetching Heron Lakes courses:', coursesError);
    throw coursesError;
  }
  
  if (!coursesData || coursesData.length < 2) {
    console.error('Could not find both Heron Lakes courses (Blue and Green)');
    throw new Error('Could not find both Heron Lakes courses (Blue and Green)');
  }
  
  // Filter for Blue and Green courses
  const blueCourse = coursesData.find(course => course.name.toLowerCase().includes('blue'));
  const greenCourse = coursesData.find(course => course.name.toLowerCase().includes('green'));
  
  if (!blueCourse || !greenCourse) {
    console.error('Could not find both Blue and Green Heron Lakes courses');
    throw new Error('Could not find both Blue and Green Heron Lakes courses');
  }
  
  console.log(`Found Heron Lakes courses: ${blueCourse.name} and ${greenCourse.name}`);
  const courses = [blueCourse, greenCourse];
  
  // Generate the round-robin schedule
  const schedule = generateRoundRobinSchedule(teams);
  
  // Convert schedule to match objects
  schedule.forEach((roundMatches, roundIndex) => {
    const week = roundIndex + 1;
    
    // Calculate the first Monday of the season
    const seasonStartDate = new Date(season.start_date);
    const dayOfWeek = seasonStartDate.getDay(); // 0 is Sunday, 1 is Monday
    
    // Find the first Monday on or after the season start date
    const firstMonday = new Date(seasonStartDate);
    const daysToAdd = dayOfWeek === 1 ? 0 : (dayOfWeek === 0 ? 1 : 8 - dayOfWeek);
    firstMonday.setDate(firstMonday.getDate() + daysToAdd);
    
    // Calculate match date: first Monday + (week - 1) * 7 days
    const matchDate = new Date(firstMonday);
    matchDate.setDate(matchDate.getDate() + (week - 1) * 7); // One week apart (always Mondays)
    
    // Determine course and hole assignments based on the week number
    // Week 1: Blue Course (1-3 Front, 4-6 Back)
    // Week 2: Green Course (1-3 Front, 4-6 Back)
    // Week 3: Blue Course (1-3 Back, 4-6 Front)
    // Week 4: Green Course (1-3 Back, 4-6 Front)
    // And so on...
    
    const courseIndex = Math.floor((week - 1) / 2) % 2; // Alternates between 0 and 1 every two weeks
    const selectedCourse = courses[courseIndex];
    
    // Determine if ranks 1-3 play front or back 9
    // For weeks 1-2, ranks 1-3 play front; for weeks 3-4, they play back, and so on
    const isOddCourseRotation = Math.floor((week - 1) / 2) % 2 === 0;
    
    roundMatches.forEach((matchup) => {
      const teeHour = 15 + Math.floor(Math.random() * 4); // 3pm to 6pm
      const teeMinute = Math.floor(Math.random() * 12) * 5; // 0, 5, 10, ..., 55
      
      // Create match object with the determined course
      // Note: We're calculating the course rotation pattern here, but we can't store it in the database
      // since there's no appropriate field. We'll need to recalculate it when displaying match details.
      const ranks13Play = isOddCourseRotation ? 'front' : 'back';
      const ranks46Play = isOddCourseRotation ? 'back' : 'front';
      
      // Log the rotation information for reference
      console.log(`Week ${week}, ${selectedCourse.name}: Ranks 1-3 play ${ranks13Play} 9, Ranks 4-6 play ${ranks46Play} 9`);
      
      const match = {
        id: uuidv4(),
        date: matchDate.toISOString().split('T')[0],
        season_id: season.id,
        home_team_id: matchup.home.id,
        away_team_id: matchup.away.id,
        course: selectedCourse.name,
        tee_time: `${teeHour.toString().padStart(2, '0')}:${teeMinute.toString().padStart(2, '0')}`,
        status: 'scheduled',
        week_number: week
      };
      
      matches.push(match);
    });
  });
  
  return matches;
};

/**
 * Saves matches to the database
 * @param matches Array of match objects
 * @returns Result of the database operation
 */
export const saveMatchesToDatabase = async (matches: Match[]) => {
  const { data, error } = await supabase
    .from('matches')
    .insert(matches)
    .select();
  
  if (error) {
    console.error('Error creating matches:', error);
    throw error;
  }
  
  return data;
};

/**
 * Generates and saves a complete round-robin schedule for a season
 * @param season Season object with id and start_date
 * @param teams Array of team objects
 * @returns Array of created match objects
 */
export const generateAndSaveSchedule = async (
  season: { id: string, start_date: string },
  teams: Team[]
): Promise<Match[]> => {
  const matches = await createMatchesFromSchedule(season, teams);
  await saveMatchesToDatabase(matches);
  return matches;
};
