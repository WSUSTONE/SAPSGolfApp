import { computeStrokesOnHole } from './b3o4';

/**
 * "Random Draw Teams" — a side game layered on top of the per-hole scores
 * already captured for an individual-format round (same data source as
 * skins). Players are split into N handicap-sorted buckets (N = team size)
 * and one player is randomly drawn from each bucket per team, so every team
 * has one low-index, one mid-index, ... one high-index player. Bucket sizes
 * are kept as balanced as possible (differ by at most 1); when a bucket is
 * short a player for a given team, that team simply has an open ("ghost")
 * slot for that bucket, which the admin may optionally fill with a stand-in
 * player for display purposes.
 */

export type RandomDrawScoringMode = 'best_net' | 'gross_sum' | 'best_x_of_y_net';

export interface RandomDrawHole {
  holeNumber: number;
  /** 1–18 stroke index of this hole; used only for net allocation. */
  strokeIndex: number;
}

export interface RandomDrawPlayerInput {
  playerId: string;
  name: string;
  /** Course handicap for this round; null → 0 strokes. */
  courseHandicap: number | null;
  /** hole_number → gross strokes. Missing/null = not yet scored. */
  grossByHole: Record<number, number | null | undefined>;
}

export interface RandomDrawPlayerTotal {
  playerId: string;
  name: string;
  /** Round-to-date net total (gross minus strokes) over holes with a score. */
  net: number;
  /** Round-to-date gross total over holes with a score. */
  gross: number;
}

export interface RandomDrawHoleResult {
  holeNumber: number;
  /** Sum of the best X per-hole nets counted this hole; null until enough players have scored. */
  teamTotal: number | null;
  countedPlayerIds: string[];
  complete: boolean;
}

export interface RandomDrawTeamScoreResult {
  mode: RandomDrawScoringMode;
  /** Overall team score in the active mode; null if there's nothing to show yet. */
  score: number | null;
  /** Per-player round net/gross totals for display; only players with at least one scored hole. */
  playerTotals: RandomDrawPlayerTotal[];
  /** Only populated for 'best_x_of_y_net'. */
  holes?: RandomDrawHoleResult[];
}

function perHoleNet(p: RandomDrawPlayerInput, hole: RandomDrawHole): number | null {
  const g = p.grossByHole[hole.holeNumber];
  if (g === null || g === undefined || Number.isNaN(Number(g))) return null;
  return Number(g) - computeStrokesOnHole(p.courseHandicap ?? 0, hole.strokeIndex);
}

function roundTotals(
  players: RandomDrawPlayerInput[],
  holes: RandomDrawHole[],
): (RandomDrawPlayerTotal & { any: boolean })[] {
  return players.map((p) => {
    let gross = 0;
    let net = 0;
    let any = false;
    for (const hole of holes) {
      const g = p.grossByHole[hole.holeNumber];
      if (g === null || g === undefined || Number.isNaN(Number(g))) continue;
      any = true;
      gross += Number(g);
      net += Number(g) - computeStrokesOnHole(p.courseHandicap ?? 0, hole.strokeIndex);
    }
    return { playerId: p.playerId, name: p.name, gross, net, any };
  });
}

/**
 * Compute a Random Draw Teams score for one team.
 *
 * @param players     the team's real players (ghost/open slots simply aren't included)
 * @param holes       the round's holes, already in play order
 * @param mode        'best_net' | 'gross_sum' | 'best_x_of_y_net'
 * @param bestOfCount only used for 'best_x_of_y_net' — how many of the team's
 *                     players count on each hole (clamped to [1, players.length])
 */
