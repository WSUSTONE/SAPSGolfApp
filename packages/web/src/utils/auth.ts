import { supabase } from './supabaseClient';
import type { User } from '@supabase/supabase-js';

/**
 * List of admin emails - fallback mechanism when admins table is not available
 * In a production environment, this would be stored securely
 */
const ADMIN_EMAILS = [
  'admin@sapsgolf.com',
  'justononeil@gmail.com',
  'info@sapsgolf.com'
];

/**
 * Checks if the given user is an admin
 * First tries to check against admins table in Supabase
 * Falls back to checking against predefined admin emails if table check fails
 * 
 * @param user - The Supabase Auth user object
 * @returns Promise<boolean> - true if admin, false otherwise
 */
export async function checkAdminStatus(user: User | null): Promise<boolean> {
  if (!user?.email) {
    return false;
  }
  
  try {
    // First check if the email is in our hardcoded admin list (fallback)
    if (ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      console.log('Admin access granted via predefined email list');
      return true;
    }
    
    // Then try to get the player_id from email
    const { data: playerData, error: playerError } = await supabase
      .from('players')
      .select('id')
      .eq('email', user.email)
      .single();
      
    if (playerError || !playerData) {
      console.log('No player record found for this email');
      return false;
    }
    
    try {
      // Check if admins table exists and if this player_id is in it
      const { data: adminData, error: adminError } = await supabase
        .from('admins')
        .select('id')
        .eq('player_id', playerData.id)
        .maybeSingle(); // Use maybeSingle instead of single to avoid errors
        
      // User is admin if a matching record exists in admins table
      if (!adminError && adminData) {
        console.log('Admin access granted via admins table');
        return true;
      }
    } catch (e) {
      // If there's an error (e.g., table doesn't exist), log it but continue
      console.log('Error checking admins table, falling back to default checks:', e);
    }
    
    return false;
  } catch (e) {
    console.error('Error in admin check:', e);
    return false;
  }
}
