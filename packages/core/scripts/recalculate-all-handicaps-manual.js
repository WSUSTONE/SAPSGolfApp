#!/usr/bin/env node

/**
 * Script to manually recalculate handicap indexes for all players using USGA method
 */

const { createClient } = require('@supabase/supabase-js');
const path = require('path');

// Load environment variables
require('dotenv').config({ path: path.join(__dirname, '../../..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '../..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL || 
                   process.env.VITE_SUPABASE_URL || 
                   'https://sqqpnlotyyootgdjzqkz.supabase.co';

const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 
                          process.env.SUPABASE_SERVICE_KEY ||
                          process.env.VITE_SUPABASE_ANON_KEY ||
                          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

console.log(`🔗 Connecting to Supabase: ${supabaseUrl}`);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Calculate handicap index using USGA method
 */
function calculateHandicapIndex(differentials) {
  if (differentials.length < 5) {
    return null; // Need at least 5 rounds
  }

  // Sort differentials from lowest to highest
  const sortedDifferentials = differentials.sort((a, b) => a - b);
  
  // Determine how many lowest differentials to use based on number of rounds
  let numToUse;
  if (differentials.length >= 20) numToUse = 8;       // Use lowest 8 of 20+
  else if (differentials.length >= 19) numToUse = 7;  // Use lowest 7 of 19
  else if (differentials.length >= 18) numToUse = 6;  // Use lowest 6 of 18
  else if (differentials.length >= 17) numToUse = 5;  // Use lowest 5 of 17
  else if (differentials.length >= 16) numToUse = 4;  // Use lowest 4 of 16
  else if (differentials.length >= 15) numToUse = 3;  // Use lowest 3 of 15
  else if (differentials.length >= 14) numToUse = 2;  // Use lowest 2 of 14
  else if (differentials.length >= 13) numToUse = 1;  // Use lowest 1 of 13
  else numToUse = 1; // Use lowest 1 for 5-12 rounds

  const selectedDifferentials = sortedDifferentials.slice(0, numToUse);
  const average = selectedDifferentials.reduce((sum, diff) => sum + diff, 0) / selectedDifferentials.length;
  
  // Handicap Index = average * 0.96 (96% multiplier)
  const handicapIndex = average * 0.96;
  
  return Math.round(handicapIndex * 10) / 10; // Round to 1 decimal place
}

/**
 * Recalculate handicap for a single player
 */
async function recalculatePlayerHandicap(playerId, playerName) {
  try {
    // Get player's last 20 rounds
    const { data: rounds, error } = await supabase
      .from('historical_scorecards')
      .select('round_date, differential')
      .eq('player_id', playerId)
      .order('round_date', { ascending: false })
      .limit(20);

    if (error) throw error;

    if (!rounds || rounds.length < 5) {
      console.log(`⚠️ ${playerName}: Insufficient rounds (${rounds?.length || 0}) - need at least 5`);
      return;
    }

    // Extract differentials
    const differentials = rounds.map(r => parseFloat(r.differential));
    
    // Calculate new handicap index
    const newIndex = calculateHandicapIndex(differentials);
    
    if (newIndex === null) {
      console.log(`⚠️ ${playerName}: Could not calculate handicap`);
      return;
    }

    // Update player's handicap index
    const { error: updateError } = await supabase
      .from('players')
      .update({ 
        index: newIndex,
        updated_at: new Date().toISOString()
      })
      .eq('id', playerId);

    if (updateError) throw updateError;

    console.log(`✅ ${playerName}: Updated handicap to ${newIndex} (using ${rounds.length} rounds)`);
    
    return {
      playerId,
      playerName,
      oldIndex: null, // We don't track the old value here
      newIndex,
      roundsUsed: rounds.length
    };

  } catch (error) {
    console.error(`❌ ${playerName}: Error - ${error.message}`);
    return null;
  }
}

/**
 * Recalculate handicaps for all players
 */
async function recalculateAllHandicaps() {
  try {
    console.log('🔄 Recalculating handicap indexes for all players...');
    
    // Get all players who have historical scorecards (fetch in batches)
    let allScorecards = [];
    let from = 0;
    const batchSize = 1000;
    let hasMore = true;
    
    console.log('⏳ Fetching all scorecard records to find unique players...');
    
    while (hasMore) {
      const { data, error } = await supabase
        .from('historical_scorecards')
        .select('player_id')
        .range(from, from + batchSize - 1);
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        allScorecards = allScorecards.concat(data);
        from += batchSize;
        process.stdout.write(`\r  Fetched ${allScorecards.length} records...`);
      } else {
        hasMore = false;
      }
    }
    
    console.log(`\n✅ Analyzed ${allScorecards.length} scorecard records`);
    
    // Get unique player IDs
    const uniquePlayerIds = [...new Set(allScorecards.map(r => r.player_id))];
    
    console.log(`📊 Found ${uniquePlayerIds.length} unique players with scorecard data`);
    
    // Get player names
    const { data: players, error: playersError } = await supabase
      .from('players')
      .select('id, name, index')
      .in('id', uniquePlayerIds)
      .order('name');
    
    if (playersError) throw playersError;
    
    console.log(`👥 Processing ${players.length} players...\n`);
    
    // Track results
    const results = {
      updated: 0,
      skipped: 0,
      errors: 0,
      totalPlayers: players.length
    };
    
    // Process each player
    for (let i = 0; i < players.length; i++) {
      const player = players[i];
      const progress = `[${i + 1}/${players.length}]`;
      
      console.log(`${progress} Processing ${player.name}...`);
      
      const result = await recalculatePlayerHandicap(player.id, player.name);
      
      if (result) {
        results.updated++;
      } else {
        results.skipped++;
      }
      
      // Small delay to avoid overwhelming the database
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    // Summary
    console.log('\n🎉 Handicap recalculation completed!');
    console.log('='.repeat(50));
    console.log(`📊 Summary:`);
    console.log(`  Total players: ${results.totalPlayers}`);
    console.log(`  ✅ Updated: ${results.updated}`);
    console.log(`  ⚠️ Skipped: ${results.skipped}`);
    console.log(`  ❌ Errors: ${results.errors}`);
    
  } catch (error) {
    console.error('❌ Error recalculating handicaps:', error);
  }
}

async function main() {
  console.log('🏌️ SAPS Golf - Recalculate All Handicaps (Manual USGA Method)');
  console.log('='.repeat(60));
  console.log('📋 Using USGA handicap calculation method:');
  console.log('   • Lowest 8 differentials of 20+ rounds');
  console.log('   • Average × 0.96 multiplier');
  console.log('   • Minimum 5 rounds required\n');
  
  await recalculateAllHandicaps();
}

if (require.main === module) {
  main().catch(console.error);
}
