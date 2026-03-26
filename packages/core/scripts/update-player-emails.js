/**
 * Update Player Emails Script
 * 
 * Updates historical player emails with real email addresses
 * Usage: node update-player-emails.js [email-mapping-file.csv]
 * 
 * Expected CSV format:
 * player_name,email
 * Mark Wittmeyer,mark.wittmeyer@gmail.com
 * Bryan Asbury,bryan.asbury@yahoo.com
 */

const fs = require('fs');
const csv = require('csv-parser');
const { createClient } = require('@supabase/supabase-js');

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing required environment variables: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Parse email mapping CSV file
 */
async function parseEmailMappingFile(filePath) {
  return new Promise((resolve, reject) => {
    const emailMappings = new Map();
    
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => {
        const playerName = row.player_name?.toString().trim();
        const email = row.email?.toString().trim();
        
        if (playerName && email && email.includes('@')) {
          emailMappings.set(playerName, email);
        }
      })
      .on('end', () => {
        resolve(emailMappings);
      })
      .on('error', reject);
  });
}

/**
 * Update player emails in database
 */
async function updatePlayerEmails(emailMappings) {
  console.log(`📧 Updating emails for ${emailMappings.size} players...`);
  
  let updatedCount = 0;
  let notFoundCount = 0;
  
  for (const [playerName, email] of emailMappings) {
    try {
      // Find player by name
      const { data: players, error: searchError } = await supabase
        .from('players')
        .select('id, name, email')
        .ilike('name', playerName);
        
      if (searchError) {
        console.warn(`⚠️ Error searching for ${playerName}: ${searchError.message}`);
        continue;
      }
      
      if (!players || players.length === 0) {
        console.warn(`⚠️ Player not found: ${playerName}`);
        notFoundCount++;
        continue;
      }
      
      if (players.length > 1) {
        console.warn(`⚠️ Multiple players found for ${playerName}, using first match`);
      }
      
      const player = players[0];
      
      // Skip if email is already correct
      if (player.email === email) {
        console.log(`✅ ${playerName}: Email already correct`);
        continue;
      }
      
      // Update email
      const { error: updateError } = await supabase
        .from('players')
        .update({ email: email })
        .eq('id', player.id);
        
      if (updateError) {
        console.warn(`⚠️ Failed to update ${playerName}: ${updateError.message}`);
      } else {
        console.log(`✅ Updated ${playerName}: ${player.email} → ${email}`);
        updatedCount++;
      }
      
    } catch (error) {
      console.warn(`⚠️ Error processing ${playerName}: ${error.message}`);
    }
  }
  
  console.log(`\n📊 Update Summary:`);
  console.log(`✅ Updated: ${updatedCount} players`);
  console.log(`⚠️ Not found: ${notFoundCount} players`);
  console.log(`📧 Total processed: ${emailMappings.size} mappings`);
}

/**
 * Main function
 */
async function main() {
  const csvFilePath = process.argv[2];
  
  if (!csvFilePath) {
    console.error('❌ Please provide email mapping CSV file path');
    console.log('Usage: node update-player-emails.js email-mappings.csv');
    console.log('\nExpected CSV format:');
    console.log('player_name,email');
    console.log('Mark Wittmeyer,mark.wittmeyer@gmail.com');
    console.log('Bryan Asbury,bryan.asbury@yahoo.com');
    process.exit(1);
  }
  
  if (!fs.existsSync(csvFilePath)) {
    console.error(`❌ File not found: ${csvFilePath}`);
    process.exit(1);
  }
  
  try {
    console.log('🚀 Starting email update process...');
    console.log(`📁 File: ${csvFilePath}`);
    
    // Parse email mappings
    const emailMappings = await parseEmailMappingFile(csvFilePath);
    console.log(`📧 Loaded ${emailMappings.size} email mappings`);
    
    if (emailMappings.size === 0) {
      console.log('❌ No valid email mappings found in CSV file');
      process.exit(1);
    }
    
    // Update emails
    await updatePlayerEmails(emailMappings);
    
    console.log('\n🎉 Email update completed successfully!');
    
  } catch (error) {
    console.error('❌ Update failed:', error.message);
    process.exit(1);
  }
}

// Run the update
if (require.main === module) {
  main();
}

module.exports = { parseEmailMappingFile, updatePlayerEmails };
