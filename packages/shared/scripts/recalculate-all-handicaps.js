#!/usr/bin/env node

/**
 * Script to recalculate handicap indexes for all players after duplicate cleanup
 */

const { createClient } = require('@supabase/supabase-js');
const path = require('path');

// Load environment variables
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
                          process.env.VITE_SUPABASE_ANON_KEY ||
                          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

console.log(`🔗 Connecting to Supabase: ${supabaseUrl}`);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Recalculate handicap index for a player using RPC function
 */
async function recalculateHandicapIndex(playerId, latestRoundDate, playerName) {
  try {
    const { data, error } = await supabase.rpc('calculate_handicap_index', {
      p_player_id: playerId,
      p_calculation_date: latestRoundDate
    });

    if (error) {
      console.warn(`⚠️ ${playerName}: RPC error - ${error.message}`);
      return;
    }

    if (data && data.length > 0) {
      const result = data[0];
      console.log(`✅ ${playerName}: Updated handicap to ${result.handicap_index} (using ${result.rounds_used} rounds)`);
    } else {
      console.log(`⚠️ ${playerName}: No handicap calculated (insufficient rounds)`);
    }
  } catch (error) {
    console.error(`❌ ${playerName}: Error - ${error.message}`);
  }
}

async function recalculateAllHandicaps() {
  try {
    console.log('🔄 Recalculating handicap indexes for all players...');
    
    // Get all players who have historical scorecards
    const { data: playersWithRounds, error } = await supabase
      .from('historical_scorecards')
      .select('player_id, round_date')
      .order('round_date', { ascending: false });
    
    if (error) throw error;
    
    // Group by player and get their latest round date
    const playerMap = new Map();
    playersWithRounds.forEach(record => {
      if (!playerMap.has(record.player_id)) {
        playerMap.set(record.player_id, record.round_date);
      }
    });
    
    console.log(`📊 Found ${playerMap.size} players with scorecard data`);
    
    // Get player names
    const playerIds = Array.from(playerMap.keys());
    const { data: players, error: playersError } = await supabase
      .from('players')
      .select('id, name')
      .in('id', playerIds);
    
    if (playersError) throw playersError;
    
    // Create name lookup
    const nameMap = new Map();
    players.forEach(player => {
      nameMap.set(player.id, player.name);
    });
    
    // Recalculate handicaps for all players
    let count = 0;
    for (const [playerId, latestRoundDate] of playerMap) {
      count++;
      const playerName = nameMap.get(playerId) || 'Unknown Player';
      console.log(`\n[${count}/${playerMap.size}] Processing ${playerName}...`);
      
      await recalculateHandicapIndex(playerId, latestRoundDate, playerName);
      
      // Small delay to avoid overwhelming the database
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    console.log('\n🎉 Handicap recalculation completed for all players!');
    
  } catch (error) {
    console.error('❌ Error recalculating handicaps:', error);
  }
}

async function main() {
  console.log('🏌️ SAPS Golf - Recalculate All Handicaps');
  console.log('='.repeat(50));
  
  await recalculateAllHandicaps();
}

if (require.main === module) {
  main().catch(console.error);
}
