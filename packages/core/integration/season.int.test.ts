// A season, end to end: schedule (admin, via MatchesService), player matches
// (true-up), players entering hole scores and completing matches from their own
// sessions (ScoreService), points checked against core's scoring functions,
// team standings checked against an independent best-4 calculation, absences,
// and the 9 and 9 point rules, weekly sync/finalize and season finalize.

import { ServiceFactory } from '../src/services/serviceFactory';
import { calculateHolePoints, calculateNetScore, calculateTotalPoints, getStrokeCountsPerHole } from '../src/utils/scoreCalculations';
import { createUser, service, tag, rpcOk, refused, TestUser } from './helpers';

const TEAMS = 4;
const COURSE = '938abb24-8b03-4104-956f-47f5958d4ecf'; // Heron Lakes - Great Blue (2026), from the seed

interface PlayerMatch {
  id: string;
  match_id: string;
  player_id: string;
  opponent_id: string;
  position: number;
  nine_played: 'front' | 'back';
  player_tee_id: string;
  player_handicap: number | null;
  opponent_handicap: number | null;
}

/** A league with teams of six (positions by index), tee mappings and a schedule. */
async function setUpSeason(label: string, scoringVersion: 'classic' | 'nine_and_nine') {
  const admin = await createUser(`${label} Admin`, 40, { admin: true, active: false });
  const players: TestUser[] = [];
  for (let i = 0; i < TEAMS * 6; i++) {
    players.push(await createUser(`${label} Player ${i + 1}`, 4 + i * 0.7, { active: false }));
  }

  const { data: season, error } = await service
    .from('seasons')
    .insert({
      name: tag(`Integration ${label}`),
      start_date: '2041-04-01',
      end_date: '2041-08-05',
      is_active: false,
      scoring_version: scoringVersion,
    })
    .select('id, start_date')
    .single();
  if (error) throw error;

  // Teams: snake the 24 players by index so teams are balanced; position by index.
  const teams: { id: string; name: string }[] = [];
  for (let t = 0; t < TEAMS; t++) {
    const { data, error: tErr } = await service
      .from('teams')
      .insert({ season_id: season.id, name: tag(`${label} Team ${t + 1}`), created_at: new Date(Date.now() + t * 1000).toISOString() })
      .select('id, name')
      .single();
    if (tErr) throw tErr;
    teams.push(data);
  }
  const rosters: Record<string, TestUser[]> = {};
  players.forEach((p, i) => {
    const round = Math.floor(i / TEAMS);
    const slot = round % 2 === 0 ? i % TEAMS : TEAMS - 1 - (i % TEAMS);
    (rosters[teams[slot].id] ||= []).push(p);
  });
  for (const team of teams) {
    const rows = rosters[team.id].map((p, k) => ({ team_id: team.id, player_id: p.playerId, position: k + 1 }));
    const { error: rErr } = await service.from('team_players').insert(rows);
    if (rErr) throw rErr;
  }

  // Tee mappings: one tee per position group (1-3), tees that have hole data.
  const { data: tees } = await service.from('course_data').select('tee_id').eq('course_id', COURSE);
  const teeIds = Array.from(new Set((tees || []).map((t) => t.tee_id))).slice(0, 3);
  if (teeIds.length === 0) throw new Error('seed course has no hole data');
  const mappings = [1, 2, 3].map((g) => ({ season_id: season.id, course_id: COURSE, tee_id: teeIds[(g - 1) % teeIds.length], position_group: g }));
  const { error: mErr } = await service.from('season_tee_mappings').insert(mappings);
  if (mErr) throw mErr;

  return { admin, players, season, teams, rosters };
}

const user = (players: TestUser[], playerId: string) => players.find((p) => p.playerId === playerId)!;

