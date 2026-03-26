/**
 * Golf handicap utility functions
 * 
 * Golf handicap conventions:
 * - Most players have positive handicaps (10, 15, 20) - higher numbers mean less skilled
 * - Scratch golfers have 0 handicap
 * - Very skilled players have "plus" handicaps (+2, +5) - stored as negative values in DB
 */

/**
 * Format a handicap value for display
 * @param handicap The handicap value from the database
 * @returns Formatted string for display (e.g., "10", "0", "+2")
 */
export const formatHandicapForDisplay = (handicap: number): string => {
  if (handicap === 0) {
    return '0';
  } else if (handicap > 0) {
    return handicap.toString();
  } else {
    // Negative values in DB represent plus handicaps
    return `+${Math.abs(handicap)}`;
  }
};

/**
 * Get the actual handicap value for calculations
 * Plus handicaps (stored as negative) should be used as-is for calculations
 * since they represent giving strokes rather than receiving them
 * @param handicap The handicap value from the database
 * @returns The handicap value to use in stroke calculations
 */
export const getHandicapForCalculations = (handicap: number): number => {
  return handicap; // Use the raw database value for calculations
};

/**
 * Check if a handicap is a plus handicap (very skilled player)
 * @param handicap The handicap value from the database
 * @returns True if this is a plus handicap (stored as negative)
 */
export const isPlusHandicap = (handicap: number): boolean => {
  return handicap < 0;
};

/**
 * Get the absolute handicap value (for display purposes)
 * @param handicap The handicap value from the database
 * @returns The absolute value of the handicap
 */
export const getAbsoluteHandicap = (handicap: number): number => {
  return Math.abs(handicap);
};
