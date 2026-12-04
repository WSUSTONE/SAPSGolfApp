// Season draft pick order. The order itself comes from the database
// (draft_order_team_ids: drafting teams only, champion team excluded), the same
// order make_draft_pick enforces. Mobile keeps a copy in src/utils/draftOrder.js.

export interface DraftClock {
  status: string;
  snake_direction: 'forward' | 'reverse' | string;
  current_pick_index: number;
  team_count: number;
}

/** Drafting teams in round-1 order, trimmed to the draft's team count. */
export function draftingOrder(orderIds: string[] | null | undefined, teamCount: number): string[] {
  const ids = orderIds || [];
  return teamCount > 0 ? ids.slice(0, teamCount) : ids;
}

/** The team on the clock, or null when the draft isn't in progress. */
export function teamOnClock(order: string[], draft: DraftClock): string | null {
  if (draft.status !== 'in_progress' || order.length === 0) return null;
  const slot = draft.snake_direction === 'forward'
    ? draft.current_pick_index
    : order.length - 1 - draft.current_pick_index;
  return order[slot] ?? null;
}

/**
 * Picks before this team is on the clock in the current round: 0 = on the clock,
 * null = not a drafting team, draft not in progress, or its turn this round has passed.
 */
export function picksUntilTurn(order: string[], draft: DraftClock, teamId: string | null | undefined): number | null {
  if (!teamId || draft.status !== 'in_progress') return null;
  const index = order.indexOf(teamId);
  if (index < 0) return null;
  const slot = draft.snake_direction === 'forward' ? index : order.length - 1 - index;
  const diff = slot - draft.current_pick_index;
  return diff >= 0 ? diff : null;
}

/** Teams sorted by pick order; teams outside it (the champion team) go last. */
export function sortByDraftOrder<T extends { id: string }>(teams: T[], order: string[]): T[] {
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  return [...teams].sort((a, b) => rank(a.id) - rank(b.id));
}
