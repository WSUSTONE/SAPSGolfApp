// Script to retrieve database schema information from Supabase
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

// Create Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function getTableDefinition(tableName) {
  console.log(`Fetching definition for table: ${tableName}`);
  const { data, error } = await supabase.rpc('get_table_definition', { 
    p_table_name: tableName 
  });
  
  if (error) {
    console.error('Error fetching table definition:', error);
    return null;
  }
  
  return data;
}

async function getViewDefinition(viewName) {
  console.log(`Fetching definition for view: ${viewName}`);
  const { data, error } = await supabase.rpc('get_view_definition', { 
    p_view_name: viewName 
  });
  
  if (error) {
    console.error('Error fetching view definition:', error);
    return null;
  }
  
  return data;
}

async function listTables() {
  console.log('Fetching all tables and views...');
  const { data, error } = await supabase
    .from('information_schema.tables')
    .select('*')
    .eq('table_schema', 'public');
  
  if (error) {
    console.error('Error fetching tables:', error);
    return { tables: [], views: [] };
  }
  
  const tables = data.filter(t => t.table_type === 'BASE TABLE').map(t => t.table_name);
  const views = data.filter(t => t.table_type === 'VIEW').map(t => t.table_name);
  
  return { tables, views };
}

async function getColumnInfo(tableName) {
  console.log(`Fetching columns for: ${tableName}`);
  const { data, error } = await supabase
    .from('information_schema.columns')
    .select('*')
    .eq('table_schema', 'public')
    .eq('table_name', tableName)
    .order('ordinal_position', { ascending: true });
  
  if (error) {
    console.error(`Error fetching columns for ${tableName}:`, error);
    return [];
  }
  
  return data;
}

async function main() {
  try {
    // Get list of all tables and views
    const { tables, views } = await listTables();
    
    console.log('\n--- TABLES ---\n');
    console.log(tables.join('\n'));
    
    console.log('\n--- VIEWS ---\n');
    console.log(views.join('\n'));
    
    // Get detailed schema for important tables
    const importantTables = [
      'admins', 'courses', 'course_data', 'matches', 'player_matches', 
      'players', 'scores', 'seasons', 'teams', 'team_players', 
      'player_statistics_base', 'player_season_statistics', 'tees'
    ];
    
    console.log('\n--- TABLE COLUMNS ---\n');
    for (const table of importantTables) {
      if (tables.includes(table)) {
        const columns = await getColumnInfo(table);
        console.log(`\n### ${table}\n`);
        
        // Print markdown table format
        console.log('| Column | Type | Nullable | Default | Description |');
        console.log('|--------|------|----------|---------|-------------|');
        
        for (const col of columns) {
          console.log(`| ${col.column_name} | ${col.data_type} | ${col.is_nullable === 'YES' ? 'YES' : 'NO'} | ${col.column_default || ''} | |`);
        }
      }
    }
    
    // Get view definitions
    console.log('\n--- VIEW DEFINITIONS ---\n');
    const importantViews = [
      'player_matches_extended', 'match_details_view', 'player_statistics_view', 
      'leaderboard_view', 'player_upcoming_matches'
    ];
    
    for (const view of importantViews) {
      if (views.includes(view)) {
        console.log(`\n### ${view}\n`);
        const columns = await getColumnInfo(view);
        
        // Print markdown table format
        console.log('| Column | Type | Nullable | Description |');
        console.log('|--------|------|----------|-------------|');
        
        for (const col of columns) {
          console.log(`| ${col.column_name} | ${col.data_type} | ${col.is_nullable === 'YES' ? 'YES' : 'NO'} | |`);
        }
      }
    }

  } catch (error) {
    console.error('Error:', error);
  }
}

main();
