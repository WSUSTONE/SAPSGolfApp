// Season draft pick order. Copy of @saps-golf/core utils/draftOrder.ts (mobile
// doesn't link core). The order comes from the database (draft_order_team_ids:
// drafting teams only, champion team excluded), the order make_draft_pick enforces.

/** Drafting teams in round-1 order, trimmed to the draft's team count. */
function draftingOrder(orderIds, teamCount) {
  const ids = orderIds || [];
  return teamCount > 0 ? ids.slice(0, teamCount) : ids;
}

/** The team on the clock, or null when the draft isn't in progress. */
function teamOnClock(order, draft) {
  if (!draft || draft.status !== 'in_progress' || order.length === 0) return null;
  const slot = draft.snake_direction === 'forward'
    ? draft.current_pick_index
    : order.length - 1 - draft.current_pick_index;
  return order[slot] ?? null;
}

/** Picks before this team is on the clock this round: 0 = now, null = not this round / not drafting. */
function picksUntilTurn(order, draft, teamId) {
  if (!teamId || !draft || draft.status !== 'in_progress') return null;
  const index = order.indexOf(teamId);
  if (index < 0) return null;
  const slot = draft.snake_direction === 'forward' ? index : order.length - 1 - index;
  const diff = slot - draft.current_pick_index;
  return diff >= 0 ? diff : null;
}

/** Teams sorted by pick order; teams outside it (the champion team) go last. */
function sortByDraftOrder(teams, order) {
  const rank = (id) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  return [...teams].sort((a, b) => rank(a.id) - rank(b.id));
}

module.exports = { draftingOrder, teamOnClock, picksUntilTurn, sortByDraftOrder };
