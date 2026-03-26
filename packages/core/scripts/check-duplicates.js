const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../mobile/.env') });

// Use the same environment variables as the import script
const supabaseUrl = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

console.log('Environment check:');
console.log('SUPABASE_URL:', supabaseUrl ? 'Set' : 'Not set');
console.log('SUPABASE_ANON_KEY:', supabaseKey ? 'Set' : 'Not set');

if (!supabaseUrl || !supabaseKey) {
  console.error('❌ Missing Supabase environment variables');
  console.log('Please set SUPABASE_URL and SUPABASE_ANON_KEY environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkDuplicates() {
  console.log('🔍 Checking for duplicate team season recaps...');
  
  const { data: recaps, error } = await supabase
    .from('team_season_recap')
    .select('id, season_id, team_id, team_name')
    .order('team_name');
    
  if (error) {
    console.error('Error:', error);
    return;
  }
  
  console.log('Total team season recaps:', recaps.length);
  
  // Group by team_name and season_id to find duplicates
  const groups = {};
  recaps.forEach(recap => {
    const key = `${recap.team_name}-${recap.season_id}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(recap);
  });
  
  console.log('\n🔍 Checking for duplicates by team_name + season_id:');
  let duplicateCount = 0;
  Object.entries(groups).forEach(([key, items]) => {
    if (items.length > 1) {
      duplicateCount++;
      console.log(`❌ DUPLICATE: ${key} has ${items.length} entries:`);
      items.forEach(item => console.log(`   - ID: ${item.id}, Team ID: ${item.team_id}`));
    }
  });
  
  if (duplicateCount === 0) {
    console.log('✅ No duplicates found in team_season_recap');
  }
  
  // Also check teams table for duplicates
  const { data: teams, error: teamsError } = await supabase
    .from('teams')
    .select('id, name, season_id')
    .order('name');
    
  if (teamsError) {
    console.error('Teams error:', teamsError);
    return;
  }
  
  console.log('\n🏆 Teams in database:', teams.length);
  
  const teamGroups = {};
  teams.forEach(team => {
    const key = `${team.name}-${team.season_id}`;
    if (!teamGroups[key]) teamGroups[key] = [];
    teamGroups[key].push(team);
  });
  
  console.log('\n🔍 Checking for duplicate teams by name + season_id:');
  let teamDuplicateCount = 0;
  Object.entries(teamGroups).forEach(([key, items]) => {
    if (items.length > 1) {
      teamDuplicateCount++;
      console.log(`❌ DUPLICATE TEAMS: ${key} has ${items.length} entries:`);
      items.forEach(item => console.log(`   - ID: ${item.id}`));
    }
  });
  
  if (teamDuplicateCount === 0) {
    console.log('✅ No duplicate teams found');
  }
  
  // Check for team name variations
  console.log('\n📋 All team names:');
  const uniqueTeamNames = [...new Set(teams.map(t => t.name))].sort();
  uniqueTeamNames.forEach(name => console.log(`  - "${name}"`));
}

checkDuplicates().catch(console.error);
