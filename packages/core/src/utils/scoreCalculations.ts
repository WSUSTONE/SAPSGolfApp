/**
 * Get stroke counts per hole for a player's full course handicap (not head-to-head)
 * This is used for calculating net scores against the course
 * Returns a Map where key is hole number and value is number of strokes on that hole
 */
export const getFullHandicapStrokeCountsPerHole = (
  playerNineHoleHandicap: number,
  strokeIndexes: number[]
): Map<number, number> => {
  const strokeCounts = new Map<number, number>();
  
  if (typeof playerNineHoleHandicap !== 'number' || !Array.isArray(strokeIndexes)) {
    console.warn('Invalid input to getFullHandicapStrokeCountsPerHole. Defaulting to no strokes.');
    return strokeCounts;
  }
  
  // No strokes if handicap is 0 or negative (plus handicap)
  if (playerNineHoleHandicap <= 0) {
    return strokeCounts;
  }
  
  // Create mapping from stroke index to hole number
  const strokeIndexToHole = new Map<number, number>();
  strokeIndexes.forEach((si, index) => {
    const holeNumber = index + 1;
    strokeIndexToHole.set(si, holeNumber);
  });
  
  // Sort stroke indexes from hardest (lowest SI) to easiest (highest SI)
  const sortedSIs = [...strokeIndexes].sort((a, b) => a - b);
  
  // Distribute strokes starting from hardest holes
  let strokesToDistribute = playerNineHoleHandicap;
  
  // First pass: give one stroke to the hardest holes
  for (let i = 0; i < Math.min(9, strokesToDistribute) && i < sortedSIs.length; i++) {
    const holeNumber = strokeIndexToHole.get(sortedSIs[i]);
    if (holeNumber) {
      strokeCounts.set(holeNumber, 1);
    }
  }
  
  // Second pass: if handicap > 9, give second strokes starting from hardest holes again
  if (strokesToDistribute > 9) {
    const additionalStrokes = strokesToDistribute - 9;
    for (let i = 0; i < Math.min(9, additionalStrokes) && i < sortedSIs.length; i++) {
      const holeNumber = strokeIndexToHole.get(sortedSIs[i]);
      if (holeNumber) {
        const currentCount = strokeCounts.get(holeNumber) || 0;
        strokeCounts.set(holeNumber, currentCount + 1);
      }
    }
  }
  
  return strokeCounts;
};

/**
 * Calculates the number of strokes a player receives on a specific hole based on their 9-hole handicap
 * and the hole's 18-hole stroke index.
 * This is typically used for full handicap application (e.g., "Tournament Mode" or solo play against the course).
 *
 * @param nineHoleHandicap The player's 9-hole handicap.
 * @param holeStrokeIndex The 18-hole stroke index of the hole.
 * @returns The number of strokes (0, 1, or 2) the player gets on this hole.
 */
export const getPlayerStrokeCountForHole = (nineHoleHandicap: number, holeStrokeIndex: number): number => {
  if (typeof nineHoleHandicap !== 'number' || typeof holeStrokeIndex !== 'number') {
    console.warn('Invalid input to getPlayerStrokeCountForHole. Defaulting to 0 strokes.');
    return 0;
  }

  // For handicaps 1-18 (relative to 9 holes, so effectively 0.5 to 9 for calculation purposes if we were to scale, but the input is 9-hole hcp)
  // The logic here assumes nineHoleHandicap is the actual 9-hole handicap (e.g., 0-9 for a typical 0-18 handicapper on 9 holes, or higher if hcp > 18)
  // Let's adjust to think about it as strokes over 9 holes.
  // If a player's 18-hole handicap is 18, their 9-hole handicap is 9. They get 1 stroke on SI 1-9.
  // If a player's 18-hole handicap is 27, their 9-hole handicap is 13.5 (round to 14 for this). They get 1 stroke on all 9, and another on SI 1-5.

  const full18HandicapEquivalent = nineHoleHandicap * 2; // Approximate 18-hole handicap for logic

  if (full18HandicapEquivalent <= 18) {
    return nineHoleHandicap >= holeStrokeIndex ? 1 : 0;
  }

  // For handicaps above 18 (meaning 9-hole handicap > 9)
  let strokes = 0;
  if (holeStrokeIndex <= nineHoleHandicap) {
    strokes = 1;
  }

  // Calculate how many additional strokes they get (for handicaps > 18 on 18 holes)
  const additionalStrokesOverNine = Math.max(0, nineHoleHandicap - 9);
  if (holeStrokeIndex <= additionalStrokesOverNine) {
    strokes += 1;
  }
  
  return Math.min(strokes, 2); // Max 2 strokes per hole
};


