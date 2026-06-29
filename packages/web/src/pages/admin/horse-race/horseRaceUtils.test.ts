import { describe, test, expect } from 'vitest';
import {
  nextTeamName,
  groupRoundsBySession,
  nextSessionNumber,
  sumHoleScores,
  sumCellValues,
  survivorsOfSession,
  eliminatedTeams,
  buildZipperTeams,
  balanceWavesForPairing,
  ordinal,
  type HRRoundLike,
  type HRRoundTeamLike,
  type HRTeamLike,
} from './horseRaceUtils';

// ─── Fixtures ────────────────────────────────────────────────────────────────
const team = (id: string, name: string): HRTeamLike => ({ id, name });

const round = (
  id: string,
  round_number: number,
  session_number: number | null = null,
  extras: Partial<HRRoundLike> = {}
): HRRoundLike => ({ id, round_number, session_number, ...extras });

const rt = (round_id: string, team_id: string, advanced: boolean | null): HRRoundTeamLike => ({
  round_id,
  team_id,
  advanced,
});

// ─── nextTeamName ────────────────────────────────────────────────────────────
describe('nextTeamName', () => {
  test('returns "Team 1" when there are no teams', () => {
    expect(nextTeamName([])).toBe('Team 1');
  });

  test('increments past the highest "Team N" suffix', () => {
    const teams = [team('a', 'Team 1'), team('b', 'Team 2'), team('c', 'Team 5')];
    expect(nextTeamName(teams)).toBe('Team 6');
  });

  test('ignores teams with custom names when picking N', () => {
    const teams = [team('a', 'The Eagles'), team('b', 'Team 3')];
    expect(nextTeamName(teams)).toBe('Team 4');
  });

  test('falls back to count + 1 when no Team N exists', () => {
    const teams = [team('a', 'Eagles'), team('b', 'Hawks'), team('c', 'Wolves')];
    expect(nextTeamName(teams)).toBe('Team 4');
  });

  test('uses max(highest suffix + 1, count + 1) to avoid collisions', () => {
    // 5 teams total, but only "Team 1" matches the pattern → next = 6, not 2
    const teams = [
      team('a', 'Team 1'),
      team('b', 'Eagles'),
      team('c', 'Hawks'),
      team('d', 'Wolves'),
      team('e', 'Bears'),
    ];
    expect(nextTeamName(teams)).toBe('Team 6');
  });
});

// ─── groupRoundsBySession ────────────────────────────────────────────────────
describe('groupRoundsBySession', () => {
  test('returns [] for no rounds', () => {
    expect(groupRoundsBySession([])).toEqual([]);
  });

  test('groups rounds by session, ascending numeric, with unassigned last', () => {
    const rounds = [
      round('r1', 1, 1),
      round('r2', 2, 2),
      round('r3', 3, 1),
      round('r4', 4, null), // unassigned
      round('r5', 5, 2),
    ];
    const result = groupRoundsBySession(rounds);
    expect(result.map(([k]) => k)).toEqual([1, 2, 'unassigned']);
    expect(result[0][1].map(r => r.id)).toEqual(['r1', 'r3']);
    expect(result[1][1].map(r => r.id)).toEqual(['r2', 'r5']);
    expect(result[2][1].map(r => r.id)).toEqual(['r4']);
  });

  test('sorts numeric sessions ascending regardless of insert order', () => {
    const rounds = [round('a', 1, 5), round('b', 2, 1), round('c', 3, 3)];
    const result = groupRoundsBySession(rounds);
    expect(result.map(([k]) => k)).toEqual([1, 3, 5]);
  });
});

// ─── nextSessionNumber ───────────────────────────────────────────────────────
describe('nextSessionNumber', () => {
  test('returns 1 when there are no rounds', () => {
    expect(nextSessionNumber([])).toBe(1);
  });

  test('returns 1 when all rounds are unassigned (NULL session_number)', () => {
    expect(nextSessionNumber([round('a', 1, null), round('b', 2, null)])).toBe(1);
  });

  test('returns max session + 1', () => {
    const rounds = [round('a', 1, 1), round('b', 2, 2), round('c', 3, 3)];
    expect(nextSessionNumber(rounds)).toBe(4);
  });

  test('ignores NULL session_numbers when picking max', () => {
    const rounds = [round('a', 1, 2), round('b', 2, null), round('c', 3, 1)];
    expect(nextSessionNumber(rounds)).toBe(3);
  });
});

