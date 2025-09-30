const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../mobile/.env') });

const supabaseUrl = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function sqlCleanup() {
  console.log('🗑️ Using SQL to clean up historical data...');
  
  try {
    // Use raw SQL to truncate tables in the correct order
    console.log('\n1️⃣ Truncating team_season_recap table...');
    const { error: truncateTeamRecapError } = await supabase.rpc('exec_sql', {
      sql: 'TRUNCATE TABLE team_season_recap CASCADE;'
    });
    
    if (truncateTeamRecapError) {
      console.log('Truncate failed, trying delete all...');
      // Fallback to delete all
      const { error: deleteError } = await supabase
        .from('team_season_recap')
        .delete()
        .gte('id', '00000000-0000-0000-0000-000000000000');
      
      if (deleteError) {
        console.error('❌ Failed to delete team recaps:', deleteError.message);
      } else {
        console.log('✅ Deleted all team season recaps');
      }
    } else {
      console.log('✅ Truncated team_season_recap table');
    }
    
    console.log('\n2️⃣ Truncating player_season_recap table...');
    const { error: truncatePlayerRecapError } = await supabase.rpc('exec_sql', {
      sql: 'TRUNCATE TABLE player_season_recap CASCADE;'
    });
    
    if (truncatePlayerRecapError) {
      console.log('Truncate failed, trying delete all...');
      const { error: deleteError } = await supabase
        .from('player_season_recap')
        .delete()
        .gte('id', '00000000-0000-0000-0000-000000000000');
      
      if (deleteError) {
        console.error('❌ Failed to delete player recaps:', deleteError.message);
      } else {
        console.log('✅ Deleted all player season recaps');
      }
    } else {
      console.log('✅ Truncated player_season_recap table');
    }
    
    console.log('\n3️⃣ Truncating teams table...');
    const { error: truncateTeamsError } = await supabase.rpc('exec_sql', {
      sql: 'TRUNCATE TABLE teams CASCADE;'
    });
    
    if (truncateTeamsError) {
      console.log('Truncate failed, trying delete all...');
      const { error: deleteError } = await supabase
        .from('teams')
        .delete()
        .gte('id', '00000000-0000-0000-0000-000000000000');
      
      if (deleteError) {
        console.error('❌ Failed to delete teams:', deleteError.message);
      } else {
        console.log('✅ Deleted all teams');
      }
    } else {
      console.log('✅ Truncated teams table');
    }
    
    console.log('\n4️⃣ Truncating players table...');
    const { error: truncatePlayersError } = await supabase.rpc('exec_sql', {
      sql: 'TRUNCATE TABLE players CASCADE;'
    });
    
    if (truncatePlayersError) {
      console.log('Truncate failed, trying delete all...');
      const { error: deleteError } = await supabase
        .from('players')
        .delete()
        .gte('id', '00000000-0000-0000-0000-000000000000');
      
      if (deleteError) {
        console.error('❌ Failed to delete players:', deleteError.message);
      } else {
        console.log('✅ Deleted all players');
      }
    } else {
      console.log('✅ Truncated players table');
    }
    
    console.log('\n5️⃣ Truncating seasons table...');
    const { error: truncateSeasonsError } = await supabase.rpc('exec_sql', {
      sql: 'TRUNCATE TABLE seasons CASCADE;'
    });
    
    if (truncateSeasonsError) {
      console.log('Truncate failed, trying delete all...');
      const { error: deleteError } = await supabase
        .from('seasons')
        .delete()
        .gte('id', '00000000-0000-0000-0000-000000000000');
      
      if (deleteError) {
        console.error('❌ Failed to delete seasons:', deleteError.message);
      } else {
        console.log('✅ Deleted all seasons');
      }
    } else {
      console.log('✅ Truncated seasons table');
    }
    
    console.log('\n🎉 SQL cleanup complete!');
    console.log('All historical data should now be removed.');
    
  } catch (error) {
    console.error('❌ SQL cleanup failed:', error);
    console.log('\n🔄 Trying manual cleanup approach...');
    
    // Manual cleanup as fallback
    try {
      // Try to delete everything manually
      await supabase.from('team_season_recap').delete().neq('id', '');
      await supabase.from('player_season_recap').delete().neq('id', '');
      await supabase.from('teams').delete().neq('id', '');
      await supabase.from('players').delete().neq('id', '');
      await supabase.from('seasons').delete().neq('id', '');
      
      console.log('✅ Manual cleanup completed');
    } catch (manualError) {
      console.error('❌ Manual cleanup also failed:', manualError);
    }
  }
}

// Require confirmation
const args = process.argv.slice(2);
if (!args.includes('--confirm')) {
  console.log('⚠️  WARNING: This will delete ALL data from these tables:');
  console.log('   - team_season_recap');
  console.log('   - player_season_recap'); 
  console.log('   - teams');
  console.log('   - players');
  console.log('   - seasons');
  console.log('');
  console.log('❌ Add --confirm flag to proceed: node sql-cleanup.js --confirm');
  process.exit(1);
}

sqlCleanup().catch(console.error);