export function getAllocatedDifferentialStrokes(
    strokeDifferential: number,
    holesData: { hole_number: number; stroke_index: number }[]
  ): Map<number, number> {
    const strokesMap = new Map<number, number>();
    if (strokeDifferential <= 0) {
      return strokesMap;
    }

    // Sort holes by stroke index, hardest to easiest
    const sortedHoles = [...holesData].sort((a, b) => a.stroke_index - b.stroke_index);

    const baseStrokes = Math.floor(strokeDifferential / 9);
    const extraStrokes = strokeDifferential % 9;

    // Iterate through all holes, sorted by stroke index
    for (let i = 0; i < sortedHoles.length; i++) {
      const hole = sortedHoles[i];
      let strokesForThisHole = baseStrokes;
      // Add an extra stroke if this hole is among the 'extraStrokes' hardest holes
      if (i < extraStrokes) {
        strokesForThisHole += 1;
      }
      // Only add to map if strokes are greater than 0
      if (strokesForThisHole > 0) {
        strokesMap.set(hole.hole_number, strokesForThisHole);
      }
    }

    return strokesMap;
  }

/**
 * Determines which 18-hole stroke indexes on the current nine holes are entitled to a stroke
 * for a player in a differential handicap match.
 * 
 * @param playerNineHoleHandicap The player's 9-hole handicap.
 * @param opponentNineHoleHandicap The opponent's 9-hole handicap.
 * @param SIsForCurrentNine An array of the 18-hole stroke indexes for the 9 holes currently being played.
 *                          These should be the actual SI values (e.g., 1 through 18).
 * @param ninePlayed Optional parameter to specify which nine is being played ('front' or 'back'). 
 *                   If not provided, will attempt to determine from stroke indexes.
 * @returns An array of the 18-hole stroke indexes (from SIsForCurrentNine) on which the player is entitled to a stroke.
 *          Returns an empty array if the player receives no strokes.
 */
