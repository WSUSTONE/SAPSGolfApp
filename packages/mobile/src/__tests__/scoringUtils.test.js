'use strict';

const { calcStrokeCounts, computeMatchResult, buildFinishTotals } = require('../utils/scoringUtils');

// ---------------------------------------------------------------------------
// Shared fixtures
// ---------------------------------------------------------------------------

// Realistic front-nine stroke indexes (18-hole SIs for holes 1–9).
// Odd SIs: 1,3,5,7,9,11,13,15,17  Even SIs: none on this nine.
// siToHole mapping: SI1→pos1, SI9→pos2, SI5→pos3, SI13→pos4,
//                   SI3→pos5, SI11→pos6, SI7→pos7, SI15→pos8, SI17→pos9
const FRONT_SI = [1, 9, 5, 13, 3, 11, 7, 15, 17];

// Realistic back-nine stroke indexes (18-hole SIs for holes 10–18).
// Even SIs: 2,4,6,8,10,12,14,16,18  Odd SIs: none on this nine.
// siToHole: SI10→pos1, SI2→pos2, SI16→pos3, SI8→pos4,
//           SI4→pos5, SI14→pos6, SI12→pos7, SI6→pos8, SI18→pos9
const BACK_SI = [10, 2, 16, 8, 4, 14, 12, 6, 18];

// Player IDs used across match result tests
const P_ID = 'player-uuid';
const O_ID = 'opponent-uuid';

// Build a standard 9-hole fixture (front nine, holes 1–9)
function makeFrontHoles() {
  return FRONT_SI.map((si, idx) => ({ number: idx + 1, strokeIndex: si }));
}

// Build a standard 9-hole fixture (back nine, holes 10–18)
function makeBackHoles() {
  return BACK_SI.map((si, idx) => ({ number: idx + 10, strokeIndex: si }));
}

// Build a scores array for a nine given player gross values [h1, h2, ..., h9]
function makeScores(holes, playerStrokes, opponentStrokes) {
  const scores = [];
  holes.forEach((hole, idx) => {
    if (playerStrokes[idx] > 0) {
      scores.push({ holeNumber: hole.number, playerId: P_ID, strokes: playerStrokes[idx] });
    }
    if (opponentStrokes[idx] > 0) {
      scores.push({ holeNumber: hole.number, playerId: O_ID, strokes: opponentStrokes[idx] });
    }
  });
  return scores;
}

// ---------------------------------------------------------------------------
// calcStrokeCounts
// ---------------------------------------------------------------------------

