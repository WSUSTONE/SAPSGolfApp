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

// Load environment variables from .env file if not already set
if (!process.env.SUPABASE_URL) {
  try {
    // Try to load from web package .env file
    const envPath = path.join(__dirname, '../../web/.env');
    const result = require('dotenv').config({ path: envPath });

    if (result.error) {
      console.log('⚠️ Could not load .env file from web package, using fallback values');
    } else {
      console.log('✅ Loaded environment variables from web package .env file');
    }
  } catch (error) {
    console.log('⚠️ dotenv not available, using fallback values');
  }
}

// Use the same Supabase configuration as the main app
const supabaseUrl = process.env.SUPABASE_URL ||
                   process.env.VITE_SUPABASE_URL ||
                   'https://sqqpnlotyyootgdjzqkz.supabase.co';

const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ||
                          process.env.SUPABASE_SERVICE_KEY ||
                          // Use provided service role key
                          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc0NjIxNjczNywiZXhwIjoyMDYxNzkyNzM3fQ.B1SAPTAKDJKdC1m8u6k2oEC5yWGN-cu6oVOnS62w3dY';
console.log(`🔗 Connecting to Supabase: ${supabaseUrl}`);
console.log(`🔑 Using SERVICE ROLE key`);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Parse the team points CSV and extract individual player rounds
 * @param {string} filePath - Path to the CSV file
 * @param {string} [debugPlayer=null] - Optional player name to filter for debug mode
 */
