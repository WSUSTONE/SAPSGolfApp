// Season draft pick order. The database owns the order (draft_pick_sequence /
// get_draft_clock): teams in draw order, snaking over rounds 1-5, each team only
// while it still has picks (a Defending Champions team with one open position
// picks in round 1 only). Mobile keeps a copy in src/utils/draftOrder.js.

export interface DraftClock {
  status: string;
  picks_made: number;
  total_picks: number;
  round: number | null;
  pick_in_round: number | null;
  picks_in_round: number | null;
  on_clock_team_id: string | null;
  /** Every pick still to come, in order; the first is the team on the clock. */
  upcoming_team_ids: string[];
}

/** Picks before this team is on the clock: 0 = on the clock now, null = no picks left. */
export function picksUntilTurn(clock: DraftClock | null | undefined, teamId: string | null | undefined): number | null {
  if (!clock || !teamId || clock.status !== 'in_progress') return null;
  const index = (clock.upcoming_team_ids || []).indexOf(teamId);
  return index < 0 ? null : index;
}

/** Teams sorted by draw order; teams outside it go last. */
export function sortByDraftOrder<T extends { id: string }>(teams: T[], order: string[]): T[] {
  const rank = (id: string) => {
    const i = order.indexOf(id);
    return i < 0 ? order.length : i;
  };
  return [...teams].sort((a, b) => rank(a.id) - rank(b.id));
}