export const getDifferentialStrokeIndexesForNine = (
  playerNineHoleHandicap: number,
  opponentNineHoleHandicap: number,
  SIsForCurrentNine: number[],
  ninePlayed?: 'front' | 'back'
): number[] => {
  if (typeof playerNineHoleHandicap !== 'number' || typeof opponentNineHoleHandicap !== 'number' || !Array.isArray(SIsForCurrentNine)) {
    console.warn('Invalid input to getDifferentialStrokeIndexesForNine. Defaulting to no strokes.');
    return [];
  }

  const handicapDifference = playerNineHoleHandicap - opponentNineHoleHandicap;
  const playerEffectiveStrokes = handicapDifference > 0 ? Math.round(handicapDifference) : 0;

  console.log(`Stroke Calculation: Player HCP: ${playerNineHoleHandicap}, Opponent HCP: ${opponentNineHoleHandicap}, Difference: ${handicapDifference}, Effective Strokes: ${playerEffectiveStrokes}`);

  if (playerEffectiveStrokes === 0 || SIsForCurrentNine.length === 0) {
    return [];
  }

  // Create a mapping from stroke index to hole number
  const strokeIndexToHole = new Map<number, number>();
  SIsForCurrentNine.forEach((strokeIndex, index) => {
    strokeIndexToHole.set(strokeIndex, index + 1); // hole numbers are 1-based
  });

  // Determine if this is front 9 or back 9
  let isFrontNine: boolean;
  if (ninePlayed) {
    // Use the explicit parameter if provided
    isFrontNine = ninePlayed === 'front';
    console.log(`Nine played explicitly specified: ${ninePlayed}`);
  } else {
    // Fallback: Try to determine from the pattern of stroke indexes
    // This is less reliable but maintains backward compatibility
    // Front 9 typically has more low odd SIs, back 9 has more low even SIs
    const lowOddCount = SIsForCurrentNine.filter(si => si <= 9 && si % 2 === 1).length;
    const lowEvenCount = SIsForCurrentNine.filter(si => si <= 9 && si % 2 === 0).length;
    isFrontNine = lowOddCount > lowEvenCount;
    console.log(`Auto-detecting nine: lowOddCount=${lowOddCount}, lowEvenCount=${lowEvenCount}, determined=${isFrontNine ? 'front' : 'back'}`);
  }
  
  // Create stroke allocation order based on golf handicap rules
  let strokeOrder: number[];
  if (isFrontNine) {
    // Front 9: Odd SIs first (1,3,5,7,9), then even SIs (2,4,6,8)
    const oddSIs = SIsForCurrentNine.filter(si => si % 2 === 1).sort((a, b) => a - b);
    const evenSIs = SIsForCurrentNine.filter(si => si % 2 === 0).sort((a, b) => a - b);
    strokeOrder = [...oddSIs, ...evenSIs];
  } else {
    // Back 9: Even SIs first (2,4,6,8), then odd SIs (1,3,5,7,9)
    const evenSIs = SIsForCurrentNine.filter(si => si % 2 === 0).sort((a, b) => a - b);
    const oddSIs = SIsForCurrentNine.filter(si => si % 2 === 1).sort((a, b) => a - b);
    strokeOrder = [...evenSIs, ...oddSIs];
  }

  // Handle stroke allocation - convert stroke indexes to hole numbers
  const strokeHoleNumbers: number[] = [];
  
  if (playerEffectiveStrokes <= 9) {
    // 1-9 strokes: Take first N stroke indexes from stroke order and convert to hole numbers
    const selectedStrokeIndexes = strokeOrder.slice(0, playerEffectiveStrokes);
    for (const strokeIndex of selectedStrokeIndexes) {
      const holeNumber = strokeIndexToHole.get(strokeIndex);
      if (holeNumber) {
        strokeHoleNumbers.push(holeNumber);
      }
    }
  } else {
    // >9 strokes: 1 stroke on every hole, then additional strokes starting from lowest SI
    // First stroke on every hole
    for (let holeNum = 1; holeNum <= SIsForCurrentNine.length; holeNum++) {
      strokeHoleNumbers.push(holeNum);
    }
    
    const additionalStrokes = playerEffectiveStrokes - 9;
    const sortedSIs = [...SIsForCurrentNine].sort((a, b) => a - b);
    
    // Add additional strokes starting from lowest SI (convert to hole numbers)
    for (let i = 0; i < additionalStrokes && i < sortedSIs.length; i++) {
      const holeNumber = strokeIndexToHole.get(sortedSIs[i]);
      if (holeNumber) {
        strokeHoleNumbers.push(holeNumber);
      }
    }
  }

  console.log(`Final stroke hole assignments: ${strokeHoleNumbers.join(', ')} (Total: ${strokeHoleNumbers.length} strokes)`);
  return strokeHoleNumbers;
};

/**
 * Get stroke counts per hole for proper display of multiple strokes
 * Returns a Map where key is hole number and value is number of strokes on that hole
 */