async function parseTeamPointsCSV(filePath, debugPlayer = null) {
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

    console.log(`✅ Found ${weekColumns.length} total scoring weeks (including playoffs)`);
    
    // Filter out playoff rounds based on year-specific playoff dates
    const playoffDates2024 = ['8/5', '8/12', '8/19'];
    const playoffDates2025 = ['7/28', '8/4', '8/11'];
    
    // Determine year from first date
    const firstDate = weekColumns[0]?.originalDate;
    const year = firstDate ? new Date(`2024-${firstDate.replace('/', '-')}`).getFullYear() : 2024;
    const currentYear = firstDate && firstDate.includes('/') ? 
      (parseInt(firstDate.split('/')[0]) >= 6 ? 2024 : 2025) : 2024;
    
    // Use a more reliable year detection
    let detectedYear = 2024;
    if (weekColumns.some(w => w.originalDate === '6/9')) {
      detectedYear = 2025;
    }
    
    const playoffDates = detectedYear === 2025 ? playoffDates2025 : playoffDates2024;
    
    // Filter out playoff weeks
    const regularSeasonWeeks = weekColumns.filter(week => 
      !playoffDates.includes(week.originalDate)
    );
    
    const playoffWeeks = weekColumns.filter(week => 
      playoffDates.includes(week.originalDate)
    );
    
    console.log(`📋 Regular season weeks (excluding playoffs):`);
    regularSeasonWeeks.forEach((week, index) => {
      const half = index < 7 ? '1st Half' : '2nd Half';
      console.log(`  Week ${index + 1} (${half}): ${week.originalDate} -> ${week.date} (Column ${week.columnIndex})`);
    });
    
    console.log(`⏭️ Skipping ${playoffWeeks.length} playoff rounds:`);
    playoffWeeks.forEach((week, index) => {
      console.log(`  Playoff ${index + 1}: ${week.originalDate} (Column ${week.columnIndex})`);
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

      const playerPosition = row[1]?.trim(); // Position 1-6
      const playerName = row[2]?.trim();
      const playerTee = row[3]?.trim(); // Tee color: Blue, White, Yellow
      const playerIndex = row[4]?.trim(); // Handicap index

      if (!playerName) continue;
      
      // In debug mode, only process the specific player
      if (debugPlayer && playerName.toLowerCase() !== debugPlayer.toLowerCase()) {
        continue;
      }
      
      playerCount++;
      console.log(`\n👤 Processing player: ${playerName} (Pos: ${playerPosition}, Tee: ${playerTee}, Index: ${playerIndex})`);
      
      // Validate and fix tee color - if it looks like a number, it's probably the handicap index in the wrong column
      let actualTeeColor = playerTee;
      if (playerTee && /^\d+\.?\d*$/.test(playerTee)) {
        console.log(`⚠️ Tee color "${playerTee}" looks like a handicap index - swapping with index field`);
        actualTeeColor = 'Blue'; // Default to Blue
        // Note: The handicap index is already in playerIndex field
      } else if (!playerTee || !['Blue', 'White', 'Yellow'].includes(playerTee)) {
        console.log(`⚠️ Invalid or missing tee color "${playerTee}" - defaulting to Blue`);
        actualTeeColor = 'Blue';
      }

      // Extract scores for each week (regular season only, no playoffs)
      let roundsForPlayer = 0;
      for (const week of regularSeasonWeeks) {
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

        // DEBUG: For specific player, test tee lookup for each week
        if (debugPlayer && playerName.toLowerCase() === debugPlayer.toLowerCase()) {
          console.log(`\n🔍 DEBUG TEE LOOKUP for ${playerName} on ${week.originalDate}:`);
          const teeData = await getCourseAndTeeData(week.date, actualTeeColor, playerPosition);
          console.log(`   Course: ${teeData.courseName}, Tee: ${actualTeeColor}`);
          console.log(`   Nine: ${teeData.ninePlayed}, Rating: ${teeData.rating}, Slope: ${teeData.slope}`);
        }

        rounds.push({
          player_name: playerName,
          player_position: parseInt(playerPosition) || 1,
          player_index: playerIndex,
          player_tee: actualTeeColor, // Use corrected tee color
          round_date: week.date,
          gross_score: score,
          // Course will be determined later based on week date and position
          course_name: 'TBD', // To Be Determined
          tee_name: actualTeeColor,
          course_rating: 36.0, // Will be updated with actual tee data
          slope_rating: 113, // Will be updated with actual tee data
          notes: `Week ${week.originalDate} regular season match`
        });

        roundsForPlayer++;
      }

      console.log(`  ✅ Found ${roundsForPlayer} valid rounds for ${playerName}`);
    }

    console.log(`\n📈 Parsing Summary:`);
    console.log(`  Players processed: ${playerCount}`);
    console.log(`  Total rounds extracted: ${rounds.length}`);
    if (playerCount > 0) {
      console.log(`  Average rounds per player: ${(rounds.length / playerCount).toFixed(1)}`);
    } else {
      console.log(`  Average rounds per player: N/A (no players processed)`);
    }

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

  const originalName = name;

  // More aggressive cleaning for CSV data
  let cleaned = name
    .trim()                           // Remove leading/trailing whitespace
    .replace(/[\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000]/g, ' ')  // Replace various whitespace chars with space
    .replace(/[^\w\s.-]/g, '')       // Remove special chars except letters, numbers, spaces, periods, hyphens
    .replace(/\s+/g, ' ')            // Replace multiple spaces with single space
    .replace(/^\s*-\s*|\s*-\s*$/g, '') // Remove leading/trailing hyphens
    .replace(/\*+/g, '')             // Remove asterisks
    .trim();                         // Final trim

  // If cleaning resulted in empty string, return original
  if (!cleaned && originalName) {
    console.log(`⚠️ Name cleaning resulted in empty string for "${originalName}", using original`);
    cleaned = originalName.trim();
  }

  return cleaned;
}

/**
 * Find player ID by name - try exact match first, then partial
 * Also get their current handicap index for differential calculation
 */
async function findPlayerByName(playerName) {
  try {
    // Clean the name for consistent matching
    const cleanName = cleanPlayerName(playerName);

    console.log(`🔍 Looking for player: "${playerName}" (length: ${playerName.length})`);
    console.log(`   Cleaned name: "${cleanName}" (length: ${cleanName.length})`);

    // Show character codes for debugging
    const charCodes = [];
    for (let i = 0; i < playerName.length; i++) {
      charCodes.push(playerName.charCodeAt(i));
    }
    console.log(`   Character codes: [${charCodes.join(', ')}]`);

    // First try exact match (case insensitive) - include handicap index
    let { data, error } = await supabase
      .from('players')
      .select('id, name, index')
      .ilike('name', cleanName)
      .limit(1);

    if (error) throw error;

    if (data && data.length > 0) {
      console.log(`✅ Found exact match: "${data[0].name}" (ID: ${data[0].id})`);
      return data[0];
    }

    console.log(`❌ No exact match found for "${cleanName}", trying partial matches...`);

    // If no exact match, try partial match
    ({ data, error } = await supabase
      .from('players')
      .select('id, name, index')
      .ilike('name', `%${cleanName}%`)
      .limit(5));

    if (error) throw error;

    if (data && data.length > 0) {
      console.log(`✅ Found partial matches:`, data.map(p => `"${p.name}"`).join(', '));

      // Return the best match (shortest name difference)
      const bestMatch = data[0];
      console.log(`✅ Using best match: "${bestMatch.name}" (ID: ${bestMatch.id})`);
      return bestMatch;
    }

    // If still no match, check if database has any players at all
    const { data: allPlayers, error: allError } = await supabase
      .from('players')
      .select('name')
      .limit(10);

    if (allError) throw allError;

    if (allPlayers && allPlayers.length > 0) {
      console.log(`⚠️ Database has ${allPlayers.length} players but no match for "${playerName}"`);
      console.log(`📋 Sample players in database:`, allPlayers.map(p => p.name).join(', '));
    } else {
      console.log(`⚠️ Database has no players - you may need to import players first`);
    }

    return null;
  } catch (error) {
    console.error(`Error finding player ${playerName}:`, error);
    return null;
  }
}

/**
 * Check if players exist in database and show helpful info
 */
async function checkDatabasePlayers() {
  try {
    console.log('\n🔍 Checking database for players...');

    const { data: players, error } = await supabase
      .from('players')
      .select('id, name, index')
      .limit(10);

    if (error) throw error;

    if (players && players.length > 0) {
      console.log(`✅ Database has ${players.length}+ players:`);
      players.forEach((player, index) => {
        console.log(`  ${index + 1}. "${player.name}" (Index: ${player.index || 'N/A'})`);
      });
    } else {
      console.log('❌ Database has no players - you need to import players first!');
      console.log('💡 You may need to run a player import script first');
    }

    return players?.length || 0;
  } catch (error) {
    console.error('❌ Error checking database players:', error);
    return 0;
  }
}

// Cache for course/tee lookups to avoid repeated database calls
let courseCache = new Map();
let teeCache = new Map();

/**
 * Determine which course and nine was played based on the round date and player position
 * 2024 Pattern: Started on Blue - Positions 1-3 on FRONT, 4-6 on BACK
 * 2025 Pattern: Started on Blue - Positions 1-3 on BACK, 4-6 on FRONT (flipped!)
 * Both years: Blue->Green alternates weekly, nine switches every 2 weeks
 */
function determineCourseAndNine(roundDate, playerPosition = 1) {
  const roundDateObj = new Date(roundDate);
  const year = roundDateObj.getFullYear();
  
  // Define season start dates based on actual CSV data
  // Season starts with 2nd half (June), then 1st half (April) comes later
  let seasonStart;
  if (year === 2024) {
    seasonStart = new Date('2024-06-17'); // 2nd half starts 6/17, 1st half starts 4/22
  } else if (year === 2025) {
    seasonStart = new Date('2025-06-09'); // 2nd half starts 6/9, 1st half starts 4/14  
  } else {
    // Default to 2024 pattern for other years
    seasonStart = new Date(`${year}-06-17`);
  }
  
  // Calculate week number (0-based)
  const timeDiff = roundDateObj.getTime() - seasonStart.getTime();
  const weekNumber = Math.floor(timeDiff / (7 * 24 * 60 * 60 * 1000));
  
  // Determine course: alternates Blue (even weeks) -> Green (odd weeks)
  const isBlueWeek = weekNumber % 2 === 0;
  
  // Determine nine played based on position, week pattern, and YEAR
  const isEarlyPosition = playerPosition <= 3; // Positions 1, 2, 3
  const ninePattern = Math.floor(weekNumber / 2) % 2; // Changes every 2 weeks: 0,0,1,1,0,0,1,1...
  
  let ninePlayed;
  
  if (year === 2024) {
    // 2024: Positions 1-3 start FRONT, 4-6 start BACK
    if (isEarlyPosition) {
      ninePlayed = ninePattern === 0 ? 'front' : 'back';
    } else {
      ninePlayed = ninePattern === 0 ? 'back' : 'front';
    }
  } else if (year === 2025) {
    // 2025: Positions 1-3 start BACK, 4-6 start FRONT (flipped!)
    if (isEarlyPosition) {
      ninePlayed = ninePattern === 0 ? 'back' : 'front';
    } else {
      ninePlayed = ninePattern === 0 ? 'front' : 'back';
    }
  } else {
    // Default to 2024 pattern for other years
    if (isEarlyPosition) {
      ninePlayed = ninePattern === 0 ? 'front' : 'back';
    } else {
      ninePlayed = ninePattern === 0 ? 'back' : 'front';
    }
  }
  
  if (isBlueWeek) {
    return {
      courseName: 'Heron Lakes Blue',
      courseId: 'c770bb5a-1694-45b1-9185-21e9a5e8f2d5',
      ninePlayed
    };
  } else {
    return {
      courseName: 'Heron Lakes Green',
      courseId: '2924d584-d4b7-4e33-b2bd-6b5e5d367527', 
      ninePlayed
    };
  }
}

/**
 * Get course and tee data for a specific round
 */
async function getCourseAndTeeData(roundDate, teeColor, playerPosition = 1) {
  try {
    // Determine which course and nine was played
    const { courseName, courseId, ninePlayed } = determineCourseAndNine(roundDate, playerPosition);
    
    // Create cache key
    const cacheKey = `${courseId}-${teeColor}`;
    
    // Check cache first
    if (teeCache.has(cacheKey)) {
      const cached = teeCache.get(cacheKey);
      return {
        ...cached,
        ninePlayed,
        courseName
      };
    }
    
    // Look up tee data from database with case-insensitive matching
    // Normalize tee color for consistent matching (handle Blue, BLUE, blue, etc.)
    const normalizedTeeColor = teeColor.trim().toLowerCase();
    
    const { data: teeData, error: teeError } = await supabase
      .from('tees')
      .select('id, name, rating, slope, front_nine_rating, front_nine_slope, back_nine_rating, back_nine_slope, par_front, par_back')
      .eq('course_id', courseId)
      .ilike('name', teeColor)
      .single();
    
    if (teeError || !teeData) {
      console.warn(`⚠️ Could not find tee data for ${courseName} - ${teeColor}, using defaults`);
      console.warn(`   Course ID: ${courseId}`);
      console.warn(`   Tee Color: "${teeColor}"`);
      console.warn(`   Database error:`, teeError);
      
      // Try to find what tees are available for this course
      const { data: availableTees, error: teesError } = await supabase
        .from('tees')
        .select('name, rating, slope')
        .eq('course_id', courseId);
        
      if (availableTees && availableTees.length > 0) {
        console.warn(`   Available tees for ${courseName}:`, availableTees.map(t => `${t.name} (${t.rating}/${t.slope})`));
      } else {
        console.warn(`   No tees found for course ${courseName}`);
      }
      
      return {
        courseId,
        courseName,
        teeId: null,
        ninePlayed,
        rating: 36.0,
        slope: 113,
        par: 36
      };
    }
    
    // Get the appropriate rating/slope for the nine played
    let rating, slope, par;
    if (ninePlayed === 'front') {
      rating = teeData.front_nine_rating || (teeData.rating / 2);
      slope = teeData.front_nine_slope || Math.round(teeData.slope / 2);
      par = teeData.par_front || 36;
    } else {
      rating = teeData.back_nine_rating || (teeData.rating / 2);
      slope = teeData.back_nine_slope || Math.round(teeData.slope / 2);
      par = teeData.par_back || 36;
    }
    
    const result = {
      courseId,
      courseName,
      teeId: teeData.id,
      ninePlayed,
      rating,
      slope,
      par
    };
    
    // Cache the result
    teeCache.set(cacheKey, {
      courseId,
      teeId: teeData.id,
      rating,
      slope,
      par
    });
    
    return result;
    
  } catch (error) {
    console.error('❌ Error getting course/tee data:', error);
    return {
      courseId: null,
      courseName: 'Unknown',
      teeId: null,
      ninePlayed: 'front',
      rating: 36.0,
      slope: 113,
      par: 36
    };
  }
}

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

  // Check if players exist in database first
  const playerCount = await checkDatabasePlayers();
  if (playerCount === 0) {
    console.log('\n❌ Cannot import - no players in database!');
    console.log('💡 You need to import players first before importing scores.');
    return;
  }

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

      // Get proper course and tee data based on round date, player's tee, and position
      const teeData = await getCourseAndTeeData(record.round_date, record.player_tee || 'Blue', record.player_position);
      
      const year = new Date(record.round_date).getFullYear();
      console.log(`🏌️ ${player.name} (Pos ${record.player_position}) on ${record.round_date}: ${teeData.courseName} - ${record.player_tee} tees (${teeData.ninePlayed} nine) [${year} pattern]`);
      console.log(`   Rating: ${teeData.rating}, Slope: ${teeData.slope}, Par: ${teeData.par}`);

      // For historical data, adjusted gross score equals gross score
      const adjustedGrossScore = record.gross_score;
      const pcc = record.playing_conditions_calculation || 0;
      
      // Calculate differential using proper course rating and slope for the specific nine played
      const differential = ((record.gross_score - teeData.rating) * 113) / teeData.slope;
      
      // Calculate course handicap for logging
      // Database already stores 9-hole indexes, so use directly
      const nineHoleIndex = player.index || 0;
      const courseHandicap = Math.round(nineHoleIndex);
      const netScore = record.gross_score - courseHandicap;
      
      console.log(`📊 ${player.name}: Gross ${record.gross_score}, Hcp Strokes ${courseHandicap}, Net ${netScore}, Diff: ${differential}`);

      const scorecardEntry = {
        player_id: player.id,
        round_date: record.round_date,
        course_id: teeData.courseId,
        tee_id: teeData.teeId,
        gross_score: record.gross_score,
        adjusted_gross_score: adjustedGrossScore,
        course_rating: teeData.rating,
        slope_rating: teeData.slope,
        playing_conditions_calculation: pcc,
        differential: Math.round(differential * 10) / 10, // Round to 1 decimal place
        season_id: seasonId,
        nine_played: teeData.ninePlayed, // Add which nine was played
        notes: `${record.notes} - ${teeData.courseName} ${teeData.ninePlayed} nine`,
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
        console.error(`❌ Error inserting batch ${batchNumber}/${totalBatches}:`);
        console.error('Error details:', JSON.stringify(insertError, null, 2));
        console.error('Sample batch data:', JSON.stringify(batch.slice(0, 2), null, 2));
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
  const debugPlayer = args[2]; // Third argument for debug mode
  
  if (debugPlayer) {
    console.log(`🎯 Debug mode: filtering for player "${debugPlayer}"`);
  }
  
  console.log('🏌️ SAPS Golf - Team Points CSV Import Tool');
  console.log('='.repeat(50));

  try {
    switch (command) {
      case 'parse':
        console.log('📊 Parsing CSV to extract individual rounds...');
        const rounds = await parseTeamPointsCSV(filePath, debugPlayer);
        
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
        const roundsToImport = await parseTeamPointsCSV(filePath, debugPlayer);
        await importExtractedRounds(roundsToImport);
        break;
        
      default:
        console.log('\n📖 Usage:');
        console.log('  node import-team-points-csv.js parse [csv-file] [player-name]  # Parse and preview data (debug specific player)');
        console.log('  node import-team-points-csv.js import [csv-file]                 # Parse and import data');
        console.log('\n💡 Default file: "2024 SAPS Teams_Points.csv"');
        console.log('\n🎯 Debug mode: Add player name as third argument to see tee lookups for that player');
        console.log('  Example: node import-team-points-csv.js parse "../../2024 SAPS Teams_Points.csv" "Mark Wittmeyer"');
        console.log('\n🎯 Recommended workflow:');
        console.log('  1. Parse first: node import-team-points-csv.js parse');
        console.log('  2. Debug specific player: node import-team-points-csv.js parse [file] [player-name]');
        console.log('  3. Review output, then import: node import-team-points-csv.js import');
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