/** Deterministic, varied hole scores: par - 1 .. par + 2. */
function scoreFor(seed: string, hole: number, par: number): number {
  let h = 0;
  for (const c of `${seed}:${hole}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return par - 1 + (h % 4);
}

/** Expected totals the way the web scorecard computes them (useScoreManagement). */
function expectedTotals(pm: PlayerMatch, holes: { par: number; stroke_index: number }[], p: number[], o: number[], lowNetBonus: boolean) {
  const pH = pm.player_handicap ?? 0;
  const oH = pm.opponent_handicap ?? 0;
  const sis = holes.map((h) => h.stroke_index);
  const pStrokes = pH > 0 ? getStrokeCountsPerHole(pH, oH, sis, pm.nine_played) : new Map<number, number>();
  const oStrokes = oH > 0 ? getStrokeCountsPerHole(oH, pH, sis, pm.nine_played) : new Map<number, number>();
  let pMatchNet = 0;
  let oMatchNet = 0;
  const holePoints = holes.map((_, i) => {
    const pn = calculateNetScore(p[i], pStrokes.get(i + 1) || 0);
    const on = calculateNetScore(o[i], oStrokes.get(i + 1) || 0);
    pMatchNet += pn;
    oMatchNet += on;
    return calculateHolePoints(pn, on);
  });
  const pGross = p.reduce((a, b) => a + b, 0);
  const oGross = o.reduce((a, b) => a + b, 0);
  return {
    pGross,
    oGross,
    pNet: pGross - pH,
    oNet: oGross - oH,
    classic: calculateTotalPoints(holePoints, pMatchNet, oMatchNet, true),
    holesOnly: calculateTotalPoints(holePoints, pMatchNet, oMatchNet, false),
  };
}

async function holesFor(pm: PlayerMatch) {
  const { data } = await service
    .from('course_data')
    .select('hole_number, par, stroke_index')
    .eq('course_id', COURSE)
    .eq('tee_id', pm.player_tee_id)
    .order('hole_number');
  const nine = (data || []).filter((h) => (pm.nine_played === 'back' ? h.hole_number > 9 : h.hole_number <= 9));
  if (nine.length !== 9) throw new Error(`tee ${pm.player_tee_id} has ${nine.length} holes for the ${pm.nine_played} nine`);
  return nine;
}

/** Independent team standings: per match, each team's best 4 individual totals; the higher total wins. */
async function expectedStandings(seasonId: string, rosters: Record<string, TestUser[]>) {
  const teamOf = (playerId: string) => Object.keys(rosters).find((t) => rosters[t].some((p) => p.playerId === playerId))!;
  const { data: matches } = await service.from('matches').select('id').eq('season_id', seasonId).eq('status', 'completed');
  const totals: Record<string, { points: number; wins: number }> = {};
  for (const m of matches || []) {
    const { data: pms } = await service.from('player_matches').select('player_id, opponent_id, points, opponent_points').eq('match_id', m.id);
    const byTeam: Record<string, number[]> = {};
    for (const pm of pms || []) {
      (byTeam[teamOf(pm.player_id)] ||= []).push(Number(pm.points));
      (byTeam[teamOf(pm.opponent_id)] ||= []).push(Number(pm.opponent_points));
    }
    const scores = Object.entries(byTeam).map(([team, pts]) => [team, pts.sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0)] as const);
    for (const [team, score] of scores) {
      totals[team] ||= { points: 0, wins: 0 };
      totals[team].points += score;
      if (scores.every(([other, s]) => other === team || score > s)) totals[team].wins += 1;
    }
  }
  return totals;
}

function describeSeason(scoringVersion: 'classic' | 'nine_and_nine') {
  const nineAndNine = scoringVersion === 'nine_and_nine';
  const label = nineAndNine ? '9and9' : 'Classic';

  describe(`${label} season`, () => {
    let ctx: Awaited<ReturnType<typeof setUpSeason>>;
    let member: TestUser;
    const playerMatches: Record<number, PlayerMatch[]> = {};

    beforeAll(async () => {
      ctx = await setUpSeason(label, scoringVersion);
      member = ctx.players[ctx.players.length - 1];
    });

    const matchesAs = (u: TestUser) => ServiceFactory.create(u.client as any).getMatchesService() as any;
    const scoresAs = (u: TestUser) => ServiceFactory.create(u.client as any).getScoreService();

    it('only an admin can create matches', async () => {
      expect(await refused(member.client, 'create_team_match', {
        p_home_team_id: ctx.teams[0].id, p_away_team_id: ctx.teams[1].id, p_date: '2041-04-01',
        p_course_id: COURSE, p_course: '', p_week_number: 1, p_season_id: ctx.season.id, p_status: 'scheduled',
      })).toBe(true);
      const { data } = await service.from('matches').select('id').eq('season_id', ctx.season.id);
      expect(data).toHaveLength(0);
    });

    it('the admin generates a round-robin schedule', async () => {
      const res = await matchesAs(ctx.admin).generateSchedule(ctx.season, ctx.teams, { selectedCourseIds: [COURSE] });
      expect(res.error).toBeUndefined();
      const { data } = await service.from('matches').select('id, week_number, home_team_id, away_team_id').eq('season_id', ctx.season.id);
      // 4 teams: 3 weeks of 2 matches, every pair once.
      const pairs = new Set((data || []).map((m) => [m.home_team_id, m.away_team_id].sort().join('|')));
      expect(pairs.size).toBe(6);
      const weeks = new Set((data || []).filter((m) => m.week_number <= 3).map((m) => m.week_number));
      expect(weeks).toEqual(new Set([1, 2, 3]));
    });

    it('true-up builds six player matches per match, with tees and handicaps', async () => {
      const { data: week1 } = await service.from('matches').select('id').eq('season_id', ctx.season.id).in('week_number', [1, 2]);
      for (const m of week1 || []) {
        const res = await matchesAs(ctx.admin).trueUpPlayerMatches(m.id);
        expect(res.error).toBeUndefined();
      }
      for (const week of [1, 2]) {
        const { data: ms } = await service.from('matches').select('id').eq('season_id', ctx.season.id).eq('week_number', week);
        const { data: pms } = await service
          .from('player_matches')
          .select('id, match_id, player_id, opponent_id, position, nine_played, player_tee_id, player_handicap, opponent_handicap')
          .in('match_id', (ms || []).map((m) => m.id));
        playerMatches[week] = (pms || []) as PlayerMatch[];
        expect(playerMatches[week]).toHaveLength(12);
        for (const pm of playerMatches[week]) {
          expect(pm.player_tee_id).toBeTruthy();
          expect(pm.player_handicap).not.toBeNull();
          expect(pm.opponent_handicap).not.toBeNull();
        }
      }
    });

    it('a player outside the team match cannot enter its scores', async () => {
      // Anyone playing in the same team match may keep score for it (by design);
      // a player from another match may not.
      const pm = playerMatches[1][0];
      const inMatch = new Set(playerMatches[1].filter((x) => x.match_id === pm.match_id).flatMap((x) => [x.player_id, x.opponent_id]));
      const outsider = ctx.players.find((p) => !inMatch.has(p.playerId))!;
      expect(await refused(outsider.client, 'update_player_score', {
        p_player_match_id: pm.id, p_hole_number: 1, p_score: 4, p_is_player: true,
      })).toBe(true);
    });

    it('players enter week 1 hole by hole and complete their matches; points match core scoring', async () => {
      for (const pm of playerMatches[1]) {
        const me = user(ctx.players, pm.player_id);
        const scores = scoresAs(me);
        const holes = await holesFor(pm);
        const p = holes.map((h) => scoreFor(`${pm.id}:p`, h.hole_number, h.par));
        const o = holes.map((h) => scoreFor(`${pm.id}:o`, h.hole_number, h.par));

        // Positional holes 1-9 (back nine hole 10 -> 1), as the apps write them.
        for (let i = 0; i < 9; i++) {
          const a = await scores.updateScore({ matchId: pm.id, holeNumber: (i + 1) as any, score: p[i], isPlayer: true });
          expect(a.success).toBe(true);
          const b = await scores.updateScore({ matchId: pm.id, holeNumber: (i + 1) as any, score: o[i], isPlayer: false });
          expect(b.success).toBe(true);
        }

        const read = await rpcOk(me.client, 'get_player_match_scores', { p_player_match_id: pm.id });
        const row = Array.isArray(read) ? read[0] : read;
        for (let i = 0; i < 9; i++) {
          expect(row[`p_hole${i + 1}`]).toBe(p[i]);
          expect(row[`o_hole${i + 1}`]).toBe(o[i]);
        }

        // The apps send classic points; 9 and 9 seasons drop the low-net bonus in the database.
        const exp = expectedTotals(pm, holes, p, o, true);
        const done = await scores.completeMatch({
          playerMatchId: pm.id,
          playerGrossTotal: exp.pGross, playerNetTotal: exp.pNet,
          opponentGrossTotal: exp.oGross, opponentNetTotal: exp.oNet,
          playerPoints: exp.classic.player1Points, opponentPoints: exp.classic.player2Points,
        });
        expect(done.success).toBe(true);

        const { data: saved } = await service.from('player_matches').select('points, opponent_points, gross_score, status').eq('id', pm.id).single();
        const want = nineAndNine ? exp.holesOnly : exp.classic;
        expect(Number(saved!.points)).toBe(want.player1Points);
        expect(Number(saved!.opponent_points)).toBe(want.player2Points);
        expect(saved!.gross_score).toBe(exp.pGross);
        expect(saved!.status).toBe('completed');
        // Hole points and the bonus always total 9 (classic: 9 + 3).
        expect(want.player1Points + want.player2Points).toBe(nineAndNine ? 9 : 12);
      }

      const { data: ms } = await service.from('matches').select('status').eq('season_id', ctx.season.id).eq('week_number', 1);
      expect(ms!.every((m) => m.status === 'completed')).toBe(true);
    });

    it('team standings: best 4 of 6 per match, matching an independent calculation', async () => {
      const expected = await expectedStandings(ctx.season.id, ctx.rosters);
      const { data: board } = await service.from('team_leaderboard_view').select('team_id, total_points, matches_won, matches_played').eq('season_id', ctx.season.id);
      expect(board).toHaveLength(TEAMS);
      for (const row of board || []) {
        expect(Number(row.total_points)).toBeCloseTo(expected[row.team_id].points, 5);
        expect(Number(row.matches_won)).toBe(expected[row.team_id].wins);
        expect(Number(row.matches_played)).toBe(1);
      }
    });

    it('an absent opponent (marked by an admin): the player gets the forfeit points', async () => {
      const pm = playerMatches[2][0];
      const me = user(ctx.players, pm.player_id);
      // Only an admin can mark someone else absent.
      expect(await refused(me.client, 'mark_player_absent', { p_player_match_id: pm.id, p_is_opponent: true })).toBe(true);
      await rpcOk(ctx.admin.client, 'mark_player_absent', { p_player_match_id: pm.id, p_is_opponent: true });
      const { data: saved } = await service.from('player_matches').select('points, opponent_points, opponent_absent').eq('id', pm.id).single();
      expect(saved!.opponent_absent).toBe(true);
      expect(Number(saved!.points)).toBe(nineAndNine ? 5 : 8);
      expect(Number(saved!.opponent_points)).toBe(0);
    });

    if (nineAndNine) {
      it('weekly sync and finalize are admin only and write team week totals', async () => {
        expect(await refused(member.client, 'sync_nine_and_nine_week', { p_season_id: ctx.season.id, p_week_number: 1 })).toBe(true);
        await rpcOk(ctx.admin.client, 'sync_nine_and_nine_week', { p_season_id: ctx.season.id, p_week_number: 1 });
        expect(await refused(member.client, 'finalize_nine_and_nine_week', { p_season_id: ctx.season.id, p_week_number: 1 })).toBe(true);
        await rpcOk(ctx.admin.client, 'finalize_nine_and_nine_week', { p_season_id: ctx.season.id, p_week_number: 1 });

        const { data: totals } = await service.from('nine_and_nine_team_week_totals').select('team_id, team_total, entries').eq('season_id', ctx.season.id).eq('week_number', 1);
        expect(new Set((totals || []).map((t) => t.team_id))).toEqual(new Set(ctx.teams.map((t) => t.id)));
        for (const t of totals || []) {
          expect(Number(t.team_total)).toBeGreaterThan(0);
        }
        const { data: standings } = await service.from('nine_and_nine_team_season_standings').select('team_id').eq('season_id', ctx.season.id);
        expect(standings).toHaveLength(TEAMS);
      });
    }

    it('season finalize is admin only; recaps and season-end indexes are written', async () => {
      // Recaps cover the season's players; make them active, as in a real season.
      await service.from('players').update({ is_active: true }).in('id', ctx.players.map((p) => p.playerId));
      expect(await refused(member.client, 'finalize_season_complete', { p_season_id: ctx.season.id, p_overwrite: true })).toBe(true);
      const res = await rpcOk(ctx.admin.client, 'finalize_season_complete', { p_season_id: ctx.season.id, p_overwrite: true });
      expect(res.players).toBeGreaterThan(0);

      const { data: snaps } = await service.from('player_index_history').select('player_id').eq('season_id', ctx.season.id).eq('source', 'season_end');
      expect(snaps!.length).toBe(res.players);
      const { data: seasonRow } = await service.from('seasons').select('finalized_at').eq('id', ctx.season.id).single();
      expect(seasonRow!.finalized_at).not.toBeNull();
      await service.from('players').update({ is_active: false }).in('id', ctx.players.map((p) => p.playerId));
    });
  });
}

describeSeason('classic');
describeSeason('nine_and_nine');

export {};
