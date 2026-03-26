/**
 * Historical Golf League Data Import Script
 * 
 * Imports historical season data from CSV files into season recap tables
 * 
 * Season Structure:
 * - First Half: Weeks 2-8 (7 weeks)
 * - Second Half: Weeks 9-15 (7 weeks) 
 * - Playoffs: Weeks 16-18 (3 weeks) - EXCLUDED from season statistics
 * - Total Regular Season: 14 weeks
 * 
 * Idempotent Operation:
 * - Safe to run multiple times on same data
 * - Updates existing records instead of creating duplicates
 * - Uses upsert for season recap tables
 * - Checks for existing teams, players, and roster assignments
 * 
 * Win/Loss/Tie Calculation:
 * - Based on points earned per match (12 total points available)
 * - Win: >6 points, Tie: =6 points, Loss: <6 points
 * - Forfeits ('F' in score column) are excluded from matches played
 * - Matches played = wins + losses + ties (excludes forfeits)
 * 
 * Usage: node import-historical-data.js [csv-file-path]
 * Example: node import-historical-data.js "2025 Team Standing.csv"
 */

const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing required environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Parse CSV file and extract structured data
 */
async function parseCSVFile(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    const teams = [];
    let currentTeam = null;
    
    fs.createReadStream(filePath)
      .pipe(csv({ headers: false }))
      .on('data', (row) => {
        const rowData = Object.values(row);
        
        // Skip completely empty rows or header rows
        if (rowData.every(cell => !cell || !cell.trim())) {
          return;
        }
        
        // Check if this is a team header row (starts with "Team X")
        if (rowData[0] && rowData[0].startsWith('Team ')) {
          if (currentTeam) {
            teams.push(currentTeam);
          }
          
          currentTeam = {
            teamName: rowData[0],
            teamNumber: parseInt(rowData[0].replace('Team ', '')),
            players: [],
            totalPoints: 0
          };
          // The first player data is in the same row as the team header
          if (rowData[1] && rowData[2]) {
            const player = parsePlayerRow(rowData);
            if (player) {
              currentTeam.players.push(player);
            }
          }
          return;
        }
        
        // Check if this is a team total row (multiple empty columns, then totals)
        // More flexible detection: empty first few columns and some numeric data
        const isTeamTotalRow = !rowData[0] && !rowData[1] && !rowData[2] && 
                              (!rowData[3] || rowData[3] === '') && 
                              (!rowData[4] || rowData[4] === '') && 
                              (rowData[6] || rowData[7] || rowData[8]);
        
        if (isTeamTotalRow) {
          if (currentTeam) {
            // Extract weekly team totals from the team summary row
            console.log(`🔍 Team ${currentTeam.teamName} totals row - extracting weekly totals:`);
            
            // Second half: matches 9-15 (weeks 9-15) - columns with 'P' headers
            // Based on CSV structure: columns 9,11,13,15,17,19,21 should have weekly team totals
            const secondHalfWeeklyTotals = [];
            for (let i = 9; i <= 21; i += 2) { // Points columns for matches 9-15
              const weeklyTotal = safeParseFloat(rowData[i]);
              if (weeklyTotal > 0) {
                secondHalfWeeklyTotals.push(weeklyTotal);
                console.log(`    Match ${9 + (i-9)/2}: ${weeklyTotal} points (column ${i})`);
              }
            }
            
            // First half: matches 2-8 (weeks 2-8) - columns 30,32,34,36,38,40,42
            const firstHalfWeeklyTotals = [];
            for (let i = 30; i <= 42; i += 2) { // Points columns for matches 2-8  
              const weeklyTotal = safeParseFloat(rowData[i]);
              if (weeklyTotal > 0) {
                firstHalfWeeklyTotals.push(weeklyTotal);
                console.log(`    Match ${2 + (i-30)/2}: ${weeklyTotal} points (column ${i})`);
              }
            }
            
            // Calculate totals
            currentTeam.secondHalfTeamTotal = secondHalfWeeklyTotals.reduce((sum, val) => sum + val, 0);
            currentTeam.firstHalfTeamTotal = firstHalfWeeklyTotals.reduce((sum, val) => sum + val, 0);
            
            console.log(`    Second Half Total (matches 9-15): ${currentTeam.secondHalfTeamTotal}`);
            console.log(`    First Half Total (matches 2-8): ${currentTeam.firstHalfTeamTotal}`);
            
            // Keep the old totalPoints for backward compatibility
            currentTeam.totalPoints = safeParseFloat(rowData[6]);
          }
          return;
        }
        
        // This is a regular player row (empty first column, then player data)
        if (currentTeam && !rowData[0] && rowData[1] && rowData[2]) {
          const player = parsePlayerRow(rowData);
          if (player) {
            currentTeam.players.push(player);
          }
        }
      })
      .on('end', () => {
        if (currentTeam) {
          teams.push(currentTeam);
        }
        resolve(teams);
      })
      .on('error', reject);
  });
}