export const getStrokeCountsPerHole = (
  playerNineHoleHandicap: number,
  opponentNineHoleHandicap: number,
  SIsForCurrentNine: number[],
  ninePlayed?: 'front' | 'back'
): Map<number, number> => {
  if (typeof playerNineHoleHandicap !== 'number' || typeof opponentNineHoleHandicap !== 'number' || !Array.isArray(SIsForCurrentNine)) {
    console.warn('Invalid input to getStrokeCountsPerHole. Defaulting to no strokes.');
    return new Map();
  }

  const handicapDifference = playerNineHoleHandicap - opponentNineHoleHandicap;
  const playerEffectiveStrokes = handicapDifference > 0 ? Math.round(handicapDifference) : 0;

  console.log(`Stroke Count Calculation: Player HCP: ${playerNineHoleHandicap}, Opponent HCP: ${opponentNineHoleHandicap}, Difference: ${handicapDifference}, Effective Strokes: ${playerEffectiveStrokes}`);

  if (playerEffectiveStrokes === 0 || SIsForCurrentNine.length === 0) {
    return new Map();
  }

  // Create a mapping from stroke index to hole number
  const strokeIndexToHole = new Map<number, number>();
  SIsForCurrentNine.forEach((strokeIndex, index) => {
    strokeIndexToHole.set(strokeIndex, index + 1); // hole numbers are 1-based
  });

  // Initialize stroke counts for all holes
  const strokeCounts = new Map<number, number>();
  for (let holeNum = 1; holeNum <= SIsForCurrentNine.length; holeNum++) {
    strokeCounts.set(holeNum, 0);
  }

  // Determine if this is front 9 or back 9
  let isFrontNine: boolean;
  if (ninePlayed) {
    // Use the explicit parameter if provided
    isFrontNine = ninePlayed === 'front';
    console.log(`Nine played explicitly specified: ${ninePlayed}`);
  } else {
    // Fallback: Try to determine from the pattern of stroke indexes
    // This is less reliable but maintains backward compatibility
    // Front 9 typically has more low odd SIs, back 9 has more low even SIs
    const lowOddCount = SIsForCurrentNine.filter(si => si <= 9 && si % 2 === 1).length;
    const lowEvenCount = SIsForCurrentNine.filter(si => si <= 9 && si % 2 === 0).length;
    isFrontNine = lowOddCount > lowEvenCount;
    console.log(`Auto-detecting nine: lowOddCount=${lowOddCount}, lowEvenCount=${lowEvenCount}, determined=${isFrontNine ? 'front' : 'back'}`);
  }
  
  // Create stroke allocation order based on golf handicap rules
  let strokeOrder: number[];
  if (isFrontNine) {
    // Front 9: Odd SIs first (1,3,5,7,9), then even SIs (2,4,6,8)
    const oddSIs = SIsForCurrentNine.filter(si => si % 2 === 1).sort((a, b) => a - b);
    const evenSIs = SIsForCurrentNine.filter(si => si % 2 === 0).sort((a, b) => a - b);
    strokeOrder = [...oddSIs, ...evenSIs];
  } else {
    // Back 9: Even SIs first (2,4,6,8), then odd SIs (1,3,5,7,9)
    const evenSIs = SIsForCurrentNine.filter(si => si % 2 === 0).sort((a, b) => a - b);
    const oddSIs = SIsForCurrentNine.filter(si => si % 2 === 1).sort((a, b) => a - b);
    strokeOrder = [...evenSIs, ...oddSIs];
  }

  // Handle stroke allocation
  if (playerEffectiveStrokes <= 9) {
    // 1-9 strokes: Take first N stroke indexes from stroke order and give 1 stroke each
    const selectedStrokeIndexes = strokeOrder.slice(0, playerEffectiveStrokes);
    for (const strokeIndex of selectedStrokeIndexes) {
      const holeNumber = strokeIndexToHole.get(strokeIndex);
      if (holeNumber) {
        strokeCounts.set(holeNumber, 1);
      }
    }
  } else {
    // >9 strokes: 1 stroke on every hole, then additional strokes starting from lowest SI
    // First stroke on every hole
    for (let holeNum = 1; holeNum <= SIsForCurrentNine.length; holeNum++) {
      strokeCounts.set(holeNum, 1);
    }
    
    const additionalStrokes = playerEffectiveStrokes - 9;
    const sortedSIs = [...SIsForCurrentNine].sort((a, b) => a - b);
    
    // Add additional strokes starting from lowest SI
    for (let i = 0; i < additionalStrokes && i < sortedSIs.length; i++) {
      const holeNumber = strokeIndexToHole.get(sortedSIs[i]);
      if (holeNumber) {
        const currentCount = strokeCounts.get(holeNumber) || 0;
        strokeCounts.set(holeNumber, currentCount + 1);
      }
    }
  }

  // Log the stroke distribution
  const strokeDistribution: string[] = [];
  for (let holeNum = 1; holeNum <= SIsForCurrentNine.length; holeNum++) {
    const count = strokeCounts.get(holeNum) || 0;
    if (count > 0) {
      strokeDistribution.push(`Hole ${holeNum}: ${count} stroke${count > 1 ? 's' : ''}`);
    }
  }
  console.log(`Stroke distribution: ${strokeDistribution.join(', ')}`);

  return strokeCounts;
};

