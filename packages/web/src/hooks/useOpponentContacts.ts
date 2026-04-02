import { useState, useEffect } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';

export interface OpponentContact {
  phone?: string;
  email?: string;
}

/**
 * Fetches contact info for a set of opponent player IDs in a single query.
 * Returns a map of player_id → contact details.
 */
export function useOpponentContacts(
  opponentIds: string[]
): Record<string, OpponentContact> {
  const supabase = useSupabase();
  const [contacts, setContacts] = useState<Record<string, OpponentContact>>({});

  // Stable key so the effect only re-runs when the set of IDs actually changes
  const idsKey = [...new Set(opponentIds)].sort().join(',');

  useEffect(() => {
    const uniqueIds = [...new Set(opponentIds)].filter(Boolean);
    if (uniqueIds.length === 0) return;

    supabase
      .from('players')
      .select('id, phone, email')
      .in('id', uniqueIds)
      .then(({ data }) => {
        if (!data) return;
        const map: Record<string, OpponentContact> = {};
        for (const p of data) {
          map[p.id] = {
            phone: p.phone ?? undefined,
            email: p.email ?? undefined,
          };
        }
        setContacts(map);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  return contacts;
}
