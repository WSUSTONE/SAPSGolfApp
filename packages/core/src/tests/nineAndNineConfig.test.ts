import {
  DEFAULT_NINE_AND_NINE_CONFIG,
  readNineAndNineConfig,
} from '../utils/nineAndNine/config';

describe('readNineAndNineConfig', () => {
  it('returns the spec defaults when there is no scoring block', () => {
    expect(readNineAndNineConfig({})).toEqual(DEFAULT_NINE_AND_NINE_CONFIG);
    expect(readNineAndNineConfig(null)).toEqual(DEFAULT_NINE_AND_NINE_CONFIG);
    expect(readNineAndNineConfig(undefined)).toEqual(DEFAULT_NINE_AND_NINE_CONFIG);
  });

  it('reads values from the league config', () => {
    const cfg = readNineAndNineConfig({
      scoring: { gimmeLimitFeet: 3, noShowMatchPoints: 4.5, matchHolePoints: { win: 1, halve: 0.5 } },
    });
    expect(cfg.gimmeLimitFeet).toBe(3);
    expect(cfg.noShowMatchPoints).toBe(4.5);
    expect(cfg.divisionCount).toBe(6);
  });

  it('falls back to defaults for invalid values', () => {
    const cfg = readNineAndNineConfig({
      scoring: { divisionCount: 2.5, teamBestN: 0, gameMaxPoints: 'nine', gimmeLimitFeet: -1 },
    });
    expect(cfg.divisionCount).toBe(6);
    expect(cfg.teamBestN).toBe(4);
    expect(cfg.gameMaxPoints).toBe(9);
    expect(cfg.gimmeLimitFeet).toBe(2);
  });

  it('matches the values in the SAPS seed', () => {
    const seedScoring = {
      gameMaxPoints: 9,
      matchHolePoints: { win: 1, halve: 0.5 },
      noShowMatchPoints: 5,
      divisionMinPoints: 0.5,
      divisionStepPoints: 0.5,
      divisionCount: 6,
      teamBestN: 4,
      teamSize: 6,
      gimmeLimitFeet: 2,
    };
    expect(readNineAndNineConfig({ scoring: seedScoring })).toEqual(seedScoring);
  });
});
