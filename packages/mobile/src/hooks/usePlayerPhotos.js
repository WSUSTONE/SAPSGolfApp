import { useState, useEffect } from 'react';
import { supabase } from '../config/supabase';

// Module-level cache so the whole app shares a single fetch of player photo
// URLs (the players table is small). Lets any list look up a player's avatar
// by id without every feeding RPC having to return profile_photo_url.
let cacheMap = null;
let cachePromise = null;

async function loadPhotos() {
  if (cacheMap) return cacheMap;
  if (!cachePromise) {
    cachePromise = supabase
      .from('players')
      .select('id, profile_photo_url')
      .then(({ data, error }) => {
        cacheMap = new Map(
          error || !data ? [] : data.map((p) => [p.id, p.profile_photo_url || null])
        );
        return cacheMap;
      })
      .catch(() => {
        cacheMap = new Map();
        return cacheMap;
      });
  }
  return cachePromise;
}

/**
 * Returns getPhotoUrl(playerId) -> profile photo URL (or null). Fetches the
 * id->photo map once per app session and shares it across all callers.
 */
export function usePlayerPhotos() {
  const [map, setMap] = useState(cacheMap || new Map());

  useEffect(() => {
    let active = true;
    loadPhotos().then((m) => {
      if (active) setMap(new Map(m));
    });
    return () => {
      active = false;
    };
  }, []);

  const getPhotoUrl = (playerId) => (playerId ? map.get(playerId) || null : null);
  return { getPhotoUrl };
}

// Call after a photo changes (e.g. own upload) so the next lookup is fresh.
export function invalidatePlayerPhotosCache() {
  cacheMap = null;
  cachePromise = null;
}

export default usePlayerPhotos;
