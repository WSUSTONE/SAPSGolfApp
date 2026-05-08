/**
 * Returns the number of strokes a player with the given course handicap receives
 * on a hole with the given stroke index (1–18).
 *
 * Formula: every hole gets floor(ch/18) strokes, plus one extra stroke on the
 * (ch % 18) lowest-stroke-index holes.
 */
export function computeStrokesOnHole(courseHandicap: number, strokeIndex: number): number {
  return Math.floor(courseHandicap / 18) + (strokeIndex <= courseHandicap % 18 ? 1 : 0);
}

export interface B3O4Player {
  id: string;
  net: number | null;
  handicapIndex: number;
}

export interface B3O4HoleResult {
  total: number | null;
  thrownOutId: string | null;
}

/**
 * Given up to 4 players for a Best-3-of-4 hole, returns the team total (sum of
 * the 3 lowest nets) and the id of the player whose score is thrown out.
 *
 * Requires exactly 4 non-null nets; returns null totals for incomplete holes.
 * Tie-break for throw-out: the player with the higher handicap index is discarded.
 */
export function computeB3O4HoleResult(players: B3O4Player[]): B3O4HoleResult {
  const submitted = players.filter((p): p is B3O4Player & { net: number } => p.net !== null);

  if (submitted.length < 4) {
    return { total: null, thrownOutId: null };
  }

  // Sort descending by net, then descending by handicapIndex as tie-break.
  const sorted = [...submitted].sort((a, b) =>
    b.net !== a.net ? b.net - a.net : b.handicapIndex - a.handicapIndex
  );

  const thrownOut = sorted[0];
  const total = sorted.slice(1, 4).reduce((sum, p) => sum + p.net, 0);

  return { total, thrownOutId: thrownOut.id };
}
