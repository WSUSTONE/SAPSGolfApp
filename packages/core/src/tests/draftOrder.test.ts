import { picksUntilTurn, sortByDraftOrder, DraftClock } from '../utils/draftOrder';

// Round 1: A, B, CHAMP, C; round 2 (snake, CHAMP done): C, B, A.
const clock = (over: Partial<DraftClock> = {}): DraftClock => ({
  status: 'in_progress', picks_made: 0, total_picks: 7, round: 1, pick_in_round: 1, picks_in_round: 4,
  on_clock_team_id: 'A', upcoming_team_ids: ['A', 'B', 'CHAMP', 'C', 'C', 'B', 'A'], ...over,
});

describe('draftOrder', () => {
  it('counts picks until a team is on the clock', () => {
    expect(picksUntilTurn(clock(), 'A')).toBe(0);
    expect(picksUntilTurn(clock(), 'CHAMP')).toBe(2);
    expect(picksUntilTurn(clock(), 'C')).toBe(3);
  });

  it('returns null when the team has no picks left or the draft is not running', () => {
    const later = clock({ picks_made: 3, on_clock_team_id: 'C', upcoming_team_ids: ['C', 'C', 'B', 'A'] });
    expect(picksUntilTurn(later, 'CHAMP')).toBeNull();
    expect(picksUntilTurn(later, 'A')).toBe(3);
    expect(picksUntilTurn(clock({ status: 'scheduled' }), 'A')).toBeNull();
    expect(picksUntilTurn(null, 'A')).toBeNull();
  });

  it('sorts teams by draw order with outsiders last', () => {
    const teams = [{ id: 'X' }, { id: 'C' }, { id: 'A' }, { id: 'B' }];
    expect(sortByDraftOrder(teams, ['A', 'B', 'C']).map(t => t.id)).toEqual(['A', 'B', 'C', 'X']);
  });
});
