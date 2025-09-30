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

async function fixDuplicates() {
  console.log('🔧 Fixing duplicate team season recaps...');
  
  try {
    // Get all team season recaps
    const { data: allRecaps, error: fetchError } = await supabase
      .from('team_season_recap')
      .select('*')
      .order('team_name')
      .order('created_at');
      
    if (fetchError) {
      console.error('❌ Error fetching recaps:', fetchError.message);
      return;
    }
    
    console.log(`📊 Found ${allRecaps.length} total team season recap records`);
    
    // Group by team_name + season_id
    const groups = {};
    allRecaps.forEach(recap => {
      const key = `${recap.team_name}-${recap.season_id}`;
      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(recap);
    });
    
    console.log(`📋 Found ${Object.keys(groups).length} unique team-season combinations`);
    
    let totalDeleted = 0;
    let processedGroups = 0;
    
    // Process each group
    for (const [key, recaps] of Object.entries(groups)) {
      processedGroups++;
      
      if (recaps.length > 1) {
        console.log(`\n🔍 [${processedGroups}/${Object.keys(groups).length}] Processing ${key}: ${recaps.length} duplicates`);
        
        // Keep the first one (oldest), delete the rest
        const toKeep = recaps[0];
        const toDelete = recaps.slice(1);
        
        console.log(`  ✅ Keeping: ${toKeep.id} (created: ${toKeep.created_at})`);
        
        // Delete duplicates one by one
        for (let i = 0; i < toDelete.length; i++) {
          const duplicate = toDelete[i];
          console.log(`  🗑️ Deleting ${i + 1}/${toDelete.length}: ${duplicate.id}...`);
          
          const { error: deleteError } = await supabase
            .from('team_season_recap')
            .delete()
            .eq('id', duplicate.id);
            
          if (deleteError) {
            console.error(`    ❌ Failed to delete ${duplicate.id}: ${deleteError.message}`);
          } else {
            console.log(`    ✅ Deleted ${duplicate.id}`);
            totalDeleted++;
          }
          
          // Small delay to avoid rate limiting
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      } else {
        console.log(`✅ [${processedGroups}/${Object.keys(groups).length}] ${key}: No duplicates`);
      }
    }
    
    console.log(`\n🎉 Duplicate fix complete!`);
    console.log(`📊 Summary:`);
    console.log(`   - Processed: ${processedGroups} team-season combinations`);
    console.log(`   - Deleted: ${totalDeleted} duplicate records`);
    console.log(`   - Remaining: ${allRecaps.length - totalDeleted} records`);
    
    // Verify the fix
    console.log('\n🔍 Verifying fix...');
    const { data: afterFix, error: verifyError } = await supabase
      .from('team_season_recap')
      .select('id, team_name, season_id')
      .order('team_name');
      
    if (verifyError) {
      console.error('❌ Error verifying fix:', verifyError.message);
      return;
    }
    
    console.log(`📊 After fix: ${afterFix.length} team season recap records`);
    
    // Check for remaining duplicates
    const verifyGroups = {};
    afterFix.forEach(recap => {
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
      console.log('✅ SUCCESS: No remaining duplicates found!');
      console.log('🎯 The team recap duplicates issue has been resolved.');
    } else {
      console.log(`⚠️ WARNING: ${remainingDuplicates} team-season combinations still have duplicates`);
    }
    
  } catch (error) {
    console.error('❌ Fix duplicates failed:', error);
  }
}

fixDuplicates().catch(console.error);
