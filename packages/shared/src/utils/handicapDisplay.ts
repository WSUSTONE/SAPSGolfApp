// Shared utility for handicap stroke display calculations
// Used by both web and mobile dashboards

export interface StrokesResult {
  /** Positive = receiving strokes (advantage), Negative = giving strokes (disadvantage) */
  value: number;
  label: string;
  isAdvantage: boolean;
}

/**
 * Calculate strokes given/received based on handicap difference.
 * Convention: positive = player receives strokes (advantage), negative = player gives strokes.
 * @returns null if either handicap is missing
 */
export function calculateStrokesGiven(
  playerHandicap: number | null | undefined,
  opponentHandicap: number | null | undefined
): StrokesResult | null {
  if (playerHandicap == null || opponentHandicap == null) return null;

  // Player's handicap minus opponent's: positive means player has higher HCP → receives strokes
  const diff = playerHandicap - opponentHandicap;

  if (diff === 0) {
    return { value: 0, label: 'Even strokes', isAdvantage: false };
  }

  const abs = Math.abs(diff);
  const plural = abs !== 1 ? 's' : '';

  if (diff > 0) {
    return {
      value: diff,
      label: `Receiving ${abs} stroke${plural}`,
      isAdvantage: true,
    };
  }

  return {
    value: diff,
    label: `Giving ${abs} stroke${plural}`,
    isAdvantage: false,
  };
}
