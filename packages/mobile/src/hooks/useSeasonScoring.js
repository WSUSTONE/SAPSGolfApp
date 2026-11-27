import { useEffect, useState } from 'react';
import { supabase } from '../config/supabase';

// Scoring rules for a season's matches. Classic SAPS match play adds 3 points
// for low net and gives 8 to a player whose opponent is absent; 2027 "9 and 9"
// seasons score hole points only, 5 for an absent opponent, with a gimme limit.
// The database applies these when a match is completed; this is for display.
export const CLASSIC_SCORING = { nineAndNine: false, lowNetBonus: true, absentPoints: 8, gimmeLimitFeet: null };

const NINE_DEFAULTS = { noShowMatchPoints: 5, gimmeLimitFeet: 2 };

function num(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

export function scoringFor(scoringVersion, leagueConfig) {
  if (scoringVersion !== 'nine_and_nine') return CLASSIC_SCORING;
  const s = (leagueConfig && leagueConfig.scoring) || {};
  return {
    nineAndNine: true,
    lowNetBonus: false,
    absentPoints: num(s.noShowMatchPoints, NINE_DEFAULTS.noShowMatchPoints),
    gimmeLimitFeet: num(s.gimmeLimitFeet, NINE_DEFAULTS.gimmeLimitFeet),
  };
}

export function useSeasonScoring(seasonId) {
  const [scoring, setScoring] = useState(CLASSIC_SCORING);

  useEffect(() => {
    if (!seasonId) {
      setScoring(CLASSIC_SCORING);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const { data: season } = await supabase
          .from('seasons').select('scoring_version').eq('id', seasonId).maybeSingle();
        if (cancelled) return;
        if (season?.scoring_version !== 'nine_and_nine') {
          setScoring(CLASSIC_SCORING);
          return;
        }
        const { data: league } = await supabase
          .from('leagues').select('config').eq('is_active', true).limit(1).maybeSingle();
        if (!cancelled) setScoring(scoringFor('nine_and_nine', league?.config));
      } catch {
        if (!cancelled) setScoring(CLASSIC_SCORING);
      }
    })();
    return () => { cancelled = true; };
  }, [seasonId]);

  return scoring;
}
