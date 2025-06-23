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
 * @param SIsForCurrentNineAn Array of the 18-hole stroke indexes for the 9 holes currently being played.
 *                          These should be the actual SI values (e.g., 1 through 18).
 * @returns An array of the 18-hole stroke indexes (from SIsForCurrentNine) on which the player is entitled to a stroke.
 *          Returns an empty array if the player receives no strokes.
 */
export const getDifferentialStrokeIndexesForNine = (
  playerNineHoleHandicap: number,
  opponentNineHoleHandicap: number,
  SIsForCurrentNine: number[]
): number[] => {
  if (typeof playerNineHoleHandicap !== 'number' || typeof opponentNineHoleHandicap !== 'number' || !Array.isArray(SIsForCurrentNine)) {
    console.warn('Invalid input to getDifferentialStrokeIndexesForNine. Defaulting to no strokes.');
    return [];
  }

  const handicapDifference = playerNineHoleHandicap - opponentNineHoleHandicap;
  const playerEffectiveStrokes = handicapDifference > 0 ? Math.round(handicapDifference) : 0;

  if (playerEffectiveStrokes === 0 || SIsForCurrentNine.length === 0) {
    return [];
  }

  // Sort the SIs of the current nine in ascending order (hardest to easiest for this nine)
  const sortedSIsOnThisNine = [...SIsForCurrentNine].sort((a, b) => a - b);

  // The player gets strokes on the 'playerEffectiveStrokes' hardest holes of this nine
  return sortedSIsOnThisNine.slice(0, playerEffectiveStrokes);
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
  player2TotalNet: number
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
  if (player1TotalNet === 0 || player2TotalNet === 0) {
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
 * @param handicap Player's handicap
 * @param courseSlopeAdjustment Optional course slope adjustment (default: 0.9)
 * @returns Calculated net score
 */
export function calculateTournamentNetScore(
  grossScore: number | null, 
  handicap: number | null | undefined, 
  courseSlopeAdjustment: number = 0.9
): number | null {
  if (!grossScore || grossScore <= 0) return null;
  if (handicap === null || handicap === undefined) return grossScore;
  
  // Calculate course handicap (could be more complex based on course slope)
  const courseHandicap = Math.round(handicap * courseSlopeAdjustment);
  
  // Calculate net score
  return grossScore - courseHandicap;
}

