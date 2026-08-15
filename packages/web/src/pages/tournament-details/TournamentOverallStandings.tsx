import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Paper, Typography, Table, TableBody, TableCell, TableHead, TableRow,
  CircularProgress, Chip, ToggleButton, ToggleButtonGroup, Stack,
} from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import { effectiveScoringType, computeStrokesOnHole } from '@saps-golf/core';
import { useSupabase } from '../../contexts/SupabaseContext';

interface RoundLite {
  id: string;
  name?: string;
  round_number: number;
  scoring_type?: string | null;
  counts_toward_overall?: boolean;
}
interface TeamLite { id: string; name: string; }

interface Props {
  tournamentId: string;
  tournamentScoringType?: string;
  rounds: RoundLite[];
  teams: TeamLite[];
}

interface FieldPlayer {
  player_id: string;
  player_name: string;
  team_id: string | null;
  course_handicap: number | null;
  hole_scores: Record<string, number> | null;
}
interface FieldHole { hole_number: number; stroke_index: number; }
interface RoundField { holes: FieldHole[]; players: FieldPlayer[]; effType: string; }

const TEAM_FORMATS = new Set(['best_3_of_4_net', 'best_ball_2']);

/** Net for one player on one hole (gross − allocated strokes), or null if unscored. */
function playerHoleNet(p: FieldPlayer, h: FieldHole): number | null {
  const g = p.hole_scores?.[h.hole_number];
  if (g == null) return null;
  return Number(g) - computeStrokesOnHole(p.course_handicap ?? 0, h.stroke_index);
}

/**
 * Live team net for a round, computed from entered holes (NOT submit-gated):
 *  - best_3_of_4_net: per hole, sum the team's nets minus the worst (best 3 of 4),
 *    counting holes where ≥2 members have scored — mirrors get_b3o4_leaderboard.
 *  - best_ball_2: per hole, the lowest member net.
 * Returns null when no holes are computable yet.
 */
function computeTeamNet(effType: string, holes: FieldHole[], members: FieldPlayer[]): number | null {
  let total = 0;
  let any = false;
  for (const h of holes) {
    const nets = members.map(m => playerHoleNet(m, h)).filter((n): n is number => n != null);
    if (effType === 'best_3_of_4_net') {
      if (nets.length >= 2) {
        total += nets.reduce((a, b) => a + b, 0) - Math.max(...nets);
        any = true;
      }
    } else if (effType === 'best_ball_2') {
      if (nets.length >= 1) {
        total += Math.min(...nets);
        any = true;
      }
    }
  }
  return any ? total : null;
}

interface IndivRoundStat { name: string; gross: number | null; net: number | null; }

function extractIndivStats(field: RoundField): Record<string, IndivRoundStat> {
  const out: Record<string, IndivRoundStat> = {};
  field.players.forEach(p => {
    let gross = 0, strokes = 0, thru = 0;
    for (const h of field.holes) {
      const g = p.hole_scores?.[h.hole_number];
      if (g == null) continue;
      gross += Number(g);
      strokes += computeStrokesOnHole(p.course_handicap ?? 0, h.stroke_index);
      thru += 1;
    }
    out[p.player_id] = {
      name: p.player_name ?? 'Unknown',
      gross: thru > 0 ? gross : null,
      net: thru > 0 ? gross - strokes : null,
    };
  });
  return out;
}

