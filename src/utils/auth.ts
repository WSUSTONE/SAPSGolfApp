import { supabase } from './supabaseClient';

/**
 * Checks if the given user is an admin by verifying their email in the players table and player_id in the admins table.
 * @param user - The Supabase Auth user object
 * @returns Promise<boolean> - true if admin, false otherwise
 */
export async function checkAdminStatus(user: { email?: string }): Promise<boolean> {
  if (user && user.email) {
    // Get player id from players table
    const { data: playerData, error: playerError } = await supabase
      .from('players')
      .select('id')
      .eq('email', user.email)
      .single();
    if (playerError || !playerData) {
      return false;
    }
    // Check admins table
    const { data: adminData, error: adminError } = await supabase
      .from('admins')
      .select('id')
      .eq('player_id', playerData.id)
      .single();
    return !!adminData;
  }
  return false;
}
