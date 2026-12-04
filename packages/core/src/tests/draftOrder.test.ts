import { draftingOrder, teamOnClock, picksUntilTurn, sortByDraftOrder } from '../utils/draftOrder';

const order = ['A', 'B', 'C'];
const clock = (over: Partial<{ status: string; snake_direction: string; current_pick_index: number }>) => ({
  status: 'in_progress', snake_direction: 'forward', current_pick_index: 0, team_count: 3, ...over,
});

describe('draftOrder', () => {
  it('trims the order to the drafting team count', () => {
    expect(draftingOrder(['A', 'B', 'C', 'CHAMP'], 3)).toEqual(['A', 'B', 'C']);
    expect(draftingOrder(null, 3)).toEqual([]);
  });

  it('finds the team on the clock in both directions', () => {
    expect(teamOnClock(order, clock({ current_pick_index: 0 }))).toBe('A');
    expect(teamOnClock(order, clock({ current_pick_index: 2 }))).toBe('C');
    expect(teamOnClock(order, clock({ snake_direction: 'reverse', current_pick_index: 0 }))).toBe('C');
    expect(teamOnClock(order, clock({ snake_direction: 'reverse', current_pick_index: 2 }))).toBe('A');
    expect(teamOnClock(order, clock({ status: 'scheduled' }))).toBeNull();
  });

  it('counts picks until a team is on the clock', () => {
    expect(picksUntilTurn(order, clock({ current_pick_index: 0 }), 'A')).toBe(0);
    expect(picksUntilTurn(order, clock({ current_pick_index: 0 }), 'C')).toBe(2);
    expect(picksUntilTurn(order, clock({ current_pick_index: 1 }), 'A')).toBeNull();
    expect(picksUntilTurn(order, clock({ snake_direction: 'reverse', current_pick_index: 0 }), 'C')).toBe(0);
    expect(picksUntilTurn(order, clock({ snake_direction: 'reverse', current_pick_index: 0 }), 'A')).toBe(2);
    // The champion team is never in the order.
    expect(picksUntilTurn(order, clock({}), 'CHAMP')).toBeNull();
  });

  it('sorts teams by pick order with outsiders last', () => {
    const teams = [{ id: 'CHAMP' }, { id: 'C' }, { id: 'A' }, { id: 'B' }];
    expect(sortByDraftOrder(teams, order).map(t => t.id)).toEqual(['A', 'B', 'C', 'CHAMP']);
  });
});
