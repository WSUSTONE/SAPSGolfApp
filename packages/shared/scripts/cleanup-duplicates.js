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

async function cleanupDuplicates() {
  console.log('🧹 Starting cleanup of duplicate team season recaps...');
  
  try {
    // Get all team season recaps
    const { data: recaps, error } = await supabase
      .from('team_season_recap')
      .select('*')
      .order('team_name', { ascending: true })
      .order('created_at', { ascending: true }); // Keep the oldest one
      
    if (error) {
      console.error('Error fetching recaps:', error);
      return;
    }
    
    console.log(`Found ${recaps.length} team season recap records`);
    
    // Group by team_name and season_id
    const groups = {};
    recaps.forEach(recap => {
      const key = `${recap.team_name}-${recap.season_id}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(recap);
    });
    
    console.log(`Found ${Object.keys(groups).length} unique team-season combinations`);
    
    // Process each group
    let totalDeleted = 0;
    for (const [key, items] of Object.entries(groups)) {
      if (items.length > 1) {
        console.log(`\n🔍 Processing ${key}: ${items.length} duplicates`);
        
        // Keep the first one (oldest by created_at), delete the rest
        const toKeep = items[0];
        const toDelete = items.slice(1);
        
        console.log(`  ✅ Keeping: ${toKeep.id} (created: ${toKeep.created_at})`);
        console.log(`  ❌ Deleting ${toDelete.length} duplicates...`);
        
        // Delete duplicates
        for (const duplicate of toDelete) {
          const { error: deleteError } = await supabase
            .from('team_season_recap')
            .delete()
            .eq('id', duplicate.id);
            
          if (deleteError) {
            console.error(`    ❌ Failed to delete ${duplicate.id}:`, deleteError.message);
          } else {
            console.log(`    ✅ Deleted ${duplicate.id}`);
            totalDeleted++;
          }
        }
      } else {
        console.log(`✅ ${key}: No duplicates`);
      }
    }
    
    console.log(`\n🎉 Cleanup complete! Deleted ${totalDeleted} duplicate records`);
    
    // Verify cleanup
    const { data: afterCleanup, error: verifyError } = await supabase
      .from('team_season_recap')
      .select('id, team_name, season_id')
      .order('team_name');
      
    if (verifyError) {
      console.error('Error verifying cleanup:', verifyError);
      return;
    }
    
    console.log(`\n📊 After cleanup: ${afterCleanup.length} team season recap records remain`);
    
    // Check for remaining duplicates
    const verifyGroups = {};
    afterCleanup.forEach(recap => {
      const key = `${recap.team_name}-${recap.season_id}`;
      if (!verifyGroups[key]) verifyGroups[key] = [];
      verifyGroups[key].push(recap);
    });
    
    let remainingDuplicates = 0;
    Object.entries(verifyGroups).forEach(([key, items]) => {
      if (items.length > 1) {
        remainingDuplicates++;
        console.log(`⚠️ Still has duplicates: ${key} (${items.length} entries)`);
      }
    });
    
    if (remainingDuplicates === 0) {
      console.log('✅ No remaining duplicates found!');
    } else {
      console.log(`⚠️ ${remainingDuplicates} team-season combinations still have duplicates`);
    }
    
  } catch (error) {
    console.error('❌ Cleanup failed:', error);
  }
}

// Run cleanup
cleanupDuplicates().catch(console.error);
