import { useEffect, useState } from 'react';
import { CLASSIC_MATCH_POINT_RULES, matchPointRules, MatchPointRules } from '@saps-golf/core';
import { useSupabase } from '../contexts/SupabaseContext';

// Match-play point rules for a season (classic vs 2027 "9 and 9"), given the season
// or a match in it. Classic until loaded. Display and validation only: the database
// applies the same rules when a match is completed.
export function useMatchPointRules({ seasonId, matchId }: { seasonId?: string | null; matchId?: string | null }): MatchPointRules {
  const supabase = useSupabase();
  const [rules, setRules] = useState<MatchPointRules>(CLASSIC_MATCH_POINT_RULES);

  useEffect(() => {
    if (!seasonId && !matchId) {
      setRules(CLASSIC_MATCH_POINT_RULES);
      return undefined;
    }
    let cancelled = false;
    // If the lookup fails, keep classic rules rather than break the screen.
    const load = async () => {
      let sid = seasonId ?? null;
      if (!sid && matchId) {
        const { data } = await (supabase as any).from('matches').select('season_id').eq('id', matchId).maybeSingle();
        sid = data?.season_id ?? null;
      }
      if (!sid) {
        if (!cancelled) setRules(CLASSIC_MATCH_POINT_RULES);
        return;
      }
      const { data: season } = await (supabase as any).from('seasons').select('scoring_version').eq('id', sid).maybeSingle();
      if (season?.scoring_version !== 'nine_and_nine') {
        if (!cancelled) setRules(CLASSIC_MATCH_POINT_RULES);
        return;
      }
      const { data: league } = await (supabase as any)
        .from('leagues')
        .select('config')
        .eq('is_active', true)
        .limit(1)
        .maybeSingle();
      if (!cancelled) setRules(matchPointRules('nine_and_nine', league?.config));
    };
    load().catch(() => {
      if (!cancelled) setRules(CLASSIC_MATCH_POINT_RULES);
    });
    return () => { cancelled = true; };
  }, [seasonId, matchId, supabase]);

  return rules;
}