// ─── sumHoleScores ───────────────────────────────────────────────────────────
describe('sumHoleScores', () => {
  test('handles null / undefined input', () => {
    expect(sumHoleScores(null)).toBe(0);
    expect(sumHoleScores(undefined)).toBe(0);
    expect(sumHoleScores({})).toBe(0);
  });

  test('sums integer values', () => {
    expect(sumHoleScores({ '14': 4, '15': 3 })).toBe(7);
  });

  test('parses string values that look like integers', () => {
    expect(sumHoleScores({ '14': '4', '15': '3' })).toBe(7);
  });

  test('mirrors the SQL helper: non-integer strings fold to 0', () => {
    // The DB function filters on value ~ '^-?[0-9]+$'. Our JS mirror uses
    // Number.isInteger after parseInt — same effective behavior.
    expect(sumHoleScores({ '14': 'four' as unknown as number })).toBe(0);
    expect(sumHoleScores({ '14': '4.5' as unknown as number })).toBe(0);
  });

  test('skips empty / blank string values', () => {
    expect(sumHoleScores({ '14': '' as unknown as number, '15': '5' })).toBe(5);
  });
});

// ─── sumCellValues ───────────────────────────────────────────────────────────
describe('sumCellValues', () => {
  test('sums numeric strings', () => {
    expect(sumCellValues(['4', '3', '5'])).toBe(12);
  });

  test('treats empty / non-numeric as 0', () => {
    expect(sumCellValues(['4', '', 'x', '3'])).toBe(7);
  });

  test('returns 0 for an empty list', () => {
    expect(sumCellValues([])).toBe(0);
  });
});

// ─── survivorsOfSession ──────────────────────────────────────────────────────
describe('survivorsOfSession', () => {
  test('returns team_ids with advanced = true in the target session only', () => {
    const rounds = [
      round('r1', 1, 1),
      round('r2', 2, 1),
      round('r3', 3, 2),
    ];
    const roundTeams = [
      rt('r1', 'A', true),   // session 1, advanced
      rt('r1', 'B', false),  // session 1, eliminated
      rt('r2', 'C', true),   // session 1, advanced
      rt('r3', 'A', null),   // session 2, pending — should not affect session 1 result
    ];
    expect(survivorsOfSession(rounds, roundTeams, 1)).toEqual(new Set(['A', 'C']));
  });

  test('returns an empty set when no team has advanced yet', () => {
    const rounds = [round('r1', 1, 1)];
    const roundTeams = [rt('r1', 'A', null), rt('r1', 'B', false)];
    expect(survivorsOfSession(rounds, roundTeams, 1)).toEqual(new Set());
  });

  test('returns an empty set when the session has no rounds', () => {
    expect(survivorsOfSession([], [rt('r1', 'A', true)], 1)).toEqual(new Set());
  });
});

// ─── eliminatedTeams ─────────────────────────────────────────────────────────
describe('eliminatedTeams', () => {
  test('returns team_ids flagged advanced = false', () => {
    const roundTeams = [
      rt('r1', 'A', true),
      rt('r1', 'B', false),
      rt('r2', 'C', null),
      rt('r2', 'D', false),
    ];
    expect(eliminatedTeams(roundTeams)).toEqual(new Set(['B', 'D']));
  });

  test('returns empty when no team is eliminated', () => {
    const roundTeams = [rt('r1', 'A', true), rt('r2', 'B', null)];
    expect(eliminatedTeams(roundTeams)).toEqual(new Set());
  });
});