/**
 * Calculate maximum score for a hole (net double bogey)
 * @param par Par for the hole
 * @param strokeCount Number of strokes player gets on this hole (0, 1, or 2)
 * @returns Maximum gross score for the hole
 */
export function maxScore(par: number, strokeCount: number | boolean): number {
  // Handle boolean for backward compatibility
  if (typeof strokeCount === 'boolean') {
    strokeCount = strokeCount ? 1 : 0;
  }
  // Net double bogey = par + 2 + any strokes received
  return par + 2 + strokeCount;
}

/**
 * Calculate net score from gross score
 * @param grossScore Gross score for the hole
 * @param strokeCount Number of strokes player gets on this hole (0, 1, or 2)
 * @returns Net score for the hole
 */
export function calculateNetScore(grossScore: number, strokeCount: number | boolean): number {
  if (grossScore === 0) return 0; // Not played yet
  
  // Handle boolean for backward compatibility
  if (typeof strokeCount === 'boolean') {
    strokeCount = strokeCount ? 1 : 0;
  }
  
  // Subtract the number of strokes from the gross score
  return grossScore - strokeCount;
}

/**
 * Calculate points for a hole between two players
 * @param player1NetScore Net score for player 1
 * @param player2NetScore Net score for player 2
 * @returns Object with points for each player
 */
export function calculateHolePoints(player1NetScore: number, player2NetScore: number): { player1Points: number, player2Points: number } {
  // If either player hasn't entered a score yet, no points awarded
  if (player1NetScore === 0 || player2NetScore === 0) {
    return { player1Points: 0, player2Points: 0 };
  }

  // Tie
  if (player1NetScore === player2NetScore) {
    return { player1Points: 0.5, player2Points: 0.5 };
  }

  // Player 1 wins
  if (player1NetScore < player2NetScore) {
    return { player1Points: 1, player2Points: 0 };
  }

  // Player 2 wins
  return { player1Points: 0, player2Points: 1 };
}

/**
 * Calculate total points for the match
 * @param holePoints Array of hole-by-hole points
 * @param player1TotalNet Total net score for player 1
 * @param player2TotalNet Total net score for player 2
 * @returns Object with total points for each player
 */
export function calculateTotalPoints(
  holePoints: Array<{ player1Points: number, player2Points: number }>,
  player1TotalNet: number,
  player2TotalNet: number,
  lowNetBonus = true
): { player1Points: number, player2Points: number } {
  // Sum hole points
  const holePointsSum = holePoints.reduce(
    (sum, current) => ({
      player1Points: sum.player1Points + (current.player1Points || 0),
      player2Points: sum.player2Points + (current.player2Points || 0)
    }),
    { player1Points: 0, player2Points: 0 }
  );

  // Add 3 points for overall low net
  // If both players haven't completed the round, don't award overall points
  // 9 and 9 seasons score hole points only (see matchPointRules).
  if (!lowNetBonus || player1TotalNet === 0 || player2TotalNet === 0) {
    return holePointsSum;
  }

  // Tie
  if (player1TotalNet === player2TotalNet) {
    return {
      player1Points: holePointsSum.player1Points + 1.5, // Corrected tie logic for overall points
      player2Points: holePointsSum.player2Points + 1.5  // Corrected tie logic for overall points
    };
  }

  // Player 1 wins
  if (player1TotalNet < player2TotalNet) {
    return {
      player1Points: holePointsSum.player1Points + 3,
      player2Points: holePointsSum.player2Points
    };
  }

  // Player 2 wins
  return {
    player1Points: holePointsSum.player1Points,
    player2Points: holePointsSum.player2Points + 3
  };
}

