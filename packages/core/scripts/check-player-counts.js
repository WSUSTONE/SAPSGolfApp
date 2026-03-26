#!/usr/bin/env node

/**
 * Check player counts and scorecard data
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

async function checkPlayerCounts() {
  try {
    // Get total players
    const { count: totalPlayers, error: totalError } = await supabase
      .from('players')
      .select('*', { count: 'exact', head: true });
    
    if (totalError) throw totalError;
    
    console.log('📊 Player Statistics:');
    console.log('='.repeat(50));
    console.log(`Total players: ${totalPlayers}`);
    
    // Get active players
    const { count: activePlayers, error: activeError } = await supabase
      .from('players')
      .select('*', { count: 'exact', head: true })
      .eq('is_active', true);
    
    if (activeError) throw activeError;
    console.log(`Active players: ${activePlayers}`);
    
    // Get players with scorecards
    const { data: playersWithRounds, error: roundsError } = await supabase
      .from('historical_scorecards')
      .select('player_id');
    
    if (roundsError) throw roundsError;
    
    const uniquePlayerIds = [...new Set(playersWithRounds.map(r => r.player_id))];
    console.log(`Players with scorecard data: ${uniquePlayerIds.length}`);
    console.log(`Players WITHOUT scorecard data: ${totalPlayers - uniquePlayerIds.length}`);
    
    // Check for duplicate players
    const { data: allPlayers, error: allError } = await supabase
      .from('players')
      .select('id, name, email')
      .order('name');
    
    if (allError) throw allError;
    
    // Find duplicate names
    const nameMap = new Map();
    const emailMap = new Map();
    
    for (const player of allPlayers) {
      // Check name duplicates
      if (nameMap.has(player.name)) {
        nameMap.get(player.name).push(player);
      } else {
        nameMap.set(player.name, [player]);
      }
      
      // Check email duplicates (if email exists)
      if (player.email) {
        if (emailMap.has(player.email)) {
          emailMap.get(player.email).push(player);
        } else {
          emailMap.set(player.email, [player]);
        }
      }
    }
    
    // Report duplicates
    const duplicateNames = Array.from(nameMap.entries()).filter(([_, players]) => players.length > 1);
    const duplicateEmails = Array.from(emailMap.entries()).filter(([_, players]) => players.length > 1);
    
    if (duplicateNames.length > 0) {
      console.log(`\n⚠️ Found ${duplicateNames.length} duplicate player names:`);
      for (const [name, players] of duplicateNames) {
        console.log(`  - "${name}" (${players.length} copies):`);
        for (const p of players) {
          console.log(`    • ID: ${p.id}, Email: ${p.email || 'N/A'}`);
        }
      }
    } else {
      console.log('\n✅ No duplicate player names found');
    }
    
    if (duplicateEmails.length > 0) {
      console.log(`\n⚠️ Found ${duplicateEmails.length} duplicate emails:`);
      for (const [email, players] of duplicateEmails) {
        console.log(`  - "${email}" (${players.length} copies):`);
        for (const p of players) {
          console.log(`    • ID: ${p.id}, Name: ${p.name}`);
        }
      }
    } else {
      console.log('✅ No duplicate emails found');
    }
    
  } catch (error) {
    console.error('❌ Error:', error);
  }
}

checkPlayerCounts().catch(console.error);
