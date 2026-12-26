// Season draft pick order. Copy of @saps-golf/core utils/draftOrder.ts (mobile
// doesn't link core). The database owns the order (get_draft_clock): teams in
// draw order, snaking over rounds 1-5, each team only while it still has picks.

/** Picks before this team is on the clock: 0 = on the clock now, null = no picks left. */
function picksUntilTurn(clock, teamId) {
  if (!clock || !teamId || clock.status !== 'in_progress') return null;
  const index = (clock.upcoming_team_ids || []).indexOf(teamId);
  return index < 0 ? null : index;
}

/** Teams sorted by draw order; teams outside it go last. */
function sortByDraftOrder(teams, order) {
  const rank = (id) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  return [...teams].sort((a, b) => rank(a.id) - rank(b.id));
}

module.exports = { picksUntilTurn, sortByDraftOrder };
