#!/usr/bin/env node

/**
 * Detailed analysis of historical_scorecards to find all unique players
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

console.log(`🔗 Connecting to Supabase: ${supabaseUrl}\n`);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function analyzeHistoricalScorecards() {
  try {
    console.log('📊 Analyzing historical_scorecards table...');
    console.log('='.repeat(60));
    
    // Get ALL scorecards (fetch in batches to handle large datasets)
    let allScorecards = [];
    let from = 0;
    const batchSize = 1000;
    let hasMore = true;
    
    console.log('⏳ Fetching all scorecard records...');
    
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
    
    console.log(`\n✅ Total scorecard records: ${allScorecards.length}`);
    
    // Extract unique player IDs
    const uniquePlayerIds = [...new Set(allScorecards.map(sc => sc.player_id))];
    console.log(`📋 Unique player IDs in scorecards: ${uniquePlayerIds.length}`);
    
    // Now lookup each player in the players table
    console.log('\n🔍 Looking up players in players table...');
    
    const { data: players, error: playersError } = await supabase
      .from('players')
      .select('id, name, email, index, is_active')
      .in('id', uniquePlayerIds)
      .order('name');
    
    if (playersError) throw playersError;
    
    console.log(`✅ Found ${players.length} players in players table`);
    
    // Calculate scorecard counts per player
    const scorecardCounts = {};
    for (const sc of allScorecards) {
      scorecardCounts[sc.player_id] = (scorecardCounts[sc.player_id] || 0) + 1;
    }
    
    // Find players with scorecards but not in players table
    const missingPlayers = uniquePlayerIds.filter(id => !players.find(p => p.id === id));
    
    if (missingPlayers.length > 0) {
      console.log(`\n⚠️ WARNING: ${missingPlayers.length} player IDs in scorecards NOT found in players table:`);
      for (const id of missingPlayers.slice(0, 10)) {
        console.log(`  - ${id} (${scorecardCounts[id]} scorecards)`);
      }
      if (missingPlayers.length > 10) {
        console.log(`  ... and ${missingPlayers.length - 10} more`);
      }
    }
    
    // Summary by activity
    console.log('\n📊 Player Summary:');
    console.log('='.repeat(60));
    
    const activePlayers = players.filter(p => p.is_active);
    const inactivePlayers = players.filter(p => !p.is_active);
    
    console.log(`Active players with scorecards: ${activePlayers.length}`);
    console.log(`Inactive players with scorecards: ${inactivePlayers.length}`);
    
    // Top players by scorecard count
    console.log('\n🏆 Top 10 players by scorecard count:');
    const sortedPlayers = players
      .map(p => ({ ...p, count: scorecardCounts[p.id] || 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
    
    for (let i = 0; i < sortedPlayers.length; i++) {
      const p = sortedPlayers[i];
      console.log(`  ${i + 1}. ${p.name}: ${p.count} rounds (Index: ${p.index}, Active: ${p.is_active ? 'Yes' : 'No'})`);
    }
    
    // Players with few scorecards
    const playersWithFewRounds = players
      .map(p => ({ ...p, count: scorecardCounts[p.id] || 0 }))
      .filter(p => p.count < 5)
      .sort((a, b) => a.count - b.count);
    
    if (playersWithFewRounds.length > 0) {
      console.log(`\n⚠️ ${playersWithFewRounds.length} players with less than 5 rounds:`);
      for (const p of playersWithFewRounds.slice(0, 20)) {
        console.log(`  - ${p.name}: ${p.count} rounds (Index: ${p.index}, Active: ${p.is_active ? 'Yes' : 'No'})`);
      }
      if (playersWithFewRounds.length > 20) {
        console.log(`  ... and ${playersWithFewRounds.length - 20} more`);
      }
    }
    
    // Get total player count
    const { count: totalPlayers } = await supabase
      .from('players')
      .select('*', { count: 'exact', head: true });
    
    console.log('\n📈 Overall Statistics:');
    console.log('='.repeat(60));
    console.log(`Total players in database: ${totalPlayers}`);
    console.log(`Players with scorecard data: ${players.length}`);
    console.log(`Players WITHOUT scorecard data: ${totalPlayers - players.length}`);
    console.log(`Total scorecard records: ${allScorecards.length}`);
    console.log(`Average rounds per player: ${Math.round(allScorecards.length / players.length)}`);
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

analyzeHistoricalScorecards().catch(console.error);
