import { calculateStrokesGiven, StrokesResult } from '../utils/handicapDisplay';

describe('handicapDisplay', () => {
  describe('calculateStrokesGiven', () => {
    it('should return null when player handicap is null', () => {
      expect(calculateStrokesGiven(null, 10)).toBeNull();
    });

    it('should return null when opponent handicap is null', () => {
      expect(calculateStrokesGiven(10, null)).toBeNull();
    });

    it('should return null when both handicaps are null', () => {
      expect(calculateStrokesGiven(null, null)).toBeNull();
    });

    it('should return null when player handicap is undefined', () => {
      expect(calculateStrokesGiven(undefined, 10)).toBeNull();
    });

    it('should return null when opponent handicap is undefined', () => {
      expect(calculateStrokesGiven(10, undefined)).toBeNull();
    });

    it('should return even strokes when handicaps are equal', () => {
      const result = calculateStrokesGiven(10, 10) as StrokesResult;
      expect(result).not.toBeNull();
      expect(result.value).toBe(0);
      expect(result.label).toBe('Even strokes');
      expect(result.isAdvantage).toBe(false);
    });

    it('should return receiving strokes when player HCP is higher', () => {
      const result = calculateStrokesGiven(15, 10) as StrokesResult;
      expect(result).not.toBeNull();
      expect(result.value).toBe(5);
      expect(result.label).toBe('Receiving 5 strokes');
      expect(result.isAdvantage).toBe(true);
    });

    it('should return giving strokes when opponent HCP is higher', () => {
      const result = calculateStrokesGiven(8, 14) as StrokesResult;
      expect(result).not.toBeNull();
      expect(result.value).toBe(-6);
      expect(result.label).toBe('Giving 6 strokes');
      expect(result.isAdvantage).toBe(false);
    });

    it('should handle singular "stroke" for difference of 1', () => {
      const receiving = calculateStrokesGiven(11, 10) as StrokesResult;
      expect(receiving.label).toBe('Receiving 1 stroke');

      const giving = calculateStrokesGiven(10, 11) as StrokesResult;
      expect(giving.label).toBe('Giving 1 stroke');
    });

    it('should handle zero handicaps', () => {
      const result = calculateStrokesGiven(0, 0) as StrokesResult;
      expect(result.value).toBe(0);
      expect(result.label).toBe('Even strokes');
    });

    it('should handle scratch vs high handicap', () => {
      const result = calculateStrokesGiven(0, 20) as StrokesResult;
      expect(result.value).toBe(-20);
      expect(result.label).toBe('Giving 20 strokes');
      expect(result.isAdvantage).toBe(false);
    });

    it('should handle high handicap vs scratch', () => {
      const result = calculateStrokesGiven(20, 0) as StrokesResult;
      expect(result.value).toBe(20);
      expect(result.label).toBe('Receiving 20 strokes');
      expect(result.isAdvantage).toBe(true);
    });
  });
});