/**
 * Calculate gross score from hole scores
 * @param holeScores Object containing hole number as key and score as value
 * @returns Calculated gross score or null if no hole scores exist
 */
export const calculateNineHoleHandicap = (playerIndex: number, courseSlope: number): number => {
  if (typeof playerIndex !== 'number' || typeof courseSlope !== 'number' || courseSlope === 0) {
    // console.warn('Invalid input to calculateNineHoleHandicap. Defaulting to 0.'); // Optional: for debugging
    return 0;
  }
  return Math.round((playerIndex * (courseSlope / 113)) / 2);
};
/**
 * Calculate gross score from hole scores
 * @param playerIndex Player's handicap index
 * @param courseRating Course rating
 * @param courseSlope Course slope
 * @returns Calculated gross score or null if no hole scores exist
 */
/**
 * Calculate a player's 9-hole course handicap using the formula:
 * (Player Index × (Slope Rating ÷ 113)) + (Course Rating - Course Par)
 * 
 * @param playerIndex The player's handicap index
 * @param courseRating The course rating
 * @param courseSlope The course slope rating
 * @param coursePar The course par
 * @returns The calculated 9-hole course handicap, rounded to the nearest whole number
 */
export const calculateNineHoleHandicapSlopeAndRating = (playerIndex: number, courseRating: number, courseSlope: number, coursePar: number): number => {
  if (typeof playerIndex !== 'number' || 
      typeof courseSlope !== 'number' || courseSlope <= 0 || 
      typeof courseRating !== 'number' || 
      typeof coursePar !== 'number') {
    return 0;
  }
  
  // Calculate the course handicap using the standard formula
  const courseHandicap = (playerIndex * courseSlope) / 113 + (courseRating - coursePar);
  
  // Round to nearest whole number (0.5 rounds up)
  return Math.round(courseHandicap);
};

/**
 * Calculate gross score from hole scores
 * @param holeScores Object containing hole number as key and score as value
 * @returns Calculated gross score or null if no hole scores exist
 */
export function calculateGrossScore(holeScores: { [key: number]: number | null }): number | null {
  const grossScore = Object.values(holeScores).reduce<number>(
    (sum, holeScore) => sum + (typeof holeScore === 'number' ? holeScore : 0), 
    0
  );
  
  return grossScore > 0 ? grossScore : null;
}

/**
 * Calculate net score based on gross score and handicap
 * @param grossScore Player's gross score
 * @param handicap Player's handicap (index_override)
 * @param courseSlopeAdjustment Optional course slope adjustment (default: 0.9)
 * @param maxHandicap Optional tournament-level handicap cap (null = no cap)
 * @returns Calculated net score
 */
export function calculateTournamentNetScore(
  grossScore: number | null,
  handicap: number | null | undefined,
  courseSlopeAdjustment: number = 0.9,
  maxHandicap: number | null | undefined = undefined
): number | null {
  if (!grossScore || grossScore <= 0) return null;
  if (handicap === null || handicap === undefined) return grossScore;

  // Calculate course handicap (could be more complex based on course slope)
  let courseHandicap = Math.round(handicap * courseSlopeAdjustment);

  // Apply tournament max handicap cap if set
  if (maxHandicap != null && courseHandicap > maxHandicap) {
    courseHandicap = maxHandicap;
  }

  // Calculate net score
  return grossScore - courseHandicap;
}

