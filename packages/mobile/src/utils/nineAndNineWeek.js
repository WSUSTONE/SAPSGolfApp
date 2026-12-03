'use strict';

// Shapes a finalized 9 and 9 week (player_round_entries rows written by
// finalize_nine_and_nine_week, plus nine_and_nine_team_week_totals) into what
// the dashboard card shows. Places and points come straight from finalize;
// nothing is recomputed here.

function num(v) {
  return v == null ? null : Number(v);
}

function byPlace(a, b) {
  return (a.place ?? 99) - (b.place ?? 99)
    || (a.net ?? 999) - (b.net ?? 999)
    || String(a.name).localeCompare(String(b.name));
}

/**
 * @param {Array} entries rows: { player_id, status, net_score, match_points,
 *   division_place, division_points, weekly_score, players: { name },
 *   season_divisions: { division_number } }
 * @param {string} playerId the signed-in player
 * @param {Array} teamTotals rows: { team_id, team_total, entries }
 * @param {Object} teamNames team_id -> name
 * @param {string|null} myTeamId
 */
function buildWeekSummary(entries, playerId, teamTotals = [], teamNames = {}, myTeamId = null) {
  const rows = (entries || []).map((e) => ({
    playerId: e.player_id,
    name: e.players?.name || 'Player',
    status: e.status,
    division: e.season_divisions?.division_number ?? null,
    place: e.division_place ?? null,
    net: num(e.net_score),
    matchPoints: num(e.match_points),
    divisionPoints: num(e.division_points),
    weeklyScore: num(e.weekly_score),
  }));

  const me = rows.find((r) => r.playerId === playerId) || null;
  const division = me?.division ?? null;
  const standings = division == null ? [] : rows.filter((r) => r.division === division).sort(byPlace);

  const teams = (teamTotals || [])
    .map((t) => ({
      teamId: t.team_id,
      name: teamNames[t.team_id] || 'Team',
      total: num(t.team_total) ?? 0,
      isMine: t.team_id === myTeamId,
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

  // Teams tied on total share a rank, like the money places.
  let rank = 0;
  teams.forEach((t, i) => {
    if (i === 0 || t.total !== teams[i - 1].total) rank = i + 1;
    t.rank = rank;
  });

  return { me, division, standings, teams };
}

function formatPoints(v) {
  if (v == null) return '–';
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

// Season standings: highest total first; equal totals share a place and the
// next place skips (1, 2, 2, 4).
function rankByTotal(rows) {
  const sorted = [...(rows || [])].sort((a, b) => Number(b.total_score) - Number(a.total_score));
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || Number(r.total_score) !== Number(sorted[i - 1].total_score)) rank = i + 1;
    return { ...r, rank };
  });
}

// Live division board: players with scores by net to par (more holes first
// on a tie), then not started, then forfeits. Equal net to par shares a place.
function rankDivisionBoard(rows) {
  const group = (r) => (r.status === 'forfeit' ? 2 : r.thru > 0 ? 0 : 1);
  const sorted = [...(rows || [])].sort((a, b) =>
    group(a) - group(b)
    || Number(a.net_to_par ?? 0) - Number(b.net_to_par ?? 0)
    || b.thru - a.thru
    || String(a.player_name).localeCompare(String(b.player_name)));
  let pos = 0;
  return sorted.map((r, i) => {
    if (group(r) !== 0) return { ...r, pos: null };
    if (i === 0 || Number(r.net_to_par) !== Number(sorted[i - 1].net_to_par)) pos = i + 1;
    return { ...r, pos };
  });
}

function formatToPar(v) {
  if (v == null) return '–';
  const n = Number(v);
  if (n === 0) return 'E';
  return n > 0 ? `+${n}` : String(n);
}

module.exports = { buildWeekSummary, formatPoints, rankByTotal, rankDivisionBoard, formatToPar };
