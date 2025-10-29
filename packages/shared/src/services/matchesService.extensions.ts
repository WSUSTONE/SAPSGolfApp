import { Team } from '../types';

/**
 * Helper function to generate a round-robin schedule
 * @param season The season to generate a schedule for
 * @param teams The teams in the season
 * @param courseIds Course ID(s) for matches - can be a single ID or array of IDs to alternate between
 * @returns Array of match objects
 */
export function generateRoundRobinSchedule(
  season: { id: string; start_date: string },
  teams: Team[],
  courseIds?: string | string[]
): any[] {
  const matches = [];
  const teamCount = teams.length;
  
  // Convert courseIds to array for easier handling
  const courseIdArray = courseIds 
    ? (Array.isArray(courseIds) ? courseIds : [courseIds])
    : [];
  
  // If odd number of teams, add a "bye" team
  const schedulingTeams = teamCount % 2 === 0 ? [...teams] : [...teams, { id: 'bye', name: 'BYE' }];
  const totalTeams = schedulingTeams.length;
  const totalRounds = totalTeams - 1;
  const matchesPerRound = totalTeams / 2;
  
  // Create a copy of teams array for rotation
  const teamsCopy = [...schedulingTeams];
  // First team stays fixed, others rotate
  const fixedTeam = teamsCopy.shift();
  
  // Start date for scheduling
  const startDate = new Date(season.start_date);
  
  // Generate rounds
  for (let round = 0; round < totalRounds; round++) {
    // Calculate week date (7 days per round)
    const roundDate = new Date(startDate);
    roundDate.setDate(startDate.getDate() + (round * 7));
    
    // Match the first team with the last team in the current rotation
    if (fixedTeam && teamsCopy[0] && fixedTeam.id !== 'bye' && teamsCopy[0].id !== 'bye') {
      const matchData: any = {
        season_id: season.id,
        home_team_id: round % 2 === 0 ? fixedTeam.id : teamsCopy[0].id,
        away_team_id: round % 2 === 0 ? teamsCopy[0].id : fixedTeam.id,
        date: roundDate.toISOString(),
        status: 'scheduled',
        week_number: round + 1
      };
      
      // Add course_id - alternate between courses if multiple provided
      if (courseIdArray.length > 0) {
        matchData.course_id = courseIdArray[round % courseIdArray.length];
      }
      
      matches.push(matchData);
    }
    
    // Match the rest of the teams
    for (let match = 1; match < matchesPerRound; match++) {
      const homeIdx = match;
      const awayIdx = totalTeams - 1 - match;
      
      if (teamsCopy[homeIdx] && teamsCopy[awayIdx] && 
          teamsCopy[homeIdx].id !== 'bye' && teamsCopy[awayIdx].id !== 'bye') {
        const matchData: any = {
          season_id: season.id,
          home_team_id: round % 2 === 0 ? teamsCopy[homeIdx].id : teamsCopy[awayIdx].id,
          away_team_id: round % 2 === 0 ? teamsCopy[awayIdx].id : teamsCopy[homeIdx].id,
          date: roundDate.toISOString(),
          status: 'scheduled',
          week_number: round + 1
        };
        
        // Add course_id - alternate between courses if multiple provided
        if (courseIdArray.length > 0) {
          matchData.course_id = courseIdArray[round % courseIdArray.length];
        }
        
        matches.push(matchData);
      }
    }
    
    // Rotate teams for next round (first team stays fixed)
    teamsCopy.push(teamsCopy.shift() as Team);
  }
  
  return matches;
}