// ==================== TOURNAMENT SESSION HANDICAP HELPERS ====================

export type SessionHandicapFormat = 'individual' | 'best_ball' | 'scramble' | 'shamble';

export interface SessionHandicapConfig {
  format: SessionHandicapFormat;
  /** For best_ball: percentage applied to each player's index (default 0.85) */
  bestBallPct?: number;
  /** For scramble: percentage applied to low handicap player (default 0.35) */
  scrambleLowPct?: number;
  /** For scramble: percentage applied to high handicap player (default 0.15) */
  scrambleHighPct?: number;
  /** For scramble with >2 players: ordered percentages from low to high handicap.
   *  Overrides scrambleLowPct/scrambleHighPct when provided.
   *  USGA defaults: 3-person [0.30,0.20,0.10], 4-person [0.25,0.20,0.15,0.10],
   *  6-person (extrapolated) [0.25,0.20,0.15,0.10,0.05,0.05] */
  scramblePercentages?: number[];
  /** For shamble: percentage applied to each player's index (default 0.80) */
  shamblePct?: number;
}

export interface PlayerIndexInput {
  playerId: string;
  name?: string;
  /** Player's handicap index (from index_override or player.index) */
  index: number;
}

export interface AdjustedPlayerHandicap {
  playerId: string;
  name?: string;
  /** Original index before adjustment */
  index: number;
  /** Percentage multiplier applied (e.g., 0.85 for best ball) */
  adjustmentPct: number;
  /** Adjusted index after applying percentage */
  adjustedIndex: number;
  /** Final rounded course handicap (after tee/slope calculation if provided) */
  courseHandicap?: number;
}

export interface TeamHandicapResult {
  format: SessionHandicapFormat;
  /** For scramble: combined team handicap; for best_ball/individual: null */
  teamHandicap: number | null;
  /** Per-player adjusted handicaps */
  players: AdjustedPlayerHandicap[];
}

/**
 * Calculate adjusted handicaps for a team based on the session format.
 * - Individual: 100% of each player's index
 * - Best Ball: 85% of each player's index (configurable)
 * - Scramble: 35% of low index + 15% of high index (configurable)
 * - Shamble: 75% of each player's index (configurable) - 2-man net best ball with shared drive
 *
 * @param players Array of player index inputs (must have at least 1 player)
 * @param config Session handicap configuration
 * @returns TeamHandicapResult with adjusted values
 */
export interface CourseHandicapOptions {
  /** Tee slope rating */
  slope: number;
  /** Course rating for the selected tee */
  rating: number;
  /** Course par (defaults to 72 for 18 holes) */
  par?: number;
  /** Optional percentage multiplier applied before course conversion (e.g., 0.75 for shamble) */
  multiplier?: number;
}

/**
 * Convert a handicap index (optionally multiplied by a format percentage) into a course handicap
 * using the USGA formula: (Index × Slope / 113) + (Rating − Par)
 */
export function calculateCourseHandicapFromIndex(index: number, options: CourseHandicapOptions): number {
  const { slope, rating, par = 72, multiplier = 1 } = options;
  const adjustedIndex = index * multiplier;
  return Math.round((adjustedIndex * slope) / 113 + (rating - par));
}

/**
 * Return USGA-based scramble handicap percentages for a given team size.
 * Official USGA values exist for 2/3/4 players; 5 and 6 are common extrapolations.
 * Players are ordered from lowest to highest handicap index.
 */
export function getScramblePercentages(
  teamSize: number,
  lowPct = 0.35,
  highPct = 0.15
): number[] {
  switch (teamSize) {
    case 1: return [1.0];
    case 2: return [lowPct, highPct];                       // USGA: 35% / 15%
    case 3: return [0.30, 0.20, 0.10];                      // USGA: 30% / 20% / 10%
    case 4: return [0.25, 0.20, 0.15, 0.10];                // USGA: 25% / 20% / 15% / 10%
    case 5: return [0.25, 0.20, 0.15, 0.10, 0.05];          // Extrapolated
    case 6: return [0.25, 0.20, 0.15, 0.10, 0.05, 0.05];   // Extrapolated
    default: {
      // For larger teams, use 6-person pattern and pad remaining with 0.05
      const base = [0.25, 0.20, 0.15, 0.10, 0.05, 0.05];
      while (base.length < teamSize) base.push(0.05);
      return base;
    }
  }
}