export function computeRandomDrawTeamScore(
  players: RandomDrawPlayerInput[],
  holes: RandomDrawHole[],
  mode: RandomDrawScoringMode,
  bestOfCount?: number | null,
): RandomDrawTeamScoreResult {
  const totals = roundTotals(players, holes);
  const withScores = totals.filter((t) => t.any);
  const playerTotals: RandomDrawPlayerTotal[] = withScores.map(({ playerId, name, net, gross }) => ({
    playerId,
    name,
    net,
    gross,
  }));

  if (mode === 'gross_sum') {
    const score = withScores.length ? withScores.reduce((sum, t) => sum + t.gross, 0) : null;
    return { mode, score, playerTotals };
  }

  if (mode === 'best_net') {
    const score = withScores.length ? Math.min(...withScores.map((t) => t.net)) : null;
    // Per-hole: best (lowest) net among players who scored this hole.
    const holeResults: RandomDrawHoleResult[] = [];
    let runningTotal = 0;
    for (const hole of holes) {
      const scored = players
        .map((p) => ({ playerId: p.playerId, net: perHoleNet(p, hole) }))
        .filter((s): s is { playerId: string; net: number } => s.net !== null);
      if (scored.length === 0) {
        holeResults.push({ holeNumber: hole.holeNumber, teamTotal: null, countedPlayerIds: [], complete: false });
        continue;
      }
      const sorted = [...scored].sort((a, b) => a.net - b.net);
      const best = sorted[0];
      runningTotal += best.net;
      holeResults.push({
        holeNumber: hole.holeNumber,
        teamTotal: best.net,
        countedPlayerIds: [best.playerId],
        complete: true,
      });
    }
    const anyComplete = holeResults.some((h) => h.complete);
    return {
      mode,
      score: anyComplete ? runningTotal : score,
      playerTotals,
      holes: holeResults,
    };
  }

  // best_x_of_y_net — per-hole, take the X lowest nets among players scored on that hole.
  const x = players.length ? Math.max(1, Math.min(bestOfCount ?? players.length, players.length)) : 0;
  const holeResults: RandomDrawHoleResult[] = [];
  let runningTotal = 0;

  for (const hole of holes) {
    const scored = players
      .map((p) => ({ playerId: p.playerId, net: perHoleNet(p, hole) }))
      .filter((s): s is { playerId: string; net: number } => s.net !== null);

    if (x === 0 || scored.length < x) {
      holeResults.push({ holeNumber: hole.holeNumber, teamTotal: null, countedPlayerIds: [], complete: false });
      continue;
    }

    const sorted = [...scored].sort((a, b) => a.net - b.net);
    const counted = sorted.slice(0, x);
    const total = counted.reduce((sum, c) => sum + c.net, 0);
    runningTotal += total;
    holeResults.push({
      holeNumber: hole.holeNumber,
      teamTotal: total,
      countedPlayerIds: counted.map((c) => c.playerId),
      complete: true,
    });
  }

  const anyComplete = holeResults.some((h) => h.complete);
  return {
    mode,
    score: anyComplete ? runningTotal : null,
    playerTotals,
    holes: holeResults,
  };
}

export interface RandomDrawBucketSlot<T> {
  bucketIndex: number;
  teamIndex: number;
  item: T | null;
}

/**
 * Splits a handicap-sorted (ascending index) roster into `teamSize` balanced
 * buckets — sizes differ by at most 1, with any remainder assigned to the
 * lowest-index buckets first — then randomly assigns each bucket's members
 * across teams, one slot per team per bucket. The number of teams equals the
 * largest bucket's size; buckets with fewer members leave later teams with
 * an open (null) slot for that bucket rather than doubling up another bucket.
 *
 * This is the pure-logic mirror of the server-side
 * `admin_generate_random_draw_teams` RPC (which performs the actual
 * randomization + persistence); exposed here for client-side previews/tests.
 */
export function draftRandomDrawTeams<T>(
  sortedByIndexAsc: T[],
  teamSize: number,
  rng: () => number = Math.random,
): RandomDrawBucketSlot<T>[] {
  const n = sortedByIndexAsc.length;
  if (teamSize <= 0 || n === 0) return [];

  const base = Math.floor(n / teamSize);
  const remainder = n % teamSize;
  const teamCount = base + (remainder > 0 ? 1 : 0);

  const shuffle = <U>(arr: U[]): U[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // Tracks how many ghost (open) slots each team has accumulated so far, so
  // a short bucket doesn't always leave the same team(s) short — ghosts are
  // spread as evenly as possible across teams (differ by at most 1) rather
  // than always clustering on the highest-index team(s).
  const ghostCount = new Array(teamCount).fill(0);

  const slots: RandomDrawBucketSlot<T>[] = [];
  let cursor = 0;
  for (let b = 0; b < teamSize; b++) {
    const bucketSize = base + (b < remainder ? 1 : 0);
    const bucket = sortedByIndexAsc.slice(cursor, cursor + bucketSize);
    cursor += bucketSize;
    const deficit = teamCount - bucketSize;

    // Rank teams by current ghost count ascending (random tiebreak); the
    // `deficit` teams with the fewest ghosts so far take this bucket's ghost
    // slot(s), and the rest receive a real player.
    const teamOrder = shuffle(Array.from({ length: teamCount }, (_, i) => i))
      .sort((a, c) => ghostCount[a] - ghostCount[c]);
    const ghostTeams = new Set(teamOrder.slice(0, deficit));

    const shuffledBucket = shuffle(bucket);
    let bi = 0;
    for (const teamIndex of teamOrder) {
      if (ghostTeams.has(teamIndex)) {
        ghostCount[teamIndex]++;
        slots.push({ bucketIndex: b, teamIndex, item: null });
      } else {
        slots.push({ bucketIndex: b, teamIndex, item: shuffledBucket[bi++] ?? null });
      }
    }
  }
  return slots;
}