describe('calcStrokeCounts', () => {
  describe('equal handicaps', () => {
    test('returns all zeros when player and opponent HCPs are equal', () => {
      const result = calcStrokeCounts(10, 10, FRONT_SI, 'front');
      for (let h = 1; h <= 9; h++) expect(result.get(h)).toBe(0);
    });

    test('returns all zeros when opponent has higher HCP (diff < 0)', () => {
      const result = calcStrokeCounts(8, 12, FRONT_SI, 'front');
      for (let h = 1; h <= 9; h++) expect(result.get(h)).toBe(0);
    });
  });

  describe('front nine — odd SIs first', () => {
    // FRONT_SI: SI1→pos1, SI9→pos2, SI5→pos3, SI13→pos4,
    //           SI3→pos5, SI11→pos6, SI7→pos7, SI15→pos8, SI17→pos9
    // Order for front: odd SIs ascending = [1,3,5,7,9,11,13,15,17]
    // Mapped to positions:                   1, 5, 3, 7, 2,  6,  4,  8,  9

    test('diff=1: stroke on lowest odd SI (pos 1)', () => {
      const result = calcStrokeCounts(1, 0, FRONT_SI, 'front');
      expect(result.get(1)).toBe(1); // SI 1 → pos 1
      expect(result.get(2)).toBe(0);
    });

    test('diff=4: strokes on SI 1,3,5,7 → positions 1,5,3,7', () => {
      const result = calcStrokeCounts(4, 0, FRONT_SI, 'front');
      expect(result.get(1)).toBe(1); // SI 1 → pos 1
      expect(result.get(3)).toBe(1); // SI 5 → pos 3
      expect(result.get(5)).toBe(1); // SI 3 → pos 5
      expect(result.get(7)).toBe(1); // SI 7 → pos 7
      expect(result.get(2)).toBe(0);
      expect(result.get(4)).toBe(0);
      expect(result.get(6)).toBe(0);
      expect(result.get(8)).toBe(0);
      expect(result.get(9)).toBe(0);
    });

    test('diff=9: every position gets exactly 1 stroke', () => {
      const result = calcStrokeCounts(9, 0, FRONT_SI, 'front');
      for (let h = 1; h <= 9; h++) expect(result.get(h)).toBe(1);
    });

    test('fractional diff rounds before stroke allocation', () => {
      // diff = 4.7 → rounds to 5
      const result = calcStrokeCounts(4.7, 0, FRONT_SI, 'front');
      let total = 0;
      for (let h = 1; h <= 9; h++) total += result.get(h);
      expect(total).toBe(5);
    });
  });

  describe('back nine — even SIs first', () => {
    // BACK_SI: SI10→pos1, SI2→pos2, SI16→pos3, SI8→pos4,
    //          SI4→pos5, SI14→pos6, SI12→pos7, SI6→pos8, SI18→pos9
    // Even SIs ascending: [2,4,6,8,10,12,14,16,18]
    // Mapped to positions:  2, 5, 8, 4,  1,  7,  6,  3,  9

    test('diff=1: stroke on lowest even SI (SI 2 → pos 2)', () => {
      const result = calcStrokeCounts(1, 0, BACK_SI, 'back');
      expect(result.get(2)).toBe(1); // SI 2 → pos 2
      for (let h = 1; h <= 9; h++) {
        if (h !== 2) expect(result.get(h)).toBe(0);
      }
    });

    test('diff=3: strokes on SI 2,4,6 → positions 2,5,8', () => {
      const result = calcStrokeCounts(3, 0, BACK_SI, 'back');
      expect(result.get(2)).toBe(1); // SI 2 → pos 2
      expect(result.get(5)).toBe(1); // SI 4 → pos 5
      expect(result.get(8)).toBe(1); // SI 6 → pos 8
      expect(result.get(1)).toBe(0);
      expect(result.get(3)).toBe(0);
    });
  });

  describe('double-stroke territory (diff > 9)', () => {
    test('diff=10: all positions get 1 stroke plus double on lowest SI', () => {
      // FRONT_SI lowest SI is 1 → pos 1
      const result = calcStrokeCounts(10, 0, FRONT_SI, 'front');
      expect(result.get(1)).toBe(2); // SI 1 (lowest) gets double
      for (let h = 2; h <= 9; h++) expect(result.get(h)).toBe(1);
    });

    test('diff=11: first two lowest SIs get double strokes', () => {
      // SI 1 → pos 1, SI 3 → pos 5
      const result = calcStrokeCounts(11, 0, FRONT_SI, 'front');
      expect(result.get(1)).toBe(2);
      expect(result.get(5)).toBe(2); // SI 3 → pos 5
      for (const h of [2, 3, 4, 6, 7, 8, 9]) expect(result.get(h)).toBe(1);
    });
  });

  describe('result map', () => {
    test('always has entries for positions 1 through 9', () => {
      const result = calcStrokeCounts(5, 2, FRONT_SI, 'front');
      expect(result.size).toBe(9);
      for (let h = 1; h <= 9; h++) expect(result.has(h)).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// computeMatchResult
// ---------------------------------------------------------------------------

describe('computeMatchResult', () => {
  describe('input validation', () => {
    test('throws when playerId is missing', () => {
      expect(() =>
        computeMatchResult({
          holes: makeFrontHoles(), scores: [], playerId: null,
          opponentId: O_ID, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front',
        })
      ).toThrow('Player IDs are required');
    });

    test('throws when opponentId is missing', () => {
      expect(() =>
        computeMatchResult({
          holes: makeFrontHoles(), scores: [], playerId: P_ID,
          opponentId: undefined, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front',
        })
      ).toThrow('Player IDs are required');
    });

    test('throws when player has no scores', () => {
      const holes = makeFrontHoles();
      const scores = makeScores(holes, [0,0,0,0,0,0,0,0,0], [4,4,4,4,4,4,4,4,4]);
      expect(() =>
        computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front' })
      ).toThrow('Scores appear incomplete');
    });

    test('throws when opponent has no scores', () => {
      const holes = makeFrontHoles();
      const scores = makeScores(holes, [4,4,4,4,4,4,4,4,4], [0,0,0,0,0,0,0,0,0]);
      expect(() =>
        computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front' })
      ).toThrow('Scores appear incomplete');
    });
  });

  describe('gross totals', () => {
    test('sums all 9 hole strokes for each player', () => {
      const holes = makeFrontHoles();
      const pStrokes = [5, 4, 4, 5, 4, 5, 5, 4, 4]; // = 40
      const oStrokes = [4, 4, 5, 5, 5, 5, 4, 4, 4]; // = 40
      const scores = makeScores(holes, pStrokes, oStrokes);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 4, opponentHcp: 0, ninePlayed: 'front' });
      expect(result.playerGross).toBe(40);
      expect(result.opponentGross).toBe(40);
    });
  });

  describe('equal handicaps — no differential strokes', () => {
    // Both HCPs equal → stroke diff = 0 → pure gross comparison on every hole.
    // Player wins holes where gross < opponent gross.

    test('player who wins more holes wins outright', () => {
      const holes = makeFrontHoles();
      // Player beats opponent on every hole
      const pStrokes = [4, 4, 4, 4, 4, 4, 4, 4, 4]; // 36
      const oStrokes = [5, 5, 5, 5, 5, 5, 5, 5, 5]; // 45
      const scores = makeScores(holes, pStrokes, oStrokes);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 8, opponentHcp: 8, ninePlayed: 'front' });
      // 9 hole points + 3 bonus = 12 total
      expect(result.playerPoints).toBe(12);
      expect(result.opponentPoints).toBe(0);
      expect(result.playerPoints + result.opponentPoints).toBe(12);
    });

    test('all-tie gross scores produce 4.5/4.5 hole points and 1.5/1.5 bonus (total 12)', () => {
      const holes = makeFrontHoles();
      const gross = [4, 4, 4, 4, 4, 4, 4, 4, 4];
      const scores = makeScores(holes, gross, gross);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 5, opponentHcp: 5, ninePlayed: 'front' });
      expect(result.playerPoints).toBe(6);   // 4.5 hole + 1.5 bonus
      expect(result.opponentPoints).toBe(6);
      expect(result.playerPoints + result.opponentPoints).toBe(12);
    });
  });

  describe('differential stroke allocation changes hole winners', () => {
    // Player HCP=4, Opponent HCP=0, front nine → player gets strokes at pos 1,3,5,7
    // pNet = pGross - pStrokes,  oNet = oGross - 0

    test('player wins holes where HCP stroke converts gross tie to net win', () => {
      const holes = makeFrontHoles();
      // Hole 1 (pos 1, player gets stroke): p=5, o=5 → pNet=4, oNet=5 → player wins
      // Hole 2 (pos 2, no stroke):          p=4, o=4 → tie
      // All other holes: both score 4 (ties without strokes, wins with strokes)
      const pStrokes = [5, 4, 5, 4, 5, 4, 5, 4, 4]; // gross 40
      const oStrokes = [5, 4, 5, 4, 5, 4, 5, 4, 4]; // gross 40
      const scores = makeScores(holes, pStrokes, oStrokes);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 4, opponentHcp: 0, ninePlayed: 'front' });
      // Holes 1,3,5,7 → player wins (4 pts); holes 2,4,6,8,9 → tie (2.5 pts each)
      // Player hole pts: 4 + 2.5 = 6.5; opp hole pts: 2.5
      // Net totals: player = (5-1)+(4)+(5-1)+(4)+(5-1)+(4)+(5-1)+(4)+(4) = 4+4+4+4+4+4+4+4+4 = 36
      //             opponent = 5+4+5+4+5+4+5+4+4 = 40
      // Player lower net → player gets 3 bonus
      expect(result.playerPoints).toBe(6.5 + 3);
      expect(result.opponentPoints).toBe(2.5);
      expect(result.playerPoints + result.opponentPoints).toBe(12);
    });

    test('known scenario: HCP diff=4 on front nine, total always 12', () => {
      const holes = makeFrontHoles();
      const pStrokes = [5, 4, 4, 5, 4, 5, 5, 4, 4]; // 40
      const oStrokes = [4, 4, 5, 5, 5, 5, 4, 4, 4]; // 40
      const scores = makeScores(holes, pStrokes, oStrokes);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 4, opponentHcp: 0, ninePlayed: 'front' });
      expect(result.playerPoints + result.opponentPoints).toBe(12);
    });
  });

  describe('bonus point scenarios', () => {
    test('player with lower net total wins the 3 bonus points', () => {
      const holes = makeFrontHoles();
      // Player scores 4 on every hole (gross 36), opponent scores 5 (gross 45)
      // No HCP diff → no strokes, pure gross comparison
      // Player wins all 9 holes (9 pts) and has lower net (36 < 45) → +3 bonus
      const scores = makeScores(holes, [4,4,4,4,4,4,4,4,4], [5,5,5,5,5,5,5,5,5]);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front' });
      expect(result.playerPoints).toBe(12);
      expect(result.opponentPoints).toBe(0);
    });

    test('tied net total splits bonus 1.5 each', () => {
      // HCP diff=0, both play identical gross → 9 ties, nets equal → split bonus
      const holes = makeFrontHoles();
      const gross = [5, 4, 3, 5, 4, 4, 5, 3, 4]; // 37
      const scores = makeScores(holes, gross, gross);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front' });
      expect(result.playerPoints).toBe(6);  // 4.5 + 1.5
      expect(result.opponentPoints).toBe(6);
    });

    test('opponent wins bonus when their net total is lower', () => {
      const holes = makeFrontHoles();
      const pStrokes = [5, 5, 5, 5, 5, 5, 5, 5, 5]; // gross 45
      const oStrokes = [4, 4, 4, 4, 4, 4, 4, 4, 4]; // gross 36
      const scores = makeScores(holes, pStrokes, oStrokes);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 0, opponentHcp: 0, ninePlayed: 'front' });
      expect(result.opponentPoints).toBe(12);
      expect(result.playerPoints).toBe(0);
    });
  });

  describe('back nine', () => {
    test('total is always 12 on back nine with full scores', () => {
      const holes = makeBackHoles();
      const pStrokes = [5, 4, 5, 4, 5, 4, 5, 4, 4];
      const oStrokes = [4, 5, 4, 5, 4, 5, 4, 5, 5];
      const scores = makeScores(holes, pStrokes, oStrokes);
      const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: 3, opponentHcp: 0, ninePlayed: 'back' });
      expect(result.playerPoints + result.opponentPoints).toBe(12);
    });

    test('even SIs receive strokes first on back nine', () => {
      // BACK_SI even SIs ascending: [2,4,6,8,10,12,14,16,18]
      // mapped to positions:          2, 5, 8, 4,  1,  7,  6,  3,  9
      // diff=2 → strokes at SI 2 (pos 2) and SI 4 (pos 5)
      const result = calcStrokeCounts(2, 0, BACK_SI, 'back');
      expect(result.get(2)).toBe(1); // SI 2 → pos 2
      expect(result.get(5)).toBe(1); // SI 4 → pos 5
      for (const h of [1, 3, 4, 6, 7, 8, 9]) expect(result.get(h)).toBe(0);
    });
  });

  describe('point total invariant', () => {
    // Exhaustive: any complete match should total exactly 12 points
    const cases = [
      { desc: 'player dominant', p: [4,4,4,4,4,4,4,4,4], o: [5,5,5,5,5,5,5,5,5], pHcp: 0, oHcp: 0 },
      { desc: 'opponent dominant', p: [5,5,5,5,5,5,5,5,5], o: [4,4,4,4,4,4,4,4,4], pHcp: 0, oHcp: 0 },
      { desc: 'close match with HCP diff', p: [5,4,5,4,5,4,5,4,5], o: [5,4,5,4,5,4,5,4,5], pHcp: 5, oHcp: 2 },
      { desc: 'varied scores no HCP', p: [3,5,4,6,4,5,4,3,5], o: [4,4,5,5,5,4,3,4,4], pHcp: 0, oHcp: 0 },
      { desc: 'max HCP diff=20', p: [6,6,6,6,6,6,6,6,6], o: [4,4,4,4,4,4,4,4,4], pHcp: 20, oHcp: 0 },
    ];

    cases.forEach(({ desc, p, o, pHcp, oHcp }) => {
      test(`total = 12: ${desc}`, () => {
        const holes = makeFrontHoles();
        const scores = makeScores(holes, p, o);
        const result = computeMatchResult({ holes, scores, playerId: P_ID, opponentId: O_ID, playerHcp: pHcp, opponentHcp: oHcp, ninePlayed: 'front' });
        expect(result.playerPoints + result.opponentPoints).toBe(12);
      });
    });
  });
});

