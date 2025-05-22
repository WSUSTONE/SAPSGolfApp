import { supabase } from './supabaseClient';
import { v4 as uuidv4 } from 'uuid';
import { Season, Team, Match, PlayerMatch, OperationResult } from './testTypes';
import { withTimeout, determinePlayerTee } from './testDataUtils';

// SAPS Golf matches are always at Heron Lakes in Portland, Oregon (Blue or Green course)
// The course alternates between Blue and Green based on the week number
export const getCourseForWeek = (week: number): string => {
  // Odd weeks: Blue Course, Even weeks: Green Course
  return week % 2 === 1 ? 'Heron Lakes - Blue Course' : 'Heron Lakes - Green Course';
};

// Determine which 9 holes a player plays based on week number and rank
export const getNinePlayedForWeek = (week: number, playerRank: number): 'front' | 'back' => {
  const isFirstHalfRank = playerRank <= 3; // Ranks 1-3 are first half, 4-6 are second half
  
  // Week 1-2: Ranks 1-3 play Front, Ranks 4-6 play Back
  // Week 3-4: Ranks 1-3 play Back, Ranks 4-6 play Front
  // Then the pattern repeats
  const cycleWeek = ((week - 1) % 4) + 1;
  const isFirstHalfCycle = cycleWeek <= 2;
  
  // XOR operation: if exactly one of these is true, return 'front', otherwise 'back'
  return (isFirstHalfRank === isFirstHalfCycle) ? 'front' : 'back';
};

// Function to generate a round-robin schedule for teams
export const generateRoundRobinSchedule = (teams: Team[]): { homeTeam: Team; awayTeam: Team; week: number }[] => {
  const matches: { homeTeam: Team; awayTeam: Team; week: number }[] = [];
  
  if (teams.length < 2) {
    return matches;
  }
  
  // For odd number of teams, add a dummy team (BYE)
  const teamsForSchedule = teams.length % 2 === 0 ? [...teams] : [...teams, { id: 'bye', name: 'BYE', season_id: teams[0].season_id }];
  const n = teamsForSchedule.length;
  
  // First half of season - each team plays every other team once
  for (let round = 0; round < n - 1; round++) {
    for (let match = 0; match < n / 2; match++) {
      const home = (round + match) % (n - 1);
      let away = (n - 1 - match + round) % (n - 1);
      
      // Last team stays fixed
      if (match === 0) {
        away = n - 1;
      }
      
      // Skip matches with the dummy BYE team
      if (teamsForSchedule[home].id !== 'bye' && teamsForSchedule[away].id !== 'bye') {
        matches.push({
          homeTeam: teamsForSchedule[home],
          awayTeam: teamsForSchedule[away],
          week: round + 1
        });
      }
    }
  }
  
  // Sort matches by week for clearer scheduling
  matches.sort((a, b) => a.week - b.week);
  
  return matches;
};

