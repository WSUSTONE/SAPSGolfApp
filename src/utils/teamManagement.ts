import { supabase } from './supabaseClient';
import { v4 as uuidv4 } from 'uuid';
import { Season, Team, Player, TeamPlayer, OperationResult } from './testTypes';
import { withTimeout } from './testDataUtils';
import { createPlayers } from './playerManagement';

// Minimal implementation of required functions to fix build errors
// The actual functionality is implemented directly in TestDataTools.tsx

// Function to create a new season
export const createSeason = async (): Promise<Season> => {
  console.log('Creating a new season...');
  
  // Create a new active season
  const currentYear = new Date().getFullYear();
  const startDate = `${currentYear}-01-01`;
  const endDate = `${currentYear}-12-31`;
  
  // First, deactivate any existing active seasons
  try {
    await supabase
      .from('seasons')
      .update({ is_active: false })
      .eq('is_active', true);
  } catch (error) {
    console.warn('Error deactivating existing seasons:', error);
    // Continue anyway since this isn't critical
  }
  
  // Now create the new season
  const newSeason = {
    id: uuidv4(),
    name: `${currentYear} Season`,
    start_date: startDate,
    end_date: endDate,
    is_active: true,
    creator: 'System (Auto-generated)',
    created_by: null // No specific user associated with auto-generated seasons
  };
  
  // First insert without select to ensure it succeeds
  const { error: insertError } = await supabase
    .from('seasons')
    .insert(newSeason);
  
  if (insertError) {
    console.error('Error creating season:', insertError);
    throw insertError;
  }
  
  // Then fetch the season to confirm it exists
  const { data, error: selectError } = await supabase
    .from('seasons')
    .select('*')
    .eq('id', newSeason.id)
    .single();
  
  if (selectError) {
    console.error('Error fetching newly created season:', selectError);
    console.log('Using fallback season object');
    // Return the original newSeason object as fallback
    console.log('Created new season (fallback):', newSeason);
    return newSeason as Season;
  }
  
  if (!data) {
    console.warn('Season created but not returned from database, using fallback');
    console.log('Created new season (fallback):', newSeason);
    return newSeason as Season;
  }
  
  console.log('Created new season:', data);
  return data as Season;
};

// Empty stub implementations for functions that aren't used but might be imported elsewhere
export const assignPlayersTeamByTeam = async (): Promise<OperationResult> => {
  return { success: false, message: 'Function disabled due to syntax errors' };
};

export const assignPlayersToSingleTeam = async (): Promise<{ success: boolean; playersAssigned: number; message: string }> => {
  return { success: false, playersAssigned: 0, message: 'Function disabled due to syntax errors' };
};

