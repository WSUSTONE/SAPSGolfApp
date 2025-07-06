// Debug script for next match functionality
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '../../.env.local' }); // Adjust path as needed

async function debugNextMatch() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_ANON_KEY) {
    console.error('Missing environment variables. Set SUPABASE_URL and SUPABASE_ANON_KEY');
    process.exit(1);
  }

  // Create Supabase client
  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY
  );

  try {
    console.log('🔍 Debugging Next Match functionality');
    console.log('----------------------------------');

    // 1. Check if the view exists
    console.log('\n1. Checking if view exists:');
    const { error: viewError } = await supabase
      .from('player_next_match_view')
      .select('count(*)', { count: 'exact', head: true });

    if (viewError) {
      console.error('❌ Error: View does not exist or is inaccessible:', viewError.message);
    } else {
      console.log('✅ View exists and is accessible');
    }

    // 2. Check if there's any data in the view
    const { data: viewData, error: dataError } = await supabase
      .from('player_next_match_view')
      .select('player_id, player_name, status')
      .limit(5);

    console.log('\n2. Checking if view has data:');
    if (dataError) {
      console.error('❌ Error querying view:', dataError.message);
    } else {
      console.log(`✅ View returned ${viewData.length} rows`);
      if (viewData.length > 0) {
        console.log('   Sample data:', viewData[0]);
      } else {
        console.log('   No data found in view - this could be the issue');
      }
    }

    // 3. Get current authenticated user
    console.log('\n3. Getting current user:');
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError) {
      console.error('❌ Error getting authenticated user:', authError.message);
    } else if (!user) {
      console.error('❌ No authenticated user found');
    } else {
      console.log(`✅ Found authenticated user: ${user.id} (${user.email})`);

      // 4. Try the RPC function
      console.log('\n4. Testing get_player_next_match RPC with current user:');
      const { data: rpcData, error: rpcError } = await supabase
        .rpc('get_player_next_match', { p_player_id: user.id });

      if (rpcError) {
        console.error('❌ RPC error:', rpcError.message);
      } else {
        console.log(`✅ RPC function executed successfully`);
        console.log(`   Returned ${rpcData ? rpcData.length : 0} results`);
        if (rpcData && rpcData.length > 0) {
          console.log('   Result:', rpcData[0]);
        } else {
          console.log('   No match found for this player');
        }
      }

      // 5. Check if player has any matches at all
      console.log('\n5. Checking if user has any matches:');
      const { data: matchesData, error: matchesError } = await supabase
        .from('player_matches')
        .select('id, match_id')
        .eq('player_id', user.id)
        .limit(5);

      if (matchesError) {
        console.error('❌ Error checking player matches:', matchesError.message);
      } else {
        console.log(`✅ Player has ${matchesData.length} total matches`);
        
        if (matchesData.length > 0) {
          // Check status of these matches
          const matchId = matchesData[0].match_id;
          const { data: matchDetails } = await supabase
            .from('matches')
            .select('id, status, date')
            .eq('id', matchId)
            .single();
          
          console.log(`   Sample match status: ${matchDetails?.status}, Date: ${matchDetails?.date}`);
        }
      }
    }
  } catch (err) {
    console.error('Error in debug script:', err);
  }
}

// Run the debug function
debugNextMatch().catch(console.error);
