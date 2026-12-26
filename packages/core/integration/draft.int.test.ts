// Season draft, end to end through DraftService as the apps call it:
// schedule (admin), shuffle, start, captains picking on their own turn from
// their own sessions, refusals, undo, completion and rosters.

import { DraftService } from '../src/services/draftService';
import { createUser, service, tag, refused, ok, TestUser } from './helpers';

const TEAMS = 4;

describe('season draft', () => {
  let admin: TestUser;
  let member: TestUser;
  const players: TestUser[] = [];
  let seasonId: string;
  let draftId: string;

  beforeAll(async () => {
    // The draft pool is every active player: start from nobody active.
    await service.from('players').update({ is_active: false }).neq('id', '00000000-0000-0000-0000-000000000000');

    admin = await createUser('Draft Admin', 30, { admin: true, active: false });
    for (let i = 1; i <= TEAMS * 6; i++) {
      players.push(await createUser(`Draft Player ${i}`, i));
    }
    member = players[TEAMS * 6 - 1];

    const { data, error } = await service
      .from('seasons')
      .insert({ name: tag('Integration Draft'), start_date: '2040-04-02', end_date: '2040-08-06', is_active: false })
      .select('id')
      .single();
    if (error) throw error;
    seasonId = data.id;
  });

  const draftAs = (u: TestUser) => new DraftService(u.client as any);

  async function state(u: TestUser = admin) {
    const r = await draftAs(u).getDraftState(draftId);
    return ok(r, 'getDraftState').data!;
  }

  /** The captain (position 1) of a team, as a TestUser. */
  async function captainOf(teamId: string): Promise<TestUser> {
    const s = await state();
    const team = s.teams.find((t) => t.id === teamId)!;
    const captainId = team.picks.find((p) => p.position_bucket === 1)!.player_id;
    return players.find((p) => p.playerId === captainId)!;
  }

  /** An available player in a position the team still needs. */
  async function playerFor(teamId: string) {
    const s = await state();
    const filled = new Set(s.teams.find((t) => t.id === teamId)!.picks.map((p) => p.position_bucket));
    const pick = s.available_players.find((p) => !filled.has(p.position_bucket));
    if (!pick) throw new Error(`no available player for team ${teamId}`);
    return pick.player_id;
  }

  it('only an admin can schedule; scheduling builds teams, captains and the pool', async () => {
    const asMember = await draftAs(member).scheduleDraft(seasonId, TEAMS as any, new Date());
    expect(asMember.success).toBe(false);

    const res = ok(await draftAs(admin).scheduleDraft(seasonId, TEAMS as any, new Date()), 'scheduleDraft');
    draftId = res.draft_id!;

    const { data: teams } = await service.from('teams').select('id').eq('season_id', seasonId);
    expect(teams).toHaveLength(TEAMS);

    const { data: pool } = await service.from('draft_picks').select('position_bucket').eq('draft_id', draftId).is('team_id', null);
    expect(pool).toHaveLength(TEAMS * 5);
    for (let b = 2; b <= 6; b++) {
      expect(pool!.filter((p) => p.position_bucket === b)).toHaveLength(TEAMS);
    }

    // Captains are the lowest indexes.
    const { data: caps } = await service.from('draft_picks').select('player_id').eq('draft_id', draftId).eq('position_bucket', 1);
    expect(new Set(caps!.map((c) => c.player_id))).toEqual(new Set(players.slice(0, TEAMS).map((p) => p.playerId)));
  });

  it('refuses a second schedule for the same season', async () => {
    const again = await draftAs(admin).scheduleDraft(seasonId, TEAMS as any, new Date());
    expect(again.success).toBe(false);
    const { data: teams } = await service.from('teams').select('id').eq('season_id', seasonId);
    expect(teams).toHaveLength(TEAMS);
  });

  it('only an admin can shuffle and start', async () => {
    expect((await draftAs(member).randomizeTeamOrder(seasonId)).success).toBe(false);
    expect((await draftAs(member).initializeDraft(seasonId, TEAMS as any)).success).toBe(false);
    ok(await draftAs(admin).randomizeTeamOrder(seasonId), 'randomizeTeamOrder');
    ok(await draftAs(admin).initializeDraft(seasonId, TEAMS as any), 'initializeDraft');

    const s = await state();
    expect(s.draft.status).toBe('in_progress');
    expect(s.current_team?.id).toBe(s.draft_order[0]);
    expect(s.clock?.upcoming_team_ids).toHaveLength(TEAMS * 5);
  });

  it('a captain picks for their own team on their turn, and nobody else can', async () => {
    const s = await state();
    const onClock = s.current_team!.id;
    const other = s.draft_order.find((id) => id !== onClock)!;
    const captain = await captainOf(onClock);
    const otherCaptain = await captainOf(other);
    const playerId = await playerFor(onClock);

    // Out of turn, for another team, and a member passing an admin's id.
    expect((await draftAs(otherCaptain).makeDraftPick(draftId, other, playerId, otherCaptain.authId)).success).toBe(false);
    expect((await draftAs(otherCaptain).makeDraftPick(draftId, onClock, playerId, otherCaptain.authId)).success).toBe(false);
    expect((await draftAs(member).makeDraftPick(draftId, onClock, playerId, admin.authId)).success).toBe(false);

    ok(await draftAs(captain).makeDraftPick(draftId, onClock, playerId, captain.authId), 'captain pick');

    const { data: pick } = await service.from('draft_picks').select('team_id, picked_by').eq('draft_id', draftId).eq('player_id', playerId).single();
    expect(pick).toEqual({ team_id: onClock, picked_by: captain.authId });
    const { data: roster } = await service.from('team_players').select('player_id').eq('team_id', onClock).eq('player_id', playerId);
    expect(roster).toHaveLength(1);

    // The player is gone from the pool.
    const next = await state();
    expect(next.available_players.some((p) => p.player_id === playerId)).toBe(false);
    expect(next.current_team!.id).toBe(next.draft_order[1]);
  });

  it('undo is admin only and returns the player to the pool', async () => {
    const before = await state();
    const onClock = before.current_team!.id;
    const captain = await captainOf(onClock);
    const playerId = await playerFor(onClock);
    ok(await draftAs(captain).makeDraftPick(draftId, onClock, playerId, captain.authId), 'pick to undo');

    expect((await draftAs(member).undoLastPick(draftId)).success).toBe(false);
    const undone = ok(await draftAs(admin).undoLastPick(draftId), 'undoLastPick');
    expect(undone.undone_pick?.player_name).toBeTruthy();

    const after = await state();
    expect(after.current_team!.id).toBe(onClock);
    expect(after.available_players.some((p) => p.player_id === playerId)).toBe(true);
    const { data: roster } = await service.from('team_players').select('player_id').eq('team_id', onClock).eq('player_id', playerId);
    expect(roster).toHaveLength(0);
  });

  it('captains finish the draft; every team ends with positions 1-6', async () => {
    for (let guard = 0; guard < TEAMS * 5 + 2; guard++) {
      const s = await state();
      if (s.draft.status !== 'in_progress') break;
      const onClock = s.current_team!.id;
      const captain = await captainOf(onClock);
      ok(await draftAs(captain).makeDraftPick(draftId, onClock, await playerFor(onClock), captain.authId), 'pick');
    }

    const s = await state();
    expect(s.draft.status).toBe('completed');
    expect(s.available_players).toHaveLength(0);

    for (const teamId of s.draft_order) {
      const { data: roster } = await service.from('team_players').select('position').eq('team_id', teamId);
      expect(roster!.map((r) => r.position).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('a finished draft cannot be cancelled', async () => {
    expect((await draftAs(admin).cancelDraft(draftId)).success).toBe(false);
  });
});

export {};
