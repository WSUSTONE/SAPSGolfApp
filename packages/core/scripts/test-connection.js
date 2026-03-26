const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../mobile/.env') });

const supabaseUrl = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

console.log('🔍 Testing database connection...');
console.log('Environment variables:');
console.log('SUPABASE_URL:', supabaseUrl ? `${supabaseUrl.substring(0, 30)}...` : 'Not set');
console.log('SUPABASE_ANON_KEY:', supabaseKey ? `${supabaseKey.substring(0, 10)}...` : 'Not set');

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function testConnection() {
  try {
    // Test 1: Count team season recaps
    console.log('\n📊 Testing database queries...');
    const { count: teamRecapCount, error: countError } = await supabase
      .from('team_season_recap')
      .select('*', { count: 'exact', head: true });
      
    if (countError) {
      console.error('❌ Error counting team recaps:', countError.message);
      return;
    }
    
    console.log(`✅ Team season recaps: ${teamRecapCount}`);
    
    // Test 2: Try to insert a test record
    console.log('\n🧪 Testing insert operation...');
    const testRecord = {
      team_name: 'TEST_TEAM_DELETE_ME',
      season_id: 'test-season-id',
      team_id: 'test-team-id',
      final_rank: 999,
      total_points: 0,
      first_half_points: 0,
      second_half_points: 0,
      first_half_matches_played: 0,
      second_half_matches_played: 0,
      matches_played: 0,
      notes: 'Test record - should be deleted immediately'
    };
    
    const { data: insertedRecord, error: insertError } = await supabase
      .from('team_season_recap')
      .insert(testRecord)
      .select()
      .single();
      
    if (insertError) {
      console.error('❌ Error inserting test record:', insertError.message);
      return;
    }
    
    console.log(`✅ Inserted test record: ${insertedRecord.id}`);
    
    // Test 3: Try to delete the test record
    console.log('\n🗑️ Testing delete operation...');
    const { error: deleteError } = await supabase
      .from('team_season_recap')
      .delete()
      .eq('id', insertedRecord.id);
      
    if (deleteError) {
      console.error('❌ Error deleting test record:', deleteError.message);
      return;
    }
    
    console.log(`✅ Deleted test record: ${insertedRecord.id}`);
    
    // Test 4: Verify deletion
    console.log('\n🔍 Verifying deletion...');
    const { data: verifyRecord, error: verifyError } = await supabase
      .from('team_season_recap')
      .select('*')
      .eq('id', insertedRecord.id)
      .single();
      
    if (verifyError && verifyError.code === 'PGRST116') {
      console.log('✅ Test record successfully deleted (not found)');
    } else if (verifyRecord) {
      console.log('⚠️ Test record still exists after deletion!');
      console.log('This suggests there may be a database replication lag or permission issue.');
    } else {
      console.error('❌ Unexpected error verifying deletion:', verifyError?.message);
    }
    
    // Test 5: Count again to see if it changed
    console.log('\n📊 Final count check...');
    const { count: finalCount, error: finalCountError } = await supabase
      .from('team_season_recap')
      .select('*', { count: 'exact', head: true });
      
    if (finalCountError) {
      console.error('❌ Error counting final records:', finalCountError.message);
      return;
    }
    
    console.log(`📊 Final team season recaps: ${finalCount}`);
    
    if (finalCount === teamRecapCount) {
      console.log('✅ Database operations are working correctly');
      console.log('🔍 The duplicate issue may be due to the import script running multiple times');
    } else {
      console.log('⚠️ Record count changed, which is expected from our test');
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

testConnection().catch(console.error);
