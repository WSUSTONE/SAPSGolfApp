import {
  calculateNetScore,
  calculateTotalPoints,
  calculateHolePoints,
  maxScore,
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
});
