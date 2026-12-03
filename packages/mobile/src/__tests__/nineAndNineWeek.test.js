'use strict';

const { buildWeekSummary, formatPoints, rankByTotal, rankDivisionBoard, formatToPar } = require('../utils/nineAndNineWeek');

const entry = (id, name, division, place, net, match, divPts, weekly, status = 'played') => ({
  player_id: id,
  status,
  net_score: net,
  match_points: match,
  division_place: place,
  division_points: divPts,
  weekly_score: weekly,
  players: { name },
  season_divisions: { division_number: division },
});

const entries = [
  entry('a', 'Alice', 1, 2, 36, 6.5, 8.5, 15),
  entry('b', 'Bob', 1, 1, 34, 2.5, 9, 11.5),
  entry('c', 'Cal', 1, 3, null, 0, 0, 0, 'forfeit'),
  entry('d', 'Dee', 2, 1, 35, 5, 9, 14, 'solo'),
];

describe('buildWeekSummary', () => {
  it('finds the player and lists only their division in finalize order', () => {
    const s = buildWeekSummary(entries, 'a');
    expect(s.me).toMatchObject({ name: 'Alice', place: 2, weeklyScore: 15, matchPoints: 6.5, divisionPoints: 8.5 });
    expect(s.division).toBe(1);
    expect(s.standings.map((r) => r.name)).toEqual(['Bob', 'Alice', 'Cal']);
  });

  it('returns no standings when the player has no entry that week', () => {
    const s = buildWeekSummary(entries, 'zzz');
    expect(s.me).toBeNull();
    expect(s.standings).toEqual([]);
  });

  it('ranks teams by total, ties share a rank, and marks the player team', () => {
    const s = buildWeekSummary(
      entries,
      'a',
      [
        { team_id: 't1', team_total: '50.5', entries: 6 },
        { team_id: 't2', team_total: 55, entries: 6 },
        { team_id: 't3', team_total: 50.5, entries: 5 },
      ],
      { t1: 'Eagles', t2: 'Birdies', t3: 'Aces' },
      't1'
    );
    expect(s.teams.map((t) => [t.name, t.rank, t.isMine])).toEqual([
      ['Birdies', 1, false],
      ['Aces', 2, false],
      ['Eagles', 2, true],
    ]);
  });
});

describe('formatPoints', () => {
  it('shows halves and whole numbers cleanly', () => {
    expect(formatPoints(14)).toBe('14');
    expect(formatPoints(11.5)).toBe('11.5');
    expect(formatPoints(null)).toBe('–');
  });
});

describe('rankByTotal', () => {
  it('orders by total and shares places on ties', () => {
    const r = rankByTotal([
      { id: 'a', total_score: '12.5' },
      { id: 'b', total_score: 15 },
      { id: 'c', total_score: '12.50' },
      { id: 'd', total_score: 9 },
    ]);
    expect(r.map((x) => [x.id, x.rank])).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', 4]]);
  });
});

describe('rankDivisionBoard', () => {
  it('ranks scored players by net to par, then not started, then forfeits', () => {
    const r = rankDivisionBoard([
      { player_name: 'Forfeit', status: 'forfeit', thru: 0, net_to_par: null },
      { player_name: 'Waiting', status: 'not_started', thru: 0, net_to_par: null },
      { player_name: 'Thru5', status: 'playing', thru: 5, net_to_par: -1 },
      { player_name: 'Done', status: 'finished', thru: 9, net_to_par: -1 },
      { player_name: 'Over', status: 'finished', thru: 9, net_to_par: 2 },
    ]);
    expect(r.map((x) => [x.player_name, x.pos])).toEqual([
      ['Done', 1], ['Thru5', 1], ['Over', 3], ['Waiting', null], ['Forfeit', null],
    ]);
  });

  it('formats net to par', () => {
    expect(formatToPar(0)).toBe('E');
    expect(formatToPar('-3')).toBe('-3');
    expect(formatToPar(2)).toBe('+2');
    expect(formatToPar(null)).toBe('–');
  });
});
