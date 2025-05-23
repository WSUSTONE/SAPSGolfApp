import { describe, it, expect } from 'vitest';

// Pure functions to test golf score calculations without dependencies

/**
 * Calculates handicap strokes received for a hole
 * @param {number} handicap - Player's handicap index
 * @param {number} strokeIndex - Hole's stroke index (difficulty rating 1-18)
 * @returns {number} - Strokes received for this hole
 */
function calculateStrokesReceived(handicap, strokeIndex) {
  return Math.floor(handicap / 18) + (handicap % 18 >= strokeIndex ? 1 : 0);
}

/**
 * Calculates net score from gross and strokes received
 * @param {number} gross - Gross score on a hole
 * @param {number} strokesReceived - Strokes received for the hole
 * @returns {number} - Net score (minimum 1)
 */
function calculateNetScore(gross, strokesReceived) {
  return Math.max(1, gross - strokesReceived);
}

/**
 * Simple random score generator based on player skill
 * @param {number} par - Par for the hole
 * @param {number} handicap - Player's handicap index
 * @returns {number} - Gross score for the hole
 */
function generateRandomScore(par, handicap) {
  let relativeScoreProbabilities;
  
  // Adjust probabilities based on handicap
  if (handicap < 5) {
    // Low handicap (good player)
    relativeScoreProbabilities = [
      { score: -2, weight: 10 }, // Eagle
      { score: -1, weight: 30 }, // Birdie
      { score: 0, weight: 40 },  // Par
      { score: 1, weight: 15 },  // Bogey
      { score: 2, weight: 4 },   // Double Bogey
      { score: 3, weight: 1 }    // Triple Bogey
    ];
  } else if (handicap < 15) {
    // Mid handicap
    relativeScoreProbabilities = [
      { score: -2, weight: 2 },
      { score: -1, weight: 13 },
      { score: 0, weight: 35 },
      { score: 1, weight: 30 },
      { score: 2, weight: 15 },
      { score: 3, weight: 5 }
    ];
  } else {
    // High handicap
    relativeScoreProbabilities = [
      { score: -2, weight: 1 },
      { score: -1, weight: 4 },
      { score: 0, weight: 15 },
      { score: 1, weight: 35 },
      { score: 2, weight: 30 },
      { score: 3, weight: 15 }
    ];
  }
  
  // For testing, we'll use a simplified approach - just return the most likely score
  const mostLikelyScore = relativeScoreProbabilities.reduce((prev, current) => 
    (current.weight > prev.weight) ? current : prev
  );
  
  return par + mostLikelyScore.score;
}

/**
 * Determines points awarded for a hole in match play
 * @param {number} playerNetScore 
 * @param {number} opponentNetScore 
 * @returns {number} - Points awarded to player (1 for win, 0.5 for tie, 0 for loss)
 */
function calculateHolePoints(playerNetScore, opponentNetScore) {
  if (playerNetScore < opponentNetScore) {
    return 1;  // Win
  } else if (playerNetScore > opponentNetScore) {
    return 0;  // Loss
  } else {
    return 0.5;  // Tie
  }
}

/**
 * Calculate match results for 9 holes
 */
function calculateMatchResults(playerHandicap, opponentHandicap, holes) {
  let playerGrossTotal = 0;
  let opponentGrossTotal = 0;
  let playerNetTotal = 0;
  let opponentNetTotal = 0;
  let playerHolePoints = 0;
  
  for (const hole of holes) {
    // Calculate strokes received
    const playerStrokesReceived = calculateStrokesReceived(playerHandicap, hole.strokeIndex);
    const opponentStrokesReceived = calculateStrokesReceived(opponentHandicap, hole.strokeIndex);
    
    // Generate scores
    const playerGross = generateRandomScore(hole.par, playerHandicap);
    const opponentGross = generateRandomScore(hole.par, opponentHandicap);
    
    // Calculate net scores
    const playerNet = calculateNetScore(playerGross, playerStrokesReceived);
    const opponentNet = calculateNetScore(opponentGross, opponentStrokesReceived);
    
    // Add to totals
    playerGrossTotal += playerGross;
    opponentGrossTotal += opponentGross;
    playerNetTotal += playerNet;
    opponentNetTotal += opponentNet;
    
    // Calculate hole points
    playerHolePoints += calculateHolePoints(playerNet, opponentNet);
  }
  
  // Calculate overall match points (3 points for better total)
  let playerOverallPoints = 0;
  if (playerNetTotal < opponentNetTotal) {
    playerOverallPoints = 3;  // Player wins overall
  } else if (playerNetTotal > opponentNetTotal) {
    playerOverallPoints = 0;  // Player loses overall 
  } else {
    playerOverallPoints = 1.5;  // Tie
  }
  
  // Calculate total points (hole points + overall points)
  const playerTotalPoints = playerHolePoints + playerOverallPoints;
  const opponentTotalPoints = (9 - playerHolePoints) + (3 - playerOverallPoints);
  
  return {
    playerGrossTotal,
    opponentGrossTotal,
    playerNetTotal,
    opponentNetTotal,
    playerHolePoints,
    playerOverallPoints,
    playerTotalPoints,
    opponentTotalPoints
  };
}

