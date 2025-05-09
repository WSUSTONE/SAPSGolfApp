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
  const courses = ['Blue Course', 'Green Course'];
  
  // Generate the round-robin schedule
  const schedule = generateRoundRobinSchedule(teams);
  
  // Convert schedule to match objects
  schedule.forEach((roundMatches, roundIndex) => {
    const week = roundIndex + 1;
    const matchDate = new Date(season.start_date);
    matchDate.setDate(matchDate.getDate() + (week - 1) * 7); // One week apart
    
    roundMatches.forEach((matchup) => {
      const teeHour = 15 + Math.floor(Math.random() * 4); // 3pm to 6pm
      const teeMinute = Math.floor(Math.random() * 12) * 5; // 0, 5, 10, ..., 55
      
      matches.push({
        id: uuidv4(),
        date: matchDate.toISOString().split('T')[0],
        season_id: season.id,
        home_team_id: matchup.home.id,
        away_team_id: matchup.away.id,
        course: courses[Math.floor(Math.random() * courses.length)],
        tee_time: `${teeHour.toString().padStart(2, '0')}:${teeMinute.toString().padStart(2, '0')}`,
        status: 'scheduled',
        week_number: week
      });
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
