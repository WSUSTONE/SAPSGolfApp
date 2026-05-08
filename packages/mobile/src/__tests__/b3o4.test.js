'use strict';

const { computeStrokesOnHole, computeB3O4HoleResult } = require('../utils/b3o4');

// ── computeStrokesOnHole ───────────────────────────────────────────────────────

describe('computeStrokesOnHole', () => {
  describe('scratch (ch=0)', () => {
    test('receives no strokes on any hole', () => {
      for (let si = 1; si <= 18; si++) {
        expect(computeStrokesOnHole(0, si)).toBe(0);
      }
    });
  });

  describe('single-digit handicap', () => {
    test('ch=9: receives 1 stroke on holes with si ≤ 9', () => {
      expect(computeStrokesOnHole(9, 1)).toBe(1);
      expect(computeStrokesOnHole(9, 9)).toBe(1);
    });

    test('ch=9: receives 0 strokes on holes with si > 9', () => {
      expect(computeStrokesOnHole(9, 10)).toBe(0);
      expect(computeStrokesOnHole(9, 18)).toBe(0);
    });
  });

  describe('full-course handicap (ch=18)', () => {
    test('receives exactly 1 stroke on every hole (no extras)', () => {
      for (let si = 1; si <= 18; si++) {
        expect(computeStrokesOnHole(18, si)).toBe(1);
      }
    });
  });

  describe('over-18 handicap (ch=19)', () => {
    test('receives 2 strokes on si=1 (the one extra-stroke hole)', () => {
      expect(computeStrokesOnHole(19, 1)).toBe(2);
    });

    test('receives 1 stroke on all other holes', () => {
      for (let si = 2; si <= 18; si++) {
        expect(computeStrokesOnHole(19, si)).toBe(1);
      }
    });
  });

  describe('double-course handicap (ch=36)', () => {
    test('receives exactly 2 strokes on every hole (no extras)', () => {
      for (let si = 1; si <= 18; si++) {
        expect(computeStrokesOnHole(36, si)).toBe(2);
      }
    });
  });

  describe('over-36 handicap (ch=37)', () => {
    test('receives 3 strokes on si=1', () => {
      expect(computeStrokesOnHole(37, 1)).toBe(3);
    });

    test('receives 2 strokes on all other holes', () => {
      for (let si = 2; si <= 18; si++) {
        expect(computeStrokesOnHole(37, si)).toBe(2);
      }
    });
  });
});

// ── computeB3O4HoleResult ─────────────────────────────────────────────────────

describe('computeB3O4HoleResult', () => {
  describe('incomplete holes', () => {
    test('returns null when no players have submitted', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: null, handicapIndex: 10 },
        { id: 'b', net: null, handicapIndex: 12 },
        { id: 'c', net: null, handicapIndex: 8 },
        { id: 'd', net: null, handicapIndex: 15 },
      ]);
      expect(result).toEqual({ total: null, thrownOutId: null });
    });

    test('returns null when fewer than 4 have submitted', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 4, handicapIndex: 10 },
        { id: 'b', net: 5, handicapIndex: 12 },
        { id: 'c', net: 4, handicapIndex: 8 },
        { id: 'd', net: null, handicapIndex: 15 },
      ]);
      expect(result).toEqual({ total: null, thrownOutId: null });
    });
  });

  describe('clear throw-out', () => {
    test('throws out the player with the highest net score', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 3, handicapIndex: 10 },
        { id: 'b', net: 4, handicapIndex: 12 },
        { id: 'c', net: 5, handicapIndex: 8 },
        { id: 'd', net: 6, handicapIndex: 15 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(12);
    });

    test('correctly sums the 3 kept scores', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 3, handicapIndex: 18 },
        { id: 'b', net: 3, handicapIndex: 20 },
        { id: 'c', net: 3, handicapIndex: 22 },
        { id: 'd', net: 4, handicapIndex: 25 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(9);
    });
  });

  describe('tie-break on throw-out', () => {
    test('throws out the higher-handicap player when two nets are tied for worst', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 3, handicapIndex: 10 },
        { id: 'b', net: 4, handicapIndex: 12 },
        { id: 'c', net: 5, handicapIndex: 8 },
        { id: 'd', net: 5, handicapIndex: 15 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(12);
    });

    test('throws out the higher-handicap player when all nets are equal', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 4, handicapIndex: 10 },
        { id: 'b', net: 4, handicapIndex: 8 },
        { id: 'c', net: 4, handicapIndex: 12 },
        { id: 'd', net: 4, handicapIndex: 20 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(12);
    });

    test('chooses correctly when the tie is not among the worst two', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 3, handicapIndex: 10 },
        { id: 'b', net: 3, handicapIndex: 14 },
        { id: 'c', net: 5, handicapIndex: 8 },
        { id: 'd', net: 6, handicapIndex: 15 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(11);
    });
  });

  describe('realistic golf scores', () => {
    test('handles birdie/par/bogey/double mix', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 3, handicapIndex: 8 },
        { id: 'b', net: 4, handicapIndex: 12 },
        { id: 'c', net: 5, handicapIndex: 16 },
        { id: 'd', net: 6, handicapIndex: 22 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(12);
    });

    test('handles all birdies (under-par team hole)', () => {
      const result = computeB3O4HoleResult([
        { id: 'a', net: 2, handicapIndex: 5 },
        { id: 'b', net: 2, handicapIndex: 8 },
        { id: 'c', net: 2, handicapIndex: 10 },
        { id: 'd', net: 3, handicapIndex: 14 },
      ]);
      expect(result.thrownOutId).toBe('d');
      expect(result.total).toBe(6);
    });
  });
});
