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

async function resetHistoricalData() {
  console.log('🔄 Resetting all historical data...');
  
  try {
    // Step 1: Delete all team season recaps
    console.log('\n1️⃣ Deleting all team season recaps...');
    const { error: deleteTeamRecapsError } = await supabase
      .from('team_season_recap')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all records
      
    if (deleteTeamRecapsError) {
      console.error('❌ Failed to delete team recaps:', deleteTeamRecapsError.message);
      return;
    }
    console.log('✅ Deleted all team season recaps');
    
    // Step 2: Delete all player season recaps
    console.log('\n2️⃣ Deleting all player season recaps...');
    const { error: deletePlayerRecapsError } = await supabase
      .from('player_season_recap')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Delete all records
      
    if (deletePlayerRecapsError) {
      console.error('❌ Failed to delete player recaps:', deletePlayerRecapsError.message);
      return;
    }
    console.log('✅ Deleted all player season recaps');
    
    // Step 3: Delete historical teams (keep current season teams)
    console.log('\n3️⃣ Deleting historical teams...');
    
    // First, get the current active season
    const { data: currentSeason } = await supabase
      .from('seasons')
      .select('id')
      .eq('is_active', true)
      .single();
      
    if (currentSeason) {
      // Delete teams that are NOT from the current season
      const { error: deleteTeamsError } = await supabase
        .from('teams')
        .delete()
        .neq('season_id', currentSeason.id);
        
      if (deleteTeamsError) {
        console.error('❌ Failed to delete historical teams:', deleteTeamsError.message);
        return;
      }
      console.log('✅ Deleted historical teams (kept current season teams)');
    } else {
      console.log('⚠️ No active season found, skipping team cleanup');
    }
    
    // Step 4: Delete historical players (those marked as inactive)
    console.log('\n4️⃣ Deleting historical players...');
    const { error: deletePlayersError } = await supabase
      .from('players')
      .delete()
      .eq('is_active', false);
      
    if (deletePlayersError) {
      console.error('❌ Failed to delete historical players:', deletePlayersError.message);
      return;
    }
    console.log('✅ Deleted historical players');
    
    // Step 5: Delete historical seasons (keep current season)
    console.log('\n5️⃣ Deleting historical seasons...');
    const { error: deleteSeasonsError } = await supabase
      .from('seasons')
      .delete()
      .eq('is_active', false);
      
    if (deleteSeasonsError) {
      console.error('❌ Failed to delete historical seasons:', deleteSeasonsError.message);
      return;
    }
    console.log('✅ Deleted historical seasons');
    
    console.log('\n🎉 Historical data reset complete!');
    console.log('\n📝 Next steps:');
    console.log('   1. Run the import script again: node import-historical-data.js');
    console.log('   2. The import should now create clean, non-duplicate data');
    
  } catch (error) {
    console.error('❌ Reset failed:', error);
  }
}

// Confirm before running
console.log('⚠️  WARNING: This will delete ALL historical data!');
console.log('   - All team season recaps');
console.log('   - All player season recaps'); 
console.log('   - All historical teams');
console.log('   - All historical players');
console.log('   - All historical seasons');
console.log('');
console.log('Current season data will be preserved.');
console.log('');

// For safety, require explicit confirmation
const args = process.argv.slice(2);
if (!args.includes('--confirm')) {
  console.log('❌ Add --confirm flag to proceed: node reset-historical-data.js --confirm');
  process.exit(1);
}

resetHistoricalData().catch(console.error);
