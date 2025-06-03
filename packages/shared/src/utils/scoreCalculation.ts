/**
 * Shared score calculation logic between web and mobile apps
 */

/**
 * Calculate if a player gets a stroke on a specific hole based on handicap and stroke index
 * @param handicap Player's handicap for the 9 holes being played
 * @param strokeIndex The stroke index of the hole (1-18)
 * @returns Boolean indicating if player gets a stroke on this hole
 */
export function playerGetsStroke(handicap: number, strokeIndex: number): boolean {
  if (handicap <= 0) return false;
  
  // First allocation of strokes
  if (strokeIndex <= handicap) return true;
  
  // Second allocation (for handicaps > 18)
  if (handicap > 18 && strokeIndex <= (handicap - 18)) return true;
  
  return false;
}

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
      player1Points: holePointsSum.player1Points + (player1TotalNet < player2TotalNet ? 3 : 0),
      player2Points: holePointsSum.player2Points + (player2TotalNet < player1TotalNet ? 3 : 0)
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