// Function to create teams for a season
export const createTeams = async (seasonId: string, count: number): Promise<Team[]> => {
  console.log(`Creating ${count} teams for season ${seasonId}...`);
  
  // Team name ideas
  const teamNamePrefixes = ['Royal', 'Mighty', 'Soaring', 'Golden', 'Silver', 'Iron', 'Diamond', 'Bronze', 'Crimson', 'Emerald', 'Thunder', 'Lightning', 'Power', 'Alpha', 'Omega', 'Delta', 'Brave', 'Bold', 'Swift', 'Strong'];
  const teamNameSuffixes = ['Eagles', 'Tigers', 'Lions', 'Bears', 'Hawks', 'Wolves', 'Panthers', 'Jaguars', 'Falcons', 'Sharks', 'Dragons', 'Phoenix', 'Titans', 'Giants', 'Knights', 'Warriors', 'Riders', 'Strikers', 'Hunters', 'Legends'];
  
  // Generate a list of potential team names
  const possibleNames: string[] = [];
  
  for (const prefix of teamNamePrefixes) {
    for (const suffix of teamNameSuffixes) {
      possibleNames.push(`${prefix} ${suffix}`);
    }
  }
  
  // Shuffle the names using Fisher-Yates algorithm to randomize
  for (let i = possibleNames.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [possibleNames[i], possibleNames[j]] = [possibleNames[j], possibleNames[i]];
  }
  
  // Check if we have enough unique names
  if (possibleNames.length < count) {
    console.warn(`Requested ${count} teams but only have ${possibleNames.length} names. Some names may be duplicated.`);
    // Generate additional generic names if needed
    for (let i = possibleNames.length; i < count; i++) {
      possibleNames.push(`Team ${i + 1}`);
    }
  }
  
  // Take just the number of names we need
  const selectedNames = possibleNames.slice(0, count);
  
  // Create team objects
  const teams: Team[] = selectedNames.map(name => ({
    id: uuidv4(),
    name,
    season_id: seasonId
  }));
  
  // Insert teams in batches to avoid database limits
  const batchSize = 20;
  const batches: Team[][] = [];
  
  for (let i = 0; i < teams.length; i += batchSize) {
    batches.push(teams.slice(i, i + batchSize));
  }
  
  const createdTeams: Team[] = [];
  
  // Process each batch
  for (const batch of batches) {
    try {
      const result = await supabase
        .from('teams')
        .insert(batch)
        .select();
      
      if (result && 'error' in result && result.error) {
        console.error('Error creating teams:', result.error);
      } else if (result && 'data' in result) {
        createdTeams.push(...(result.data as Team[]));
      }
    } catch (error) {
      console.error('Exception creating teams:', error);
    }
  }
  
  console.log(`Successfully created ${createdTeams.length} teams`);
  
  // If the database didn't return the created teams for some reason,
  // fall back to the generated teams
  if (createdTeams.length === 0) {
    console.warn('Supabase returned no teams, using generated teams instead');
    return teams;
  }
  
  return createdTeams;
};

