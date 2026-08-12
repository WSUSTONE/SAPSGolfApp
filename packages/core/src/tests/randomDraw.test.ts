import {
  computeRandomDrawTeamScore,
  draftRandomDrawTeams,
  RandomDrawHole,
  RandomDrawPlayerInput,
} from '../utils/randomDraw';

const holes = (n: number): RandomDrawHole[] =>
  Array.from({ length: n }, (_, i) => ({ holeNumber: i + 1, strokeIndex: i + 1 }));

const player = (
  playerId: string,
  name: string,
  grossByHole: Record<number, number>,
  courseHandicap: number | null = 0,
): RandomDrawPlayerInput => ({ playerId, name, courseHandicap, grossByHole });

describe('draftRandomDrawTeams', () => {
  it('splits 10 players into 3 balanced buckets (4/3/3) and forms 4 teams', () => {
    const roster = Array.from({ length: 10 }, (_, i) => `p${i + 1}`); // pre-sorted by index asc
    const slots = draftRandomDrawTeams(roster, 3);

    const teamCount = Math.max(...slots.map((s) => s.teamIndex)) + 1;
    expect(teamCount).toBe(4);

    const bucketSizes = [0, 1, 2].map(
      (b) => slots.filter((s) => s.bucketIndex === b && s.item !== null).length,
    );
    expect(bucketSizes).toEqual([4, 3, 3]);

    // Bucket 0 has 4 members (= teamCount) so every team is filled there.
    for (let t = 0; t < teamCount; t++) {
      expect(slots.find((s) => s.teamIndex === t && s.bucketIndex === 0)?.item).not.toBeNull();
    }

    // Buckets 1 and 2 are each short by exactly 1 (3 of 4 teams filled), for
    // 2 ghost slots total spread across 4 teams — no team should end up with
    // more than 1 ghost slot.
    for (let t = 0; t < teamCount; t++) {
      const ghostCount = slots.filter((s) => s.teamIndex === t && s.item === null).length;
      expect(ghostCount).toBeLessThanOrEqual(1);
    }
    const totalGhosts = slots.filter((s) => s.item === null).length;
    expect(totalGhosts).toBe(2);
  });

  it('produces exactly teamSize slots per team', () => {
    const roster = Array.from({ length: 23 }, (_, i) => `p${i + 1}`);
    const slots = draftRandomDrawTeams(roster, 5);
    const teamCount = Math.max(...slots.map((s) => s.teamIndex)) + 1;
    expect(teamCount).toBe(5); // ceil(23/5) = 5
    for (let t = 0; t < teamCount; t++) {
      expect(slots.filter((s) => s.teamIndex === t).length).toBe(5);
    }
  });

  it('returns an empty array for an empty roster', () => {
    expect(draftRandomDrawTeams([], 3)).toEqual([]);
  });
});

describe('computeRandomDrawTeamScore', () => {
  it('best_net: team score is the lowest round net among real players', () => {
    const players = [
      player('a', 'A', { 1: 5, 2: 5 }),
      player('b', 'B', { 1: 4, 2: 4 }, 2), // net = 8 - 2 = 6
    ];
    const res = computeRandomDrawTeamScore(players, holes(2), 'best_net');
    // A: net 10 gross; B: net 6. Lowest = 6.
    expect(res.score).toBe(6);
  });

  it('best_net: returns null when nobody has a score yet', () => {
    const players = [player('a', 'A', {}), player('b', 'B', {})];
    const res = computeRandomDrawTeamScore(players, holes(2), 'best_net');
    expect(res.score).toBeNull();
  });

  it('gross_sum: sums gross of real players only', () => {
    const players = [player('a', 'A', { 1: 5 }), player('b', 'B', { 1: 4 })];
    const res = computeRandomDrawTeamScore(players, holes(1), 'gross_sum');
    expect(res.score).toBe(9);
  });

  it('best_x_of_y_net: sums the best X per-hole nets and skips incomplete holes', () => {
    // 3 players, best 2 of 3, scratch handicaps (net = gross).
    const players = [
      player('a', 'A', { 1: 5, 2: 4 }),
      player('b', 'B', { 1: 4, 2: 6 }),
      player('c', 'C', { 1: 6 }), // no hole 2 score yet
    ];
    const res = computeRandomDrawTeamScore(players, holes(2), 'best_x_of_y_net', 2);
    // Hole 1: best 2 of {5,4,6} = 4+5 = 9.
    // Hole 2: only 2 players scored (A=4, B=6) but x=2 requires exactly 2 of 3 players scored -> complete since scored.length(2) >= x(2).
    expect(res.holes?.[0].teamTotal).toBe(9);
    expect(res.holes?.[1].teamTotal).toBe(10); // 4 + 6
    expect(res.score).toBe(19);
  });

  it('best_x_of_y_net: marks a hole incomplete when fewer than X players have scored', () => {
    const players = [
      player('a', 'A', { 1: 5 }),
      player('b', 'B', {}), // no score
      player('c', 'C', {}), // no score
    ];
    const res = computeRandomDrawTeamScore(players, holes(1), 'best_x_of_y_net', 2);
    expect(res.holes?.[0].complete).toBe(false);
    expect(res.score).toBeNull();
  });
});
