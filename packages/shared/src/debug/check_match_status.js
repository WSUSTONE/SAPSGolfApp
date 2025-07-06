const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: '../../.env' });

// Initialize Supabase client
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const supabase = createClient(supabaseUrl, supabaseKey);

async function checkMatchStatus() {
  try {
    // 1. Check existing match status
    console.log('Checking match status...');
    const matchId = 'fd1de4de-ff61-4a27-a00c-c344e40be5f7';
    const playerId = '11da65b4-c968-4aca-9f03-612a00956c51';
    
    const { data: matchData, error: matchError } = await supabase
      .from('matches')
      .select('id, status, date')
      .eq('id', matchId)
      .single();
    
    if (matchError) {
      console.error('Error fetching match:', matchError);
      return;
    }
    
    console.log('Current match status:', matchData);
    
    // 2. Update match to 'in_progress' if it's completed
    if (matchData.status === 'completed') {
      console.log('Updating match status from completed to in_progress...');
      
      const { data: updateData, error: updateError } = await supabase
        .from('matches')
        .update({ status: 'in_progress' })
        .eq('id', matchId)
        .select();
      
      if (updateError) {
        console.error('Error updating match status:', updateError);
        return;
      }
      
      console.log('Match updated successfully:', updateData);
    } else if (matchData.status === 'scheduled') {
      console.log('Updating match status from scheduled to in_progress...');
      
      const { data: updateData, error: updateError } = await supabase
        .from('matches')
        .update({ status: 'in_progress' })
        .eq('id', matchId)
        .select();
      
      if (updateError) {
        console.error('Error updating match status:', updateError);
        return;
      }
      
      console.log('Match updated successfully:', updateData);
    }
    
    // 3. Verify data in player_next_match_view
    console.log('\nChecking player_next_match_view...');
    const { data: viewData, error: viewError } = await supabase
      .from('player_next_match_view')
      .select('*')
      .eq('player_id', playerId);
    
    if (viewError) {
      console.error('Error querying view:', viewError);
    } else {
      console.log('View data:', viewData);
    }
    
    // 4. Verify RPC function
    console.log('\nTesting RPC function...');
    const { data: rpcData, error: rpcError } = await supabase
      .rpc('get_player_next_match', { p_player_id: playerId });
    
    if (rpcError) {
      console.error('Error calling RPC:', rpcError);
    } else {
      console.log('RPC result:', rpcData);
    }
    
  } catch (error) {
    console.error('Unexpected error:', error);
  } finally {
    process.exit(0);
  }
}

// Run the function
checkMatchStatus();
