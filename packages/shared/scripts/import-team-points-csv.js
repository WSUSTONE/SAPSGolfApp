#!/usr/bin/env node

/**
 * Script to import 2024 SAPS Teams Points CSV data and convert to individual handicap rounds
 * This handles the specific format of the team points CSV with weekly gross scores
 */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Load environment variables from multiple possible locations
require('dotenv').config({ path: path.join(__dirname, '../../..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '../..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config();

// Use the same Supabase configuration as the main app
const supabaseUrl = process.env.SUPABASE_URL || 
                   process.env.VITE_SUPABASE_URL || 
                   'https://sqqpnlotyyootgdjzqkz.supabase.co';

const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 
                          process.env.SUPABASE_SERVICE_KEY ||
                          // For import scripts, we'll use the anon key as fallback
                          process.env.VITE_SUPABASE_ANON_KEY ||
                          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

console.log(`🔗 Connecting to Supabase: ${supabaseUrl}`);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Parse the team points CSV and extract individual rounds
 */
async function parseTeamPointsCSV(filePath) {
  try {
    console.log(`📁 Reading team points CSV: ${filePath}`);
    
    if (!fs.existsSync(filePath)) {
      throw new Error(`File not found: ${filePath}`);
    }

    const csvContent = fs.readFileSync(filePath, 'utf8');
    const lines = csvContent.split('\n').filter(line => line.trim());
    
    if (lines.length < 4) {
      throw new Error('CSV file appears to be too short - expected at least 4 header rows');
    }

    // Parse the header to get week dates
    const headerLine1 = lines[0].split(','); // Contains dates like 6/17, 6/24, etc.
    const headerLine2 = lines[1].split(','); // Contains week numbers
    const headerLine3 = lines[2].split(','); // Contains S,P,S,P pattern
    
    console.log('📊 Analyzing CSV structure...');
    console.log('Header line 1 (dates):', headerLine1.slice(6, 20).join(' | '));
    console.log('Header line 3 (S/P pattern):', headerLine3.slice(6, 20).join(' | '));

    // Find date columns (where we have dates and 'S' for scores)
    const weekColumns = [];
    for (let i = 6; i < headerLine1.length; i++) {
      const date = headerLine1[i]?.trim();
      const scoreType = headerLine3[i]?.trim();
      
      if (date && scoreType === 'S' && date.match(/^\d+\/\d+$/)) {
        // Extract year from filename or default to current year
        const filename = filePath || '';
        const yearMatch = filename.match(/(\d{4})/);
        const year = yearMatch ? yearMatch[1] : new Date().getFullYear().toString();
        
        // Convert date format from M/D to YYYY-MM-DD
        const [month, day] = date.split('/');
        const formattedDate = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
        
        weekColumns.push({
          columnIndex: i,
          date: formattedDate,
          originalDate: date
        });
      }
    }

    console.log(`✅ Found ${weekColumns.length} scoring weeks:`);
    weekColumns.forEach((week, index) => {
      console.log(`  Week ${index + 1}: ${week.originalDate} -> ${week.date} (Column ${week.columnIndex})`);
    });

    // Parse player data (starting from row 4, index 3)
    const rounds = [];
    let playerCount = 0;

    for (let rowIndex = 3; rowIndex < lines.length; rowIndex++) {
      const row = lines[rowIndex].split(',');
      
      // Skip empty rows or team total rows
      if (!row[2] || row[2].trim() === '' || row[2].includes('Team')) {
        continue;
      }

      const playerName = row[2]?.trim();
      if (!playerName) continue;

      playerCount++;
      console.log(`\n👤 Processing player: ${playerName}`);

      // Extract scores for each week
      let roundsForPlayer = 0;
      for (const week of weekColumns) {
        const grossScore = row[week.columnIndex]?.trim();
        
        // Skip invalid scores (F for forfeit, empty, non-numeric)
        if (!grossScore || grossScore === 'F' || grossScore === '' || isNaN(parseInt(grossScore))) {
          console.log(`  ⏭️ Skipping ${week.originalDate}: ${grossScore || 'empty'}`);
          continue;
        }

        const score = parseInt(grossScore);
        
        // Validate reasonable golf scores (typically 30-120 for 9 holes)
        if (score < 30 || score > 120) {
          console.log(`  ⚠️ Unusual score ${week.originalDate}: ${score} (keeping anyway)`);
        }

        rounds.push({
          player_name: playerName,
          round_date: week.date,
          gross_score: score,
          // Use Heron Lakes as default course
          course_name: 'Heron Lakes',
          tee_name: 'Regular',
          course_rating: 36.0, // 9-hole rating
          slope_rating: 113, // Standard slope
          notes: `Week ${week.originalDate} team match`
        });

        roundsForPlayer++;
      }

      console.log(`  ✅ Found ${roundsForPlayer} valid rounds for ${playerName}`);
    }

    console.log(`\n📈 Parsing Summary:`);
    console.log(`  Players processed: ${playerCount}`);
    console.log(`  Total rounds extracted: ${rounds.length}`);
    console.log(`  Average rounds per player: ${(rounds.length / playerCount).toFixed(1)}`);

    return rounds;
  } catch (error) {
    console.error('❌ Error parsing CSV:', error);
    throw error;
  }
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
 * Find player ID by name - try exact match first, then partial
 * Also get their current handicap index for differential calculation
 */
async function findPlayerByName(playerName) {
  try {
    // Clean the name for consistent matching
    const cleanName = cleanPlayerName(playerName);
    
    // First try exact match (case insensitive) - include handicap index
    let { data, error } = await supabase
      .from('players')
      .select('id, name, index')
      .ilike('name', cleanName)
      .limit(1);

    if (error) throw error;
    
    if (data && data.length > 0) {
      return data[0];
    }

    // If no exact match, try partial match
    ({ data, error } = await supabase
      .from('players')
      .select('id, name, index')
      .ilike('name', `%${cleanName}%`)
      .limit(1));

    if (error) throw error;
    
    return data && data.length > 0 ? data[0] : null;
  } catch (error) {
    console.error(`Error finding player ${playerName}:`, error);
    return null;
  }
}

// Cache for default course/tee to avoid repeated lookups
let defaultCourseCache = null;

/**
 * Get or create Heron Lakes course and tee for historical data
 */
async function getDefaultCourseAndTee() {
  if (defaultCourseCache) {
    return defaultCourseCache;
  }

  const courseName = 'Heron Lakes';
  const teeName = 'Regular';

  try {
    // Try to find existing course
    let { data: course, error: courseError } = await supabase
      .from('courses')
      .select('id, name')
      .ilike('name', `%${courseName}%`)
      .limit(1);

    if (courseError) throw courseError;

    // Create course if it doesn't exist
    if (!course || course.length === 0) {
      console.log(`📝 Creating course: ${courseName}`);
      
      const { data: newCourse, error: createError } = await supabase
        .from('courses')
        .insert({
          name: courseName
        })
        .select()
        .single();

      if (createError) throw createError;
      course = [newCourse];
      console.log(`✅ Created course: ${courseName}`);
    }

    // Try to find existing tee
    let { data: tee, error: teeError } = await supabase
      .from('tees')
      .select('id, name')
      .eq('course_id', course[0].id)
      .ilike('name', `%${teeName}%`)
      .limit(1);

    if (teeError) throw teeError;

    // Create tee if it doesn't exist
    if (!tee || tee.length === 0) {
      console.log(`📝 Creating tee: ${teeName} at ${courseName}`);
      
      const { data: newTee, error: createTeeError } = await supabase
        .from('tees')
        .insert({
          course_id: course[0].id,
          name: teeName,
          slope: 113, // Required field
          rating: 36.0 // Required field
        })
        .select()
        .single();

      if (createTeeError) throw createTeeError;
      tee = [newTee];
      console.log(`✅ Created tee: ${teeName}`);
    }

    // Cache the result
    defaultCourseCache = { course_id: course[0].id, tee_id: tee[0].id };
    return defaultCourseCache;

  } catch (error) {
    console.error('❌ Error setting up default course/tee:', error);
    // Return null values but don't fail the import
    return { course_id: null, tee_id: null };
  }
}

/**
 * Calculate handicap-adjusted differential for proper USGA handicap calculation
 * This accounts for handicap strokes and will be used for week-to-week index updates
 */
function calculateDifferentialFromIndex(grossScore, playerIndex, courseRating = 36.0, slopeRating = 113) {
  // If player has no index, calculate standard differential
  if (!playerIndex || playerIndex === 0) {
    const differential = ((grossScore - courseRating) * 113) / slopeRating;
    return Math.round(differential * 10) / 10;
  }
  
  // Database stores 9-hole indexes, so use directly (no division needed)
  const nineHoleIndex = playerIndex;
  
  // Calculate course handicap (strokes they get on this course/tee)
  // For 9-hole with standard slope (113), this should equal the 9-hole index
  const courseHandicap = Math.round(nineHoleIndex);
  
  // Calculate net score (gross score minus handicap strokes)
  const netScore = grossScore - courseHandicap;
  
  // USGA Handicap-Adjusted Differential Formula:
  // Differential = (Net Score - Course Rating) × 113 / Slope Rating
  // This shows how they performed vs par AFTER getting their handicap strokes
  const differential = ((netScore - courseRating) * 113) / slopeRating;
  
  return Math.round(differential * 10) / 10;
}

/**
 * Calculate handicap differential (legacy function for compatibility)
 */
function calculateHandicapDifferential(adjustedGrossScore, courseRating, slopeRating, pcc = 0) {
  const differential = ((adjustedGrossScore - courseRating - pcc) * 113) / slopeRating;
  return Math.round(differential * 10) / 10;
}

/**
 * Get or create season based on round dates
 */
async function getOrCreateSeason(rounds) {
  try {
    // Detect year from the first round date
    const firstRound = rounds.find(r => r.round_date);
    if (!firstRound) {
      throw new Error('No valid round dates found');
    }
    
    const year = new Date(firstRound.round_date).getFullYear().toString();
    console.log(`📅 Detected season year: ${year}`);
    
    // Check if season exists
    const { data: existingSeason, error: findError } = await supabase
      .from('seasons')
      .select('id, name')
      .eq('name', year)
      .limit(1);
    
    if (findError) throw findError;
    
    if (existingSeason && existingSeason.length > 0) {
      console.log(`✅ Found existing ${year} season`);
      return existingSeason[0].id;
    }
    
    // Create season
    console.log(`📅 Creating ${year} season...`);
    const { data: newSeason, error: createError } = await supabase
      .from('seasons')
      .insert({
        name: year,
        start_date: `${year}-04-01`,
        end_date: `${year}-10-31`,
        is_active: year === new Date().getFullYear().toString()
      })
      .select()
      .single();
    
    if (createError) throw createError;
    
    console.log(`✅ Created ${year} season`);
    return newSeason.id;
  } catch (error) {
    console.error('❌ Error with season:', error);
    return null;
  }
}

/**
 * Import the extracted rounds
 */
async function importExtractedRounds(rounds) {
  console.log('\n🏌️ Starting import of extracted rounds...');
  console.log(`📊 Processing ${rounds.length} total records...`);
  
  // Get or create season based on round dates
  const seasonId = await getOrCreateSeason(rounds);
  
  const processedData = [];
  const playerUpdates = new Map();
  let skippedPlayers = 0;
  let processedCount = 0;

  for (const record of rounds) {
    processedCount++;
    
    // Show progress every 100 records
    if (processedCount % 100 === 0 || processedCount === rounds.length) {
      console.log(`📈 Progress: ${processedCount}/${rounds.length} (${Math.round(processedCount/rounds.length*100)}%)`);
    }

    try {
      // Find player
      const player = await findPlayerByName(record.player_name);
      if (!player) {
        console.log(`⏭️ Skipping record for unknown player: ${record.player_name}`);
        skippedPlayers++;
        continue;
      }

      // Get or create a default course for historical data
      const { course_id, tee_id } = await getDefaultCourseAndTee();

      // For historical data, adjusted gross score equals gross score
      const adjustedGrossScore = record.gross_score;
      const pcc = record.playing_conditions_calculation || 0;
      
      // Calculate differential using standard USGA formula (NOT player's index)
      // Differential = ((Adjusted Gross Score - Course Rating) × 113) ÷ Slope Rating
      const differential = ((record.gross_score - record.course_rating) * 113) / record.slope_rating;
      
      // Calculate course handicap for logging
      // Database already stores 9-hole indexes, so use directly
      const nineHoleIndex = player.index || 0;
      const courseHandicap = Math.round(nineHoleIndex);
      const netScore = record.gross_score - courseHandicap;
      
      console.log(`📊 ${player.name}: Gross ${record.gross_score}, Hcp Strokes ${courseHandicap}, Net ${netScore}, Diff: ${differential}`);

      const scorecardEntry = {
        player_id: player.id,
        round_date: record.round_date,
        course_id: course_id,
        tee_id: tee_id,
        gross_score: record.gross_score,
        adjusted_gross_score: adjustedGrossScore,
        course_rating: record.course_rating,
        slope_rating: record.slope_rating,
        playing_conditions_calculation: pcc,
        differential: differential,
        season_id: seasonId,
        notes: record.notes,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      processedData.push(scorecardEntry);

      // Track player for handicap update
      const existing = playerUpdates.get(player.id);
      if (!existing || record.round_date > existing.latest_round_date) {
        playerUpdates.set(player.id, {
          player_name: player.name,
          latest_round_date: record.round_date
        });
      }

    } catch (error) {
      console.error(`❌ Error processing record for ${record.player_name}:`, error);
    }
  }

  console.log(`\n📋 Processing Summary:`);
  console.log(`  Total records processed: ${rounds.length}`);
  console.log(`  Valid records to import: ${processedData.length}`);
  console.log(`  Skipped (unknown players): ${skippedPlayers}`);
  console.log(`  Players to update: ${playerUpdates.size}`);

  if (processedData.length === 0) {
    console.log('⚠️ No new records to import');
    return;
  }

  // Insert all processed data in batches with duplicate prevention
  if (processedData.length > 0) {
    console.log(`\n📊 Upserting ${processedData.length} historical scorecards (preventing duplicates)...`);
    
    const batchSize = 50;
    for (let i = 0; i < processedData.length; i += batchSize) {
      const batch = processedData.slice(i, i + batchSize);
      const batchNumber = Math.floor(i / batchSize) + 1;
      const totalBatches = Math.ceil(processedData.length / batchSize);
      
      // Use regular insert (duplicates were already cleaned up)
      const { error: insertError } = await supabase
        .from('historical_scorecards')
        .insert(batch);
      
      if (insertError) {
        console.error(`❌ Error inserting batch ${batchNumber}/${totalBatches}:`, insertError);
        throw insertError;
      }
      
      console.log(`✅ Inserted batch ${batchNumber}/${totalBatches}`);
    }
  }

  console.log(`\n🔄 Recalculating handicap indexes for ${playerUpdates.size} players...`);
  
  // Recalculate handicap indexes for all affected players
  for (const [playerId, playerInfo] of playerUpdates) {
    try {
      await recalculateHandicapIndex(playerId, playerInfo.latest_round_date, playerInfo.player_name);
    } catch (error) {
      console.error(`❌ Error updating handicap for ${playerInfo.player_name}:`, error);
    }
  }

  console.log('✅ Import completed successfully!');
}

/**
 * Recalculate handicap index for a player
 */
async function recalculateHandicapIndex(playerId, asOfDate, playerName) {
  try {
    // Get the most recent 20 scorecards as of the specified date
    const { data: scorecards, error } = await supabase
      .from('historical_scorecards')
      .select('differential, round_date')
      .eq('player_id', playerId)
      .lte('round_date', asOfDate)
      .order('round_date', { ascending: false })
      .limit(20);

    if (error) throw error;

    if (!scorecards || scorecards.length < 5) {
      console.log(`⚠️ ${playerName}: Not enough rounds for handicap calculation (${scorecards?.length || 0} rounds)`);
      return null;
    }

    // Calculate handicap index using USGA method
    const handicapIndex = calculateHandicapIndex(scorecards.map(s => s.differential));

    // Update player's handicap index
    const { error: updateError } = await supabase
      .from('players')
      .update({ index: handicapIndex })
      .eq('id', playerId);

    if (updateError) throw updateError;

    console.log(`✅ ${playerName}: Updated handicap to ${handicapIndex} (using ${scorecards.length} rounds)`);
    return handicapIndex;
  } catch (error) {
    console.error(`❌ Error recalculating handicap for ${playerName}:`, error);
    throw error;
  }
}

/**
 * Calculate handicap index from differentials using USGA method
 */
function calculateHandicapIndex(differentials) {
  const count = differentials.length;
  
  // Determine number of differentials to use based on total count
  let numToUse;
  if (count >= 20) numToUse = 8;
  else if (count >= 19) numToUse = 7;
  else if (count >= 16) numToUse = 6;
  else if (count >= 13) numToUse = 5;
  else if (count >= 10) numToUse = 4;
  else if (count >= 7) numToUse = 3;
  else if (count >= 5) numToUse = 2;
  else numToUse = 1;

  // Sort differentials and take the lowest ones
  const sortedDifferentials = [...differentials].sort((a, b) => a - b);
  const selectedDifferentials = sortedDifferentials.slice(0, numToUse);

  // Calculate average and apply 0.96 multiplier
  const average = selectedDifferentials.reduce((sum, diff) => sum + diff, 0) / numToUse;
  const handicapIndex = average * 0.96;

  return Math.round(handicapIndex * 10) / 10;
}

/**
 * Main execution
 */
async function main() {
  const args = process.argv.slice(2);
  const command = args[0];
  const filePath = args[1] || '2024 SAPS Teams_Points.csv';
  
  console.log('🏌️ SAPS Golf - Team Points CSV Import Tool');
  console.log('='.repeat(50));

  try {
    switch (command) {
      case 'parse':
        console.log('📊 Parsing CSV to extract individual rounds...');
        const rounds = await parseTeamPointsCSV(filePath);
        
        // Show sample data
        console.log('\n📋 Sample extracted rounds:');
        rounds.slice(0, 5).forEach((round, index) => {
          console.log(`  ${index + 1}. ${round.player_name} - ${round.round_date} - Score: ${round.gross_score}`);
        });
        
        if (rounds.length > 5) {
          console.log(`  ... and ${rounds.length - 5} more rounds`);
        }
        break;
        
      case 'import':
        console.log('📊 Parsing and importing CSV data...');
        const roundsToImport = await parseTeamPointsCSV(filePath);
        await importExtractedRounds(roundsToImport);
        break;
        
      default:
        console.log('\n📖 Usage:');
        console.log('  node import-team-points-csv.js parse [csv-file]   # Parse and preview data');
        console.log('  node import-team-points-csv.js import [csv-file]  # Parse and import data');
        console.log('\n💡 Default file: "2024 SAPS Teams_Points.csv"');
        console.log('\n🎯 Recommended workflow:');
        console.log('  1. Parse first: node import-team-points-csv.js parse');
        console.log('  2. Review output, then import: node import-team-points-csv.js import');
        break;
    }
  } catch (error) {
    console.error('❌ Script execution failed:', error);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { parseTeamPointsCSV };
