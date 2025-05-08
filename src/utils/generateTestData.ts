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
    const name = `${firstName} ${lastName}`;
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
    name: `${currentYear} Test Season`,
    start_date: `${currentYear}-05-01`,
    end_date: `${currentYear}-07-31`,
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
  const teamNames = ['Eagles', 'Birdies', 'Pars', 'Bogeys', 'Albatross', 'Condors', 'Aces', 'Drivers'];
  const teams: Team[] = [];

  for (let i = 0; i < count; i++) {
    teams.push({
      id: uuidv4(),
      name: teamNames[i % teamNames.length] + ' ' + (i + 1),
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

const assignPlayersToTeams = async (teams: Team[], players: Player[], playersPerTeam: number): Promise<TeamPlayer[]> => {
  const teamPlayers: TeamPlayer[] = [];
  let playerIndex = 0;

  for (const team of teams) {
    for (let rank = 1; rank <= playersPerTeam; rank++) {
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
  
  // Generate a round-robin schedule
  for (let week = 1; week <= weeks; week++) {
    const matchDate = new Date(season.start_date);
    matchDate.setDate(matchDate.getDate() + (week - 1) * 7); // One week apart
    
    // For each week, create matches between teams
    // In a round-robin, each team plays every other team once
    const teamsForWeek = [...teams];
    
    while (teamsForWeek.length > 1) {
      const homeTeam = teamsForWeek.shift()!;
      const awayTeam = teamsForWeek.shift()!;
      
      const teeHour = 15 + Math.floor(Math.random() * 4); // 3pm to 6pm
      const teeMinute = Math.floor(Math.random() * 12) * 5; // 0, 5, 10, ..., 55
      
      matches.push({
        id: uuidv4(),
        date: matchDate.toISOString().split('T')[0],
        season_id: season.id,
        home_team_id: homeTeam.id,
        away_team_id: awayTeam.id,
        course: courses[Math.floor(Math.random() * courses.length)],
        tee_time: `${teeHour.toString().padStart(2, '0')}:${teeMinute.toString().padStart(2, '0')}`,
        status: 'scheduled',
        week_number: week
      });
      
      // If there's an odd number of teams, one team gets a bye
      if (teamsForWeek.length === 1) {
        teamsForWeek.shift(); // Remove the last team (bye)
      }
    }
  }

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

// Function to create course data for each tee
const createCourseData = async () => {
  try {
    // Fetch all tees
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
    
    const courses = ['Blue Course', 'Green Course'];
    const courseData: CourseData[] = [];
    
    // For each course and tee, create hole data
    for (const course of courses) {
      for (const tee of tees) {
        for (let hole = 1; hole <= 9; hole++) {
          // Generate realistic hole data based on tee
          // Championship tees are longer, higher stroke index
          // Women's tees are shorter
          let basePar = 4;
          if (hole === 3 || hole === 7) basePar = 5; // Par 5s
          if (hole === 4 || hole === 6) basePar = 3; // Par 3s
          
          let baseYardage = 0;
          if (basePar === 3) baseYardage = 160;
          if (basePar === 4) baseYardage = 380;
          if (basePar === 5) baseYardage = 510;
          
          // Adjust yardage based on tee
          let yardageMultiplier = 1.0;
          if (tee.name === 'Blue') yardageMultiplier = 1.1;
          if (tee.name === 'White') yardageMultiplier = 1.0;
          if (tee.name === 'Yellow') yardageMultiplier = 0.9;
          
          const yardage = Math.round(baseYardage * yardageMultiplier);
          
          // Stroke index is 1-9, with 1 being the hardest hole
          // We'll assign them somewhat randomly but consistently
          const strokeIndex = ((hole * 3) % 9) + 1;
          
          courseData.push({
            id: uuidv4(),
            course,
            tee_id: tee.id,
            hole_number: hole,
            par: basePar,
            yardage,
            stroke_index: strokeIndex
          });
        }
      }
    }
    
    // Insert course data into the database
    const { data, error } = await supabase
      .from('course_data')
      .insert(courseData)
      .select();
    
    if (error) {
      console.error('Error creating course data:', error);
      throw error;
    }
    
    console.log('Course data created:', data.length, 'holes');
    return data;
  } catch (error) {
    console.error('Error creating course data:', error);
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
    
    // Create 24 players (6 per team)
    const players = await createPlayers(24);
    
    // Assign players to teams
    await assignPlayersToTeams(teams, players, 6);
    
    // Create 10 weeks of matches
    await createMatches(season, teams, 10);
    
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
  
  if (!blueTee || !whiteTee || !yellowTee) {
    throw new Error('Required tees not found in the database');
  }
  
  // Calculate player age if date_of_birth is available
  let playerAge = 0;
  if (player.date_of_birth) {
    const birthDate = new Date(player.date_of_birth);
    const today = new Date();
    playerAge = today.getFullYear() - birthDate.getFullYear();
    
    // Adjust age if birthday hasn't occurred yet this year
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      playerAge--;
    }
  }
  
  // Determine tee based on rank and age
  // Players ranked 1-3 play blue tees by default
  // Players ranked 4-6 play white tees by default
  // Age 60+ allows players ranked 1-3 to use white tees
  // Age 70+ allows all players to use yellow tees
  
  if (playerAge >= 70) {
    // Age 70+ can use yellow tees
    return yellowTee.id;
  } else if (rank <= 3) {
    // Players ranked 1-3
    if (playerAge >= 60) {
      // Age 60+ can use white tees
      return whiteTee.id;
    } else {
      // Default to blue tees
      return blueTee.id;
    }
  } else {
    // Players ranked 4-6 use white tees
    return whiteTee.id;
  }
};

// Function to simulate match results for testing
export const simulateMatchResults = async () => {
  try {
    // Get scheduled matches
    const { data: matches, error: matchesError } = await supabase
      .from('matches')
      .select('*')
      .eq('status', 'scheduled')
      .limit(5); // Simulate 5 matches at a time
    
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