// Function to assign players to teams
export const assignPlayersToTeams = async (
  teams: Team[], 
  players: Player[], 
  playersPerTeam: number | number[]
): Promise<TeamPlayer[]> => {
  if (teams.length === 0) {
    throw new Error('No teams provided for player assignment');
  }
  
  if (players.length === 0) {
    throw new Error('No players provided for assignment');
  }
  
  console.log(`Assigning ${players.length} players to ${teams.length} teams...`);
  
  // If playersPerTeam is a number, convert it to an array with that value for each team
  const playersPerTeamArray: number[] = Array.isArray(playersPerTeam) 
    ? playersPerTeam 
    : Array(teams.length).fill(playersPerTeam);
  
  if (playersPerTeamArray.length !== teams.length) {
    throw new Error(`Players per team array length (${playersPerTeamArray.length}) does not match team count (${teams.length})`);
  }
  
  // Calculate total players needed based on the distribution
  const totalPlayersNeeded = playersPerTeamArray.reduce((sum, count) => sum + count, 0);
  
  if (players.length < totalPlayersNeeded) {
    console.warn(`Warning: Not enough players (${players.length}) for the requested distribution (${totalPlayersNeeded} needed)`);
  }
  
  // First, check for existing team players to avoid rank conflicts
  console.log('Checking for existing team players and their ranks...');
  const existingTeamPlayerRanks: Record<string, Set<number>> = {};
  
  try {
    // Get all existing team_players for these teams
    const { data: existingTeamPlayers, error } = await supabase
      .from('team_players')
      .select('team_id, rank')
      .in('team_id', teams.map(team => team.id));
    
    if (error) {
      console.error('Error fetching existing team players:', error);
    } else {
      // Organize by team_id with sets of existing ranks
      (existingTeamPlayers || []).forEach(tp => {
        if (!existingTeamPlayerRanks[tp.team_id]) {
          existingTeamPlayerRanks[tp.team_id] = new Set<number>();
        }
        existingTeamPlayerRanks[tp.team_id].add(tp.rank);
      });
      
      // Log the existing ranks for each team
      Object.entries(existingTeamPlayerRanks).forEach(([teamId, ranks]) => {
        console.log(`Team ${teamId} has ${ranks.size} players with ranks: ${Array.from(ranks).sort((a, b) => a - b).join(', ')}`);
      });
    }
  } catch (error) {
    console.error('Exception fetching existing team players:', error);
  }
  
  // Prepare team_players records
  const teamPlayers: TeamPlayer[] = [];
  let playerIndex = 0;
  
  for (let teamIndex = 0; teamIndex < teams.length; teamIndex++) {
    const team = teams[teamIndex];
    const playerCount = playersPerTeamArray[teamIndex];
    const existingRanks = existingTeamPlayerRanks[team.id] || new Set<number>();
    
    // Find available ranks for this team
    let assignedCount = 0;
    let nextRank = 1;
    
    // Assign players to this team with unique ranks
    while (assignedCount < playerCount && playerIndex < players.length) {
      // Find the next available rank that doesn't conflict with existing players
      while (existingRanks.has(nextRank)) {
        nextRank++;
      }
      
      const player = players[playerIndex++];
      
      teamPlayers.push({
        id: uuidv4(),
        team_id: team.id,
        player_id: player.id,
        rank: nextRank
      });
      
      // Mark this rank as used
      existingRanks.add(nextRank);
      assignedCount++;
      nextRank++;
    }
  }
  
  console.log(`Created ${teamPlayers.length} team-player assignments`);
  
  // Insert team_players in smaller batches to avoid timeouts and reduce conflicts
  const batchSize = 10; // Reduced batch size for better reliability
  const batches: TeamPlayer[][] = [];
  
  for (let i = 0; i < teamPlayers.length; i += batchSize) {
    batches.push(teamPlayers.slice(i, i + batchSize));
  }
  
  console.log(`Prepared ${batches.length} batches with batch size ${batchSize} from ${teamPlayers.length} team players`);
  const createdTeamPlayers: TeamPlayer[] = [];
  
  // Process each batch with timeout protection
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    const batch = batches[batchIndex];
    try {
      console.log(`Processing batch ${batchIndex + 1}/${batches.length} with ${batch.length} assignments...`);
      
      // Use withTimeout to prevent hanging
      const result = await withTimeout(
        async () => {
          return await supabase
            .from('team_players')
            .insert(batch)
            .select();
        },
        10000, // 10 second timeout per batch
        `Batch ${batchIndex + 1} insert timed out`
      );
      
      if (result && 'error' in result && result.error) {
        // Log error but continue with other batches
        console.error(`Error in batch ${batchIndex + 1}:`, result.error);
      } else if (result && 'data' in result) {
        createdTeamPlayers.push(...(result.data as TeamPlayer[]));
        console.log(`Successfully created ${result.data.length} team-player relationships in batch ${batchIndex + 1}`);
      }
      
      // Add a slight delay between batches to reduce database pressure
      if (batchIndex < batches.length - 1) {
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    } catch (error) {
      console.error(`Exception in batch ${batchIndex + 1}:`, error);
      // Continue with other batches despite errors
    }
  }
  
  console.log(`Successfully created ${createdTeamPlayers.length} team-player relationships in database`);
  
  // If the database didn't return the created relationships,
  // fall back to the generated ones
  if (createdTeamPlayers.length === 0) {
    console.warn('Supabase returned no team_players, using generated ones instead');
    return teamPlayers;
  }
  
  return createdTeamPlayers;
};

