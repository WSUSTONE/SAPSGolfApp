import { computeSkins, SkinsHole, SkinsPlayerInput } from '../utils/skins';

const holes = (n: number): SkinsHole[] =>
  Array.from({ length: n }, (_, i) => ({ holeNumber: i + 1, strokeIndex: i + 1 }));

const player = (
  playerId: string,
  name: string,
  grossByHole: Record<number, number>,
  courseHandicap: number | null = 0,
): SkinsPlayerInput => ({ playerId, name, courseHandicap, grossByHole });

describe('computeSkins', () => {
  it('awards a skin to the outright low score on a hole', () => {
    const res = computeSkins(
      [player('a', 'A', { 1: 3 }), player('b', 'B', { 1: 4 })],
      holes(1),
      'gross',
    );
    expect(res.holes[0].winnerId).toBe('a');
    expect(res.holes[0].skinsAtStake).toBe(1);
    expect(res.totals.find((t) => t.playerId === 'a')!.skins).toBe(1);
    expect(res.totalSkinsAwarded).toBe(1);
  });

  it('carries a tied hole forward to the next outright winner', () => {
    // Hole 1 tied (both 4). Hole 2 A wins outright -> sweeps 2 skins.
    const res = computeSkins(
      [player('a', 'A', { 1: 4, 2: 3 }), player('b', 'B', { 1: 4, 2: 5 })],
      holes(2),
      'gross',
    );
    expect(res.holes[0].carried).toBe(true);
    expect(res.holes[0].winnerId).toBeNull();
    expect(res.holes[1].winnerId).toBe('a');
    expect(res.holes[1].skinsAtStake).toBe(2);
    expect(res.totals.find((t) => t.playerId === 'a')!.skins).toBe(2);
  });

  it('leaves skins in the pot when the last hole is tied', () => {
    const res = computeSkins(
      [player('a', 'A', { 1: 4 }), player('b', 'B', { 1: 4 })],
      holes(1),
      'gross',
    );
    expect(res.carriedAtEnd).toBe(1);
    expect(res.totalSkinsAwarded).toBe(0);
  });

  it('applies handicap strokes in net mode', () => {
    // A gross 4, B gross 3. B is scratch, A gets 1 stroke on SI-1 hole => net 3.
    // Net tie -> carries, nobody wins.
    const res = computeSkins(
      [player('a', 'A', { 1: 4 }, 1), player('b', 'B', { 1: 3 }, 0)],
      holes(1),
      'net',
    );
    expect(res.holes[0].winnerId).toBeNull();
    expect(res.carriedAtEnd).toBe(1);
    // Gross would have given B the skin outright.
    const gross = computeSkins(
      [player('a', 'A', { 1: 4 }, 1), player('b', 'B', { 1: 3 }, 0)],
      holes(1),
      'gross',
    );
    expect(gross.holes[0].winnerId).toBe('b');
  });

  it('treats a hole as undecided until every player has scored', () => {
    const res = computeSkins(
      [player('a', 'A', { 1: 3 }), player('b', 'B', {})],
      holes(1),
      'gross',
    );
    expect(res.holes[0].complete).toBe(false);
    expect(res.holes[0].winnerId).toBeNull();
    expect(res.totalSkinsAwarded).toBe(0);
  });
});