export default function TournamentOverallStandings({
  tournamentId, tournamentScoringType, rounds, teams,
}: Props) {
  const supabase = useSupabase();
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'team' | 'individual'>('team');
  const [indivSort, setIndivSort] = useState<'gross' | 'net'>('net');
  // null = sort by overall total; a round id = sort by that round's score
  const [sortRound, setSortRound] = useState<string | null>(null);
  // null = all players; 1 = groups 1-2; 2 = groups 3-4
  const [bucket, setBucket] = useState<1 | 2 | null>(null);
  const [fieldByRound, setFieldByRound] = useState<Record<string, RoundField>>({});
  // player_id → ghost_for_team_id (secondary team the player also scores for)
  const [ghostMap, setGhostMap] = useState<Record<string, string>>({});
  // player_id → bucket (1 or 2) based on tee-time order in the first round
  const [bucketMap, setBucketMap] = useState<Record<string, 1 | 2>>({});

  const countingRounds = useMemo(
    () => [...rounds]
      .filter(r => (r.counts_toward_overall ?? true))
      .sort((a, b) => a.round_number - b.round_number),
    [rounds],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const map: Record<string, RoundField> = {};

      // Fetch ghost mappings, draft buckets, and round field scores in parallel
      const [ghostResult, bucketResult, ...roundResults] = await Promise.all([
        tournamentId
          ? supabase
              .from('tournament_players')
              .select('player_id, ghost_for_team_id')
              .eq('tournament_id', tournamentId)
              .not('ghost_for_team_id', 'is', null)
          : Promise.resolve({ data: [] }),
        // Get draft bucket per player: captain/A → Bucket 1, B/C → Bucket 2
        // Wrapped in try/catch so a missing draft never breaks the whole load.
        (async () => {
          try {
            if (!tournamentId) return { data: [] };
            const { data: drafts } = await (supabase as any)
              .from('tournament_drafts')
              .select('id')
              .eq('tournament_id', tournamentId)
              .limit(1);
            const draftId = (drafts as any[])?.[0]?.id;
            if (!draftId) return { data: [] };
            return await (supabase as any)
              .from('tournament_draft_players')
              .select('player_id, bucket')
              .eq('draft_id', draftId);
          } catch {
            return { data: [] };
          }
        })(),
        ...countingRounds.map(async (r) => {
          const effType = effectiveScoringType(r, tournamentScoringType);
          const { data } = await (supabase as any).rpc('get_round_field_scores', { p_round_id: r.id });
          return { roundId: r.id, effType, data };
        }),
      ]);

      const newGhostMap: Record<string, string> = {};
      for (const row of (ghostResult as any).data ?? []) {
        if (row.ghost_for_team_id) newGhostMap[row.player_id] = row.ghost_for_team_id;
      }

      // Derive bucket from draft tier: captain/A → Bucket 1 (picks 1 & 2), B/C → Bucket 2 (picks 3 & 4)
      const newBucketMap: Record<string, 1 | 2> = {};
      for (const row of ((bucketResult as any).data ?? [])) {
        newBucketMap[row.player_id] = (row.bucket === 'captain' || row.bucket === 'A') ? 1 : 2;
      }

      for (const result of roundResults as any[]) {
        map[result.roundId] = {
          holes: result.data?.holes ?? [],
          players: result.data?.players ?? [],
          effType: result.effType,
        };
      }

      setGhostMap(newGhostMap);
      setBucketMap(newBucketMap);
      setFieldByRound(map);
    } catch (e) {
      console.error('Error loading overall standings:', e);
    } finally {
      setLoading(false);
    }
  }, [countingRounds, tournamentScoringType, tournamentId, supabase]);

  useEffect(() => { load(); }, [load]);

  const unsupported = useMemo(
    () => countingRounds
      .filter(r => teams.length > 0 && !TEAM_FORMATS.has(fieldByRound[r.id]?.effType ?? ''))
      .map(r => r.name?.trim() || `Round ${r.round_number}`),
    [countingRounds, fieldByRound, teams.length],
  );

  // ── Team standings: cumulative team net across counting rounds ────────────────
  const teamStandings = useMemo(() => {
    const rows = teams.map(team => {
      let total = 0, counted = 0;
      const perRound: Record<string, number | null> = {};
      countingRounds.forEach(r => {
        const field = fieldByRound[r.id];
        let net: number | null = null;
        if (field && TEAM_FORMATS.has(field.effType)) {
          // Build member list: primary team members + ghost players whose secondary team is this team
          const members = field.players.filter(
            p => p.team_id === team.id || ghostMap[p.player_id] === team.id,
          );
          net = members.length ? computeTeamNet(field.effType, field.holes, members) : null;
        }
        perRound[r.id] = net;
        if (net != null) { total += net; counted += 1; }
      });
      return { key: team.id, name: team.name, perRound, total: counted > 0 ? total : null, counted };
    });
    return rankByTotal(rows);
  }, [teams, countingRounds, fieldByRound, ghostMap]);

  // ── Individual standings: cumulative gross + net across counting rounds ───────
  const indivStandings = useMemo(() => {
    const statsByRound: Record<string, Record<string, IndivRoundStat>> = {};
    countingRounds.forEach(r => {
      if (fieldByRound[r.id]) statsByRound[r.id] = extractIndivStats(fieldByRound[r.id]);
    });
    const names: Record<string, string> = {};
    const ids = new Set<string>();
    countingRounds.forEach(r => Object.entries(statsByRound[r.id] ?? {}).forEach(([pid, s]) => {
      ids.add(pid); names[pid] = s.name;
    }));
    const rows = [...ids]
      .filter(pid => bucket == null || bucketMap[pid] === bucket)
      .map(pid => {
        let grossTotal = 0, netTotal = 0, counted = 0;
        const perRoundGross: Record<string, number | null> = {};
        const perRoundNet: Record<string, number | null> = {};
        countingRounds.forEach(r => {
          const s = statsByRound[r.id]?.[pid];
          perRoundGross[r.id] = s?.gross ?? null;
          perRoundNet[r.id] = s?.net ?? null;
          if (s && s.gross != null && s.net != null) { grossTotal += s.gross; netTotal += s.net; counted += 1; }
        });
        // Determine the sort key: per-round if sortRound is set, otherwise total
        let sortValue: number | null;
        if (sortRound) {
          sortValue = indivSort === 'gross' ? (perRoundGross[sortRound] ?? null) : (perRoundNet[sortRound] ?? null);
        } else {
          sortValue = counted > 0 ? (indivSort === 'gross' ? grossTotal : netTotal) : null;
        }
        return {
          key: pid, name: names[pid], perRoundGross, perRoundNet, counted,
          total: sortValue,
          grossTotal: counted > 0 ? grossTotal : null,
          netTotal: counted > 0 ? netTotal : null,
          bucket: bucketMap[pid] ?? null,
        };
      });
    return rankByTotal(rows);
  }, [countingRounds, fieldByRound, indivSort, bucket, bucketMap, sortRound]);

  if (countingRounds.length === 0) return null;
  if (teams.length === 0 && indivStandings.length === 0 && !loading) return null;

  const showTeam = teams.length > 0;
  const showingIndividual = !showTeam || view === 'individual';

  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 3 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <EmojiEventsIcon fontSize="small" /> Overall Standings
        </Typography>
        <Stack direction="row" gap={1} flexWrap="wrap">
          {showTeam && (
            <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => v && setView(v)}>
              <ToggleButton value="team">Team</ToggleButton>
              <ToggleButton value="individual">Individual</ToggleButton>
            </ToggleButtonGroup>
          )}
          {showingIndividual && (
            <ToggleButtonGroup size="small" exclusive value={indivSort} onChange={(_, v) => v && setIndivSort(v)}>
              <ToggleButton value="gross">Low Gross</ToggleButton>
              <ToggleButton value="net">Low Net</ToggleButton>
            </ToggleButtonGroup>
          )}
          {showingIndividual && Object.keys(bucketMap).length > 0 && (
            <ToggleButtonGroup
              size="small"
              exclusive
              value={bucket ?? 'all'}
              onChange={(_, v) => setBucket(v === 'all' ? null : Number(v) as 1 | 2)}
            >
              <ToggleButton value="all">All</ToggleButton>
              <ToggleButton value={1}>Buckets 1 &amp; 2</ToggleButton>
              <ToggleButton value={2}>Buckets 3 &amp; 4</ToggleButton>
            </ToggleButtonGroup>
          )}
        </Stack>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, mb: 1.5 }}>
        Across the {countingRounds.length} counting round{countingRounds.length === 1 ? '' : 's'} — lowest total wins.
        {showTeam && view === 'team' && unsupported.length > 0
          && ` (Skipped: ${unsupported.join(', ')} — team format not yet aggregated.)`}
      </Typography>

      {loading ? (
        <Box sx={{ py: 3, textAlign: 'center' }}><CircularProgress size={22} /></Box>
      ) : showingIndividual ? (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Pos</TableCell>
                <TableCell>Player</TableCell>
                {countingRounds.map(r => {
                  const label = r.name?.trim() || `Day ${r.round_number}`;
                  const active = sortRound === r.id;
                  return (
                    <TableCell
                      key={r.id}
                      align="center"
                      onClick={() => setSortRound(active ? null : r.id)}
                      sx={{
                        cursor: 'pointer',
                        userSelect: 'none',
                        fontWeight: active ? 700 : 400,
                        color: active ? 'primary.main' : 'inherit',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {label}{active ? ' ▲' : ''}
                    </TableCell>
                  );
                })}
                <TableCell
                  align="center"
                  onClick={() => setSortRound(null)}
                  sx={{
                    cursor: 'pointer',
                    userSelect: 'none',
                    fontWeight: sortRound == null && indivSort === 'gross' ? 700 : 400,
                  }}
                >
                  Gross
                </TableCell>
                <TableCell
                  align="center"
                  onClick={() => setSortRound(null)}
                  sx={{
                    cursor: 'pointer',
                    userSelect: 'none',
                    fontWeight: sortRound == null && indivSort === 'net' ? 700 : 400,
                  }}
                >
                  Net
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {indivStandings.map(row => {
                const r = row as any;
                return (
                  <TableRow key={row.key} hover selected={row.pos === 1}>
                    <TableCell sx={{ fontWeight: row.pos === 1 ? 700 : 400 }}>
                      {row.pos == null ? '—' : `${row.tied ? 'T' : ''}${row.pos}`}
                    </TableCell>
                    <TableCell>{row.name}</TableCell>
                    {countingRounds.map(round => {
                      const gross = r.perRoundGross[round.id];
                      const net = r.perRoundNet[round.id];
                      const active = sortRound === round.id;
                      const val = indivSort === 'gross' ? gross : net;
                      return (
                        <TableCell key={round.id} align="center" sx={{ color: active ? 'inherit' : 'text.secondary' }}>
                          {active && val != null
                            ? <Chip size="small" color={row.pos === 1 ? 'success' : 'default'} label={val} />
                            : val != null
                              ? `${gross ?? '—'} / ${net ?? '—'}`
                              : '—'}
                        </TableCell>
                      );
                    })}
                    <TableCell align="center" sx={{ fontWeight: sortRound == null && indivSort === 'gross' ? 700 : 400 }}>
                      {r.grossTotal != null
                        ? (sortRound == null && indivSort === 'gross'
                            ? <Chip size="small" color={row.pos === 1 ? 'success' : 'default'} label={r.grossTotal} />
                            : r.grossTotal)
                        : '—'}
                    </TableCell>
                    <TableCell align="center" sx={{ fontWeight: sortRound == null && indivSort === 'net' ? 700 : 400 }}>
                      {r.netTotal != null
                        ? (sortRound == null && indivSort === 'net'
                            ? <Chip size="small" color={row.pos === 1 ? 'success' : 'default'} label={r.netTotal} />
                            : r.netTotal)
                        : '—'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          {sortRound && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
              Sorted by {indivSort === 'gross' ? 'gross' : 'net'} score for {countingRounds.find(r => r.id === sortRound)?.name?.trim() || 'this round'} only. Click Gross/Net columns to sort by overall total.
            </Typography>
          )}
        </Box>
      ) : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Pos</TableCell>
                <TableCell>Team</TableCell>
                {countingRounds.map(r => (
                  <TableCell key={r.id} align="center">{r.name?.trim() || `R${r.round_number}`}</TableCell>
                ))}
                <TableCell align="center"><strong>Total</strong></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {teamStandings.map(row => (
                <TableRow key={row.key} hover selected={row.pos === 1}>
                  <TableCell sx={{ fontWeight: row.pos === 1 ? 700 : 400 }}>
                    {row.pos == null ? '—' : `${row.tied ? 'T' : ''}${row.pos}`}
                  </TableCell>
                  <TableCell>{row.name}</TableCell>
                  {countingRounds.map(r => (
                    <TableCell key={r.id} align="center" sx={{ color: 'text.secondary' }}>
                      {row.perRound[r.id] != null ? row.perRound[r.id] : '—'}
                    </TableCell>
                  ))}
                  <TableCell align="center">
                    {row.total != null
                      ? <Chip size="small" color={row.pos === 1 ? 'success' : 'default'} label={row.total} />
                      : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Paper>
  );
}

// Rank rows by (most rounds counted, then lowest total) and assign tie-aware positions.
function rankByTotal<T extends { total: number | null; counted: number; name: string }>(rows: T[]) {
  const sorted = [...rows].sort((a, b) => {
    if (a.counted !== b.counted) return b.counted - a.counted;
    if (a.total == null && b.total == null) return a.name.localeCompare(b.name);
    if (a.total == null) return 1;
    if (b.total == null) return -1;
    return a.total - b.total || a.name.localeCompare(b.name);
  });
  let lastKey = '';
  let lastPos = 0;
  return sorted.map((row, idx) => {
    const key = `${row.counted}:${row.total}`;
    const pos = row.total == null ? null : (key === lastKey ? lastPos : idx + 1);
    if (row.total != null) { lastKey = key; lastPos = pos!; }
    const tied = pos != null && sorted.filter(r => `${r.counted}:${r.total}` === key).length > 1;
    return { ...row, pos, tied };
  });
}
