// Quick verification script for PlayerNextMatch functionality
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function verifyPlayerNextMatch() {
  console.log('🔍 Verifying PlayerNextMatch functionality...');
  
  // Step 1: Verify the view exists
  console.log('\n1️⃣ Checking view existence:');
  const { data: viewInfo, error: viewError } = await supabase
    .from('player_next_match_view')
    .select('count(*)', { count: 'exact', head: true });
    
  if (viewError) {
    console.error('❌ View error:', viewError);
  } else {
    console.log('✅ View exists');
  }

  // Step 2: Verify RPC function exists by testing it
  console.log('\n2️⃣ Testing RPC function:');
  
  // First get a random player ID
  const { data: playerData, error: playerError } = await supabase
    .from('players')
    .select('id')
    .limit(1);
    
  if (playerError) {
    console.error('❌ Error getting player:', playerError);
    return;
  }
  
  if (!playerData || playerData.length === 0) {
    console.error('❌ No players found in database');
    return;
  }
  
  const playerId = playerData[0].id;
  console.log(`🧑 Testing with player ID: ${playerId}`);
  
  // Test the RPC
  const { data: matchData, error: matchError } = await supabase
    .rpc('get_player_next_match', { p_player_id: playerId });
    
  if (matchError) {
    console.error('❌ RPC error:', matchError);
  } else {
    console.log(`✅ RPC executed successfully`);
    console.log(`📊 Found ${matchData?.length || 0} matches for player`);
    
    if (matchData && matchData.length > 0) {
      console.log('📅 Sample match data:');
      console.log(JSON.stringify({
        player_name: matchData[0].player_name,
        opponent_name: matchData[0].opponent_name,
        course_name: matchData[0].course_name,
        status: matchData[0].status,
        date: matchData[0].date
      }, null, 2));
    } else {
      console.log('ℹ️ No upcoming/in-progress matches for this player');
      
      // Check if player has any matches at all
      const { data: allMatches, error: allMatchesError } = await supabase
        .from('player_matches')
        .select('id')
        .eq('player_id', playerId)
        .limit(1);
        
      if (allMatchesError) {
        console.error('❌ Error checking for matches:', allMatchesError);
      } else {
        console.log(`ℹ️ Player has ${allMatches?.length || 0} total matches`);
        
        if (!allMatches || allMatches.length === 0) {
          console.log('⚠️ Player has no matches at all - this might be expected');
        }
      }
    }
  }
  
  console.log('\n✨ Verification complete');
}

verifyPlayerNextMatch().catch(console.error);