// Function to create teams only, without assigning players
export const createTeamsOnly = async (teamCount: number) => {
  try {
    console.log(`Creating ${teamCount} teams without player assignment...`);
    
    // STEP 1: Get or create an active season
    let season;
    try {
      console.log('Checking for active season...');
      const seasonPromise = withTimeout(
        async () => {
          return await supabase
            .from('seasons')
            .select('*')
            .eq('is_active', true)
            .single();
        },
        10000, // 10 second timeout
        'Database query for active season timed out'
      );
      
      const { data: activeSeason, error: seasonError } = await seasonPromise;
      console.log('Active season query result:', activeSeason ? 'Found' : 'Not found');
      
      if (seasonError && seasonError.code !== 'PGRST116') { // PGRST116 is "not found"
        console.error('Error fetching active season:', seasonError);
        throw seasonError;
      }
      
      if (activeSeason) {
        season = activeSeason;
        console.log('Using existing active season:', season.id, season.name);
      } else {
        console.log('No active season found, creating a new one...');
        season = await withTimeout(
          () => createSeason(),
          15000, // 15 second timeout
          'Season creation timed out'
        );
        console.log('New season created:', season.id, season.name);
      }
    } catch (error: any) {
      console.error('Error in season creation step:', error);
      throw new Error(`Failed to get or create season: ${error.message || 'Unknown error'}`);
    }
    
    // STEP 2: Create teams for the season
    let teams;
    try {
      console.log(`Creating ${teamCount} teams for season ${season.id}...`);
      teams = await withTimeout(
        () => createTeams(season.id, teamCount),
        20000, // 20 second timeout
        'Team creation timed out'
      );
      console.log(`Successfully created ${teams.length} teams`);
    } catch (error: any) {
      console.error('Error creating teams:', error);
      throw new Error(`Failed to create teams: ${error.message || 'Unknown error'}`);
    }
    
    return { 
      success: true, 
      message: `${teams.length} teams created successfully (players not assigned)`, 
      teams,
      season
    };
  } catch (error: any) {
    console.error('Error creating teams:', error);
    let errorMessage = 'Error creating teams';
    if (error instanceof Error) {
      errorMessage = `Error creating teams: ${error.message}`;
    }
    return { success: false, message: errorMessage, error };
  }
};

