import {
  DivisionEntry,
  divisionPlacePoints,
  divisionPoints,
  gameOnePoints,
  matchPlayPoints,
  teamWeeklyTotal,
  weeklyScore,
} from '../utils/nineAndNine/scoring';

// Players p1..pN with net scores; lower is better.
function division(nets: Array<number | 'forfeit'>): DivisionEntry[] {
  return nets.map((n, i) =>
    n === 'forfeit'
      ? { playerId: `p${i + 1}`, status: 'forfeit' }
      : { playerId: `p${i + 1}`, status: 'played', net: n }
  );
}

function pointsOf(results: ReturnType<typeof divisionPoints>, id: string) {
  return results.find((r) => r.playerId === id)!.points;
}

function total(results: ReturnType<typeof divisionPoints>) {
  return results.reduce((s, r) => s + r.points, 0);
}

describe('Game 1: match play', () => {
  it('scores 1 per hole won and 0.5 per hole halved', () => {
    const holes = [
      { playerNet: 4, opponentNet: 5 },
      { playerNet: 4, opponentNet: 4 },
      { playerNet: 5, opponentNet: 4 },
    ];
    expect(matchPlayPoints(holes)).toBe(1.5);
  });

  it('caps at 9 for nine holes all won', () => {
    const holes = Array.from({ length: 9 }, () => ({ playerNet: 3, opponentNet: 5 }));
    expect(matchPlayPoints(holes)).toBe(9);
  });

  it('gives 5 when the opponent forfeits or the round is solo, and 0 to a forfeit', () => {
    expect(gameOnePoints('played', 'forfeit', [])).toBe(5);
    expect(gameOnePoints('solo', null, [])).toBe(5);
    expect(gameOnePoints('forfeit', 'played', [])).toBe(0);
  });
});

describe('Game 2: division places', () => {
  it('pays 9 for 1st down to 0.5 for 18th', () => {
    expect(divisionPlacePoints(1)).toBe(9);
    expect(divisionPlacePoints(3)).toBe(8);
    expect(divisionPlacePoints(18)).toBe(0.5);
    expect(divisionPlacePoints(19)).toBe(0.5);
  });

  it('example 6: 18 played, no ties, pays the full 85.5 pool', () => {
    const r = divisionPoints(division(Array.from({ length: 18 }, (_, i) => 30 + i)));
    expect(pointsOf(r, 'p1')).toBe(9);
    expect(pointsOf(r, 'p18')).toBe(0.5);
    expect(total(r)).toBeCloseTo(85.5);
  });

  it('example 1: three tied for first get 8.5 each; next player is 4th with 7.5', () => {
    const r = divisionPoints(division([30, 30, 30, 31, 32]));
    expect(pointsOf(r, 'p1')).toBe(8.5);
    expect(pointsOf(r, 'p2')).toBe(8.5);
    expect(pointsOf(r, 'p3')).toBe(8.5);
    expect(r.find((x) => x.playerId === 'p4')).toMatchObject({ place: 4, points: 7.5 });
  });

  it('example 2: two tied for first get 8.75 each; next player is 3rd with 8', () => {
    const r = divisionPoints(division([30, 30, 31]));
    expect(pointsOf(r, 'p1')).toBe(8.75);
    expect(pointsOf(r, 'p2')).toBe(8.75);
    expect(r.find((x) => x.playerId === 'p3')).toMatchObject({ place: 3, points: 8 });
  });

  it('example 3: three tied for second get 8 each; next player is 5th with 7', () => {
    const r = divisionPoints(division([29, 30, 30, 30, 31]));
    expect(pointsOf(r, 'p1')).toBe(9);
    expect(pointsOf(r, 'p2')).toBe(8);
    expect(pointsOf(r, 'p4')).toBe(8);
    expect(r.find((x) => x.playerId === 'p5')).toMatchObject({ place: 5, points: 7 });
  });

  it('example 4: two tied for 14th and 15th share 2.25 each', () => {
    const nets = Array.from({ length: 13 }, (_, i) => 30 + i);
    const r = divisionPoints(division([...nets, 50, 50, 'forfeit', 'forfeit', 'forfeit']));
    expect(pointsOf(r, 'p14')).toBe(2.25);
    expect(pointsOf(r, 'p15')).toBe(2.25);
  });

  it('example 5: four forfeits in 18; worst played round is 14th with 2.5, pool pays 80.5', () => {
    const nets = Array.from({ length: 14 }, (_, i) => 30 + i);
    const r = divisionPoints(division([...nets, 'forfeit', 'forfeit', 'forfeit', 'forfeit']));
    expect(r.find((x) => x.playerId === 'p14')).toMatchObject({ place: 14, points: 2.5 });
    expect(pointsOf(r, 'p15')).toBe(0);
    expect(r.find((x) => x.playerId === 'p18')!.place).toBeNull();
    expect(total(r)).toBeCloseTo(80.5);
  });

  it('ties never change the total paid', () => {
    const noTies = divisionPoints(division([30, 31, 32, 33, 34, 35]));
    const ties = divisionPoints(division([30, 30, 32, 32, 32, 35]));
    expect(total(ties)).toBeCloseTo(total(noTies));
  });

  it('ranks solo rounds with played rounds', () => {
    const r = divisionPoints([
      { playerId: 'a', status: 'solo', net: 30 },
      { playerId: 'b', status: 'played', net: 31 },
    ]);
    expect(pointsOf(r, 'a')).toBe(9);
  });

  it('rejects a played round with no net score', () => {
    expect(() => divisionPoints([{ playerId: 'a', status: 'played' }])).toThrow('no net score');
  });
});

describe('Weekly and team totals', () => {
  it('weekly score is Game 1 plus Game 2', () => {
    expect(weeklyScore(5, 8.5)).toBe(13.5);
  });

  it('team total is the best 4 of 6 weekly scores', () => {
    expect(teamWeeklyTotal([10, 0, 14, 12.5, 7, 13.5])).toBe(50);
  });

  it('counts zeros when fewer than 4 played', () => {
    expect(teamWeeklyTotal([10, 12, 0, 0, 0, 0])).toBe(22);
  });
});
