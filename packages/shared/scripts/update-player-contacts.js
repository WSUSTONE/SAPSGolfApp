#!/usr/bin/env node

/**
 * Script to update player contact information from 2025 SAPS Contact List.csv
 */

const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Load environment variables
require('dotenv').config({ path: path.join(__dirname, '../../..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '../..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL || 
                   process.env.VITE_SUPABASE_URL || 
                   'https://sqqpnlotyyootgdjzqkz.supabase.co';

const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 
                          process.env.SUPABASE_SERVICE_KEY ||
                          process.env.VITE_SUPABASE_ANON_KEY ||
                          'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxcXBubG90eXlvb3RnZGp6cWt6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDYyMTY3MzcsImV4cCI6MjA2MTc5MjczN30.4g4gbBqK_s4X5SwAMbhw4XAXsW5_eWFDQ7Gp7dgfshI';

console.log(`🔗 Connecting to Supabase: ${supabaseUrl}`);
const supabase = createClient(supabaseUrl, supabaseServiceKey);

/**
 * Clean player name for consistent matching
 */
function cleanPlayerName(name) {
  if (!name) return '';
  
  return name
    .trim()                           // Remove leading/trailing whitespace
    .replace(/[^\w\s.-]/g, '')       // Remove special chars except letters, numbers, spaces, periods, hyphens
    .replace(/\s+/g, ' ')            // Replace multiple spaces with single space
    .replace(/\*+/g, '')             // Remove asterisks
    .trim();                         // Final trim
}

/**
 * Clean phone number
 */
function cleanPhoneNumber(phone) {
  if (!phone) return '';
  
  return phone
    .trim()
    .replace(/[^\d-]/g, '')          // Keep only digits and hyphens
    .replace(/\s+/g, '')             // Remove spaces
    .trim();
}

/**
 * Clean email address
 */
function cleanEmail(email) {
  if (!email) return '';
  
  return email
    .trim()
    .toLowerCase();
}

/**
 * Find player by name in database
 */
async function findPlayerByName(playerName) {
  try {
    const cleanName = cleanPlayerName(playerName);
    
    // First try exact match (case insensitive)
    let { data, error } = await supabase
      .from('players')
      .select('id, name, email, phone')
      .ilike('name', cleanName)
      .limit(1);

    if (error) throw error;
    
    if (data && data.length > 0) {
      return data[0];
    }

    // Try partial match if exact match fails
    ({ data, error } = await supabase
      .from('players')
      .select('id, name, email, phone')
      .ilike('name', `%${cleanName}%`)
      .limit(1));

    if (error) throw error;
    
    return data && data.length > 0 ? data[0] : null;
    
  } catch (error) {
    console.error(`❌ Error finding player ${playerName}:`, error.message);
    return null;
  }
}

/**
 * Update player contact information
 */
async function updatePlayerContact(playerId, email, phone, playerName) {
  try {
    const updates = {
      updated_at: new Date().toISOString()
    };
    
    if (email) updates.email = email;
    if (phone) updates.phone = phone;
    
    const { error } = await supabase
      .from('players')
      .update(updates)
      .eq('id', playerId);

    if (error) throw error;
    
    const contactInfo = [];
    if (email) contactInfo.push(`📧 ${email}`);
    if (phone) contactInfo.push(`📱 ${phone}`);
    
    console.log(`✅ ${playerName}: Updated ${contactInfo.join(', ')}`);
    return true;
    
  } catch (error) {
    console.error(`❌ Error updating ${playerName}:`, error.message);
    return false;
  }
}

/**
 * Process contact list CSV and update player information
 */
async function updatePlayerContacts() {
  try {
    console.log('📋 Reading 2025 SAPS Contact List.csv...');
    
    const csvContent = fs.readFileSync('2025 SAPS Contact List.csv', 'utf8');
    const lines = csvContent.split('\n').filter(line => line.trim());
    
    console.log(`📊 Total lines: ${lines.length}`);
    
    // Track results
    const results = {
      processed: 0,
      updated: 0,
      notFound: 0,
      errors: 0
    };
    
    console.log('\n🔄 Processing contact updates...\n');
    
    // Process lines 4-111 (active members, skipping header rows)
    for (let i = 3; i < Math.min(lines.length, 112); i++) {
      const line = lines[i].trim();
      
      // Skip empty lines or waiting list section
      if (!line || line.includes('Waiting List') || line === ',,,') {
        continue;
      }
      
      const columns = line.split(',');
      
      // Skip if not enough columns or no name
      if (columns.length < 4 || !columns[1] || columns[1].trim() === '') {
        continue;
      }
      
      const memberNumber = columns[0]?.trim();
      const rawName = columns[1]?.trim();
      const rawEmail = columns[2]?.trim();
      const rawPhone = columns[3]?.trim();
      
      // Skip if no name
      if (!rawName) continue;
      
      const cleanName = cleanPlayerName(rawName);
      const email = cleanEmail(rawEmail);
      const phone = cleanPhoneNumber(rawPhone);
      
      results.processed++;
      
      console.log(`[${results.processed}] Processing: ${cleanName}`);
      
      // Find player in database
      const player = await findPlayerByName(cleanName);
      
      if (!player) {
        console.log(`⚠️ ${cleanName}: Not found in database`);
        results.notFound++;
        continue;
      }
      
      // Check if update is needed
      const needsUpdate = (email && email !== player.email) || 
                         (phone && phone !== player.phone);
      
      if (!needsUpdate) {
        console.log(`ℹ️ ${cleanName}: Contact info already up to date`);
        continue;
      }
      
      // Update player contact information
      const success = await updatePlayerContact(player.id, email, phone, cleanName);
      
      if (success) {
        results.updated++;
      } else {
        results.errors++;
      }
      
      // Small delay to avoid overwhelming the database
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    // Summary
    console.log('\n🎉 Contact update completed!');
    console.log('='.repeat(50));
    console.log(`📊 Summary:`);
    console.log(`  Processed: ${results.processed}`);
    console.log(`  ✅ Updated: ${results.updated}`);
    console.log(`  ⚠️ Not found: ${results.notFound}`);
    console.log(`  ❌ Errors: ${results.errors}`);
    
  } catch (error) {
    console.error('❌ Error processing contact list:', error);
  }
}

async function main() {
  console.log('🏌️ SAPS Golf - Update Player Contacts');
  console.log('='.repeat(50));
  console.log('📋 Updating player email and phone from 2025 contact list\n');
  
  await updatePlayerContacts();
}

if (require.main === module) {
  main().catch(console.error);
}
