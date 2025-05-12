import { supabase } from './supabaseClient';
import { v4 as uuidv4 } from 'uuid';
import { generateRoundRobinSchedule } from './scheduleGenerator';

// Types
interface Player {
  id: string;
  name: string;
  email: string;
  phone: string;
  index: number;
  date_of_birth?: string;
  years_active?: number;
  created_at?: string;
  updated_at?: string;
}

interface Team {
  id: string;
  name: string;
  season_id: string;
  created_at?: string;
  updated_at?: string;
}

interface Season {
  id: string;
  name: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

interface TeamPlayer {
  id: string;
  team_id: string;
  player_id: string;
  rank: number;
  created_at?: string;
  updated_at?: string;
}

interface Tee {
  id: string;
  name: string;
  color: string;
  slope: number;
  rating: number;
  created_at?: string;
  updated_at?: string;
}

interface CourseData {
  id: string;
  course: string;
  tee_id: string;
  hole_number: number;
  par: number;
  yardage: number;
  stroke_index: number;
  created_at?: string;
  updated_at?: string;
}

interface Match {
  id: string;
  date: string;
  season_id: string;
  home_team_id: string;
  away_team_id: string;
  course: string;
  tee_time: string;
  status: 'scheduled' | 'in_progress' | 'completed';
  week_number: number;
  created_at?: string;
  updated_at?: string;
}

interface PlayerMatch {
  id: string;
  match_id: string;
  player_id: string;
  opponent_id: string;
  points: number;
  gross_score: number;
  net_score: number;
  opponent_gross_score?: number; // Opponent's gross score
  opponent_net_score?: number; // Opponent's net score
  opponent_points?: number; // Opponent's points
  nine_played: 'front' | 'back'; // Track which 9 holes are being played
  tee_id?: string; // Reference to the tee this player is using
  created_at?: string;
  updated_at?: string;
}

// Helper functions
const randomIndex = (min: number, max: number): number => {
  return parseFloat((Math.random() * (max - min) + min).toFixed(1));
};

const randomPhone = (): string => {
  return `(${Math.floor(Math.random() * 900) + 100}) ${Math.floor(Math.random() * 900) + 100}-${Math.floor(Math.random() * 9000) + 1000}`;
};

const randomBirthDate = (): string => {
  const start = new Date(1960, 0, 1);
  const end = new Date(1995, 0, 1);
  const date = new Date(start.getTime() + Math.random() * (end.getTime() - start.getTime()));
  return date.toISOString().split('T')[0];
};

const randomYearsActive = (): number => {
  return Math.floor(Math.random() * 20) + 1;
};

const generateRandomPlayers = (count: number): Player[] => {
  const firstNames = ['John', 'Mike', 'David', 'Robert', 'James', 'William', 'Richard', 'Thomas', 'Charles', 'Daniel', 'Matthew', 'Anthony', 'Mark', 'Donald', 'Steven', 'Paul', 'Andrew', 'Joshua', 'Kenneth', 'Kevin', 'Brian', 'George', 'Timothy', 'Ronald', 'Jason', 'Edward', 'Jeffrey', 'Ryan', 'Jacob', 'Gary', 'Nicholas', 'Eric', 'Jonathan', 'Stephen', 'Larry', 'Justin', 'Scott', 'Brandon', 'Benjamin', 'Samuel', 'Gregory', 'Alexander', 'Patrick', 'Frank', 'Raymond', 'Jack'];
  const lastNames = ['Smith', 'Johnson', 'Williams', 'Jones', 'Brown', 'Davis', 'Miller', 'Wilson', 'Moore', 'Taylor', 'Anderson', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Garcia', 'Martinez', 'Robinson', 'Clark', 'Rodriguez', 'Lewis', 'Lee', 'Walker', 'Hall', 'Allen', 'Young', 'Hernandez', 'King', 'Wright', 'Lopez', 'Hill', 'Scott', 'Green', 'Adams', 'Baker', 'Gonzalez', 'Nelson', 'Carter', 'Mitchell', 'Perez', 'Roberts', 'Turner', 'Phillips', 'Campbell'];

  const players: Player[] = [];

  for (let i = 0; i < count; i++) {
    const firstName = firstNames[Math.floor(Math.random() * firstNames.length)];
    const lastName = lastNames[Math.floor(Math.random() * lastNames.length)];
    let name = `${firstName} ${lastName}`;
    // Only skip prefix for Juston Morgan
    if (name !== 'Juston Morgan') {
      name = `[test] ${name}`;
    }
    const email = `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`;

    players.push({
      id: uuidv4(),
      name,
      email,
      phone: randomPhone(),
      index: randomIndex(5, 25),
      date_of_birth: randomBirthDate(),
      years_active: randomYearsActive()
    });
  }

  return players;
};

const createSeason = async (): Promise<Season> => {
  const currentYear = new Date().getFullYear();
  const season: Season = {
    id: uuidv4(),
    name: `SAPS ${currentYear} Summer Season`,
    start_date: `${currentYear}-05-01`,
    end_date: `${currentYear}-09-30`,
    is_active: true
  };

  const { data, error } = await supabase
    .from('seasons')
    .insert(season)
    .select()
    .single();

  if (error) {
    console.error('Error creating season:', error);
    throw error;
  }

  console.log('Season created:', data);
  return data as Season;
};

const createTeams = async (seasonId: string, count: number): Promise<Team[]> => {
  // More diverse golf-themed team names
  const teamNames = [
    'Fairway Fighters', 'Green Machines', 'Bunker Busters', 'Putting Pirates', 
    'Slice Masters', 'Hook Heroes', 'Divot Diggers', 'Birdie Bandits',
    'Sand Trappers', 'Par Breakers', 'Eagle Hunters', 'Mulligan Masters',
    'Rough Riders', 'Tee Titans', 'Approach Artists', 'Wedge Warriors',
    'Driver Demons', 'Putter Pros', 'Hazard Handlers', 'Chip Champions'
  ];
  
  // Shuffle the team names for randomness
  const shuffledNames = [...teamNames].sort(() => Math.random() - 0.5);
  const teams: Team[] = [];

  for (let i = 0; i < count; i++) {
    teams.push({
      id: uuidv4(),
      name: shuffledNames[i % shuffledNames.length],
      season_id: seasonId
    });
  }

  const { data, error } = await supabase
    .from('teams')
    .insert(teams)
    .select();

  if (error) {
    console.error('Error creating teams:', error);
    throw error;
  }

  console.log('Teams created:', data);
  return data as Team[];
};

const createPlayers = async (count: number): Promise<Player[]> => {
  const players = generateRandomPlayers(count);

  const { data, error } = await supabase
    .from('players')
    .insert(players)
    .select();

  if (error) {
    console.error('Error creating players:', error);
    throw error;
  }

  console.log('Players created:', data);
  return data as Player[];
};

// Overload assignPlayersToTeams to accept either a number or an array for playersPerTeam
const assignPlayersToTeams = async (teams: Team[], players: Player[], playersPerTeam: number | number[]): Promise<TeamPlayer[]> => {
  const teamPlayers: TeamPlayer[] = [];
  let playerIndex = 0;

  // First, try to find Juston Morgan in the players list
  const justonMorgan = players.find(p => p.name === 'Juston Morgan');
  let justonAssigned = false;

  for (let tIdx = 0; tIdx < teams.length; tIdx++) {
    const team = teams[tIdx];
    // Determine number of players for this team
    let numPlayers = Array.isArray(playersPerTeam) ? playersPerTeam[tIdx] : playersPerTeam;
    for (let rank = 1; rank <= numPlayers; rank++) {
      if (!justonAssigned && justonMorgan) {
        teamPlayers.push({
          id: uuidv4(),
          team_id: team.id,
          player_id: justonMorgan.id,
          rank
        });
        justonAssigned = true;
        continue;
      }
      // Skip Juston Morgan if he is in the players list
      while (playerIndex < players.length && players[playerIndex].name === 'Juston Morgan') {
        playerIndex++;
      }
      if (playerIndex < players.length) {
        teamPlayers.push({
          id: uuidv4(),
          team_id: team.id,
          player_id: players[playerIndex].id,
          rank
        });
        playerIndex++;
      }
    }
  }

  const { data, error } = await supabase
    .from('team_players')
    .insert(teamPlayers)
    .select();

  if (error) {
    console.error('Error assigning players to teams:', error);
    throw error;
  }

  console.log('Players assigned to teams:', data);
  return data as TeamPlayer[];
};

const createMatches = async (season: Season, teams: Team[]): Promise<Match[]> => {
  const matches: Match[] = [];
  const courses = ['Blue Course', 'Green Course'];
  
  // Calculate season length in weeks
  const startDate = new Date(season.start_date);
  const endDate = new Date(season.end_date);
  
  // Calculate the number of weeks in the season
  const seasonWeeks = Math.floor((endDate.getTime() - startDate.getTime()) / (7 * 24 * 60 * 60 * 1000));
  console.log(`Season length: ${seasonWeeks} weeks`);
  
  // Generate a proper round-robin schedule
  const roundRobinSchedule = generateRoundRobinSchedule(teams);
  
  // Calculate how many full round-robins we can fit in the season
  const matchesPerRoundRobin = roundRobinSchedule.reduce((total, round) => total + round.length, 0);
  const totalMatchesNeeded = seasonWeeks;
  
  // Create a schedule that repeats the round-robin as needed to fill the season
  const fullSchedule: Array<{home: Team, away: Team}> = [];
  
  // Flatten the round-robin schedule into a single array of matchups
  const allMatchups = roundRobinSchedule.flatMap(round => round);
  
  // Fill the schedule with matchups, repeating as necessary
  for (let i = 0; i < totalMatchesNeeded; i++) {
    const matchupIndex = i % allMatchups.length;
    fullSchedule.push(allMatchups[matchupIndex]);
  }
  
  // Schedule matches on Mondays between 3:00pm and 5:30pm at 10-minute intervals
  fullSchedule.forEach((matchup, index) => {
    // Find the first Monday of the season
    const matchDate = new Date(season.start_date);
    const dayOfWeek = matchDate.getDay(); // 0 = Sunday, 1 = Monday, ...
    const daysUntilMonday = (dayOfWeek === 1) ? 0 : (8 - dayOfWeek) % 7;
    matchDate.setDate(matchDate.getDate() + daysUntilMonday); // Move to first Monday
    
    // Add weeks based on the match index
    matchDate.setDate(matchDate.getDate() + (index * 7));
    
    // Calculate tee time (3:00pm to 5:30pm in 10-minute intervals)
    // 3:00pm = 15:00, 5:30pm = 17:30
    // Total range is 150 minutes, with 10-minute intervals = 16 possible slots
    const minutesAfter3pm = (index % 16) * 10;
    const teeHour = 15 + Math.floor(minutesAfter3pm / 60);
    const teeMinute = minutesAfter3pm % 60;
    
    // Alternate courses based on week number
    const courseIndex = Math.floor(index / teams.length) % courses.length;
    
    matches.push({
      id: uuidv4(),
      date: matchDate.toISOString().split('T')[0],
      season_id: season.id,
      home_team_id: matchup.home.id,
      away_team_id: matchup.away.id,
      course: courses[courseIndex],
      tee_time: `${teeHour.toString().padStart(2, '0')}:${teeMinute.toString().padStart(2, '0')}`,
      status: 'scheduled',
      week_number: index + 1
    });
  });

  const { data, error } = await supabase
    .from('matches')
    .insert(matches)
    .select();

  if (error) {
    console.error('Error creating matches:', error);
    throw error;
  }

  console.log('Matches created:', data);
  return data as Match[];
};

// Function to fetch and return all existing course data from the database
const createCourseData = async () => {
  try {
    // Fetch all existing course_data
    const { data: courseData, error } = await supabase
      .from('course_data')
      .select('*');

    if (error) {
      console.error('Error fetching course data:', error);
      throw error;
    }

    if (!courseData || courseData.length === 0) {
      throw new Error('No course data found in the database');
    }

    console.log('Fetched existing course data:', courseData.length, 'holes');
    return courseData;
  } catch (error) {
    console.error('Error fetching course data:', error);
    throw error;
  }
};

// Function to generate test players
export const generateTestPlayers = async (count: number) => {
  try {
    console.log(`Starting test player generation for ${count} players...`);
    
    // Create random players
    const players = await createPlayers(count);
    
    console.log('Test player generation completed successfully!');
    return { success: true, message: `${count} test players generated successfully`, players };
  } catch (error) {
    console.error('Error generating test players:', error);
    return { success: false, message: 'Error generating test players', error };
  }
};

// Function to generate teams and assign players
export const generateTeams = async (teamCount: number, autoGeneratePlayers: boolean = false) => {
  try {
    console.log(`Starting team generation for ${teamCount} teams...`);
    
    // Check if we have an active season
    const { data: activeSeason, error: seasonError } = await supabase
      .from('seasons')
      .select('*')
      .eq('is_active', true)
      .single();
    
    if (seasonError && seasonError.code !== 'PGRST116') { // PGRST116 is "not found"
      throw seasonError;
    }
    
    // Create a season if none exists
    const season = activeSeason || await createSeason();
    
    // Create teams
    const teams = await createTeams(season.id, teamCount);
    
    // Get existing players from database who don't have [test] in their name
    const { data: existingPlayers, error: playersError } = await supabase
      .from('players')
      .select('*')
      .not('name', 'ilike', '%[test]%')
      .order('name');
    
    if (playersError) {
      throw playersError;
    }
    
    // Get all players including test players if needed
    let allPlayers = existingPlayers || [];
    
    // If we don't have enough players and autoGeneratePlayers is true, create more
    const playersNeeded = teamCount * 6; // Assuming 6 players per team
    if (autoGeneratePlayers && allPlayers.length < playersNeeded) {
      const additionalPlayersNeeded = playersNeeded - allPlayers.length;
      console.log(`Not enough players, generating ${additionalPlayersNeeded} more test players...`);
      
      // Get existing test players
      const { data: testPlayers, error: testPlayersError } = await supabase
        .from('players')
        .select('*')
        .ilike('name', '%[test]%')
        .order('name');
      
      if (testPlayersError) {
        throw testPlayersError;
      }
      
      // Add test players to our pool
      allPlayers = [...allPlayers, ...(testPlayers || [])];
      
      // If we still need more players, generate them
      if (allPlayers.length < playersNeeded) {
        const morePlayersNeeded = playersNeeded - allPlayers.length;
        const newPlayers = await createPlayers(morePlayersNeeded);
        allPlayers = [...allPlayers, ...newPlayers];
      }
    }
    
    // Shuffle the players to randomize team assignments
    // But prioritize real players (those without [test] in name)
    const realPlayers = allPlayers.filter(p => !p.name.includes('[test]'));
    const testPlayers = allPlayers.filter(p => p.name.includes('[test]'));
    
    // Shuffle both arrays
    const shuffledRealPlayers = [...realPlayers].sort(() => Math.random() - 0.5);
    const shuffledTestPlayers = [...testPlayers].sort(() => Math.random() - 0.5);
    
    // Combine them with real players first
    const shuffledPlayers = [...shuffledRealPlayers, ...shuffledTestPlayers];
    
    // Calculate how many players per team
    const playersPerTeam: number[] = [];
    for (let i = 0; i < teamCount; i++) {
      playersPerTeam.push(Math.min(6, Math.floor(shuffledPlayers.length / teamCount)));
    }
    
    // Distribute any remaining players
    let remainingPlayers = shuffledPlayers.length - (playersPerTeam.reduce((a, b) => a + b, 0));
    let teamIndex = 0;
    while (remainingPlayers > 0 && teamIndex < teamCount) {
      if (playersPerTeam[teamIndex] < 6) { // Max 6 players per team
        playersPerTeam[teamIndex]++;
        remainingPlayers--;
      }
      teamIndex = (teamIndex + 1) % teamCount;
    }
    
    // Assign players to teams
    await assignPlayersToTeams(teams, shuffledPlayers, playersPerTeam);
    
    // Calculate weeks needed for round-robin (n-1 where n is number of teams)
    const weeksNeeded = teams.length - 1;
    console.log(`Creating ${weeksNeeded} weeks of matches for round-robin schedule`);
    
    // Create matches for a single round-robin (each team plays each other once)
    await createMatches(season, teams);
    
    console.log('Team generation completed successfully!');
    return { 
      success: true, 
      message: `${teamCount} teams generated successfully with ${shuffledPlayers.length} players assigned`, 
      teams,
      playersUsed: shuffledPlayers.length
    };
  } catch (error) {
    console.error('Error generating teams:', error);
    return { success: false, message: 'Error generating teams', error };
  }
};

// Legacy function for backward compatibility
export const generateTestData = async () => {
  try {
    console.log('Starting legacy test data generation...');
    
    // Create course data for each tee
    await createCourseData();
    
    // Create a season
    const season = await createSeason();
    
    // Create 4 teams
    const teams = await createTeams(season.id, 4);
    
    // Create 22 players (3x6 + 4)
    const players = await createPlayers(22);
    
    // Assign 6 players to each of the first 3 teams, 4 to the last team
    await assignPlayersToTeams(
      teams,
      players,
      [6, 6, 6, 4] // custom distribution
    );
    
    // Calculate weeks needed for round-robin (n-1 where n is number of teams)
    const weeksNeeded = teams.length - 1;
    console.log(`Creating ${weeksNeeded} weeks of matches for round-robin schedule`);
    
    // Create matches for a single round-robin (each team plays each other once)
    await createMatches(season, teams);
    
    console.log('Test data generation completed successfully!');
    return { success: true, message: 'Test data generated successfully' };
  } catch (error) {
    console.error('Error generating test data:', error);
    return { success: false, message: 'Error generating test data', error };
  }
};

// Function to determine the appropriate tee for a player based on rank and age
const determinePlayerTee = async (player: any, rank: number) => {
  // Fetch available tees
  const { data: tees, error: teesError } = await supabase
    .from('tees')
    .select('*');
  
  if (teesError) {
    console.error('Error fetching tees:', teesError);
    throw teesError;
  }
  
  if (!tees || tees.length === 0) {
    throw new Error('No tees found in the database');
  }
  
  // Find tee IDs by name
  const blueTee = tees.find(t => t.name === 'Blue');
  const whiteTee = tees.find(t => t.name === 'White');
  const yellowTee = tees.find(t => t.name === 'Yellow');

  // Calculate player age from date_of_birth
  let playerAge = 0;
  if (player.date_of_birth) {
    const dob = new Date(player.date_of_birth);
    const now = new Date();
    playerAge = now.getFullYear() - dob.getFullYear();
    const m = now.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
      playerAge--;
    }
  }

  // Tee selection rules:
  // 1. Anyone over 70 plays yellow tees
  // 2. Anyone over 60 plays white tees
  // 3. Otherwise, ranked 1-3 play blue, 4-6 play white
  if (playerAge > 70 && yellowTee) {
    return yellowTee.id;
  } else if (playerAge > 60 && whiteTee) {
    return whiteTee.id;
  } else if (rank >= 1 && rank <= 3 && blueTee) {
    return blueTee.id;
  } else if (rank >= 4 && rank <= 6 && whiteTee) {
    return whiteTee.id;
  } else if (blueTee) {
    // Fallback to blue tee if nothing else matches
    return blueTee.id;
  } else {
    // As a last resort, return the first tee
    return tees[0].id;
  }
};

// Function to simulate match results for testing
export const simulateMatchResults = async (weekNumber?: number) => {
  try {
    // First, get all available courses from the database
    const { data: availableCourseData, error: coursesError } = await supabase
      .from('course_data')
      .select('course, hole_number, par, stroke_index, yardage')
      .order('course, hole_number');
    
    if (coursesError) {
      console.error('Error fetching available courses:', coursesError);
      throw coursesError;
    }
    
    // Group course data by course name
    const courseDataByName: Record<string, any[]> = {};
    availableCourseData?.forEach(hole => {
      if (!courseDataByName[hole.course]) {
        courseDataByName[hole.course] = [];
      }
      courseDataByName[hole.course].push(hole);
    });
    
    // Get unique course names
    const availableCourses = Object.keys(courseDataByName);
    console.log('Available courses in database:', availableCourses);
    
    // Create a course mapping function
    const mapCourseToAvailable = (courseName: string) => {
      // If exact match exists, use it
      if (availableCourses.includes(courseName)) {
        return courseName;
      }
      
      // Try to find a similar course name
      console.log(`Course '${courseName}' not found, looking for alternatives...`);
      
      // For Heron Lakes courses
      if (courseName.includes('Heron')) {
        const heronCourses = availableCourses.filter(c => c.includes('Heron'));
        if (heronCourses.length > 0) {
          console.log(`Using '${heronCourses[0]}' instead of '${courseName}'`);
          return heronCourses[0];
        }
      }
      
      // For Blue Course
      if (courseName.includes('Blue')) {
        const blueCourses = availableCourses.filter(c => c.includes('Blue'));
        if (blueCourses.length > 0) {
          console.log(`Using '${blueCourses[0]}' instead of '${courseName}'`);
          return blueCourses[0];
        }
      }
      
      // For Green Course
      if (courseName.includes('Green')) {
        const greenCourses = availableCourses.filter(c => c.includes('Green'));
        if (greenCourses.length > 0) {
          console.log(`Using '${greenCourses[0]}' instead of '${courseName}'`);
          return greenCourses[0];
        }
      }
      
      // Last resort: use the first available course
      if (availableCourses.length > 0) {
        console.log(`Using '${availableCourses[0]}' as fallback for '${courseName}'`);
        return availableCourses[0];
      }
      
      // If we somehow have no courses at all, create a default course
      console.log('No courses found in database, creating a default course');
      return 'Default Course';
    };
    
    // Get scheduled matches for the specified week or the earliest scheduled week
    let query = supabase
      .from('matches')
      .select('*, home_team:home_team_id(name), away_team:away_team_id(name)')
      .eq('status', 'scheduled')
      .order('week_number', { ascending: true });
    
    if (weekNumber) {
      // If a specific week is requested, filter by that week
      query = query.eq('week_number', weekNumber);
    } else {
      // Otherwise, get the earliest scheduled week
      const { data: earliestMatch, error: earliestError } = await supabase
        .from('matches')
        .select('week_number')
        .eq('status', 'scheduled')
        .order('week_number', { ascending: true })
        .limit(1);
      
      if (earliestError) throw earliestError;
      if (earliestMatch && earliestMatch.length > 0) {
        weekNumber = earliestMatch[0].week_number;
        query = query.eq('week_number', weekNumber);
      }
    }
    
    // Execute the query
    const { data: matches, error: matchesError } = await query;
    
    if (matchesError) throw matchesError;
    if (!matches || matches.length === 0) {
      return { success: true, message: 'No scheduled matches to simulate' };
    }
    
    for (const match of matches) {
      // Get players from both teams
      const { data: homeTeamPlayers, error: homeError } = await supabase
        .from('team_players')
        .select('*, players(*)')
        .eq('team_id', match.home_team_id)
        .order('rank');
      
      const { data: awayTeamPlayers, error: awayError } = await supabase
        .from('team_players')
        .select('*, players(*)')
        .eq('team_id', match.away_team_id)
        .order('rank');
      
      if (homeError || awayError) throw homeError || awayError;
      
      // Map the match course to an available course
      const mappedCourseName = mapCourseToAvailable(match.course);
      console.log(`Match course: ${match.course} -> Mapped to: ${mappedCourseName}`);
      
      // Get the course data for this match
      let courseData = courseDataByName[mappedCourseName] || [];
      
      // If we don't have course data for some reason, create a default course
      if (courseData.length === 0) {
        console.log('Creating default course data for simulation');
        courseData = Array.from({ length: 18 }, (_, i) => ({
          course: 'Default Course',
          hole_number: i + 1,
          par: i % 3 === 0 ? 3 : (i % 3 === 1 ? 4 : 5), // Mix of par 3, 4, and 5 holes
          stroke_index: i + 1,
          yardage: i % 3 === 0 ? 180 : (i % 3 === 1 ? 380 : 520) // Reasonable yardages
        }));
      }
      
      // Create player matches with simulated results
      const playerMatches: PlayerMatch[] = [];
      
      for (let i = 0; i < Math.min(homeTeamPlayers!.length, awayTeamPlayers!.length); i++) {
        const homePlayer = homeTeamPlayers![i];
        const awayPlayer = awayTeamPlayers![i];
        
        // Determine if we're playing front 9 or back 9 based on the week number
        // Week 1: Blue Course (1-3 Front, 4-6 Back)
        // Week 2: Green Course (1-3 Front, 4-6 Back)
        // Week 3: Blue Course (1-3 Back, 4-6 Front)
        // Week 4: Green Course (1-3 Back, 4-6 Front)
        const isOddCourseRotation = Math.floor((match.week_number - 1) / 2) % 2 === 0;
        
        // Determine which 9 holes to play based on player rank and week number
        const homeRank = homePlayer.rank;
        const playFront9 = (homeRank <= 3 && isOddCourseRotation) || (homeRank > 3 && !isOddCourseRotation);
        
        // Filter course data to get only the 9 holes we're playing (front or back 9)
        const holes = courseData.filter(hole => 
          playFront9 ? (hole.hole_number <= 9) : (hole.hole_number > 9 && hole.hole_number <= 18)
        );
        
        // If we're playing back 9, adjust hole numbers to be 1-9 for easier processing
        if (!playFront9) {
          holes.forEach((hole, index) => {
            hole.hole_number = index + 1;
          });
        }
        
        // Determine tees for each player based on their rank and age
        const homeTeeId = await determinePlayerTee(homePlayer.players, homePlayer.rank);
        const awayTeeId = await determinePlayerTee(awayPlayer.players, awayPlayer.rank);
        
        // Fetch tee data to get slope ratings
        const { data: homeTee, error: homeTeeError } = await supabase
          .from('tees')
          .select('*')
          .eq('id', homeTeeId)
          .single();
        
        const { data: awayTee, error: awayTeeError } = await supabase
          .from('tees')
          .select('*')
          .eq('id', awayTeeId)
          .single();
        
        if (homeTeeError || awayTeeError) {
          console.error('Error fetching tee data:', homeTeeError || awayTeeError);
          throw homeTeeError || awayTeeError;
        }
        
        // Calculate total par for the 9 holes
        const totalPar = holes.reduce((sum, hole) => sum + hole.par, 0);
        
        // Calculate course rating for the 9 holes (assuming course rating is proportional to par)
        // This is a simplification - ideally we would have the actual 9-hole course rating
        const homeCourseRating = (homeTee.rating / 18) * 9;
        const awayCourseRating = (awayTee.rating / 18) * 9;
        
        // Calculate handicap for each player using the proper formula for 9 holes:
        // (Handicap Index × (Slope Rating ÷ 113) × (9 ÷ 18)) + (9-hole Course Rating - 9-hole par)
        const homeHandicap = Math.round(
          (homePlayer.players.index * (homeTee.slope / 113) * (9 / 18)) + 
          (homeCourseRating - totalPar)
        );
        
        const awayHandicap = Math.round(
          (awayPlayer.players.index * (awayTee.slope / 113) * (9 / 18)) + 
          (awayCourseRating - totalPar)
        );
        
        // Generate hole-by-hole scores
        const homeHoleScores: any[] = [];
        const awayHoleScores: any[] = [];
        let homeGrossTotal = 0;
        let awayGrossTotal = 0;
        let homeNetTotal = 0;
        let awayNetTotal = 0;
        let homeHolePoints = 0;
        let awayHolePoints = 0;
        
        // Simulate scores for each hole and calculate points
        for (const hole of holes) {
          // Calculate strokes received for this hole
          // In match play, strokes are given based on the hole's stroke index
          // If a player's handicap is >= the stroke index, they get a stroke
          // If handicap is >= stroke index + 18, they get 2 strokes, etc.
          const homeStrokesReceived = Math.floor(homeHandicap / 18) + (homeHandicap % 18 >= hole.stroke_index ? 1 : 0);
          const awayStrokesReceived = Math.floor(awayHandicap / 18) + (awayHandicap % 18 >= hole.stroke_index ? 1 : 0);
          
          // Generate more realistic gross scores based on player handicap
          // Better players (lower index) will score closer to par
          // For a 9-hole round, the expected score is roughly par + (handicap/2)
          // We'll add some randomness around that expected score
          
          // Calculate expected score relative to par based on handicap
          // For 9-hole matches, we want more realistic scores
          // Lower index players should score closer to par
          
          // For scratch players (index 0-5), expect scores around par to par+1
          // For mid handicap (index 6-15), expect scores around par+1 to par+2
          // For high handicap (index 16+), expect scores around par+2 to par+3
          
          // Home player expected score
          let homeExpectedOverPar = 0;
          if (homePlayer.players.index <= 5) {
            homeExpectedOverPar = Math.floor(Math.random() * 2); // 0 or 1 over par
          } else if (homePlayer.players.index <= 15) {
            homeExpectedOverPar = 1 + Math.floor(Math.random() * 2); // 1 or 2 over par
          } else {
            homeExpectedOverPar = 2 + Math.floor(Math.random() * 2); // 2 or 3 over par
          }
          
          // Away player expected score
          let awayExpectedOverPar = 0;
          if (awayPlayer.players.index <= 5) {
            awayExpectedOverPar = Math.floor(Math.random() * 2); // 0 or 1 over par
          } else if (awayPlayer.players.index <= 15) {
            awayExpectedOverPar = 1 + Math.floor(Math.random() * 2); // 1 or 2 over par
          } else {
            awayExpectedOverPar = 2 + Math.floor(Math.random() * 2); // 2 or 3 over par
          }
          
          // Generate random gross scores with more variance for higher handicaps
          // Lower handicap players will be more consistent
          const homeVariance = Math.max(1, Math.min(3, Math.floor(homePlayer.players.index / 10)));
          const awayVariance = Math.max(1, Math.min(3, Math.floor(awayPlayer.players.index / 10)));
          
          // Generate initial gross scores (ensure they're positive and realistic)
          let homeGross = Math.max(1, hole.par + homeExpectedOverPar + Math.floor(Math.random() * (homeVariance * 2 + 1)) - homeVariance);
          let awayGross = Math.max(1, hole.par + awayExpectedOverPar + Math.floor(Math.random() * (awayVariance * 2 + 1)) - awayVariance);
          
          // Calculate net double bogey maximum score (par + 2 + strokes received)
          // This is the maximum score that counts for handicap purposes
          const homeNetDoubleBogie = hole.par + 2 + homeStrokesReceived;
          const awayNetDoubleBogie = hole.par + 2 + awayStrokesReceived;
          
          // Cap scores at net double bogey
          // If the net score (gross - strokes received) would be higher than net double bogey,
          // then cap the gross score at the net double bogey max
          if (homeGross - homeStrokesReceived > hole.par + 2) {
            homeGross = homeNetDoubleBogie;
          }
          
          if (awayGross - awayStrokesReceived > hole.par + 2) {
            awayGross = awayNetDoubleBogie;
          }
          
          // No need to recalculate strokes received here as they are already calculated above
          
          // Calculate net scores
          const homeNet = homeGross - homeStrokesReceived;
          const awayNet = awayGross - awayStrokesReceived;
          
          // Track totals
          homeGrossTotal += homeGross;
          awayGrossTotal += awayGross;
          homeNetTotal += homeNet;
          awayNetTotal += awayNet;
          
          // Determine points for this hole (1 point per hole, 0.5 each for ties)
          if (homeNet < awayNet) {
            homeHolePoints += 1;
          } else if (awayNet < homeNet) {
            awayHolePoints += 1;
          } else {
            homeHolePoints += 0.5;
            awayHolePoints += 0.5;
          }
          
          // Store the hole scores
          homeHoleScores.push({
            hole_number: hole.hole_number,
            gross_score: homeGross,
            net_score: homeNet,
            strokes_received: homeStrokesReceived
          });
          
          awayHoleScores.push({
            hole_number: hole.hole_number,
            gross_score: awayGross,
            net_score: awayNet,
            strokes_received: awayStrokesReceived
          });
        }
        
        // Calculate overall low net points (3 points, or 1.5 each for ties)
        let homeOverallPoints = 0;
        let awayOverallPoints = 0;
        
        if (homeNetTotal < awayNetTotal) {
          homeOverallPoints = 3;
        } else if (awayNetTotal < homeNetTotal) {
          awayOverallPoints = 3;
        } else {
          homeOverallPoints = 1.5;
          awayOverallPoints = 1.5;
        }
        
        // For 9-hole matches, we have 9 points for holes (1 point per hole) and 3 points for overall
        // So the total should be exactly 12 points
        
        // Ensure hole points add up to 9 (this should already be the case if the logic is correct)
        const totalHolePoints = homeHolePoints + awayHolePoints;
        if (totalHolePoints !== 9) {
          console.warn(`Total hole points (${totalHolePoints}) does not equal 9. Adjusting...`);
          const holeAdjustment = (9 - totalHolePoints) / 2;
          homeHolePoints += holeAdjustment;
          awayHolePoints += holeAdjustment;
        }
        
        // Ensure overall points add up to 3 (this should already be the case if the logic is correct)
        const totalOverallPoints = homeOverallPoints + awayOverallPoints;
        if (totalOverallPoints !== 3) {
          console.warn(`Total overall points (${totalOverallPoints}) does not equal 3. Adjusting...`);
          const overallAdjustment = (3 - totalOverallPoints) / 2;
          homeOverallPoints += overallAdjustment;
          awayOverallPoints += overallAdjustment;
        }
        
        // Calculate total points (hole points + overall points)
        let homePoints = homeHolePoints + homeOverallPoints;
        let awayPoints = awayHolePoints + awayOverallPoints;
        
        // Final check to ensure total points equals 12
        if (Math.abs((homePoints + awayPoints) - 12) > 0.01) {
          console.warn(`Total points (${homePoints + awayPoints}) does not equal 12. Performing final adjustment...`);
          const adjustment = (12 - (homePoints + awayPoints)) / 2;
          homePoints += adjustment;
          awayPoints += adjustment;
        }
        
        console.log(`Match ${match.id} - Home player ${homePlayer.player_id} score: ${homeGrossTotal} gross, ${homeNetTotal} net, ${homePoints} points`);
        console.log(`Match ${match.id} - Away player ${awayPlayer.player_id} score: ${awayGrossTotal} gross, ${awayNetTotal} net, ${awayPoints} points`);
        
        // Validate scores before adding to player_matches
        // Ensure gross scores are positive and reasonable for 9 holes (between 30-65)
        const validHomeGross = Math.max(30, Math.min(65, homeGrossTotal));
        const validAwayGross = Math.max(30, Math.min(65, awayGrossTotal));
        
        // Ensure net scores are positive and reasonable (between 25-55)
        const validHomeNet = Math.max(25, Math.min(55, homeNetTotal));
        const validAwayNet = Math.max(25, Math.min(55, awayNetTotal));
        
        // Add home player match with nine_played information and opponent data
        playerMatches.push({
          id: uuidv4(),
          match_id: match.id,
          player_id: homePlayer.player_id,
          opponent_id: awayPlayer.player_id,
          points: homePoints,
          gross_score: validHomeGross,
          net_score: validHomeNet,
          opponent_gross_score: validAwayGross,
          opponent_net_score: validAwayNet,
          opponent_points: awayPoints,
          tee_id: homeTee.id,
          nine_played: playFront9 ? 'front' : 'back' // Add which 9 holes are being played
        });
        
        // Add away player match with nine_played information and opponent data
        playerMatches.push({
          id: uuidv4(),
          match_id: match.id,
          player_id: awayPlayer.player_id,
          opponent_id: homePlayer.player_id,
          points: awayPoints,
          gross_score: validAwayGross,
          net_score: validAwayNet,
          opponent_gross_score: validHomeGross,
          opponent_net_score: validHomeNet,
          opponent_points: homePoints,
          tee_id: awayTee.id,
          nine_played: playFront9 ? 'front' : 'back' // Add which 9 holes are being played
        });
      }
      
      // Insert player matches
      const { error: playerMatchError } = await supabase
        .from('player_matches')
        .insert(playerMatches);
      
      if (playerMatchError) throw playerMatchError;
      
      // Update match status to completed
      console.log(`Updating match ${match.id} status to completed`);
      
      // First check the current status
      const { data: currentMatch, error: checkError } = await supabase
        .from('matches')
        .select('id, status')
        .eq('id', match.id)
        .single();
        
      if (checkError) {
        console.error(`Error checking match ${match.id} status:`, checkError);
      } else {
        console.log(`Current match status: ${currentMatch?.status}`);
      }
      
      // Calculate team scores from player matches
      const { data: matchPlayerMatches, error: matchPlayerMatchesError } = await supabase
        .from('player_matches')
        .select('player_id, points, opponent_id, opponent_points')
        .eq('match_id', match.id);
        
      if (matchPlayerMatchesError) {
        console.error(`Error fetching player matches for match ${match.id}:`, matchPlayerMatchesError);
        throw matchPlayerMatchesError;
      }
      
      // Calculate home and away team scores
      let homeTeamScore = 0;
      let awayTeamScore = 0;
      
      // Get all players from both teams
      const { data: homeTeamData, error: homeTeamError } = await supabase
        .from('team_players')
        .select('player_id')
        .eq('team_id', match.home_team_id);
        
      if (homeTeamError) {
        console.error(`Error fetching home team players for match ${match.id}:`, homeTeamError);
      }
      
      const { data: awayTeamData, error: awayTeamError } = await supabase
        .from('team_players')
        .select('player_id')
        .eq('team_id', match.away_team_id);
        
      if (awayTeamError) {
        console.error(`Error fetching away team players for match ${match.id}:`, awayTeamError);
      }
      
      // Create arrays of player IDs for each team
      const homePlayerIds = homeTeamData ? homeTeamData.map(tp => tp.player_id) : [];
      const awayPlayerIds = awayTeamData ? awayTeamData.map(tp => tp.player_id) : [];
      
      // Calculate team scores based on player matches
      matchPlayerMatches.forEach(pm => {
        if (homePlayerIds.includes(pm.player_id)) {
          // This player is on the home team
          homeTeamScore += pm.points || 0;
        } else if (awayPlayerIds.includes(pm.player_id)) {
          // This player is on the away team
          awayTeamScore += pm.points || 0;
        }
      });
      
      console.log(`Match ${match.id} - Home team score: ${homeTeamScore}, Away team score: ${awayTeamScore}`);
      
      // Now update the match with status and team scores
      const { data: updateData, error: updateError } = await supabase
        .from('matches')
        .update({ 
          status: 'completed',
          home_team_score: homeTeamScore,
          away_team_score: awayTeamScore
        })
        .eq('id', match.id)
        .select();
      
      if (updateError) {
        console.error(`Error updating match ${match.id} status and scores:`, updateError);
        throw updateError;
      } else {
        console.log(`Match ${match.id} status updated to completed with scores:`, updateData);
      }
    }
    
    return { success: true, message: `${matches.length} matches simulated successfully` };
  } catch (error) {
    console.error('Error simulating match results:', error);
    return { success: false, message: 'Error simulating match results', error };
  }
};
