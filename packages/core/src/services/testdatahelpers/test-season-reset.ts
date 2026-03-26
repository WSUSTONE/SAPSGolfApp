/**
 * Test script for Season Reset functionality
 * Run this to verify the reset system is working properly
 */

import { createClient } from '@supabase/supabase-js';
import { SeasonResetService } from './seasonResetService';

// You'll need to update these with your actual Supabase credentials
const SUPABASE_URL = process.env.SUPABASE_URL || 'your-supabase-url';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'your-anon-key';

async function testSeasonResetSystem() {
  console.log('🧪 Testing Season Reset System...\n');

  // Initialize Supabase client
  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const resetService = new SeasonResetService(supabase);

  try {
    // Test 1: Get all test seasons
    console.log('📋 Test 1: Getting all test seasons...');
    const testSeasonsResult = await resetService.getTestSeasons();
    
    if (testSeasonsResult.success) {
      console.log(`✅ Found ${testSeasonsResult.data?.length || 0} test seasons`);
      testSeasonsResult.data?.forEach(season => {
        console.log(`   - ${season.name} (${season.id}) - ${season.is_active ? 'Active' : 'Inactive'}`);
      });
    } else {
      console.log(`❌ Failed to get test seasons: ${testSeasonsResult.message}`);
    }

    // Test 2: Test validation with non-existent season
    console.log('\n🔍 Test 2: Testing validation with non-existent season...');
    const fakeSeasonId = '00000000-0000-0000-0000-000000000000';
    const validationResult = await resetService.validateTestSeason(fakeSeasonId);
    
    if (!validationResult.success) {
      console.log('✅ Validation correctly rejected non-existent season');
      console.log(`   Message: ${validationResult.message}`);
    } else {
      console.log('❌ Validation should have failed for non-existent season');
    }

    // Test 3: Test preview with non-existent season
    console.log('\n👀 Test 3: Testing preview with non-existent season...');
    const previewResult = await resetService.previewSeasonReset(fakeSeasonId);
    
    if (!previewResult.success) {
      console.log('✅ Preview correctly rejected non-existent season');
      console.log(`   Message: ${previewResult.message}`);
    } else {
      console.log('❌ Preview should have failed for non-existent season');
    }

    // Test 4: If we have test seasons, try previewing one
    if (testSeasonsResult.success && testSeasonsResult.data && testSeasonsResult.data.length > 0) {
      const firstTestSeason = testSeasonsResult.data[0];
      console.log(`\n🔍 Test 4: Previewing reset for "${firstTestSeason.name}"...`);
      
      const realPreviewResult = await resetService.previewSeasonReset(firstTestSeason.id);
      
      if (realPreviewResult.success) {
        console.log('✅ Preview successful');
        console.log(`   Season: ${realPreviewResult.data?.seasonName}`);
        console.log(`   Total records that would be deleted: ${realPreviewResult.data?.totalRecords}`);
        
        if (realPreviewResult.data?.recordCounts) {
          console.log('   Records by table:');
          Object.entries(realPreviewResult.data.recordCounts).forEach(([table, count]) => {
            if (count > 0) {
              console.log(`     - ${table}: ${count}`);
            }
          });
        }
      } else {
        console.log(`❌ Preview failed: ${realPreviewResult.message}`);
      }
    }

    console.log('\n🎉 Season Reset System tests completed!');
    console.log('\n📝 Next steps:');
    console.log('   1. If you have test seasons, you can now use the preview function');
    console.log('   2. Add the SeasonResetTool component to your admin interface');
    console.log('   3. Test the full reset workflow with actual test data');

  } catch (error) {
    console.error('❌ Test failed with error:', error);
  }
}

// Run the test if this file is executed directly
if (require.main === module) {
  testSeasonResetSystem();
}

export { testSeasonResetSystem };
