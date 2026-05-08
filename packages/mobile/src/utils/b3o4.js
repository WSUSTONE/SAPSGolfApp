'use strict';

/**
 * Returns the number of strokes a player with the given course handicap receives
 * on a hole with the given stroke index (1–18).
 */
function computeStrokesOnHole(courseHandicap, strokeIndex) {
  return Math.floor(courseHandicap / 18) + (strokeIndex <= courseHandicap % 18 ? 1 : 0);
}

/**
 * Given up to 4 players for a Best-3-of-4 hole, returns the team total (sum of
 * the 3 lowest nets) and the id of the player whose score is thrown out.
 *
 * Requires exactly 4 non-null nets; returns null totals for incomplete holes.
 * Tie-break for throw-out: the player with the higher handicap index is discarded.
 *
 * @param {Array<{id: string, net: number|null, handicapIndex: number}>} players
 * @returns {{ total: number|null, thrownOutId: string|null }}
 */
function computeB3O4HoleResult(players) {
  const submitted = players.filter(p => p.net !== null);

  if (submitted.length < 4) {
    return { total: null, thrownOutId: null };
  }

  const sorted = [...submitted].sort((a, b) =>
    b.net !== a.net ? b.net - a.net : b.handicapIndex - a.handicapIndex
  );

  const thrownOut = sorted[0];
  const total = sorted.slice(1, 4).reduce((sum, p) => sum + p.net, 0);

  return { total, thrownOutId: thrownOut.id };
}

module.exports = { computeStrokesOnHole, computeB3O4HoleResult };
