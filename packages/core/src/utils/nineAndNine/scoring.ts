// 2027 "9 and 9" scoring engine. Pure functions; no database access.
// Spec: docs/rules/saps-2027-nine-and-nine.md.

import { DEFAULT_NINE_AND_NINE_CONFIG, NineAndNineConfig } from './config';

export type NineAndNineRoundStatus = 'played' | 'solo' | 'forfeit';

export interface HoleNetScores {
  playerNet: number;
  opponentNet: number;
}

/** Game 1 match play: win a hole on net for `win`, halve it for `halve`. */
export function matchPlayPoints(
  holes: HoleNetScores[],
  config: NineAndNineConfig = DEFAULT_NINE_AND_NINE_CONFIG
): number {
  const { win, halve } = config.matchHolePoints;
  const points = holes.reduce((sum, h) => {
    if (h.playerNet < h.opponentNet) return sum + win;
    if (h.playerNet === h.opponentNet) return sum + halve;
    return sum;
  }, 0);
  return Math.min(points, config.gameMaxPoints);
}

/**
 * Game 1 points for a player, given both players' statuses.
 * - Player forfeits: 0.
 * - Opponent forfeits, or the player plays solo: the no-show points.
 * - Both play: match play points from the holes.
 */
export function gameOnePoints(
  playerStatus: NineAndNineRoundStatus,
  opponentStatus: NineAndNineRoundStatus | null,
  holes: HoleNetScores[],
  config: NineAndNineConfig = DEFAULT_NINE_AND_NINE_CONFIG
): number {
  if (playerStatus === 'forfeit') return 0;
  if (playerStatus === 'solo' || opponentStatus === null || opponentStatus === 'forfeit') {
    return config.noShowMatchPoints;
  }
  return matchPlayPoints(holes, config);
}

/** Points paid for a place in the division (1-based). */
export function divisionPlacePoints(
  place: number,
  config: NineAndNineConfig = DEFAULT_NINE_AND_NINE_CONFIG
): number {
  const points = config.gameMaxPoints - config.divisionStepPoints * (place - 1);
  return Math.max(config.divisionMinPoints, points);
}

export interface DivisionEntry {
  playerId: string;
  status: NineAndNineRoundStatus;
  /** Net score for the week. Required unless the player forfeited. */
  net?: number | null;
}

export interface DivisionResult {
  playerId: string;
  /** Place among players who played (ties share the first place of the group). Null for forfeits. */
  place: number | null;
  points: number;
}

/**
 * Game 2 division ranking with a fixed pool.
 * Players who played (including solo) are ranked by net, lowest first. Tied
 * players share the points for the places they occupy, so ties add or remove
 * nothing. Forfeits earn 0 and their places are not paid out.
 */
export function divisionPoints(
  entries: DivisionEntry[],
  config: NineAndNineConfig = DEFAULT_NINE_AND_NINE_CONFIG
): DivisionResult[] {
  const played = entries
    .filter((e) => e.status !== 'forfeit')
    .map((e) => {
      if (e.net === null || e.net === undefined || !Number.isFinite(e.net)) {
        throw new Error(`Player ${e.playerId} played but has no net score`);
      }
      return { playerId: e.playerId, net: e.net };
    })
    .sort((a, b) => a.net - b.net);

  const results: DivisionResult[] = [];
  let i = 0;
  while (i < played.length) {
    let j = i;
    while (j + 1 < played.length && played[j + 1].net === played[i].net) j += 1;
    const firstPlace = i + 1;
    const lastPlace = j + 1;
    let pool = 0;
    for (let place = firstPlace; place <= lastPlace; place += 1) {
      pool += divisionPlacePoints(place, config);
    }
    const share = pool / (lastPlace - firstPlace + 1);
    for (let k = i; k <= j; k += 1) {
      results.push({ playerId: played[k].playerId, place: firstPlace, points: share });
    }
    i = j + 1;
  }

  for (const e of entries) {
    if (e.status === 'forfeit') results.push({ playerId: e.playerId, place: null, points: 0 });
  }
  return results;
}

/** Weekly score: Game 1 points plus Game 2 points. */
export function weeklyScore(gameOne: number, gameTwo: number): number {
  return gameOne + gameTwo;
}

/** Team total: the sum of the best `teamBestN` weekly scores. */
export function teamWeeklyTotal(
  weeklyScores: number[],
  config: NineAndNineConfig = DEFAULT_NINE_AND_NINE_CONFIG
): number {
  return [...weeklyScores]
    .sort((a, b) => b - a)
    .slice(0, config.teamBestN)
    .reduce((sum, s) => sum + s, 0);
}
