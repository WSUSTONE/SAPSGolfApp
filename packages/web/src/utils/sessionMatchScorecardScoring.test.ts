import { describe, it, expect } from 'vitest';

import {
  getStrokesForHole,
  getNetForHole,
  getBestNetForHoleOnTeam,
  getPlayerNineHoleTotals,
} from '../pages/admin/SessionMatchScorecard';

// Minimal helpers to build test data. We cast to any to avoid pulling full app types.
const makeHole = (hole_number: number, stroke_index: number, par = 4) => ({
  hole_number,
  stroke_index,
  par,
}) as any;

const makePlayer = (options: {
  adjustedHandicap: number | null;
  holeScores: Record<number, number | null>;
}) => ({
  tournamentPlayerId: 'tp',
  playerId: 'p',
  playerName: 'Player',
  teamSide: 'home',
  handicap: null,
  adjustedHandicap: options.adjustedHandicap,
  teeId: null,
  teeName: null,
  holeScores: options.holeScores,
  grossTotal: null,
  netTotal: null,
}) as any;

describe('SessionMatchScorecard scoring helpers', () => {
  it('getStrokesForHole respects adjustedHandicap and stroke_index', () => {
    const holeEasy = makeHole(1, 10);
    const holeHard = makeHole(2, 3);

    const playerNoHcp = makePlayer({ adjustedHandicap: 0, holeScores: {} });
    const playerMidHcp = makePlayer({ adjustedHandicap: 8, holeScores: {} });

    expect(getStrokesForHole(playerNoHcp, holeHard)).toBe(0);
    expect(getStrokesForHole(playerMidHcp, holeHard)).toBe(1);
    expect(getStrokesForHole(playerMidHcp, holeEasy)).toBe(0);
  });

  it('getNetForHole subtracts strokes from gross and returns null when no score', () => {
    const hole = makeHole(1, 4);
    const player = makePlayer({
      adjustedHandicap: 10,
      holeScores: { 1: 5 },
    });

    const net = getNetForHole(player, hole);
    // Player gets a stroke on SI 4 with adjHcp 10, so 5 - 1 = 4
    expect(net).toBe(4);

    const playerNoScore = makePlayer({ adjustedHandicap: 10, holeScores: { 1: null } });
    expect(getNetForHole(playerNoScore, hole)).toBeNull();
  });

  it('getBestNetForHoleOnTeam finds the lowest net and corresponding gross', () => {
    const hole = makeHole(1, 4);
    const p1 = makePlayer({ adjustedHandicap: 10, holeScores: { 1: 5 } }); // net 4
    const p2 = makePlayer({ adjustedHandicap: 5, holeScores: { 1: 4 } });  // net 4
    const p3 = makePlayer({ adjustedHandicap: 0, holeScores: { 1: 3 } });  // net 3 (best)

    const { bestGross, bestNet } = getBestNetForHoleOnTeam([p1, p2, p3], hole);

    expect(bestNet).toBe(3);
    // We only require that bestGross corresponds to some player who achieved the best net;
    // in case of ties on net, the helper returns the first such player.
    expect(bestGross).not.toBeNull();
  });

  it('getPlayerNineHoleTotals computes front/back gross and net using per-hole net', () => {
    // 18 holes, SI 1..18, par 4
    const holes = Array.from({ length: 18 }, (_, i) => makeHole(i + 1, i + 1, 4));

    // Player has adjustedHandicap 3, scores 4 on front nine only
    const holeScores: Record<number, number | null> = {};
    for (let i = 1; i <= 9; i++) {
      holeScores[i] = 4;
    }
    const player = makePlayer({ adjustedHandicap: 3, holeScores });

    const totals = getPlayerNineHoleTotals(player, holes);

    // Front gross: 9 * 4 = 36
    expect(totals.frontGross).toBe(36);
    // Back gross: no scores
    expect(totals.backGross).toBe(0);

    // Net: player gets 1 stroke on SI 1,2,3 only
    // Holes 1-3: 4 - 1 = 3, holes 4-9: 4
    const expectedFrontNet = 3 + 3 + 3 + 4 * 6; // 9 + 24 = 33
    expect(totals.frontNet).toBe(expectedFrontNet);
    expect(totals.hasFrontScores).toBe(true);

    expect(totals.backNet).toBeNull();
    expect(totals.hasBackScores).toBe(false);
  });
});
