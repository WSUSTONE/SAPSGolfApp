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

async function forceReset() {
  console.log('💥 FORCE RESET: Deleting ALL historical data...');
  
  try {
    // Step 1: Delete ALL team season recaps (ignore foreign keys)
    console.log('\n1️⃣ Force deleting ALL team season recaps...');
    
    // Get count first
    const { count: teamRecapCount } = await supabase
      .from('team_season_recap')
      .select('*', { count: 'exact', head: true });
    
    console.log(`Found ${teamRecapCount} team season recap records`);
    
    // Delete in batches to avoid timeouts
    let deleted = 0;
    const batchSize = 100;
    
    while (true) {
      const { data: batch, error: fetchError } = await supabase
        .from('team_season_recap')
        .select('id')
        .limit(batchSize);
        
      if (fetchError) {
        console.error('Error fetching batch:', fetchError.message);
        break;
      }
      
      if (!batch || batch.length === 0) {
        break;
      }
      
      const ids = batch.map(item => item.id);
      const { error: deleteError } = await supabase
        .from('team_season_recap')
        .delete()
        .in('id', ids);
        
      if (deleteError) {
        console.error('Error deleting batch:', deleteError.message);
        break;
      }
      
      deleted += batch.length;
      console.log(`  Deleted ${deleted}/${teamRecapCount} team season recaps...`);
      
      if (batch.length < batchSize) {
        break;
      }
    }
    
    console.log(`✅ Deleted ${deleted} team season recap records`);
    
    // Step 2: Delete ALL player season recaps
    console.log('\n2️⃣ Force deleting ALL player season recaps...');
    
    const { count: playerRecapCount } = await supabase
      .from('player_season_recap')
      .select('*', { count: 'exact', head: true });
    
    console.log(`Found ${playerRecapCount} player season recap records`);
    
    deleted = 0;
    while (true) {
      const { data: batch, error: fetchError } = await supabase
        .from('player_season_recap')
        .select('id')
        .limit(batchSize);
        
      if (fetchError) {
        console.error('Error fetching batch:', fetchError.message);
        break;
      }
      
      if (!batch || batch.length === 0) {
        break;
      }
      
      const ids = batch.map(item => item.id);
      const { error: deleteError } = await supabase
        .from('player_season_recap')
        .delete()
        .in('id', ids);
        
      if (deleteError) {
        console.error('Error deleting batch:', deleteError.message);
        break;
      }
      
      deleted += batch.length;
      console.log(`  Deleted ${deleted}/${playerRecapCount} player season recaps...`);
      
      if (batch.length < batchSize) {
        break;
      }
    }
    
    console.log(`✅ Deleted ${deleted} player season recap records`);
    
    // Step 3: Delete ALL teams
    console.log('\n3️⃣ Force deleting ALL teams...');
    
    const { count: teamCount } = await supabase
      .from('teams')
      .select('*', { count: 'exact', head: true });
    
    console.log(`Found ${teamCount} team records`);
    
    deleted = 0;
    while (true) {
      const { data: batch, error: fetchError } = await supabase
        .from('teams')
        .select('id')
        .limit(batchSize);
        
      if (fetchError) {
        console.error('Error fetching batch:', fetchError.message);
        break;
      }
      
      if (!batch || batch.length === 0) {
        break;
      }
      
      const ids = batch.map(item => item.id);
      const { error: deleteError } = await supabase
        .from('teams')
        .delete()
        .in('id', ids);
        
      if (deleteError) {
        console.error('Error deleting batch:', deleteError.message);
        break;
      }
      
      deleted += batch.length;
      console.log(`  Deleted ${deleted}/${teamCount} teams...`);
      
      if (batch.length < batchSize) {
        break;
      }
    }
    
    console.log(`✅ Deleted ${deleted} team records`);
    
    // Step 4: Delete ALL players (except those in current season)
    console.log('\n4️⃣ Force deleting ALL players...');
    
    const { count: playerCount } = await supabase
      .from('players')
      .select('*', { count: 'exact', head: true });
    
    console.log(`Found ${playerCount} player records`);
    
    deleted = 0;
    while (true) {
      const { data: batch, error: fetchError } = await supabase
        .from('players')
        .select('id')
        .limit(batchSize);
        
      if (fetchError) {
        console.error('Error fetching batch:', fetchError.message);
        break;
      }
      
      if (!batch || batch.length === 0) {
        break;
      }
      
      const ids = batch.map(item => item.id);
      const { error: deleteError } = await supabase
        .from('players')
        .delete()
        .in('id', ids);
        
      if (deleteError) {
        console.error('Error deleting batch:', deleteError.message);
        break;
      }
      
      deleted += batch.length;
      console.log(`  Deleted ${deleted}/${playerCount} players...`);
      
      if (batch.length < batchSize) {
        break;
      }
    }
    
    console.log(`✅ Deleted ${deleted} player records`);
    
    // Step 5: Delete ALL seasons
    console.log('\n5️⃣ Force deleting ALL seasons...');
    
    const { count: seasonCount } = await supabase
      .from('seasons')
      .select('*', { count: 'exact', head: true });
    
    console.log(`Found ${seasonCount} season records`);
    
    deleted = 0;
    while (true) {
      const { data: batch, error: fetchError } = await supabase
        .from('seasons')
        .select('id')
        .limit(batchSize);
        
      if (fetchError) {
        console.error('Error fetching batch:', fetchError.message);
        break;
      }
      
      if (!batch || batch.length === 0) {
        break;
      }
      
      const ids = batch.map(item => item.id);
      const { error: deleteError } = await supabase
        .from('seasons')
        .delete()
        .in('id', ids);
        
      if (deleteError) {
        console.error('Error deleting batch:', deleteError.message);
        break;
      }
      
      deleted += batch.length;
      console.log(`  Deleted ${deleted}/${seasonCount} seasons...`);
      
      if (batch.length < batchSize) {
        break;
      }
    }
    
    console.log(`✅ Deleted ${deleted} season records`);
    
    console.log('\n🎉 FORCE RESET COMPLETE!');
    console.log('All historical data has been completely removed.');
    console.log('\n📝 Next steps:');
    console.log('   1. Run the import script: node import-historical-data.js');
    console.log('   2. This will create fresh, clean data');
    
  } catch (error) {
    console.error('❌ Force reset failed:', error);
  }
}

// Require explicit confirmation
const args = process.argv.slice(2);
if (!args.includes('--force')) {
  console.log('⚠️  WARNING: This will delete EVERYTHING!');
  console.log('   - ALL team season recaps');
  console.log('   - ALL player season recaps'); 
  console.log('   - ALL teams');
  console.log('   - ALL players');
  console.log('   - ALL seasons');
  console.log('');
  console.log('❌ Add --force flag to proceed: node force-reset.js --force');
  process.exit(1);
}

forceReset().catch(console.error);
