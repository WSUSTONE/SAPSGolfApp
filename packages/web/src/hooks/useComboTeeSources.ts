import { useEffect, useMemo, useState } from 'react';
import { useSupabase } from '../contexts/SupabaseContext';

// Per-hole tee-box info for a combo tee (name contains '/', e.g. "12/11/10").
export type ComboHoleInfo = {
  name: string;        // source single-tee name for this hole (tooltip)
  status: string;      // 'ok' | 'ambiguous' | 'none'
  color: string;       // deterministic color for this source tee within the combo
};

// Distinct, reasonably-accessible palette. Color is assigned per source tee by
// first appearance, so all holes played from the same tee share one color; the
// mapping isn't tied to any "tee color" field (which is an old construct).
const PALETTE = [
  '#2563eb', '#16a34a', '#f59e0b', '#dc2626',
  '#7c3aed', '#0891b2', '#db2777', '#65a30d',
];

type TeeInfo = { isCombo: boolean; byHole: Map<number, ComboHoleInfo> };

/**
 * Fetches combo-tee per-hole sources for a set of tee ids (batched, deduped).
 * Non-combo tees resolve to isCombo:false. Returns lookups the caller uses to
 * render a per-hole dot only where the player is on a combo tee.
 */
export function useComboTeeSources(teeIds: (string | null | undefined)[]) {
  const supabase = useSupabase();
  const [map, setMap] = useState<Map<string, TeeInfo>>(new Map());

  const key = useMemo(
    () => Array.from(new Set(teeIds.filter(Boolean) as string[])).sort().join(','),
    [teeIds],
  );

  useEffect(() => {
    const ids = key ? key.split(',') : [];
    if (ids.length === 0) { setMap(new Map()); return; }
    let cancelled = false;
    (async () => {
      const next = new Map<string, TeeInfo>();
      await Promise.all(ids.map(async (id) => {
        try {
          const { data } = await (supabase as any).rpc('get_combo_tee_hole_sources', { p_tee_id: id });
          const rows: any[] = Array.isArray(data) ? data : [];
          if (rows.length === 0) { next.set(id, { isCombo: false, byHole: new Map() }); return; }
          const colorByName = new Map<string, string>();
          rows.forEach((r) => {
            const nm = r.source_tee_name;
            if (nm && !colorByName.has(nm)) colorByName.set(nm, PALETTE[colorByName.size % PALETTE.length]);
          });
          const byHole = new Map<number, ComboHoleInfo>();
          rows.forEach((r) => {
            byHole.set(Number(r.hole_number), {
              name: r.source_tee_name ?? '?',
              status: r.match_status,
              color: r.source_tee_name ? (colorByName.get(r.source_tee_name) as string) : '#9ca3af',
            });
          });
          next.set(id, { isCombo: true, byHole });
        } catch {
          next.set(id, { isCombo: false, byHole: new Map() });
        }
      }));
      if (!cancelled) setMap(next);
    })();
    return () => { cancelled = true; };
  }, [supabase, key]);

  return {
    isCombo: (teeId?: string | null) => !!(teeId && map.get(teeId)?.isCombo),
    holeInfo: (teeId?: string | null, hole?: number | null): ComboHoleInfo | null => {
      if (!teeId || hole == null) return null;
      const t = map.get(teeId);
      if (!t?.isCombo) return null;
      return t.byHole.get(Number(hole)) ?? null;
    },
  };
}
