import {
  calculateNetScore,
  calculateTotalPoints,
  calculateHolePoints,
  maxScore,
  getStrokeCountsPerHole,
} from '../utils/scoreCalculations';

/**
 * Extended tests for score calculation functions that are core to
 * the Matches & Scoring area (supplements scoreCalculations.test.ts).
 */
describe('scoreCalculations — extended', () => {
  describe('calculateNetScore', () => {
    it('should return 0 for unplayed hole (gross = 0)', () => {
      expect(calculateNetScore(0, 1)).toBe(0);
    });

    it('should return gross score when no strokes given', () => {
      expect(calculateNetScore(5, 0)).toBe(5);
    });

    it('should subtract 1 stroke', () => {
      expect(calculateNetScore(5, 1)).toBe(4);
    });

    it('should subtract 2 strokes', () => {
      expect(calculateNetScore(6, 2)).toBe(4);
    });

    it('should handle boolean true for backward compat (1 stroke)', () => {
      expect(calculateNetScore(5, true as any)).toBe(4);
    });

    it('should handle boolean false for backward compat (0 strokes)', () => {
      expect(calculateNetScore(5, false as any)).toBe(5);
    });
  });

  describe('calculateHolePoints — extended edge cases', () => {
    it('should return 0/0 when player 1 has no score', () => {
      expect(calculateHolePoints(0, 4)).toEqual({ player1Points: 0, player2Points: 0 });
    });

    it('should return 0/0 when player 2 has no score', () => {
      expect(calculateHolePoints(4, 0)).toEqual({ player1Points: 0, player2Points: 0 });
    });

    it('should return 0/0 when both have no score', () => {
      expect(calculateHolePoints(0, 0)).toEqual({ player1Points: 0, player2Points: 0 });
    });

    it('should award player 2 for winning the hole', () => {
      expect(calculateHolePoints(5, 3)).toEqual({ player1Points: 0, player2Points: 1 });
    });
  });

  describe('calculateTotalPoints', () => {
    const makeHolePoints = (p1: number, p2: number) => ({ player1Points: p1, player2Points: p2 });

    it('should sum hole points correctly with no overall bonus when a player has 0 net', () => {
      const holes = [
        makeHolePoints(1, 0),
        makeHolePoints(0.5, 0.5),
        makeHolePoints(0, 1),
      ];
      // player1TotalNet = 0 means round not complete → no overall bonus
      const result = calculateTotalPoints(holes, 0, 36);
      expect(result.player1Points).toBe(1.5);
      expect(result.player2Points).toBe(1.5);
    });

    it('should award 3 bonus points to player 1 for lower net total', () => {
      const holes = [
        makeHolePoints(1, 0),
        makeHolePoints(1, 0),
        makeHolePoints(1, 0),
        makeHolePoints(1, 0),
        makeHolePoints(0, 1),
        makeHolePoints(0, 1),
        makeHolePoints(0.5, 0.5),
        makeHolePoints(0.5, 0.5),
        makeHolePoints(0, 1),
      ];
      // Player 1 wins 4 holes, Player 2 wins 3, 2 ties
      // Hole points: P1=5, P2=4
      const result = calculateTotalPoints(holes, 34, 37);
      expect(result.player1Points).toBe(5 + 3); // 5 hole pts + 3 bonus
      expect(result.player2Points).toBe(4);
    });

    it('should award 3 bonus points to player 2 for lower net total', () => {
      const holes = [
        makeHolePoints(0, 1),
        makeHolePoints(0, 1),
        makeHolePoints(0, 1),
      ];
      const result = calculateTotalPoints(holes, 40, 35);
      expect(result.player1Points).toBe(0);
      expect(result.player2Points).toBe(3 + 3); // 3 hole pts + 3 bonus
    });

    it('should split 3 bonus points (1.5 each) on net tie', () => {
      const holes = [
        makeHolePoints(1, 0),
        makeHolePoints(0, 1),
      ];
      const result = calculateTotalPoints(holes, 36, 36);
      expect(result.player1Points).toBe(1 + 1.5);
      expect(result.player2Points).toBe(1 + 1.5);
    });

    it('should handle a full 9-hole match scenario', () => {
      // Simulate a realistic 9-hole match:
      // P1 wins 5, P2 wins 3, 1 tie = P1: 5.5 hole pts, P2: 3.5 hole pts
      // P1 has lower net → gets 3 bonus
      const holes = [
        makeHolePoints(1, 0),   // P1 wins
        makeHolePoints(1, 0),   // P1 wins
        makeHolePoints(0, 1),   // P2 wins
        makeHolePoints(1, 0),   // P1 wins
        makeHolePoints(0.5, 0.5), // Tie
        makeHolePoints(0, 1),   // P2 wins
        makeHolePoints(1, 0),   // P1 wins
        makeHolePoints(0, 1),   // P2 wins
        makeHolePoints(1, 0),   // P1 wins
      ];
      const result = calculateTotalPoints(holes, 33, 38);
      expect(result.player1Points).toBe(5.5 + 3);
      expect(result.player2Points).toBe(3.5);
    });

    it('should handle empty holes array', () => {
      const result = calculateTotalPoints([], 36, 36);
      // No hole points, but net tie → 1.5 each
      expect(result.player1Points).toBe(1.5);
      expect(result.player2Points).toBe(1.5);
    });
  });

  describe('maxScore — extended', () => {
    it('should return par + 2 for a par 3 with 0 strokes', () => {
      expect(maxScore(3, 0)).toBe(5);
    });

    it('should return par + 2 + 2 strokes for a par 5 with 2 strokes', () => {
      expect(maxScore(5, 2)).toBe(9);
    });

    it('should handle boolean true (backward compat)', () => {
      expect(maxScore(4, true)).toBe(7); // 4 + 2 + 1
    });

    it('should handle boolean false (backward compat)', () => {
      expect(maxScore(4, false)).toBe(6); // 4 + 2 + 0
    });
  });

  describe('getStrokeCountsPerHole', () => {
    // Front nine: odd SIs on holes 1-5, even SIs on holes 6-9
    // SI pattern: 1,3,5,7,9,2,4,6,8  → holes 1-9
    const frontNineSIs = [1, 3, 5, 7, 9, 2, 4, 6, 8];

    // Back nine: even SIs on holes 10-14, odd SIs on holes 15-18
    // SI pattern: 2,4,6,8,10,1,3,5,7  → holes 1-9 within the back-nine slice
    const backNineSIs = [2, 4, 6, 8, 10, 1, 3, 5, 7];

    it('should return empty map when handicaps are equal (no differential)', () => {
      const result = getStrokeCountsPerHole(8, 8, frontNineSIs, 'front');
      expect([...result.values()].every(v => v === 0)).toBe(true);
    });

    it('should return empty map when player hcp is lower than opponent (opponent gets strokes)', () => {
      const result = getStrokeCountsPerHole(6, 10, frontNineSIs, 'front');
      expect([...result.values()].every(v => v === 0)).toBe(true);
    });

    it('front nine: allocates 3 strokes to hardest odd-SI holes first', () => {
      // Differential = 3. Front nine priority: odd SIs (1,3,5,...) before even SIs.
      // Strokes go to SI 1 (hole 1), SI 3 (hole 2), SI 5 (hole 3).
      const result = getStrokeCountsPerHole(10, 7, frontNineSIs, 'front');
      expect(result.get(1)).toBe(1); // SI 1 → hole 1
      expect(result.get(2)).toBe(1); // SI 3 → hole 2
      expect(result.get(3)).toBe(1); // SI 5 → hole 3
      expect(result.get(6)).toBe(0); // SI 2 (even) → hole 6, no stroke yet
    });

    it('back nine: allocates 3 strokes to hardest even-SI holes first', () => {
      // Differential = 3. Back nine priority: even SIs (2,4,6,...) before odd SIs.
      // Strokes go to SI 2 (hole 1), SI 4 (hole 2), SI 6 (hole 3).
      const result = getStrokeCountsPerHole(10, 7, backNineSIs, 'back');
      expect(result.get(1)).toBe(1); // SI 2 → hole 1
      expect(result.get(2)).toBe(1); // SI 4 → hole 2
      expect(result.get(3)).toBe(1); // SI 6 → hole 3
      expect(result.get(6)).toBe(0); // SI 1 (odd) → hole 6, no stroke yet
    });

    it('front vs back nine produce DIFFERENT stroke holes for the same differential on mixed SI data', () => {
      // This test demonstrates the bug that ninePlayed fixes:
      // same handicaps and same SIs but different nine → different stroke allocation.
      const frontResult = getStrokeCountsPerHole(10, 7, backNineSIs, 'front');
      const backResult  = getStrokeCountsPerHole(10, 7, backNineSIs, 'back');

      // Convert to sets of stroke holes for comparison
      const frontStrokeHoles = [...frontResult.entries()].filter(([, v]) => v > 0).map(([h]) => h).sort();
      const backStrokeHoles  = [...backResult.entries()].filter(([, v]) => v > 0).map(([h]) => h).sort();

      expect(frontStrokeHoles).not.toEqual(backStrokeHoles);
    });

    it('should give 1 stroke per hole when differential equals 9', () => {
      const result = getStrokeCountsPerHole(16, 7, frontNineSIs, 'front');
      for (let hole = 1; hole <= 9; hole++) {
        expect(result.get(hole)).toBe(1);
      }
    });

    it('should give 2 strokes to lowest-SI holes when differential exceeds 9', () => {
      // frontNineSIs = [1,3,5,7,9,2,4,6,8] → hole 1=SI1, hole 2=SI3, hole 6=SI2
      // Differential = 11: 1 stroke on every hole + 2nd stroke on 2 lowest raw SIs.
      // Extra strokes: SI 1 (hole 1) and SI 2 (hole 6) — sorted numerically, not by odd/even.
      const result = getStrokeCountsPerHole(18, 7, frontNineSIs, 'front');
      expect(result.get(1)).toBe(2); // SI 1 — lowest SI
      expect(result.get(6)).toBe(2); // SI 2 — second-lowest SI
      // All other holes get exactly 1 stroke
      for (const hole of [2, 3, 4, 5, 7, 8, 9]) {
        expect(result.get(hole)).toBe(1);
      }
    });
  });
});
