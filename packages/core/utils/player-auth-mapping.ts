/**
 * Player-Auth Mapping Utilities
 * 
 * Helper functions to manage the relationship between historical players
 * and auth user accounts.
 */

// Note: createClient import removed as it's passed as parameter to functions

// Types
export interface PlayerAuthMapping {
  id: string;
  player_id: string;
  auth_user_id: string;
  email?: string;
  linked_at: string;
  linked_by?: string;
  is_verified: boolean;
  notes?: string;
}

export interface UnlinkedPlayer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  handicap_index?: number;
  is_active: boolean;
  created_at: string;
}

export interface LinkedPlayer {
  player_id: string;
  player_name: string;
  player_email?: string;
  handicap_index?: number;
  is_active: boolean;
  auth_user_id: string;
  linked_at: string;
  linked_by?: string;
  is_verified: boolean;
  notes?: string;
  auth_email?: string;
}

/**
 * Get player ID from auth user ID
 */
export async function getPlayerIdFromAuth(
  supabase: any,
  authUserId: string
): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('player_auth_mappings')
      .select('player_id')
      .eq('auth_user_id', authUserId)
      .single();

    if (error || !data) return null;
    return data.player_id;
  } catch {
    return null;
  }
}

/**
 * Get auth user ID from player ID
 */
export async function getAuthIdFromPlayer(
  supabase: any,
  playerId: string
): Promise<string | null> {
  try {
    const { data, error } = await supabase
      .from('player_auth_mappings')
      .select('auth_user_id')
      .eq('player_id', playerId)
      .single();

    if (error || !data) return null;
    return data.auth_user_id;
  } catch {
    return null;
  }
}

/**
 * Check if player is linked to an auth account
 */
export async function isPlayerLinked(
  supabase: any,
  playerId: string
): Promise<boolean> {
  try {
    const { count, error } = await supabase
      .from('player_auth_mappings')
      .select('*', { count: 'exact', head: true })
      .eq('player_id', playerId);

    return !error && count > 0;
  } catch {
    return false;
  }
}

/**
 * Check if auth user is linked to a player
 */
export async function isAuthLinked(
  supabase: any,
  authUserId: string
): Promise<boolean> {
  try {
    const { count, error } = await supabase
      .from('player_auth_mappings')
      .select('*', { count: 'exact', head: true })
      .eq('auth_user_id', authUserId);

    return !error && count > 0;
  } catch {
    return false;
  }
}

/**
 * Get full player data from auth user ID
 */
export async function getPlayerFromAuth(
  supabase: any,
  authUserId: string
): Promise<any | null> {
  try {
    const { data, error } = await supabase
      .from('player_auth_mappings')
      .select(`
        player_id,
        players!inner (
          id,
          name,
          email,
          phone,
          index,
          year_joined,
          is_active,
          created_at,
          updated_at
        )
      `)
      .eq('auth_user_id', authUserId)
      .single();

    if (error || !data) return null;
    return data.players;
  } catch {
    return null;
  }
}

/**
 * Link a player to an auth account (admin function)
 */
export async function linkPlayerToAuth(
  supabase: any,
  playerId: string,
  authUserId: string,
  linkedBy?: string,
  notes?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.rpc('link_player_to_auth', {
      p_player_id: playerId,
      p_auth_user_id: authUserId,
      p_linked_by: linkedBy,
      p_notes: notes
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: data };
  } catch (err) {
    return { 
      success: false, 
      error: err instanceof Error ? err.message : 'Unknown error' 
    };
  }
}

/**
 * Unlink a player from auth account (admin function)
 */
export async function unlinkPlayerFromAuth(
  supabase: any,
  playerId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const { data, error } = await supabase.rpc('unlink_player_from_auth', {
      p_player_id: playerId
    });

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: data };
  } catch (err) {
    return { 
      success: false, 
      error: err instanceof Error ? err.message : 'Unknown error' 
    };
  }
}

/**
 * Get all unlinked players (admin function)
 */
export async function getUnlinkedPlayers(
  supabase: any
): Promise<UnlinkedPlayer[]> {
  try {
    const { data, error } = await supabase
      .from('unlinked_players')
      .select('*')
      .order('name');

    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Get all linked players (admin function)
 */
export async function getLinkedPlayers(
  supabase: any
): Promise<LinkedPlayer[]> {
  try {
    const { data, error } = await supabase
      .from('linked_players')
      .select('*')
      .order('player_name');

    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Search for players by name or email (for linking interface)
 */
export async function searchPlayersForLinking(
  supabase: any,
  searchTerm: string
): Promise<UnlinkedPlayer[]> {
  try {
    const { data, error } = await supabase
      .from('unlinked_players')
      .select('*')
      .or(`name.ilike.%${searchTerm}%,email.ilike.%${searchTerm}%`)
      .order('name')
      .limit(20);

    if (error) return [];
    return data || [];
  } catch {
    return [];
  }
}

/**
 * Get mapping details for a specific player
 */
export async function getPlayerMappingDetails(
  supabase: any,
  playerId: string
): Promise<PlayerAuthMapping | null> {
  try {
    const { data, error } = await supabase
      .from('player_auth_mappings')
      .select('*')
      .eq('player_id', playerId)
      .single();

    if (error || !data) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Bulk link players by email matching (admin function)
 */
export async function bulkLinkPlayersByEmail(
  supabase: any,
  linkedBy?: string
): Promise<{ linked: number; errors: string[] }> {
  try {
    // Get unlinked players with emails
    const unlinkedPlayers = await getUnlinkedPlayers(supabase);
    const playersWithEmail = unlinkedPlayers.filter(p => p.email);

    let linked = 0;
    const errors: string[] = [];

    for (const player of playersWithEmail) {
      try {
        // Find auth user with matching email
        const { data: authUsers, error: authError } = await supabase.auth.admin.listUsers();
        
        if (authError) {
          errors.push(`Failed to get auth users: ${authError.message}`);
          continue;
        }

        const matchingAuthUser = authUsers.users.find((u: any) => u.email === player.email);
        
        if (matchingAuthUser) {
          const result = await linkPlayerToAuth(
            supabase,
            player.id,
            matchingAuthUser.id,
            linkedBy,
            'Auto-linked by email match'
          );

          if (result.success) {
            linked++;
          } else {
            errors.push(`Failed to link ${player.name}: ${result.error}`);
          }
        }
      } catch (err) {
        errors.push(`Error processing ${player.name}: ${err instanceof Error ? err.message : 'Unknown error'}`);
      }
    }

    return { linked, errors };
  } catch (err) {
    return { 
      linked: 0, 
      errors: [err instanceof Error ? err.message : 'Unknown error'] 
    };
  }
}

/**
 * Enhanced auth context helper - gets both auth user and linked player data
 */
export async function getAuthWithPlayerData(supabase: any, authUserId: string) {
  try {
    const [authUser, playerData] = await Promise.all([
      supabase.auth.getUser(),
      getPlayerFromAuth(supabase, authUserId)
    ]);

    return {
      user: authUser.data.user,
      player: playerData,
      isLinked: !!playerData
    };
  } catch {
    return {
      user: null,
      player: null,
      isLinked: false
    };
  }
}
