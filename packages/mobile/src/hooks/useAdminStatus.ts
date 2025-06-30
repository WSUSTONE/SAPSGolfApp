import { useCallback, useEffect, useState } from 'react';
import { supabaseClient } from '../services/supabaseClient';
import { CacheService } from '../services/cacheService';
import NetInfo from '@react-native-community/netinfo';

/**
 * Hook to check if the current player is an admin, with caching
 * Uses a two-tiered approach:
 * 1. Try standard Supabase query first
 * 2. Fall back to is_player_admin RPC if standard query fails
 * 
 * @param playerId Player ID to check admin status for
 * @returns Object with admin status and loading state
 */
export function useAdminStatus(playerId: string | undefined) {
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);

  const checkAdminStatus = useCallback(async (id?: string) => {
    if (!id) {
      setLoading(false);
      setIsAdmin(false);
      return;
    }

    setLoading(true);
    setError(null);
    
    // First check if we have a cached result
    const cacheKey = `admin_status_${id}`;
    const cachedStatus = await CacheService.get(cacheKey);
    
    if (cachedStatus !== null) {
      setIsAdmin(Boolean(cachedStatus));
      setIsFromCache(true);
      setLoading(false);
      return;
    }
    
    // Check if we're online
    const networkState = await NetInfo.fetch();
    if (!networkState.isConnected) {
      setError('Cannot check admin status while offline');
      setLoading(false);
      return;
    }
    
    try {
      // First try standard query approach
      const { data, error: queryError } = await supabaseClient
        .from('admins')
        .select('id')
        .eq('player_id', id)
        .maybeSingle();
      
      if (queryError) {
        // Fall back to RPC approach if standard query fails
        const { data: rpcData, error: rpcError } = await supabaseClient
          .rpc('is_admin', { p_player_id: id });
        
        if (rpcError) throw rpcError;
        
        setIsAdmin(!!rpcData);
        // Cache the result for 30 minutes
        await CacheService.set(cacheKey, !!rpcData, 30 * 60 * 1000);
      } else {
        setIsAdmin(!!data);
        // Cache the result for 30 minutes
        await CacheService.set(cacheKey, !!data, 30 * 60 * 1000);
      }
    } catch (err) {
      console.error('Error checking admin status:', err);
      setError(err instanceof Error ? err.message : 'Unknown error checking admin status');
    } finally {
      setLoading(false);
    }
  }, []);

  // Check admin status when playerId changes
  useEffect(() => {
    checkAdminStatus(playerId);
  }, [playerId, checkAdminStatus]);

  // Function to force refresh the admin status
  const refreshAdminStatus = useCallback(() => {
    return checkAdminStatus(playerId);
  }, [checkAdminStatus, playerId]);

  return {
    isAdmin,
    loading,
    error,
    isFromCache,
    refreshAdminStatus
  };
}