export function calculateSessionHandicaps(
  players: PlayerIndexInput[],
  config: SessionHandicapConfig
): TeamHandicapResult {
  const { format, bestBallPct = 0.85, scrambleLowPct = 0.35, scrambleHighPct = 0.15, shamblePct = 0.75 } = config;

  if (!players.length) {
    return { format, teamHandicap: null, players: [] };
  }

  // Sort players by index (low to high)
  const sorted = [...players].sort((a, b) => a.index - b.index);

  switch (format) {
    case 'individual': {
      // 100% of each player's index - keep decimal for display, round for strokes
      const adjusted: AdjustedPlayerHandicap[] = players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        index: p.index,
        adjustmentPct: 1,
        adjustedIndex: p.index,  // Keep decimal - rounding happens at stroke allocation
      }));
      return { format, teamHandicap: null, players: adjusted };
    }

    case 'best_ball': {
      // 85% (or configured %) of each player's index
      const adjusted: AdjustedPlayerHandicap[] = players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        index: p.index,
        adjustmentPct: bestBallPct,
        adjustedIndex: p.index * bestBallPct,  // Keep decimal - rounding happens at stroke allocation
      }));
      return { format, teamHandicap: null, players: adjusted };
    }

    case 'scramble': {
      // Determine per-position percentages based on team size.
      // USGA Appendix C defines 2/3/4-person; 6-person is extrapolated.
      const pcts = config.scramblePercentages ?? getScramblePercentages(sorted.length, scrambleLowPct, scrambleHighPct);

      let teamHandicapSum = 0;
      const adjusted: AdjustedPlayerHandicap[] = sorted.map((p, i) => {
        const pct = pcts[i] ?? pcts[pcts.length - 1]; // fallback to last %
        const adj = p.index * pct;
        teamHandicapSum += adj;
        return {
          playerId: p.playerId,
          name: p.name,
          index: p.index,
          adjustmentPct: pct,
          adjustedIndex: adj,  // Keep decimal - rounding happens at stroke allocation
        };
      });

      const teamHandicap = Math.round(teamHandicapSum);  // Team handicap is rounded

      return { format, teamHandicap, players: adjusted };
    }

    case 'shamble': {
      // Shamble: 75% of each player's index (2-man net best ball with shared drive)
      // Each player plays their own ball after the shared drive, best net score counts
      const adjusted: AdjustedPlayerHandicap[] = players.map((p) => ({
        playerId: p.playerId,
        name: p.name,
        index: p.index,
        adjustmentPct: shamblePct,
        adjustedIndex: p.index * shamblePct,  // Keep decimal - rounding happens at stroke allocation
      }));
      return { format, teamHandicap: null, players: adjusted };
    }

    default:
      return { format, teamHandicap: null, players: [] };
  }
}

/**
 * Derive the handicap format from a match_format string.
 * Maps common session match formats to their handicap calculation style.
 */
export function getHandicapFormatFromMatchFormat(matchFormat: string): SessionHandicapFormat {
  // Normalize to lower-case and treat spaces / hyphens as underscores so that
  // values like "Best Ball", "best-ball", "four ball" all map consistently.
  const normalized = (matchFormat || '').toLowerCase().replace(/[\s-]+/g, '_');
  if (normalized === 'shamble') return 'shamble';
  if (normalized.includes('scramble')) return 'scramble';
  if (
    normalized.includes('best_ball') ||
    normalized.includes('bestball') ||
    normalized.includes('fourball') ||
    normalized.includes('four_ball')
  ) {
    return 'best_ball';
  }
  // singles, foursomes, stroke_play, etc. default to individual
  return 'individual';
}
