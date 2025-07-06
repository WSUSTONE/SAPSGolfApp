// Debug script to test player next match functionality
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Initialize the Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey);

const PLAYER_ID = '11da65b4-c968-4aca-9f03-612a00956c51'; // From logs

async function runTests() {
  console.log('=== Testing Player Next Match Functionality ===');
  
  // Test 1: Check if the view returns any data
  console.log('\n1. Testing player_next_match_view:');
  try {
    const { data: viewData, error: viewError } = await supabase
      .from('player_next_match_view')
      .select('*')
      .eq('player_id', PLAYER_ID);
      
    if (viewError) {
      console.error('Error querying player_next_match_view:', viewError);
    } else {
      console.log(`Found ${viewData.length} matches in the view`);
      if (viewData.length > 0) {
        console.log('First match:', JSON.stringify(viewData[0], null, 2));
      }
    }
  } catch (err) {
    console.error('Exception testing view:', err);
  }
  
  // Test 2: Test the RPC directly
  console.log('\n2. Testing get_player_next_match RPC:');
  try {
    const { data: rpcData, error: rpcError } = await supabase
      .rpc('get_player_next_match', { p_player_id: PLAYER_ID });
      
    if (rpcError) {
      console.error('Error calling get_player_next_match RPC:', rpcError);
    } else {
      console.log(`RPC returned ${rpcData ? rpcData.length : 0} results`);
      if (rpcData && rpcData.length > 0) {
        console.log('Result:', JSON.stringify(rpcData[0], null, 2));
      } else {
        console.log('No matches returned from RPC');
      }
    }
  } catch (err) {
    console.error('Exception testing RPC:', err);
  }
  
  // Test 3: Check raw player matches data
  console.log('\n3. Checking raw player matches:');
  try {
    const { data: matches, error: matchesError } = await supabase
      .from('player_matches')
      .select('id, player_id, match_id, opponent_id')
      .eq('player_id', PLAYER_ID);
      
    if (matchesError) {
      console.error('Error querying player_matches:', matchesError);
    } else {
      console.log(`Found ${matches.length} player matches total`);
      if (matches.length > 0) {
        console.log('Sample player match:', JSON.stringify(matches[0], null, 2));
        
        // For the first match, get its status
        const matchId = matches[0].match_id;
        const { data: matchData } = await supabase
          .from('matches')
          .select('id, status, date')
          .eq('id', matchId)
          .single();
          
        console.log(`Match status for sample: ${matchData?.status || 'unknown'}, Date: ${matchData?.date || 'unknown'}`);
      }
    }
  } catch (err) {
    console.error('Exception checking raw matches:', err);
  }
  
  // Test 4: Check match statuses
  console.log('\n4. Checking match statuses:');
  try {
    const { data: statusCounts, error: statusError } = await supabase
      .rpc('count_matches_by_status');
      
    if (statusError) {
      console.error('Error counting match statuses:', statusError);
    } else {
      console.log('Match status counts:', statusCounts);
    }
  } catch (err) {
    console.error('Exception checking match statuses:', err);
  }
}

// Run all the tests
runTests()
  .catch(err => console.error('Test failed:', err))
  .finally(() => {
    console.log('\nTesting complete');
    process.exit(0);
  });