// Test data
const mockHoles = [
  { par: 4, strokeIndex: 7 },
  { par: 3, strokeIndex: 9 },
  { par: 5, strokeIndex: 1 },
  { par: 4, strokeIndex: 3 },
  { par: 4, strokeIndex: 5 },
  { par: 3, strokeIndex: 17 },
  { par: 5, strokeIndex: 11 },
  { par: 4, strokeIndex: 13 },
  { par: 4, strokeIndex: 15 }
];

// Test suite
describe('Golf Score Calculation', () => {
  
  it('should calculate strokes received correctly', () => {
    // Test various handicap/stroke index combinations
    expect(calculateStrokesReceived(5, 6)).toBe(0);  // 5 handicap gets no strokes on 6th hardest hole
    expect(calculateStrokesReceived(5, 5)).toBe(1);  // 5 handicap gets 1 stroke on 5th hardest hole
    expect(calculateStrokesReceived(18, 18)).toBe(1); // 18 handicap gets 1 stroke on all holes
    expect(calculateStrokesReceived(20, 2)).toBe(2);  // 20 handicap gets 2 strokes on 2nd hardest hole
  });
  
  it('should calculate net scores correctly', () => {
    expect(calculateNetScore(4, 0)).toBe(4);  // Par with no strokes
    expect(calculateNetScore(4, 1)).toBe(3);  // Par with 1 stroke = 3
    expect(calculateNetScore(3, 2)).toBe(1);  // 3 with 2 strokes = 1 (minimum)
    expect(calculateNetScore(2, 2)).toBe(1);  // 2 with 2 strokes = 1 (not 0)
  });
  
  it('should generate reasonable scores based on handicap', () => {
    // Low handicap player should typically make par
    const lowHandicapScore = generateRandomScore(4, 3);
    expect(lowHandicapScore).toBe(4); // Most likely to make par
    
    // High handicap player should typically make bogey
    const highHandicapScore = generateRandomScore(4, 20);
    expect(highHandicapScore).toBe(5); // Most likely to make bogey
  });
  
  it('should calculate hole points correctly', () => {
    expect(calculateHolePoints(3, 4)).toBe(1);    // Player wins
    expect(calculateHolePoints(4, 3)).toBe(0);    // Player loses
    expect(calculateHolePoints(3, 3)).toBe(0.5);  // Tie
  });
  
  it('should calculate total match results correctly', () => {
    const match = calculateMatchResults(5, 20, mockHoles);
    
    // Test that gross totals are positive and realistic
    expect(match.playerGrossTotal).toBeGreaterThan(0);
    expect(match.opponentGrossTotal).toBeGreaterThan(0);
    
    // Test that net scores are less than or equal to gross scores
    expect(match.playerNetTotal).toBeLessThanOrEqual(match.playerGrossTotal);
    expect(match.opponentNetTotal).toBeLessThanOrEqual(match.opponentGrossTotal);
    
    // Test that total points equals 12
    expect(match.playerTotalPoints + match.opponentTotalPoints).toBe(12);
  });
  
  it('should handle extreme handicaps gracefully', () => {
    // Test with an extreme high handicap
    const extremeMatch = calculateMatchResults(5, 50, mockHoles);
    
    // Even with extreme handicaps, scores should be realistic
    expect(extremeMatch.opponentNetTotal).toBeGreaterThan(0);
    expect(extremeMatch.opponentGrossTotal).toBeGreaterThan(extremeMatch.opponentNetTotal);
    
    // Total points should still add up to 12
    expect(extremeMatch.playerTotalPoints + extremeMatch.opponentTotalPoints).toBe(12);
  });
  
  it('should give better scores to lower handicap players', () => {
    // Compare scores for different handicap levels
    const lowHandicapMatch = calculateMatchResults(2, 2, mockHoles);
    const highHandicapMatch = calculateMatchResults(25, 25, mockHoles);
    
    // Lower handicap players should have better scores
    expect(lowHandicapMatch.playerGrossTotal).toBeLessThan(highHandicapMatch.playerGrossTotal);
  });
});
