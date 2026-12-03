// 2027 "9 and 9" scoring rules, stored in leagues.config.scoring.
// Spec: docs/rules/saps-2027-nine-and-nine.md §8.

export interface NineAndNineConfig {
  gameMaxPoints: number;
  matchHolePoints: { win: number; halve: number };
  noShowMatchPoints: number;
  divisionMinPoints: number;
  divisionStepPoints: number;
  divisionCount: number;
  teamBestN: number;
  teamSize: number;
  gimmeLimitFeet: number;
}

export const DEFAULT_NINE_AND_NINE_CONFIG: NineAndNineConfig = {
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

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function int(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * Reads the scoring block from a league's config, falling back to the spec
 * default for any key that is missing or invalid.
 */
export function readNineAndNineConfig(leagueConfig: unknown): NineAndNineConfig {
  const d = DEFAULT_NINE_AND_NINE_CONFIG;
  const root = (leagueConfig && typeof leagueConfig === 'object' ? leagueConfig : {}) as Record<string, unknown>;
  const s = (root.scoring && typeof root.scoring === 'object' ? root.scoring : {}) as Record<string, unknown>;
  const mhp = (s.matchHolePoints && typeof s.matchHolePoints === 'object' ? s.matchHolePoints : {}) as Record<string, unknown>;

  return {
    gameMaxPoints: num(s.gameMaxPoints, d.gameMaxPoints),
    matchHolePoints: {
      win: num(mhp.win, d.matchHolePoints.win),
      halve: num(mhp.halve, d.matchHolePoints.halve),
    },
    noShowMatchPoints: num(s.noShowMatchPoints, d.noShowMatchPoints),
    divisionMinPoints: num(s.divisionMinPoints, d.divisionMinPoints),
    divisionStepPoints: num(s.divisionStepPoints, d.divisionStepPoints),
    divisionCount: int(s.divisionCount, d.divisionCount),
    teamBestN: int(s.teamBestN, d.teamBestN),
    teamSize: int(s.teamSize, d.teamSize),
    gimmeLimitFeet: num(s.gimmeLimitFeet, d.gimmeLimitFeet),
  };
}

/** Match-play numbers that differ between classic SAPS seasons and 9 and 9. */
export interface MatchPointRules {
  /** Classic adds 3 to the lower net total (1.5 each on a tie); 9 and 9 does not. */
  lowNetBonus: boolean;
  /** Points for the player whose opponent is absent. */
  absentPoints: number;
  /** Points the two players share when both play (holes, plus the bonus in classic). */
  playedTotal: number;
  /** Most points one player can earn in a match. */
  maxPoints: number;
}

export const CLASSIC_MATCH_POINT_RULES: MatchPointRules = {
  lowNetBonus: true,
  absentPoints: 8,
  playedTotal: 12,
  maxPoints: 12,
};

export function matchPointRules(scoringVersion?: string | null, leagueConfig?: unknown): MatchPointRules {
  if (scoringVersion !== 'nine_and_nine') return CLASSIC_MATCH_POINT_RULES;
  const c = readNineAndNineConfig(leagueConfig);
  return {
    lowNetBonus: false,
    absentPoints: c.noShowMatchPoints,
    playedTotal: c.gameMaxPoints,
    maxPoints: c.gameMaxPoints,
  };
}
