import { computeStrokesOnHole } from './b3o4';

/**
 * Skins calculation — pure, read-only math layered on top of the per-hole
 * scores captured by the scoring screens. A skins game awards one skin per
 * hole to the outright lowest score; a tie carries that hole's skin forward
 * ("classic" carryover) so the next outright winner sweeps the accumulated pot.
 *
 * Net mode subtracts each player's handicap strokes per hole using the same
 * allocation as the rest of the app (computeStrokesOnHole).
 *
 * The math recomputes cleanly from stored scores on every load, so a
 * mid-round view is provisional and firms up as scores arrive; a completed
 * round is exact.
 */

export type SkinsMode = 'gross' | 'net';

export interface SkinsHole {
  holeNumber: number;
  /** 1–18 stroke index of this hole; used only for net allocation. */
  strokeIndex: number;
}

export interface SkinsPlayerInput {
  playerId: string;
  name: string;
  /** Course handicap for this round; used only in net mode (null → 0 strokes). */
  courseHandicap: number | null;
  /** hole_number → gross strokes. Missing/null = not yet scored. */
  grossByHole: Record<number, number | null | undefined>;
}

export interface SkinsHoleResult {
  holeNumber: number;
  /** Outright winner of this hole, or null when tied / not yet decided. */
  winnerId: string | null;
  winnerName: string | null;
  /** The winning (or lowest tied) score in the active mode; null if undecided. */
  bestScore: number | null;
  /** Skins this hole is worth right now = 1 + skins carried in. */
  skinsAtStake: number;
  /** True when the hole produced no outright winner (tie or incomplete). */
  carried: boolean;
  /** True when every player in the game has a score on this hole. */
  complete: boolean;
}

export interface SkinsPlayerTotal {
  playerId: string;
  name: string;
  skins: number;
  holesWon: number[];
}

export interface SkinsResult {
  mode: SkinsMode;
  holes: SkinsHoleResult[];
  /** Player totals, sorted most skins first then by name. */
  totals: SkinsPlayerTotal[];
  /** Skins still in the pot after the last hole (unclaimed carryover). */
  carriedAtEnd: number;
  /** Total skins actually awarded to a winner. */
  totalSkinsAwarded: number;
}

/**
 * Compute a skins result for one game.
 *
 * @param players roster of the game (only these compete)
 * @param holes   the round's holes, already in play order
 * @param mode    'gross' or 'net'
 */
export function computeSkins(
  players: SkinsPlayerInput[],
  holes: SkinsHole[],
  mode: SkinsMode,
  carryover: boolean = true,
): SkinsResult {
  const totals = new Map<string, SkinsPlayerTotal>();
  for (const p of players) {
    totals.set(p.playerId, { playerId: p.playerId, name: p.name, skins: 0, holesWon: [] });
  }

  const holeResults: SkinsHoleResult[] = [];
  let carried = 0; // skins carried into the current hole
  let awarded = 0;

  for (const hole of holes) {
    // Each roster player's score on this hole in the active mode.
    const scores: { playerId: string; name: string; score: number }[] = [];
    for (const p of players) {
      const g = p.grossByHole[hole.holeNumber];
      if (g === null || g === undefined || Number.isNaN(Number(g))) continue;
      let score = Number(g);
      if (mode === 'net') {
        score -= computeStrokesOnHole(p.courseHandicap ?? 0, hole.strokeIndex);
      }
      scores.push({ playerId: p.playerId, name: p.name, score });
    }

    const complete = players.length > 0 && scores.length === players.length;
    const atStake = carryover ? carried + 1 : 1;

    if (!complete) {
      // Undecided: don't award and don't fold this hole's skin into the pot
      // yet — it resolves in order once every player has a score.
      holeResults.push({
        holeNumber: hole.holeNumber,
        winnerId: null,
        winnerName: null,
        bestScore: null,
        skinsAtStake: atStake,
        carried: true,
        complete: false,
      });
      continue;
    }

    let best = Infinity;
    for (const s of scores) if (s.score < best) best = s.score;
    const winners = scores.filter((s) => s.score === best);

    if (winners.length === 1) {
      const w = winners[0];
      const t = totals.get(w.playerId)!;
      t.skins += atStake;
      t.holesWon.push(hole.holeNumber);
      awarded += atStake;
      carried = 0;
      holeResults.push({
        holeNumber: hole.holeNumber,
        winnerId: w.playerId,
        winnerName: w.name,
        bestScore: best,
        skinsAtStake: atStake,
        carried: false,
        complete: true,
      });
    } else {
      // Tie — in carryover mode the hole's skin (plus anything carried in) rolls forward.
      // In individual mode, no carry: the hole is simply lost.
      if (carryover) {
        carried = atStake;
      }
      holeResults.push({
        holeNumber: hole.holeNumber,
        winnerId: null,
        winnerName: null,
        bestScore: best,
        skinsAtStake: atStake,
        carried: true,
        complete: true,
      });
    }
  }

  const sorted = [...totals.values()].sort(
    (a, b) => (b.skins - a.skins) || a.name.localeCompare(b.name),
  );

  return {
    mode,
    holes: holeResults,
    totals: sorted,
    carriedAtEnd: carried,
    totalSkinsAwarded: awarded,
  };
}