// Function to create matches for teams in a season
export const createMatches = async (season: Season, teams: Team[]): Promise<Match[]> => {
  console.log(`Creating matches for ${teams.length} teams in season ${season.id}...`);
  
  // Generate a round-robin schedule
  const schedule = generateRoundRobinSchedule(teams);
  console.log(`Generated ${schedule.length} matches in round-robin schedule`);
  
  // Generate random match dates and times within the season duration
  const startDate = new Date(season.start_date);
  const endDate = new Date(season.end_date);
  
  // Calculate how many weeks we need to distribute evenly
  const totalWeeks = Math.max(...schedule.map(match => match.week));
  
  // Calculate days between season start and end
  const totalDays = Math.floor((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
  const daysPerWeek = Math.floor(totalDays / totalWeeks);
  
  // Note: Using the global getCourseForWeek and getNinePlayedForWeek functions declared above
  
  // Create match data from the schedule
  const matches: Match[] = schedule.map(({ homeTeam, awayTeam, week }) => {
    // Calculate a date for this week
    const matchDate = new Date(startDate);
    matchDate.setDate(startDate.getDate() + (week - 1) * daysPerWeek);
    
    // Add some randomness to the date (+-2 days)
    matchDate.setDate(matchDate.getDate() + Math.floor(Math.random() * 5) - 2);
    
    // Format the date as YYYY-MM-DD
    const dateString = matchDate.toISOString().split('T')[0];
    
    // Random tee time between 7am and 5pm
    const hour = 7 + Math.floor(Math.random() * 11);
    const minute = Math.floor(Math.random() * 6) * 10; // 0, 10, 20, 30, 40, 50
    const teeTime = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
    
    // Determine course based on week number
    const course = getCourseForWeek(week);
    
    return {
      id: uuidv4(),
      date: dateString,
      season_id: season.id,
      home_team_id: homeTeam.id,
      away_team_id: awayTeam.id,
      course,
      tee_time: teeTime,
      status: 'scheduled',
      week_number: week,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
  });
  
  try {
    // Insert matches in batches
    const batchSize = 20;
    const batches: Match[][] = [];
    
    for (let i = 0; i < matches.length; i += batchSize) {
      batches.push(matches.slice(i, i + batchSize));
    }
    
    const result = await withTimeout(
      async () => {
        const createdMatches: Match[] = [];
        
        for (const batch of batches) {
          const { data, error } = await supabase
            .from('matches')
            .insert(batch)
            .select();
          
          if (error) {
            console.error('Error creating match batch:', error);
          } else if (data) {
            createdMatches.push(...(data as Match[]));
          }
        }
        
        return createdMatches;
      },
      15000, // 15 second timeout
      `Database operation timed out when creating matches`
    );

    if (result && result.length > 0) {
      console.log(`Successfully created ${result.length} matches`);
      return result;
    } else {
      console.warn('Supabase returned null data for match creation, using generated matches instead');
      return matches;
    }
  } catch (timeoutError) {
    console.error('Match creation timed out:', timeoutError);
    console.warn('Using generated matches instead due to timeout');
    // Return the locally generated matches instead of failing
    return matches;
  }
};

// Function to simulate match results for testing
export const simulateMatchResults = async (weekNumber?: number): Promise<OperationResult> => {
  try {
    console.log('Starting match simulation...');
    
    // If no week number is provided, get the earliest week with scheduled matches
    if (weekNumber === undefined) {
      const { data: nextWeek, error: weekError } = await supabase
        .from('matches')
        .select('week_number')
        .or('status.eq.scheduled,status.eq.in_progress')
        .order('week_number', { ascending: true })
        .limit(1)
        .single();
        
      if (weekError || !nextWeek) {
        return { success: false, message: 'No scheduled matches found' };
      }
      weekNumber = nextWeek.week_number;
    }
    
    console.log(`Simulating matches for week ${weekNumber}...`);
    
    // Get all scheduled matches for the specified week
    const { data: matches, error: matchesError } = await supabase
      .from('matches')
      .select('*, home_team:home_team_id(*), away_team:away_team_id(*)')
      .eq('week_number', weekNumber)
      .or('status.eq.scheduled,status.eq.in_progress')
      .order('date', { ascending: true });
    
    if (matchesError) {
      console.error('Error fetching matches:', matchesError);
      return { success: false, message: `Error fetching matches: ${matchesError.message}` };
    }
    
    if (!matches || matches.length === 0) {
      return { success: true, message: `No matches to simulate for week ${weekNumber}` };
    }
    
    console.log(`Found ${matches.length} scheduled matches to simulate`);
    
    // Get course data for the simulations
    const { data: courseData, error: courseError } = await supabase
      .from('course_data')
      .select('*, tee:tee_id(*)');
    
    if (courseError) {
      throw new Error(`Failed to fetch course data: ${courseError.message}`);
    }
    
    if (!courseData || courseData.length === 0) {
      throw new Error('No course data found for simulation');
    }
    
    // Group course data by course
    const coursesByName: Record<string, any[]> = {};
    for (const hole of courseData) {
      if (!coursesByName[hole.course]) {
        coursesByName[hole.course] = [];
      }
      coursesByName[hole.course].push(hole);
    }
    
    // For each match, fetch the team players and simulate results
    let simulatedCount = 0;
    
    for (const match of matches) {
      console.log(`Simulating match: ${match.home_team.name} vs ${match.away_team.name}`);
      
      try {
        // Get players from both teams
        const { data: homeTeamPlayers, error: homeError } = await supabase
          .from('team_players')
          .select('*, player:player_id(*)')
          .eq('team_id', match.home_team_id)
          .order('rank');
        
        const { data: awayTeamPlayers, error: awayError } = await supabase
          .from('team_players')
          .select('*, player:player_id(*)')
          .eq('team_id', match.away_team_id)
          .order('rank');
        
        if (homeError) {
          throw new Error(`Failed to fetch home team players: ${homeError.message}`);
        }
        
        if (awayError) {
          throw new Error(`Failed to fetch away team players: ${awayError.message}`);
        }
        
        if (!homeTeamPlayers || homeTeamPlayers.length === 0) {
          throw new Error(`No players found for home team ${match.home_team.name}`);
        }
        
        if (!awayTeamPlayers || awayTeamPlayers.length === 0) {
          throw new Error(`No players found for away team ${match.away_team.name}`);
        }
        
        // Determine which course to use for the match
        let matchCourse = match.course;
        let courseHoles = coursesByName[matchCourse];
        
        // If the specified course doesn't exist, fall back to a random one that does
        if (!courseHoles) {
          const availableCourses = Object.keys(coursesByName);
          if (availableCourses.length === 0) {
            throw new Error('No valid courses available in the database');
          }
          matchCourse = availableCourses[Math.floor(Math.random() * availableCourses.length)];
          courseHoles = coursesByName[matchCourse];
          console.warn(`Course ${match.course} not found, using ${matchCourse} instead`);
        }
        
        // Create player matches (head-to-head matchups)
        const playerMatches: PlayerMatch[] = [];
        const maxPairs = Math.min(homeTeamPlayers.length, awayTeamPlayers.length);
        
        for (let i = 0; i < maxPairs; i++) {
          const homePlayer = homeTeamPlayers[i];
          const awayPlayer = awayTeamPlayers[i];
          
          // Determine which nine holes they'll play based on player rank and week number
          const nineHoles = getNinePlayedForWeek(match.week_number, homePlayer.rank);
          
          // Determine tees for each player
          const homeTee = await determinePlayerTee(homePlayer.player, homePlayer.rank);
          const awayTee = await determinePlayerTee(awayPlayer.player, awayPlayer.rank);
          
          // Calculate gross scores based on player index and randomness
          // Formula: Par + Handicap * DifficultFactor + Random adjustment
          let homeGrossScore = 0;
          let awayGrossScore = 0;
          let parTotal = 0;
          
          // Filter holes for the specific nine being played and the player's tee
          const holeStart = nineHoles === 'front' ? 1 : 10;
          const holeEnd = nineHoles === 'front' ? 9 : 18;
          
          // Make sure we're working with an array and filter the holes
          const courseHolesArray = Array.isArray(courseHoles) ? courseHoles : [];
          
          // Debug: Log all available tees
          const allTees = [...new Set(courseHolesArray.map(h => h.tee?.name).filter(Boolean))];
          console.log('Available tees in course data:', allTees);
          
          // Debug: Log holes for the requested nine
          const holesForNine = courseHolesArray.filter(h => 
            h.hole_number >= holeStart && h.hole_number <= holeEnd
          );
          console.log(`Holes for ${nineHoles} nine (${holeStart}-${holeEnd}):`, 
            holesForNine.map(h => ({
              number: h.hole_number, 
              tee: h.tee?.name,
              par: h.par,
              yardage: h.yardage
            }))
          );
          
          // First filter by hole number for the nine being played
          let nineHolesPlayed = holesForNine;
          
          // Then filter by the player's tee if a tee is specified
          if (homeTee && homeTee.name) {
            nineHolesPlayed = nineHolesPlayed.filter(h => 
              h.tee && h.tee.name && h.tee.name.toLowerCase() === homeTee.name.toLowerCase()
            );
          }
          
          // Verify we have the right holes
          if (nineHolesPlayed.length !== 9) {
            console.error('Available holes for nine:', courseHolesArray
              .filter(h => h.hole_number >= holeStart && h.hole_number <= holeEnd)
              .map(h => ({
                number: h.hole_number, 
                tee: h.tee?.name,
                par: h.par,
                yardage: h.yardage
              }))
              .sort((a, b) => a.number - b.number)
            );
            console.error('Filtering for:', { 
              holeStart, 
              holeEnd, 
              nineHoles, 
              tee: homeTee.name,
              course: matchCourse 
            });
            throw new Error(`Expected 9 holes for ${nineHoles} nine (tee: ${homeTee.name}), but found ${nineHolesPlayed.length}.`);
          }
          
          // Calculate scores hole by hole
          for (const hole of nineHolesPlayed) {
            parTotal += hole.par;
            
            // Calculate each player's score on this hole
            // Base score is around par, adjusted by player skill and random variation
            // Home player
            const homeSkillFactor = 1 - (homePlayer.rank / 10); // Better rank = lower score
            const homeRandomVariation = (Math.random() * 3) - 1.5; // -1.5 to +1.5
            let homeHoleScore = Math.round(
              hole.par + 
              (homeSkillFactor * 2) + // Base adjustment for skill (0.8 to 1.4 for ranks 1-6)
              homeRandomVariation     // Small random variation
            );
            
            // Ensure score is between 1 and 3 over par
            homeHoleScore = Math.max(1, Math.min(hole.par + 3, homeHoleScore));
            homeGrossScore += homeHoleScore;
            
            // Away player
            const awaySkillFactor = 1 - (awayPlayer.rank / 10); // Better rank = lower score
            const awayRandomVariation = (Math.random() * 3) - 1.5; // -1.5 to +1.5
            let awayHoleScore = Math.round(
              hole.par + 
              (awaySkillFactor * 2) + // Base adjustment for skill
              awayRandomVariation     // Small random variation
            );
            
            // Ensure score is between 1 and 3 over par
            awayHoleScore = Math.max(1, Math.min(hole.par + 3, awayHoleScore));
            awayGrossScore += awayHoleScore;
          }
          
          // Calculate net scores (gross - half handicap for 9 holes)
          let homeNetScore = Math.round(homeGrossScore - (homePlayer.player.index / 2));
          let awayNetScore = Math.round(awayGrossScore - (awayPlayer.player.index / 2));
          
          // Ensure scores are in a realistic range for 9 holes (36-55 for gross, 30-50 for net)
          homeGrossScore = Math.max(36, Math.min(55, homeGrossScore));
          awayGrossScore = Math.max(36, Math.min(55, awayGrossScore));
          homeNetScore = Math.max(30, Math.min(50, homeNetScore));
          awayNetScore = Math.max(30, Math.min(50, awayNetScore));
          
          // Calculate points (winner gets 1, tie is 0.5 each)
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
          
          playerMatches.push({
            id: uuidv4(),
            match_id: match.id,
            player_id: homePlayer.player_id,
            opponent_id: awayPlayer.player_id,
            points: homePoints,
            gross_score: homeGrossScore,
            net_score: homeNetScore,
            opponent_gross_score: awayGrossScore,
            opponent_net_score: awayNetScore,
            opponent_points: awayPoints,
            nine_played: nineHoles,
            tee_id: homeTee.id
          });
        }
        // Insert player matches in batches
        const { error: playerMatchError } = await supabase
          .from('player_matches')
          .insert(playerMatches);
        
        if (playerMatchError) {
          throw new Error(`Failed to insert player matches: ${playerMatchError.message}`);
        }
        
        // Calculate team scores from player matches
        let homeTeamScore = 0;
        let awayTeamScore = 0;
        
        // Sum up points for each team
        const homeTeamPoints = playerMatches
          .filter((pm: any) => pm.team_id === match.home_team_id)
          .reduce((sum: number, pm: any) => sum + (pm.points_earned || 0), 0);
          
        const awayTeamPoints = playerMatches
          .filter((pm: any) => pm.team_id === match.away_team_id)
          .reduce((sum: number, pm: any) => sum + (pm.points_earned || 0), 0);
        
        // Update the match status to completed and set team scores
        const { error: updateMatchError } = await supabase
          .from('matches')
          .update({ 
            status: 'completed',
            home_team_score: homeTeamPoints,
            away_team_score: awayTeamPoints,
            updated_at: new Date().toISOString()
          })
          .eq('id', match.id);
          
        if (updateMatchError) {
          console.error(`Error updating match ${match.id}:`, updateMatchError);
        } else {
          console.log(`Successfully completed match ${match.id} with scores: ${homeTeamPoints}-${awayTeamPoints}`);
          simulatedCount++;
        }
      } catch (error) {
        console.error(`Error simulating match ${match.id}:`, error);
        // Continue with other matches
      }
    }
    
    if (simulatedCount === 0) {
      return { 
        success: false, 
        message: 'Failed to simulate any matches' 
      };
    }
    
    console.log(`Successfully simulated ${simulatedCount} matches for week ${weekNumber}`);
    
    return { 
      success: true, 
      message: `Successfully simulated ${simulatedCount} matches for week ${weekNumber}`,
      weekNumber
    };
  } catch (error) {
    console.error('Error in simulateMatchResults:', error);
    return { 
      success: false, 
      message: error instanceof Error ? error.message : 'Unknown error simulating matches'
    };
  }
};
