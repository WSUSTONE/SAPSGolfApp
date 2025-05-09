import { supabase } from './supabaseClient';
import { v4 as uuidv4 } from 'uuid';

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
  tee_id?: string;
  points: number;
  gross_score: number;
  net_score: number;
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

const createMatches = async (season: Season, teams: Team[], weeks: number): Promise<Match[]> => {
  const matches: Match[] = [];
  const courses = ['Blue Course', 'Green Course'];
  
  // Import the round-robin scheduling algorithm
  const { generateRoundRobinSchedule } = require('./scheduleGenerator');
  
  // Generate a proper round-robin schedule
  const schedule = generateRoundRobinSchedule(teams);
  
  // Convert schedule to match objects
  schedule.forEach((roundMatches: any, roundIndex: number) => {
    const week = roundIndex + 1;
    
    // Skip if we've reached the maximum number of weeks
    if (week > weeks) return;
    
    const matchDate = new Date(season.start_date);
    matchDate.setDate(matchDate.getDate() + (week - 1) * 7); // One week apart
    
    roundMatches.forEach((matchup: { home: Team; away: Team }) => {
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

// Main function to generate test data
export const generateTestData = async () => {
  try {
    console.log('Starting test data generation...');
    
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
    await createMatches(season, teams, weeksNeeded);
    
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
      
      // Create player matches with simulated results
      const playerMatches: PlayerMatch[] = [];
      
      for (let i = 0; i < Math.min(homeTeamPlayers!.length, awayTeamPlayers!.length); i++) {
        const homePlayer = homeTeamPlayers![i];
        const awayPlayer = awayTeamPlayers![i];
        
        // Simulate scores
        const homeGrossScore = Math.floor(Math.random() * 15) + 36; // 36-50
        const awayGrossScore = Math.floor(Math.random() * 15) + 36; // 36-50
        
        // Calculate net scores based on player index (handicap)
        const homeNetScore = Math.max(0, homeGrossScore - Math.floor(homePlayer.players.index / 2));
        const awayNetScore = Math.max(0, awayGrossScore - Math.floor(awayPlayer.players.index / 2));
        
        // Determine points (winner gets 1 point, tie is 0.5 each)
        let homePoints = 0;
        let awayPoints = 0;
        
        if (homeNetScore < awayNetScore) {
          homePoints = 1;
        } else if (awayNetScore < homeNetScore) {
          awayPoints = 1;
        } else {
          homePoints = 0.5;
          awayPoints = 0.5;
        }
        
        // Add home player match
        playerMatches.push({
          id: uuidv4(),
          match_id: match.id,
          player_id: homePlayer.player_id,
          opponent_id: awayPlayer.player_id,
          points: homePoints,
          gross_score: homeGrossScore,
          net_score: homeNetScore
        });
        
        // Add away player match
        playerMatches.push({
          id: uuidv4(),
          match_id: match.id,
          player_id: awayPlayer.player_id,
          opponent_id: homePlayer.player_id,
          points: awayPoints,
          gross_score: awayGrossScore,
          net_score: awayNetScore
        });
      }
      
      // Insert player matches
      const { error: playerMatchError } = await supabase
        .from('player_matches')
        .insert(playerMatches);
      
      if (playerMatchError) throw playerMatchError;
      
      // Update match status to completed
      const { error: updateError } = await supabase
        .from('matches')
        .update({ status: 'completed' })
        .eq('id', match.id);
      
      if (updateError) throw updateError;
    }
    
    return { success: true, message: `${matches.length} matches simulated successfully` };
  } catch (error) {
    console.error('Error simulating match results:', error);
    return { success: false, message: 'Error simulating match results', error };
  }
};
