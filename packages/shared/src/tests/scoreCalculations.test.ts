import {
  getAllocatedDifferentialStrokes,
  calculateNineHoleHandicapSlopeAndRating,
  calculateHolePoints,
  maxScore,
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
