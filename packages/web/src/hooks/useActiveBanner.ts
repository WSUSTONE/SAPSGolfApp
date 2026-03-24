import { useState, useEffect, useCallback } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';

interface ActiveBanner {
  id: string;
  message: string;
  severity: 'info' | 'success' | 'warning' | 'error';
  storage_key: string | null;
  auto_hide_duration: number | null;
}

export const useActiveBanner = () => {
  const supabase = useSupabase();
  const [banner, setBanner] = useState<ActiveBanner | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchActiveBanner = useCallback(async () => {
    try {
      const { data, error } = await supabase.rpc('get_active_banner');

      if (error) {
        console.error('Error fetching active banner:', error);
        setBanner(null);
      } else {
        setBanner(data && data.length > 0 ? (data[0] as ActiveBanner) : null);
      }
    } catch (err) {
      console.error('Error fetching active banner:', err);
      setBanner(null);
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchActiveBanner();

    // Subscribe to changes in banner_messages table
    const subscription = supabase
      .channel('banner_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'banner_messages',
        },
        () => {
          // Refetch when banners change
          fetchActiveBanner();
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase, fetchActiveBanner]);

  return { banner, loading };
};
