/**
 * Pure helpers for horse race admin UI. Extracted from the tab components so
 * they can be unit-tested without mounting React or mocking Supabase.
 */

export interface HRTeamLike {
  id: string;
  name: string;
}

export interface HRRoundLike {
  id: string;
  round_number: number;
  session_number?: number | null;
  hole_numbers?: number[] | null;
  name?: string | null;
}

export interface HRRoundTeamLike {
  round_id: string;
  team_id: string;
  advanced: boolean | null;
}

/**
 * Pick the next "Team N" name, where N is one greater than the highest existing
 * suffix on any "Team \d+" team. Falls back to `Team (count + 1)` when no team
 * follows the pattern, so manual renames don't collide.
 */
export function nextTeamName(teams: HRTeamLike[]): string {
  let max = 0;
  for (const t of teams) {
    const m = /^Team (\d+)$/.exec(t.name);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `Team ${Math.max(max + 1, teams.length + 1)}`;
}

/**
 * Group rounds by session_number. NULL session_numbers fold into an
 * "unassigned" bucket at the end. Numeric sessions are returned ascending.
 */
export function groupRoundsBySession<T extends HRRoundLike>(
  rounds: T[]
): Array<[number | 'unassigned', T[]]> {
  const buckets = new Map<number | 'unassigned', T[]>();
  for (const r of rounds) {
    const key = r.session_number ?? 'unassigned';
    const list = buckets.get(key) ?? [];
    list.push(r);
    buckets.set(key, list);
  }
  return Array.from(buckets.entries()).sort(([a], [b]) => {
    if (a === 'unassigned') return 1;
    if (b === 'unassigned') return -1;
    return (a as number) - (b as number);
  });
}

/**
 * Return the next session number to use when creating a round — one greater
 * than the highest existing numeric session_number. Returns 1 if there are
 * no numbered sessions yet.
 */
export function nextSessionNumber(rounds: HRRoundLike[]): number {
  let max = 0;
  for (const r of rounds) {
    if (r.session_number != null) max = Math.max(max, r.session_number);
  }
  return max + 1;
}

/**
 * Sum a jsonb-style hole_scores map: keys are hole numbers (as strings),
 * values are stroke counts. Mirrors the SUM aggregate in
 * `hr_upsert_team_score` so the UI total matches what the DB stores.
 * Non-integer values fold to 0.
 */
export function sumHoleScores(holeScores: Record<string, number | string> | null | undefined): number {
  if (!holeScores) return 0;
  // Match the DB regex: only accept strict integer strings ("-?\d+"). This
  // keeps the JS total in lockstep with the gross_total the RPC writes.
  const INTEGER_RE = /^-?\d+$/;
  let total = 0;
  for (const v of Object.values(holeScores)) {
    if (typeof v === 'number') {
      if (Number.isInteger(v)) total += v;
    } else if (typeof v === 'string' && INTEGER_RE.test(v)) {
      total += parseInt(v, 10);
    }
  }
  return total;
}

/**
 * Sum a list of cell input values (strings as they come from <TextField>).
 * Empty / non-numeric entries count as 0.
 */
export function sumCellValues(values: string[]): number {
  let total = 0;
  for (const v of values) {
    if (!v) continue;
    const n = parseInt(v, 10);
    if (Number.isInteger(n)) total += n;
  }
  return total;
}

/**
 * Given the cross-product of round_teams rows, return the set of team_ids that
 * advanced from a given session. Useful for building the live bracket view.
 */
export function survivorsOfSession(
  rounds: HRRoundLike[],
  roundTeams: HRRoundTeamLike[],
  sessionNumber: number
): Set<string> {
  const sessionRoundIds = new Set(
    rounds.filter(r => r.session_number === sessionNumber).map(r => r.id)
  );
  const survivors = new Set<string>();
  for (const rt of roundTeams) {
    if (sessionRoundIds.has(rt.round_id) && rt.advanced === true) {
      survivors.add(rt.team_id);
    }
  }
  return survivors;
}

/**
 * Given the round-teams rows, return team_ids that were eliminated at any
 * point. A team is eliminated when any of its round_teams entries has
 * advanced = false.
 */
export function eliminatedTeams(roundTeams: HRRoundTeamLike[]): Set<string> {
  const out = new Set<string>();
  for (const rt of roundTeams) {
    if (rt.advanced === false) out.add(rt.team_id);
  }
  return out;
}

export interface ZipperPlayer {
  player_id: string;
  player_name: string;
  player_handicap: number | null;
}

export interface ZipperTeam {
  players: ZipperPlayer[];
}

/**
 * Build balanced teams using the same "zipper" algorithm the DB uses in
 * hr_build_teams_by_tee_time: sort players by handicap ascending, split
 * into low- and high-handicap halves, then pair the lowest low with the
 * highest high, second-lowest low with second-highest high, etc. An odd
 * player out becomes a solo team.
 */
export function buildZipperTeams(players: ZipperPlayer[]): ZipperTeam[] {
  const sorted = [...players].sort((a, b) => {
    const ah = a.player_handicap ?? Infinity;
    const bh = b.player_handicap ?? Infinity;
    return ah - bh;
  });

  const count = sorted.length;
  const half = Math.floor(count / 2);
  const low = sorted.slice(0, half);
  const high = sorted.slice(half);

  const teams: ZipperTeam[] = [];
  for (let i = 0; i < low.length; i++) {
    const pair: ZipperPlayer[] = [low[i]];
    const highIdx = high.length - 1 - i;
    if (highIdx >= 0) {
      pair.push(high[highIdx]);
    }
    teams.push({ players: pair });
  }

  if (high.length > low.length) {
    teams.push({ players: [high[0]] });
  }

  return teams;
}

export interface WaveMember {
  player_id: string;
  player_name: string;
  tee_time: string | null;
}

/**
 * Balance two waves so the early wave has an even player count, enabling
 * full pairs with no solo team in the early wave.
 *
 * When the early wave is odd, the player with the latest tee time in that
 * wave (the borderline player, nearest the split threshold) is moved to the
 * late wave. That player finishes playing last in the early window anyway, so
 * their wait before late-wave results come in is the shortest of anyone.
 *
 * When the early wave is already even the waves are returned unchanged; any
 * odd count in the late wave produces a solo there, which is fine (that
 * player's result is still compared quickly).
 *
 * Returns the adjusted lists and the moved player, or null if no move was needed.
 */
export function balanceWavesForPairing<T extends WaveMember>(
  earlyRows: T[],
  lateRows: T[],
): { early: T[]; late: T[]; moved: T | null } {
  if (earlyRows.length % 2 === 0) {
    return { early: earlyRows, late: lateRows, moved: null };
  }

  // Sort descending by tee_time so the latest-scheduled player is first.
  // Players without a recorded tee time sort last as a last resort.
  const sorted = [...earlyRows].sort((a, b) => {
    if (!a.tee_time && !b.tee_time) return 0;
    if (!a.tee_time) return 1;
    if (!b.tee_time) return -1;
    return b.tee_time.localeCompare(a.tee_time);
  });

  const moved = sorted[0];
  return {
    early: earlyRows.filter(r => r.player_id !== moved.player_id),
    late: [...lateRows, moved],
    moved,
  };
}

/**
 * English ordinal for a positive integer (1st, 2nd, 3rd, 4th, 11th, 21st…).
 * Used by the horse race scoring/bracket UIs to label finishing positions.
 */
export function ordinal(n: number): string {
  if (!Number.isFinite(n) || n < 1) return String(n);
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}