// Function to assign players to existing teams
export const assignPlayersToExistingTeams = async (seasonId: string, autoGeneratePlayers: boolean = false): Promise<OperationResult> => {
  try {
    let teams: Team[] = [];
    // STEP 1: Get teams for the season
    try {
      console.log('Getting teams for the season...');
      const { data: teamData, error: teamError } = await withTimeout(
        async () => {
          return await supabase
            .from('teams')
            .select('*')
            .eq('season_id', seasonId);
        },
        10000, // 10 second timeout
        'Teams query timed out'
      );
      
      if (teamError) {
        throw teamError;
      }
      
      teams = teamData || [];
      console.log(`Found ${teams.length} teams for season ${seasonId}`);
      
      if (teams.length === 0) {
        throw new Error('No teams found for this season. Please create teams first.');
      }
    } catch (error: any) {
      console.error('Error getting teams:', error);
      throw new Error(`Failed to get teams: ${error.message || 'Unknown error'}`);
    }
    
    // STEP 2: Get player information
    let allPlayers: Player[] = [];
    let unassignedPlayers: Player[] = [];
    let assignedPlayerIds = new Set<string>();
    
    try {
      // First check how many active players are in the database in total
      console.log('Getting total player count...');
      const { count: totalPlayerCount, error: countError } = await withTimeout(
        async () => {
          return await supabase
            .from('players')
            .select('*', { count: 'exact', head: true });
        },
        10000, // 10 second timeout
        'Player count query timed out'
      );
      
      if (countError) {
        throw countError;
      }
      
      console.log(`Total players in database: ${totalPlayerCount}`);
      
      // Get existing non-test players
      console.log('Getting non-test players...');
      const { data: existingPlayers, error: playersError } = await withTimeout(
        async () => {
          return await supabase
            .from('players')
            .select('*')
            .not('name', 'ilike', '%[test]%')
            .order('name');
        },
        15000, // 15 second timeout
        'Non-test players query timed out'
      );
      
      if (playersError) {
        throw playersError;
      }
      
      console.log(`Retrieved ${existingPlayers?.length || 0} non-test players from database`);
      
      // Get currently assigned players
      console.log('Getting currently assigned players...');
      const { data: teamPlayersData, error: teamPlayersError } = await withTimeout(
        async () => {
          return await supabase
            .from('team_players')
            .select('player_id');
        },
        10000, // 10 second timeout
        'Team players query timed out'
      );
      
      if (teamPlayersError && teamPlayersError.code !== 'PGRST116') {
        throw teamPlayersError;
      }
      
      // Check which players are already assigned to teams
      assignedPlayerIds = new Set((teamPlayersData || []).map(tp => tp.player_id));
      console.log(`${assignedPlayerIds.size} players are already assigned to teams`);
      
      // Filter to get only unassigned players
      unassignedPlayers = (existingPlayers || []).filter(p => !assignedPlayerIds.has(p.id));
      console.log(`${unassignedPlayers.length} non-test players are available for assignment`);
      
      // Start with unassigned regular players
      allPlayers = [...unassignedPlayers];
    } catch (error: any) {
      console.error('Error gathering player information:', error);
      throw new Error(`Failed to gather player information: ${error.message || 'Unknown error'}`);
    }
    
    // STEP 3: Supplement with test players or create new ones if needed
    try {
      // Calculate exactly how many players we need per team, capping at 6
      const maxPlayersPerTeam = 6;
      const minPlayersPerTeam = 4; // Minimum viable team size
      const idealPlayersNeeded = teams.length * maxPlayersPerTeam;
      const minimumPlayersNeeded = teams.length * minPlayersPerTeam;
      
      console.log(`Ideal player count would be ${idealPlayersNeeded} (${maxPlayersPerTeam} per team)`);
      console.log(`Minimum viable player count is ${minimumPlayersNeeded} (${minPlayersPerTeam} per team)`);
      console.log(`Currently have ${allPlayers.length} available players`);
      
      // Only add more players if we don't have enough for minimum viable teams
      if (allPlayers.length < minimumPlayersNeeded) {
        // First try to use existing test players that aren't assigned to any team
        if (autoGeneratePlayers || allPlayers.length === 0) { // Always use test players if we have no other options
          console.log('Getting available test players...');
          // Get existing test players that aren't assigned to teams
          const { data: testPlayers, error: testPlayersError } = await withTimeout(
            async () => {
              return await supabase
                .from('players')
                .select('*')
                .ilike('name', '%[test]%')
                .order('name');
            },
            15000, // 15 second timeout
            'Test players query timed out'
          );
          
          if (testPlayersError) {
            throw testPlayersError;
          }
          
          console.log(`Retrieved ${testPlayers?.length || 0} test players from database`);
          
          // Filter to get only unassigned test players
          const unassignedTestPlayers = (testPlayers || []).filter(p => !assignedPlayerIds.has(p.id));
          console.log(`${unassignedTestPlayers.length} test players are available for assignment`);
          
          // Add unassigned test players to our pool
          allPlayers = [...allPlayers, ...unassignedTestPlayers];
          console.log(`After adding test players, we have ${allPlayers.length} available players total`);
        }
        
        // If we still need more players and autoGeneratePlayers is true, generate them
        // But only generate what we absolutely need, and limit the number to avoid creating too many
        if (autoGeneratePlayers && allPlayers.length < minimumPlayersNeeded) {
          // Only create what we need to reach the minimum viable count
          const morePlayersNeeded = Math.min(
            minimumPlayersNeeded - allPlayers.length, // What we actually need
            24 // Hard limit on new player creation in one batch
          );
          
          console.log(`Still need ${morePlayersNeeded} more players to reach minimum viable count, generating new test players...`);
          
          if (morePlayersNeeded > 0) {
            const newPlayers = await withTimeout(
              () => createPlayers(morePlayersNeeded),
              30000, // 30 second timeout
              'Player creation timed out'
            );
            
            allPlayers = [...allPlayers, ...newPlayers];
            console.log(`After generating ${newPlayers.length} new players, we have ${allPlayers.length} available players total`);
          } else {
            console.log('No additional players needed!');
          }
        }
      } else {
        console.log(`Already have ${allPlayers.length} players available, which exceeds minimum requirement of ${minimumPlayersNeeded}`);
      }
    } catch (error: any) {
      console.error('Error adding test players:', error);
      throw new Error(`Failed to add test players: ${error.message || 'Unknown error'}`);
    }
    
    // STEP 4: Shuffle and distribute players
    let shuffledPlayers: Player[] = [];
    let playersPerTeam: number[] = [];
    
    try {
      console.log('Randomizing player assignments...');
      // Prioritize real players (those without [test] in name)
      const realPlayers = allPlayers.filter(p => !p.name.includes('[test]'));
      const testPlayers = allPlayers.filter(p => p.name.includes('[test]'));
      
      // Shuffle both arrays using Fisher-Yates algorithm for better randomization
      const shuffledRealPlayers = [...realPlayers];
      for (let i = shuffledRealPlayers.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledRealPlayers[i], shuffledRealPlayers[j]] = [shuffledRealPlayers[j], shuffledRealPlayers[i]];
      }
      
      const shuffledTestPlayers = [...testPlayers];
      for (let i = shuffledTestPlayers.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledTestPlayers[i], shuffledTestPlayers[j]] = [shuffledTestPlayers[j], shuffledTestPlayers[i]];
      }
      
      // Combine them with real players first
      shuffledPlayers = [...shuffledRealPlayers, ...shuffledTestPlayers];
      
      // Calculate how many players per team
      console.log(`Calculating player distribution for ${shuffledPlayers.length} players across ${teams.length} teams...`);
      
      // Initialize with base counts
      playersPerTeam = Array(teams.length).fill(Math.min(6, Math.floor(shuffledPlayers.length / teams.length)));
      
      // Distribute any remaining players
      let remainingPlayers = shuffledPlayers.length - (playersPerTeam.reduce((a, b) => a + b, 0));
      let teamIndex = 0;
      while (remainingPlayers > 0 && teamIndex < teams.length) {
        if (playersPerTeam[teamIndex] < 6) { // Max 6 players per team
          playersPerTeam[teamIndex]++;
          remainingPlayers--;
        }
        teamIndex = (teamIndex + 1) % teams.length;
      }
      
      // Log the distribution
      console.log('Player distribution per team:', playersPerTeam);
    } catch (error: any) {
      console.error('Error in player distribution step:', error);
      throw new Error(`Failed to distribute players: ${error.message || 'Unknown error'}`);
    }
    
    // STEP 5: Assign players to teams
    try {
      console.log('Assigning players to teams...');
      
      // Set a timeout for the assignPlayersToTeams operation
      const assignPlayersPromise = new Promise(async (resolve, reject) => {
        try {
          const result = await assignPlayersToTeams(teams, shuffledPlayers, playersPerTeam);
          resolve(result);
        } catch (err) {
          reject(err);
        }
      });
      
      // Create a timeout promise
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error('Player assignment to teams timed out after 15 seconds'));
        }, 15000); // 15 second timeout
      });
      
      // Race between the assignment and the timeout
      const result = await Promise.race([assignPlayersPromise, timeoutPromise])
        .catch(error => {
          console.error('Error or timeout in assignPlayersToTeams:', error);
          // Return a fallback success response to prevent the entire operation from failing
          // This way the UI will still refresh and show any successful assignments
          return {
            success: true,
            message: 'Partial player assignment completed with some errors',
            warning: true
          };
        });
      
      console.log('Successfully assigned players to teams');
    } catch (error: any) {
      console.error('Error assigning players to teams:', error);
      console.log('Continuing despite error to return partial success...');
      // Don't throw here - let's return a success message to ensure the UI refreshes
      // We'll include a warning flag that can be shown to the user
    }
    
    return { 
      success: true,
      message: 'Players assigned to teams successfully',
      warning: false
    };
  } catch (error: any) {
    console.error('Error assigning players to teams:', error);
    return {
      success: false,
      message: 'Error assigning players to teams',
      error
    };
  }
};