// ─── buildZipperTeams ────────────────────────────────────────────────────────
describe('buildZipperTeams', () => {
  const p = (id: string, name: string, hcp: number | null) => ({
    player_id: id,
    player_name: name,
    player_handicap: hcp,
  });

  test('pairs lowest hcp with highest hcp for even counts', () => {
    const players = [
      p('a', 'A', 5),
      p('b', 'B', 10),
      p('c', 'C', 15),
      p('d', 'D', 20),
    ];
    const teams = buildZipperTeams(players);
    expect(teams).toHaveLength(2);
    expect(teams[0].players.map(p => p.player_id)).toEqual(['a', 'd']);
    expect(teams[1].players.map(p => p.player_id)).toEqual(['b', 'c']);
  });

  test('odd player out becomes a solo team', () => {
    const players = [
      p('a', 'A', 5),
      p('b', 'B', 10),
      p('c', 'C', 15),
    ];
    const teams = buildZipperTeams(players);
    expect(teams).toHaveLength(2);
    expect(teams[0].players.map(p => p.player_id)).toEqual(['a', 'c']);
    expect(teams[1].players.map(p => p.player_id)).toEqual(['b']);
  });

  test('sorts null handicaps to the back (high half), paired with known-hcp players', () => {
    // Sorted order: [B(10), D(20), A(null→∞), C(null→∞)]
    // low = [B, D], high = [A, C]
    // zipper: B pairs with C (high[1]), D pairs with A (high[0])
    const players = [
      p('a', 'A', null),
      p('b', 'B', 10),
      p('c', 'C', null),
      p('d', 'D', 20),
    ];
    const teams = buildZipperTeams(players);
    expect(teams).toHaveLength(2);
    expect(teams[0].players.map(p => p.player_id)).toEqual(['b', 'c']);
    expect(teams[1].players.map(p => p.player_id)).toEqual(['d', 'a']);
  });

  test('median player is the solo team for 5 players', () => {
    // Sorted: [A(5), B(10), C(15), D(20), E(25)]
    // low = [A, B], high = [C, D, E]
    // zipper: A+E, B+D → solo: C (the median)
    const players = [
      p('a', 'A', 5),
      p('b', 'B', 10),
      p('c', 'C', 15),
      p('d', 'D', 20),
      p('e', 'E', 25),
    ];
    const teams = buildZipperTeams(players);
    expect(teams).toHaveLength(3);
    expect(teams[0].players.map(p => p.player_id)).toEqual(['a', 'e']);
    expect(teams[1].players.map(p => p.player_id)).toEqual(['b', 'd']);
    expect(teams[2].players.map(p => p.player_id)).toEqual(['c']);
  });

  test('returns an empty array for no players', () => {
    expect(buildZipperTeams([])).toEqual([]);
  });
});

describe('ordinal', () => {
  test('1st 2nd 3rd 4th', () => {
    expect(ordinal(1)).toBe('1st');
    expect(ordinal(2)).toBe('2nd');
    expect(ordinal(3)).toBe('3rd');
    expect(ordinal(4)).toBe('4th');
  });

  test('teens are all "th"', () => {
    expect(ordinal(11)).toBe('11th');
    expect(ordinal(12)).toBe('12th');
    expect(ordinal(13)).toBe('13th');
  });

  test('21st 22nd 23rd 24th', () => {
    expect(ordinal(21)).toBe('21st');
    expect(ordinal(22)).toBe('22nd');
    expect(ordinal(23)).toBe('23rd');
    expect(ordinal(24)).toBe('24th');
  });

  test('non-positive falls back to string', () => {
    expect(ordinal(0)).toBe('0');
    expect(ordinal(-1)).toBe('-1');
  });
});

// ─── balanceWavesForPairing ──────────────────────────────────────────────────
describe('balanceWavesForPairing', () => {
  const w = (id: string, tee_time: string | null) => ({
    player_id: id,
    player_name: id,
    tee_time,
  });

  test('returns unchanged when early wave is already even', () => {
    const early = [w('a', '14:00'), w('b', '15:00')];
    const late  = [w('c', '16:30'), w('d', '17:00'), w('e', '17:30')];
    const { early: e, late: l, moved } = balanceWavesForPairing(early, late);
    expect(e).toHaveLength(2);
    expect(l).toHaveLength(3);
    expect(moved).toBeNull();
  });

  test('moves the latest-tee-time early player to late when early is odd', () => {
    const early = [w('a', '14:00'), w('b', '15:00'), w('c', '15:45')];
    const late  = [w('d', '16:30'), w('e', '17:00')];
    const { early: e, late: l, moved } = balanceWavesForPairing(early, late);
    expect(e).toHaveLength(2);
    expect(l).toHaveLength(3);
    expect(moved?.player_id).toBe('c');       // 15:45 is latest in early
    expect(e.map(r => r.player_id)).not.toContain('c');
    expect(l.map(r => r.player_id)).toContain('c');
  });

  test('moves a player with null tee_time only as last resort', () => {
    const early = [w('a', '14:00'), w('b', null), w('c', '15:30')];
    const late  = [w('d', '16:30')];
    const { moved } = balanceWavesForPairing(early, late);
    expect(moved?.player_id).toBe('c');       // 15:30 > null, so c moves first
  });

  test('handles odd early with empty late', () => {
    const early = [w('a', '14:00'), w('b', '15:00'), w('c', '15:45')];
    const { early: e, late: l, moved } = balanceWavesForPairing(early, []);
    expect(e).toHaveLength(2);
    expect(l).toHaveLength(1);
    expect(moved?.player_id).toBe('c');
  });

  test('both waves even — no move', () => {
    const early = [w('a', '14:00'), w('b', '15:00')];
    const late  = [w('c', '16:30'), w('d', '17:00')];
    const { moved } = balanceWavesForPairing(early, late);
    expect(moved).toBeNull();
  });
});