/**
 * Safely parse numeric value from string or number
 */
function safeParseFloat(value, defaultValue = 0) {
  if (value === null || value === undefined || value === '') return defaultValue;
  const parsed = parseFloat(String(value).replace(/[^\d.-]/g, ''));
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Safely parse integer value from string or number
 */
function safeParseInt(value, defaultValue = 0) {
  if (value === null || value === undefined || value === '') return defaultValue;
  const parsed = parseInt(String(value).replace(/[^\d.-]/g, ''));
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * Clean player name by removing special characters and extra whitespace
 */
function cleanPlayerName(name) {
  if (!name) return '';
  
  return name
    .trim()                           // Remove leading/trailing whitespace
    .replace(/[^\w\s.-]/g, '')       // Remove special chars except letters, numbers, spaces, periods, hyphens
    .replace(/\s+/g, ' ')            // Replace multiple spaces with single space
    .replace(/\*+/g, '')             // Remove asterisks
    .trim();                         // Final trim
}

/**
 * Parse individual player row from CSV
 */
function parsePlayerRow(rowData) {
  try {
    const player = {
      position: safeParseInt(rowData[1]),
      name: cleanPlayerName(rowData[2]),
      teeColor: rowData[3]?.trim(),
      handicap: safeParseFloat(rowData[4]),
      matchesWon: safeParseFloat(rowData[7]), // Column 7: Matches won
      // Will be calculated from weekly points in the parsing logic below
      firstHalfPoints: 0, // Calculated later from weekly points
      secondHalfPoints: 0, // Calculated later from weekly points
      // Total points should be near the end - let's find it
      totalPoints: safeParseFloat(rowData[rowData.length - 2]), // Second to last column
      // Initialize arrays for different periods
      firstHalfScores: [],
      secondHalfScores: [],
      playoffScores: [], // Will be ignored for season stats
      absences: 0,
      firstHalfAbsences: 0,
      secondHalfAbsences: 0
    };
    
    // Parse weekly data - CSV has alternating S (score) and P (points) columns
    // CORRECTED: 2nd half matches are weeks 9-15 (come first), 1st half are weeks 2-8 (come later)
    
    let scoreSum = 0;
    let scoreCount = 0;
    let totalAbsences = 0;
    
    // Initialize weekly points arrays for proper calculation
    player.secondHalfWeeklyPoints = []; // Weeks 9-15
    player.firstHalfWeeklyPoints = [];  // Weeks 2-8
    
    // Second half: weeks 9-15 (columns 8-21, P columns are 9,11,13,15,17,19,21)
    for (let i = 9; i <= 21; i += 2) { // Points columns only
      const points = rowData[i];
      if (points && points !== 'F' && points.trim()) {
        const pointsValue = safeParseFloat(points);
        if (pointsValue >= 0) { // Include 0 points
          player.secondHalfWeeklyPoints.push(pointsValue);
        }
      }
    }
    
    // First half: weeks 2-8 (columns 29-41, P columns are 30,32,34,36,38,40,42)  
    for (let i = 30; i <= 42; i += 2) { // Points columns only
      const points = rowData[i];
      if (points && points !== 'F' && points.trim()) {
        const pointsValue = safeParseFloat(points);
        if (pointsValue >= 0) { // Include 0 points
          player.firstHalfWeeklyPoints.push(pointsValue);
        }
      }
    }
    
    // Calculate half totals from weekly points
    player.secondHalfPoints = player.secondHalfWeeklyPoints.reduce((sum, p) => sum + p, 0);
    player.firstHalfPoints = player.firstHalfWeeklyPoints.reduce((sum, p) => sum + p, 0);
    
    // Parse scores for averages (keeping existing logic for scores)
    // Second half scores: columns 8-21 (weeks 9-15, S columns are 8,10,12,14,16,18,20)
    for (let i = 8; i <= 20; i += 2) {
      const score = rowData[i];
      if (score === 'F') {
        player.secondHalfAbsences++;
        totalAbsences++;
      } else if (score && score.trim()) {
        const scoreValue = safeParseFloat(score);
        if (scoreValue > 0) {
          player.secondHalfScores.push(scoreValue);
          scoreSum += scoreValue;
          scoreCount++;
        }
      }
    }
    
    // First half scores: columns 29-41 (weeks 2-8, S columns are 29,31,33,35,37,39,41)
    for (let i = 29; i <= 41; i += 2) {
      const score = rowData[i];
      if (score === 'F') {
        player.firstHalfAbsences++;
        totalAbsences++;
      } else if (score && score.trim()) {
        const scoreValue = safeParseFloat(score);
        if (scoreValue > 0) {
          player.firstHalfScores.push(scoreValue);
          scoreSum += scoreValue;
          scoreCount++;
        }
      }
    }
    
    // Playoffs: columns 36-41 (weeks 16-18, S/P pairs) - tracked but not included in season stats
    for (let i = 36; i <= 41; i += 2) {
      const score = rowData[i];
      if (score && score !== 'F' && score.trim()) {
        const scoreValue = safeParseFloat(score);
        if (scoreValue > 0) {
          player.playoffScores.push(scoreValue);
        }
      }
    }
    
    // Calculate season statistics (excludes playoffs)
    player.absences = totalAbsences;
    player.scoringAverage = scoreCount > 0 ? scoreSum / scoreCount : null;
    // matchesPlayed will be calculated after wins/losses/ties
    player.firstHalfMatchesPlayed = player.firstHalfScores.length;
    player.secondHalfMatchesPlayed = player.secondHalfScores.length;
    
    // Calculate half-specific averages
    player.firstHalfAverage = player.firstHalfScores.length > 0 ? 
      player.firstHalfScores.reduce((a, b) => a + b, 0) / player.firstHalfScores.length : null;
    player.secondHalfAverage = player.secondHalfScores.length > 0 ? 
      player.secondHalfScores.reduce((a, b) => a + b, 0) / player.secondHalfScores.length : null;
    
    // Calculate wins/losses/ties based on points per match
    // Each match has 12 total points: >6 = win, 6 = tie, <6 = loss
    player.wins = 0;
    player.losses = 0;
    player.ties = 0;
    
    // Parse weekly points to calculate match results
    // Need to check both score and points columns to handle forfeits properly
    
    // First half: columns 8-21 (S/P pairs)
    for (let i = 8; i <= 21; i += 2) {
      const score = rowData[i];     // Score column (S)
      const points = rowData[i + 1]; // Points column (P)
      
      // If score is 'F', it's a forfeit - don't count as match played
      if (score === 'F') {
        continue; // Skip forfeits entirely
      }
      
      // Only count as a match if there are actual points recorded
      const pointsValue = safeParseFloat(points);
      if (pointsValue > 0 || pointsValue === 0) { // Include 0 points as valid match
        if (pointsValue > 6) player.wins++;
        else if (pointsValue === 6) player.ties++;
        else if (pointsValue < 6) player.losses++;
      }
    }
    
    // Second half: columns 29-41 (S/P pairs) - there are empty columns 26-28
    for (let i = 29; i <= 41; i += 2) {
      const score = rowData[i];     // Score column (S)
      const points = rowData[i + 1]; // Points column (P)
      
      // If score is 'F', it's a forfeit - don't count as match played
      if (score === 'F') {
        continue; // Skip forfeits entirely
      }
      
      // Only count as a match if there are actual points recorded
      const pointsValue = safeParseFloat(points);
      if (pointsValue > 0 || pointsValue === 0) { // Include 0 points as valid match
        if (pointsValue > 6) player.wins++;
        else if (pointsValue === 6) player.ties++;
        else if (pointsValue < 6) player.losses++;
      }
    }
    
    // Set matches played as the sum of wins + losses + ties (excludes forfeits)
    player.matchesPlayed = player.wins + player.losses + player.ties;
    
    return player;
  } catch (error) {
    console.warn('⚠️ Error parsing player row:', error.message);
    return null;
  }
}

/**
 * Extract season year from filename
 */
function extractSeasonYear(filename) {
  const match = filename.match(/(\d{4})/);
  return match ? match[1] : null;
}

/**
 * Create or get season record
 */
async function createSeason(year) {
  console.log(`📅 Creating season: ${year}`);
  
  // Check if season already exists
  const { data: existingSeason } = await supabase
    .from('seasons')
    .select('id, name')
    .eq('name', year)
    .single();
    
  if (existingSeason) {
    console.log(`✅ Season ${year} already exists`);
    return existingSeason;
  }
  
  // Create new season
  const { data: newSeason, error } = await supabase
    .from('seasons')
    .insert({
      name: year,
      start_date: `${year}-04-01`, // Approximate start date
      end_date: `${year}-08-31`,   // Approximate end date
      is_active: false
    })
    .select()
    .single();
    
  if (error) {
    throw new Error(`Failed to create season: ${error.message}`);
  }
  
  console.log(`✅ Created season: ${year}`);
  return newSeason;
}

/**
 * Create or get player record
 */
async function createOrGetPlayer(playerData) {
  // Clean the name for consistent matching
  const cleanName = cleanPlayerName(playerData.name);
  
  // Try to find existing player by name
  const { data: existingPlayer } = await supabase
    .from('players')
    .select('id, name, email')
    .ilike('name', cleanName)
    .single();
    
  if (existingPlayer) {
    return existingPlayer;
  }
  
  // Create new player
  const { data: newPlayer, error } = await supabase
    .from('players')
    .insert({
      name: cleanName,
      email: `${cleanName.toLowerCase().replace(/\s+/g, '.')}@historical.saps`,
      index: playerData.handicap, // Use index field for handicap
      is_active: false // Mark historical players as inactive
    })
    .select()
    .single();
    
  if (error) {
    throw new Error(`Failed to create player ${playerData.name}: ${error.message}`);
  }
  
  console.log(`✅ Created player: ${playerData.name}`);
  return newPlayer;
}

/**
 * Create or get team for season
 */
async function createOrGetTeam(teamData, seasonId) {
  // Use upsert with proper conflict resolution
  // Try to upsert based on name and season_id
  const { data: team, error } = await supabase
    .from('teams')
    .upsert({
      name: teamData.teamName,
      season_id: seasonId
    }, {
      onConflict: 'name,season_id',
      ignoreDuplicates: false
    })
    .select()
    .single();
    
  if (error) {
    // If upsert fails due to constraint issues, fall back to query + insert
    console.warn(`⚠️ Upsert failed for team ${teamData.teamName}, trying fallback: ${error.message}`);
    
    // Check if team already exists for this season
    const { data: existingTeams, error: queryError } = await supabase
      .from('teams')
      .select('id, name')
      .eq('name', teamData.teamName)
      .eq('season_id', seasonId);
      
    if (queryError) {
      throw new Error(`Failed to query teams: ${queryError.message}`);
    }
      
    if (existingTeams && existingTeams.length > 0) {
      console.log(`✅ Team ${teamData.teamName} already exists (found ${existingTeams.length} matches)`);
      return existingTeams[0]; // Return the first match
    }
    
    // Create new team
    const { data: newTeam, error: insertError } = await supabase
      .from('teams')
      .insert({
        name: teamData.teamName,
        season_id: seasonId
      })
      .select()
      .single();
      
    if (insertError) {
      throw new Error(`Failed to create team ${teamData.teamName}: ${insertError.message}`);
    }
    
    console.log(`✅ Created team: ${teamData.teamName}`);
    return newTeam;
  }
  
  console.log(`✅ Team ${teamData.teamName} already exists (found 1 matches)`);
  return team;
}

/**
 * Import team and player data
 */
async function importHistoricalData(teams, season) {
  console.log(`📊 Importing data for ${teams.length} teams...`);
  
  for (const teamData of teams) {
    console.log(`\n🏆 Processing ${teamData.teamName}...`);
    
    // Create or get team
    const team = await createOrGetTeam(teamData, season.id);
    
    // Process players
    const roster = [];
    for (const playerData of teamData.players) {
      console.log(`  👤 Processing player: ${playerData.name}`);
      
      // Create or get player
      const player = await createOrGetPlayer(playerData);
      
      // Check if player is already on this team
      const { data: existingRoster } = await supabase
        .from('team_players')
        .select('id')
        .eq('team_id', team.id)
        .eq('player_id', player.id)
        .single();
        
      if (!existingRoster) {
        // Add to team roster
        const { error: rosterError } = await supabase
          .from('team_players')
          .insert({
            team_id: team.id,
            player_id: player.id,
            position: playerData.position
          });
          
        if (rosterError) {
          console.warn(`⚠️ Failed to add ${playerData.name} to team roster: ${rosterError.message}`);
        }
      }
      
      // Create or update player season recap (upsert)
      const playerRecapData = {
        season_id: season.id,
        player_id: player.id,
        player_name: player.name,
        team_id: team.id,
        team_name: team.name,
        position: playerData.position,
        matches_played: safeParseInt(playerData.matchesPlayed), // Regular season only (excludes playoffs)
        total_points: safeParseFloat(playerData.totalPoints),
        first_half_points: safeParseFloat(playerData.firstHalfPoints),
        second_half_points: safeParseFloat(playerData.secondHalfPoints),
        first_half_matches_played: safeParseInt(playerData.firstHalfMatchesPlayed),
        second_half_matches_played: safeParseInt(playerData.secondHalfMatchesPlayed),
        points_per_match: playerData.matchesPlayed > 0 ? safeParseFloat(playerData.totalPoints) / safeParseInt(playerData.matchesPlayed) : 0,
        avg_gross: safeParseFloat(playerData.scoringAverage), // Regular season average (excludes playoffs)
        wins: safeParseInt(playerData.wins),
        losses: safeParseInt(playerData.losses),
        ties: safeParseInt(playerData.ties),
        notes: `Historical data import - ${playerData.absences} regular season absences, ${playerData.playoffScores.length} playoff rounds tracked. W-L-T: ${playerData.wins}-${playerData.losses}-${playerData.ties}`
      };
      
      const { error: playerRecapError } = await supabase
        .from('player_season_recap')
        .upsert(playerRecapData, { 
          onConflict: 'season_id,player_id',
          ignoreDuplicates: false 
        });
        
      if (playerRecapError) {
        console.warn(`⚠️ Failed to upsert player recap for ${playerData.name}: ${playerRecapError.message}`);
      }
      
      // Add to roster array for team recap
      roster.push({
        player_id: player.id,
        name: player.name,
        position: playerData.position,
        handicap: playerData.handicap
      });
    }
    
    // FIXED: Calculate team totals using top 4 players for each half
    const totalMatchesPlayed = teamData.players.reduce((sum, p) => sum + safeParseInt(p.matchesPlayed), 0);
    const totalFirstHalfMatches = teamData.players.reduce((sum, p) => sum + safeParseInt(p.firstHalfMatchesPlayed), 0);
    const totalSecondHalfMatches = teamData.players.reduce((sum, p) => sum + safeParseInt(p.secondHalfMatchesPlayed), 0);
    
    // FIXED: Use pre-calculated team totals from CSV (already calculated with top 4 players)
    // These totals come from the team summary row and represent the sum of weekly team scores
    const teamFirstHalfPoints = safeParseFloat(teamData.firstHalfTeamTotal) || 0;
    const teamSecondHalfPoints = safeParseFloat(teamData.secondHalfTeamTotal) || 0;
    
    const teamTotalPoints = teamFirstHalfPoints + teamSecondHalfPoints;
    
    console.log(`  📊 Team ${teamData.teamName} scoring (from CSV weekly team totals):`);
    console.log(`     First Half (matches 2-8): ${teamFirstHalfPoints} (sum of weekly team scores)`);
    console.log(`     Second Half (matches 9-15): ${teamSecondHalfPoints} (sum of weekly team scores)`);
    console.log(`     Total: ${teamTotalPoints} (${teamFirstHalfPoints} + ${teamSecondHalfPoints})`);
    
    // Show all players for reference
    const playersByTotalPoints = [...teamData.players].sort((a, b) => safeParseFloat(b.totalPoints) - safeParseFloat(a.totalPoints));
    console.log(`     All players: ${playersByTotalPoints.map(p => `${p.name}(${p.totalPoints})`).join(', ')}`);
    
    // Create or update team season recap (upsert) - using CSV team totals
    const teamRecapData = {
      season_id: season.id,
      team_id: team.id,
      team_name: team.name,
      roster: roster,
      total_points: teamTotalPoints, // FIXED: Use CSV team totals (already top 4)
      first_half_points: teamFirstHalfPoints, // FIXED: Use CSV team totals (already top 4)  
      second_half_points: teamSecondHalfPoints, // FIXED: Use CSV team totals (already top 4)
      first_half_matches_played: teamData.players.length > 0 ? Math.floor(totalFirstHalfMatches / teamData.players.length) : 0,
      second_half_matches_played: teamData.players.length > 0 ? Math.floor(totalSecondHalfMatches / teamData.players.length) : 0,
      matches_played: teamData.players.length > 0 ? Math.floor(totalMatchesPlayed / teamData.players.length) : 0, // Average regular season matches per team
      notes: 'Historical data import - Regular season only, playoffs excluded from statistics'
    };
    
    const { error: teamRecapError } = await supabase
      .from('team_season_recap')
      .upsert(teamRecapData, { 
        onConflict: 'season_id,team_id',
        ignoreDuplicates: false 
      });
      
    if (teamRecapError) {
      console.warn(`⚠️ Failed to upsert team recap for ${teamData.teamName}: ${teamRecapError.message}`);
    }
    
    console.log(`✅ Completed ${teamData.teamName} (${teamData.players.length} players)`);
  }
  
  // Calculate and update final rankings
  await updateFinalRankings(season.id);
}

/**
 * Update final rankings based on total points
 */
async function updateFinalRankings(seasonId) {
  console.log('🏆 Calculating final rankings...');
  
  // Update team rankings
  const { data: teams } = await supabase
    .from('team_season_recap')
    .select('id, total_points')
    .eq('season_id', seasonId)
    .order('total_points', { ascending: false });
    
  if (teams) {
    for (let i = 0; i < teams.length; i++) {
      await supabase
        .from('team_season_recap')
        .update({ final_rank: i + 1 })
        .eq('id', teams[i].id);
    }
  }
  
  // Update player rankings
  const { data: players } = await supabase
    .from('player_season_recap')
    .select('id, total_points')
    .eq('season_id', seasonId)
    .order('total_points', { ascending: false });
    
  if (players) {
    for (let i = 0; i < players.length; i++) {
      await supabase
        .from('player_season_recap')
        .update({ final_rank_overall: i + 1 })
        .eq('id', players[i].id);
    }
  }
  
  console.log('✅ Final rankings updated');
}

/**
 * Main import function
 */
async function main() {
  const csvFilePath = process.argv[2];
  
  if (!csvFilePath) {
    console.error('❌ Please provide CSV file path');
    console.log('Usage: node import-historical-data.js "2025 Team Standing.csv"');
    process.exit(1);
  }
  
  if (!fs.existsSync(csvFilePath)) {
    console.error(`❌ File not found: ${csvFilePath}`);
    process.exit(1);
  }
  
  try {
    console.log('🚀 Starting historical data import...');
    console.log(`📁 File: ${csvFilePath}`);
    
    // Extract season year from filename
    const seasonYear = extractSeasonYear(path.basename(csvFilePath));
    if (!seasonYear) {
      throw new Error('Could not extract year from filename. Expected format: "YYYY Team Standing.csv"');
    }
    
    console.log(`📅 Season: ${seasonYear}`);
    
    // Parse CSV file
    console.log('📊 Parsing CSV file...');
    const teams = await parseCSVFile(csvFilePath);
    console.log(`✅ Parsed ${teams.length} teams`);
    
    // Create season
    const season = await createSeason(seasonYear);
    
    // Import data
    await importHistoricalData(teams, season);
    
    console.log('\n🎉 Historical data import completed successfully!');
    console.log(`📊 Imported ${teams.length} teams for season ${seasonYear}`);
    
  } catch (error) {
    console.error('❌ Import failed:', error.message);
    process.exit(1);
  }
}

// Run the import
if (require.main === module) {
  main();
}

module.exports = { parseCSVFile, importHistoricalData };
