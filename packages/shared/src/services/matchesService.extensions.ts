import { Team } from '../types';

export type ScheduleCourseRotation = 'weekly' | 'per_match';

export interface GenerateRoundRobinOptions {
  courseRotation?: ScheduleCourseRotation;
  matchDayOfWeek?: number;
}

const clampDayOfWeek = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  const normalized = Math.trunc(value);
  if (normalized < 0) return 0;
  if (normalized > 6) return 6;
  return normalized;
};

const parseLocalDate = (dateString: string): Date => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (match) {
    const year = Number(match[1]);
    const monthIndex = Number(match[2]) - 1;
    const day = Number(match[3]);
    // Noon local avoids DST/UTC edge-case drift around midnight.
    return new Date(year, monthIndex, day, 12, 0, 0, 0);
  }

  const parsed = new Date(dateString);
  if (!Number.isNaN(parsed.getTime())) {
    parsed.setHours(12, 0, 0, 0);
  }
  return parsed;
};

const formatLocalDate = (value: Date): string => {
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, '0');
  const day = `${value.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getFirstMatchDateForWeekday = (seasonStart: Date, dayOfWeek: number): Date => {
  const firstMatchDate = new Date(seasonStart);
  const targetDay = clampDayOfWeek(dayOfWeek);
  const currentDay = firstMatchDate.getDay();
  const deltaDays = (targetDay - currentDay + 7) % 7;
  firstMatchDate.setDate(firstMatchDate.getDate() + deltaDays);
  return firstMatchDate;
};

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
  courseIds?: string | string[],
  options?: GenerateRoundRobinOptions
): any[] {
  const matches = [];
  const teamCount = teams.length;
  const courseRotation = options?.courseRotation || 'weekly';
  const seasonStartDate = parseLocalDate(season.start_date);
  const selectedMatchDayOfWeek = clampDayOfWeek(options?.matchDayOfWeek ?? seasonStartDate.getDay());
  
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
  const startDate = getFirstMatchDateForWeekday(seasonStartDate, selectedMatchDayOfWeek);
  let globalMatchIndex = 0;

  const getCourseId = (round: number, matchIndex: number): string | undefined => {
    if (courseIdArray.length === 0) return undefined;
    if (courseRotation === 'per_match') {
      return courseIdArray[matchIndex % courseIdArray.length];
    }
    return courseIdArray[round % courseIdArray.length];
  };
  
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
        date: formatLocalDate(roundDate),
        status: 'scheduled',
        week_number: round + 1
      };
      
      const courseId = getCourseId(round, globalMatchIndex);
      if (courseId) {
        matchData.course_id = courseId;
      }
      
      matches.push(matchData);
      globalMatchIndex += 1;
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
          date: formatLocalDate(roundDate),
          status: 'scheduled',
          week_number: round + 1
        };
        
        const courseId = getCourseId(round, globalMatchIndex);
        if (courseId) {
          matchData.course_id = courseId;
        }
        
        matches.push(matchData);
        globalMatchIndex += 1;
      }
    }
    
    // Rotate teams for next round (first team stays fixed)
    teamsCopy.push(teamsCopy.shift() as Team);
  }
  
  return matches;
}
