import {
  getAllocatedDifferentialStrokes,
  calculateNineHoleHandicapSlopeAndRating,
  calculateHolePoints,
  maxScore,
  calculateCourseHandicapFromIndex,
  calculateSessionHandicaps,
} from '../utils/scoreCalculations';

describe('scoreCalculations', () => {
  // Test data for holes (a sample front nine)
  const holesData = [
    { hole_number: 1, par: 4, stroke_index: 7 },
    { hole_number: 2, par: 5, stroke_index: 3 },
    { hole_number: 3, par: 3, stroke_index: 15 },
    { hole_number: 4, par: 4, stroke_index: 1 },
    { hole_number: 5, par: 4, stroke_index: 9 },
    { hole_number: 6, par: 3, stroke_index: 17 },
    { hole_number: 7, par: 4, stroke_index: 5 },
    { hole_number: 8, par: 5, stroke_index: 11 },
    { hole_number: 9, par: 4, stroke_index: 13 },
  ];

  describe('getAllocatedDifferentialStrokes', () => {
    it('should return an empty map if differential is 0', () => {
      const strokesMap = getAllocatedDifferentialStrokes(0, holesData);
      expect(strokesMap.size).toBe(0);
    });

    it('should allocate 1 stroke to the hardest hole for a differential of 1', () => {
      const strokesMap = getAllocatedDifferentialStrokes(1, holesData);
      expect(strokesMap.size).toBe(1);
      expect(strokesMap.get(4)).toBe(1); // Hole 4 has SI 1
    });

    it('should allocate strokes correctly for a differential of 5', () => {
      const strokesMap = getAllocatedDifferentialStrokes(5, holesData);
      expect(strokesMap.size).toBe(5);
      expect(strokesMap.get(4)).toBe(1); // SI 1
      expect(strokesMap.get(2)).toBe(1); // SI 3
      expect(strokesMap.get(7)).toBe(1); // SI 5
      expect(strokesMap.get(1)).toBe(1); // SI 7
      expect(strokesMap.get(5)).toBe(1); // SI 9
    });

    it('should allocate 1 stroke to every hole for a differential of 9', () => {
      const strokesMap = getAllocatedDifferentialStrokes(9, holesData);
      expect(strokesMap.size).toBe(9);
      for (const hole of holesData) {
        expect(strokesMap.get(hole.hole_number)).toBe(1);
      }
    });

    it('should allocate 2 strokes to the hardest hole and 1 to others for a differential of 10', () => {
      const strokesMap = getAllocatedDifferentialStrokes(10, holesData);
      expect(strokesMap.size).toBe(9);
      expect(strokesMap.get(4)).toBe(2); // Hardest hole (SI 1) gets 2 strokes
      // All other holes get 1 stroke
      expect(strokesMap.get(2)).toBe(1);
      expect(strokesMap.get(7)).toBe(1);
    });

     it('should allocate 2 strokes to all holes for a differential of 18', () => {
      const strokesMap = getAllocatedDifferentialStrokes(18, holesData);
      expect(strokesMap.size).toBe(9);
      for (const hole of holesData) {
        expect(strokesMap.get(hole.hole_number)).toBe(2);
      }
    });
  });

  describe('calculateNineHoleHandicapSlopeAndRating', () => {
    it('should calculate the 9-hole handicap correctly', () => {
      // Example: Player index 10.4, Course Slope 130, 9-hole Rating 36.5, 9-hole Par 36
      const handicap = calculateNineHoleHandicapSlopeAndRating(10.4, 36.5, 130, 36);
      // Calculation: Math.round((10.4 * 130) / 113 + (36.5 - 36)) = 12.46 => 12
      expect(handicap).toBe(12);
    });

    // Sub-par 9-hole ratings produce a negative (rating - par) correction term.
    // This is correct USGA behavior: a low-index player at an easier-than-par nine
    // gets a reduced course handicap. Greenback (2026) Burgundy tees are a real
    // example — index 1.5 correctly yields HCP 1 (front) and 0 (back).
    it('sub-par rating (front nine): Greenback Burgundy slope=128, rating=35.4, par=36, index=1.5 → 1', () => {
      // ROUND((1.5 × 128 / 113) + (35.4 - 36)) = ROUND(1.699 - 0.6) = ROUND(1.099) = 1
      expect(calculateNineHoleHandicapSlopeAndRating(1.5, 35.4, 128, 36)).toBe(1);
    });

    it('sub-par rating (back nine): Greenback Burgundy slope=125, rating=34.7, par=36, index=1.5 → 0', () => {
      // ROUND((1.5 × 125 / 113) + (34.7 - 36)) = ROUND(1.659 - 1.3) = ROUND(0.359) = 0
      expect(calculateNineHoleHandicapSlopeAndRating(1.5, 34.7, 125, 36)).toBe(0);
    });

    it('rating equal to par: correction term is zero, result is slope-only', () => {
      // ROUND((8.0 × 120 / 113) + (36.0 - 36)) = ROUND(8.496) = 8
      expect(calculateNineHoleHandicapSlopeAndRating(8.0, 36.0, 120, 36)).toBe(8);
    });

    it('index 0 with rating equal to par returns 0 (no slope or rating correction)', () => {
      // ROUND((0 × 130 / 113) + (36.0 - 36)) = ROUND(0) = 0
      expect(calculateNineHoleHandicapSlopeAndRating(0, 36.0, 130, 36)).toBe(0);
    });

    it('index 0 with super-par rating still gets a positive correction', () => {
      // ROUND((0 × 130 / 113) + (36.5 - 36)) = ROUND(0.5) = 1
      // A scratch golfer at a tough course is expected to get 1 stroke
      expect(calculateNineHoleHandicapSlopeAndRating(0, 36.5, 130, 36)).toBe(1);
    });

    it('returns 0 for invalid inputs (slope = 0)', () => {
      expect(calculateNineHoleHandicapSlopeAndRating(10, 36.0, 0, 36)).toBe(0);
    });

    it('returns 0 for invalid inputs (negative slope)', () => {
      expect(calculateNineHoleHandicapSlopeAndRating(10, 36.0, -5, 36)).toBe(0);
    });

    it('handles rounding at the 0.5 boundary (rounds up)', () => {
      // Find inputs that produce exactly x.5 before rounding
      // ROUND((index × slope / 113) + (rating - par)) where result = n.5 → rounds up
      // e.g. ROUND(2.5) = 3 in JS Math.round (rounds half up for positive)
      const handicap = calculateNineHoleHandicapSlopeAndRating(2.0, 36.5, 113, 36);
      // (2.0 × 113 / 113) + (36.5 - 36) = 2.0 + 0.5 = 2.5 → Math.round(2.5) = 3
      expect(handicap).toBe(3);
    });
  });

  describe('calculateCourseHandicapFromIndex', () => {
    const nickIndex = 11.3;
    const tees = {
      bandonDunes: {
        green: { slope: 133, rating: 71.4, par: 72 },
        gold: { slope: 124, rating: 69.1, par: 72 },
      },
      pacificDunes: {
        green: { slope: 135, rating: 70.8, par: 71 },
        gold: { slope: 131, rating: 68.9, par: 71 },
      },
    } as const;

    it('should convert Nick\'s index to course handicap for each tee and log results', () => {
      const expectations = [
        { label: 'Bandon Dunes (Green)', tee: tees.bandonDunes.green, expected: 13 },
        { label: 'Bandon Dunes (Gold)', tee: tees.bandonDunes.gold, expected: 9 },
        { label: 'Pacific Dunes (Green)', tee: tees.pacificDunes.green, expected: 13 },
        { label: 'Pacific Dunes (Gold)', tee: tees.pacificDunes.gold, expected: 11 },
      ];

      expectations.forEach(({ label, tee, expected }) => {
        const actual = calculateCourseHandicapFromIndex(nickIndex, tee);
        console.log(`[Nick Course HCP] ${label}: expected ${expected}, calculated ${actual}`);
        expect(actual).toBe(expected);
      });
    });

    it('should apply format multipliers before course conversion (best ball & shamble)', () => {
      const nick = { playerId: 'nick', name: 'Nick Wampach', index: nickIndex };
      const teammate = { playerId: 'ian', name: 'Ian Borman', index: 9.1 };

      const bestBall = calculateSessionHandicaps([nick, teammate], { format: 'best_ball' });
      const nickBestBall = bestBall.players.find((p) => p.playerId === 'nick');
      expect(nickBestBall).toBeDefined();
      const bestBallHcp = calculateCourseHandicapFromIndex(
        nickBestBall!.adjustedIndex,
        tees.bandonDunes.green
      );
      console.log('[Nick Course HCP] Best Ball (Green): expected 11, calculated', bestBallHcp);
      expect(bestBallHcp).toBe(11);

      const shamble = calculateSessionHandicaps([nick, teammate], { format: 'shamble' });
      const nickShamble = shamble.players.find((p) => p.playerId === 'nick');
      expect(nickShamble).toBeDefined();
      const shambleHcp = calculateCourseHandicapFromIndex(
        nickShamble!.adjustedIndex,
        tees.bandonDunes.green
      );
      console.log('[Nick Course HCP] Shamble (Green): expected 9, calculated', shambleHcp);
      expect(shambleHcp).toBe(9);
    });

    it('should calculate scramble team handicap for Nick and teammate', () => {
      const nick = { playerId: 'nick', name: 'Nick Wampach', index: nickIndex };
      const teammate = { playerId: 'ian', name: 'Ian Borman', index: 9.1 };

      const scramble = calculateSessionHandicaps([nick, teammate], { format: 'scramble' });
      console.log('[Nick Course HCP] Scramble team handicap expected 5, calculated', scramble.teamHandicap);
      expect(scramble.teamHandicap).toBe(5); // Math.round(9.1 * 0.35 + 11.3 * 0.15)
    });
  });

  describe('calculateHolePoints', () => {
    it('should award 1 point to player 1 for winning the hole', () => {
      const points = calculateHolePoints(3, 4);
      expect(points).toEqual({ player1Points: 1, player2Points: 0 });
    });

    it('should award 0.5 points to each player for a tie', () => {
      const points = calculateHolePoints(4, 4);
      expect(points).toEqual({ player1Points: 0.5, player2Points: 0.5 });
    });
  });
  
  describe('maxScore', () => {
    it('should calculate net double bogey correctly with 0 strokes', () => {
        const score = maxScore(4, 0);
        expect(score).toBe(6); // par + 2
    });

    it('should calculate net double bogey correctly with 1 stroke', () => {
        const score = maxScore(4, 1);
        expect(score).toBe(7); // par + 2 + 1
    });
  });
});
