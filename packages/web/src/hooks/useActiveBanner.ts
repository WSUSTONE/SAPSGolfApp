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

    // Poll every 5 minutes — banners change infrequently, so a realtime slot
    // held open on every page by every user is not worth the DB overhead.
    const interval = setInterval(fetchActiveBanner, 5 * 60 * 1000);

    // Also refresh immediately when the tab becomes visible again after being hidden.
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') fetchActiveBanner();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [supabase, fetchActiveBanner]);

  return { banner, loading };
};
