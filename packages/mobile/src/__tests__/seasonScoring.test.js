jest.mock('../config/supabase', () => ({ supabase: {} }));

const { scoringFor, CLASSIC_SCORING } = require('../hooks/useSeasonScoring');

describe('scoringFor', () => {
  it('keeps classic rules for classic or unknown seasons', () => {
    expect(scoringFor('classic', {})).toBe(CLASSIC_SCORING);
    expect(scoringFor(undefined, null)).toEqual({ nineAndNine: false, lowNetBonus: true, absentPoints: 8, gimmeLimitFeet: null });
  });

  it('uses league config for 9 and 9 seasons', () => {
    expect(scoringFor('nine_and_nine', { scoring: { noShowMatchPoints: 4, gimmeLimitFeet: 3 } }))
      .toEqual({ nineAndNine: true, lowNetBonus: false, absentPoints: 4, gimmeLimitFeet: 3 });
  });

  it('falls back to spec defaults when the config is missing or invalid', () => {
    expect(scoringFor('nine_and_nine', null))
      .toEqual({ nineAndNine: true, lowNetBonus: false, absentPoints: 5, gimmeLimitFeet: 2 });
    expect(scoringFor('nine_and_nine', { scoring: { noShowMatchPoints: 'five', gimmeLimitFeet: -1 } }))
      .toEqual({ nineAndNine: true, lowNetBonus: false, absentPoints: 5, gimmeLimitFeet: 2 });
  });
});