// ---------------------------------------------------------------------------
// buildFinishTotals — totals + points used to finalize a player_match row,
// including SAPS absent rules.
// ---------------------------------------------------------------------------

describe('buildFinishTotals', () => {
  const baseOpts = {
    playerId: P_ID,
    opponentId: O_ID,
    playerHcp: 0,
    opponentHcp: 0,
    ninePlayed: 'front',
  };

  describe('both present', () => {
    test('delegates to computeMatchResult and forwards points + grosses', () => {
      const holes = makeFrontHoles();
      // Player wins every hole and overall low net → 9 hole pts + 3 bonus = 12 / 0
      const scores = makeScores(holes, [3,3,3,3,3,3,3,3,3], [5,5,5,5,5,5,5,5,5]);
      const result = buildFinishTotals({ ...baseOpts, holes, scores });
      expect(result).toEqual({
        playerGross: 27,
        opponentGross: 45,
        playerPoints: 12,
        opponentPoints: 0,
      });
    });

    test('throws when scores are incomplete (delegated)', () => {
      const holes = makeFrontHoles();
      // Only opponent has scores — player gross = 0
      const scores = makeScores(holes, [0,0,0,0,0,0,0,0,0], [4,4,4,4,4,4,4,4,4]);
      expect(() => buildFinishTotals({ ...baseOpts, holes, scores })).toThrow(
        /Scores appear incomplete/
      );
    });
  });

  describe('player absent', () => {
    test('returns 0 / 8 split and sums opponent gross from scores', () => {
      const holes = makeFrontHoles();
      // Player has no scores; opponent played a full round.
      const scores = makeScores(holes, [0,0,0,0,0,0,0,0,0], [4,5,4,5,4,5,4,5,4]);
      const result = buildFinishTotals({
        ...baseOpts, holes, scores, playerAbsent: true, opponentAbsent: false,
      });
      expect(result).toEqual({
        playerGross: 0,
        opponentGross: 40,
        playerPoints: 0,
        opponentPoints: 8,
      });
    });

    test('ignores zero-stroke entries when summing', () => {
      const holes = makeFrontHoles();
      // Opponent only played 5 holes — partial scorecard
      const scores = makeScores(holes, [0,0,0,0,0,0,0,0,0], [4,4,4,4,4,0,0,0,0]);
      const result = buildFinishTotals({
        ...baseOpts, holes, scores, playerAbsent: true,
      });
      expect(result.opponentGross).toBe(20);
      expect(result.opponentPoints).toBe(8);
    });
  });

  describe('opponent absent', () => {
    test('returns 8 / 0 split and sums player gross from scores', () => {
      const holes = makeFrontHoles();
      const scores = makeScores(holes, [4,5,4,5,4,5,4,5,4], [0,0,0,0,0,0,0,0,0]);
      const result = buildFinishTotals({
        ...baseOpts, holes, scores, playerAbsent: false, opponentAbsent: true,
      });
      expect(result).toEqual({
        playerGross: 40,
        opponentGross: 0,
        playerPoints: 8,
        opponentPoints: 0,
      });
    });
  });

  describe('both absent', () => {
    test('returns 0 / 0 with no calls into computeMatchResult', () => {
      // Pass empty inputs to prove computeMatchResult is NOT called
      // (it would throw on missing player ids).
      const result = buildFinishTotals({
        holes: [],
        scores: [],
        playerId: null,
        opponentId: null,
        playerHcp: 0,
        opponentHcp: 0,
        ninePlayed: 'front',
        playerAbsent: true,
        opponentAbsent: true,
      });
      expect(result).toEqual({
        playerGross: 0,
        opponentGross: 0,
        playerPoints: 0,
        opponentPoints: 0,
      });
    });
  });

  describe('flag defaults', () => {
    test('absent flags default to false (both-present path)', () => {
      const holes = makeFrontHoles();
      const scores = makeScores(holes, [4,4,4,4,4,4,4,4,4], [4,4,4,4,4,4,4,4,4]);
      // No playerAbsent / opponentAbsent provided
      const result = buildFinishTotals({ ...baseOpts, holes, scores });
      // Tied every hole + tied overall → 4.5 + 1.5 bonus each = 6 / 6
      expect(result.playerPoints + result.opponentPoints).toBe(12);
      expect(result.playerGross).toBe(36);
      expect(result.opponentGross).toBe(36);
    });
  });
});

describe('holeAdvanceAction', () => {
  const { holeAdvanceAction } = require('../utils/scoringUtils');

  it('starts the timer when an edit completes the hole', () => {
    expect(holeAdvanceAction({ wasComplete: false, isComplete: true, pending: false })).toBe('schedule');
  });

  it('restarts the timer while the scorer keeps adjusting a just-completed hole', () => {
    expect(holeAdvanceAction({ wasComplete: true, isComplete: true, pending: true })).toBe('schedule');
  });

  it('does not advance when editing a hole that was already complete', () => {
    expect(holeAdvanceAction({ wasComplete: true, isComplete: true, pending: false })).toBe('none');
  });

  it('cancels a pending advance when a score is cleared', () => {
    expect(holeAdvanceAction({ wasComplete: true, isComplete: false, pending: true })).toBe('cancel');
    expect(holeAdvanceAction({ wasComplete: false, isComplete: false, pending: false })).toBe('none');
  });
});
