import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { AppState } from 'react-native';
import { supabase } from '../../config/supabase';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

const ScoringTypeRequiresTeams = (scoringType) =>
  ['combined_net', 'combined_gross', 'best_ball', 'best_ball_2', 'best_ball_4', 'scramble', 'scramble_2', 'scramble_4', 'scramble_6', 'team_cup', 'best_3_of_4', 'best_3_of_4_net', 'stableford_2', 'stableford_4', 'step_away_scramble', 'horse_race'].includes(scoringType);

const INDIVIDUAL_SCORING_TYPES = new Set(['net', 'gross']);

const getOrdinalSuffix = (n, isTied = false) => {
  if (n === undefined || n === null) return '—';
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  const suffix = s[(v - 20) % 10] || s[v] || s[0];
  return (isTied ? 'T' : '') + n + suffix;
};

function TeamRow({ team, position, score, players, styles }) {
  return (
    <View style={[styles.row, position <= 3 && styles.topRow]}>
      <Text style={[styles.cell, styles.posCol, styles.posText]}>
        {getOrdinalSuffix(position)}
      </Text>
      <View style={styles.nameCol}>
        <Text style={styles.nameText}>{team.name}</Text>
        {team.players.length > 0 && (
          <Text style={styles.subText} numberOfLines={2}>
            {team.players
              .map((pid) => players.find((p) => p.player_id === pid)?.player?.name)
              .filter(Boolean)
              .join(', ')}
          </Text>
        )}
      </View>
      <Text style={[styles.cell, styles.scoreCol, styles.totalText]}>
        {score ?? '—'}
      </Text>
    </View>
  );
}

export default function TournamentLeaderboard({
  tournament,
  players = [],
  teams = [],
  rounds = [],
  currentPlayerId,
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [playerScores, setPlayerScores] = useState([]);
  const [teamScores, setTeamScores] = useState([]);
  const [roundTeamIds, setRoundTeamIds] = useState({});
  const [roundFilter, setRoundFilter] = useState('all');
  // true when individual players should be ranked/displayed by gross (B3O4 fallback)
  const [individualUseGross, setIndividualUseGross] = useState(false);
  const [individualSort, setIndividualSort] = useState({ field: 'total', dir: 'asc' });
  const [viewMode, setViewMode] = useState(
    ScoringTypeRequiresTeams(tournament?.scoring_type) ? 'team' : 'individual'
  );
  // best_ball_2 specific — data from get_best_ball_leaderboard RPC
  const [bbTeams, setBbTeams] = useState([]);
  const [bbIndividuals, setBbIndividuals] = useState([]);
  const [bbTeamSort, setBbTeamSort] = useState({ field: 'net', dir: 'asc' });
  const [bbIndividualSort, setBbIndividualSort] = useState({ field: 'net', dir: 'asc' });
  const isBestBall2 = tournament?.scoring_type === 'best_ball_2';
  const initialLoadDone = useRef(false);

  // Use stable primitive keys to avoid re-fetching on every parent re-render
  const tournamentId = tournament?.id;
  const playerIds = players.map((p) => p.player_id).join(',');
  const teamIdsKey = teams.map((t) => t.id).join(',');
  const roundIds = rounds.map((r) => r.id).join(',');

  const fetchScores = useCallback(async () => {
    // Only show full loading spinner on first load; silent refresh after that
    if (!initialLoadDone.current) setLoading(true);
    try {
      // best_ball_2: use dedicated RPC for accurate hole-by-hole best-net calc
      if (isBestBall2) {
        const roundId = roundFilter !== 'all' ? roundFilter : null;
        const { data, error } = await supabase.rpc('get_best_ball_leaderboard', {
          p_tournament_id: tournamentId,
          p_round_id: roundId,
        });
        if (!error && data?.success) {
          setBbTeams(data.teams ?? []);
          setBbIndividuals(data.individuals ?? []);
        }
        return;
      }

      let assignmentMap = {};
      if (tournament?.scoring_type === 'scramble_6' && rounds.length > 0) {
        const roundIds = rounds.map((r) => r.id).filter(Boolean);
        if (roundIds.length > 0) {
          const { data: assignmentRows } = await supabase
            .from('tournament_round_teams')
            .select('round_id, team_id')
            .in('round_id', roundIds);

          (assignmentRows || []).forEach((row) => {
            if (!assignmentMap[row.round_id]) assignmentMap[row.round_id] = [];
            assignmentMap[row.round_id].push(row.team_id);
          });
        }
      }
      setRoundTeamIds(assignmentMap);

      const { data: scoresData, error: scoresError } = await supabase
        .from('tournament_scores')
        .select('*')
        .eq('tournament_id', tournament.id);

      if (scoresError) throw scoresError;
      const scores = scoresData || [];

      // --- Player scores ---
      const playerScoresMap = {};
      players.forEach((player) => {
        if (!player.player) return;
        const team = teams.find((t) => t.id === player.team_id);
        playerScoresMap[player.player_id] = {
          player_id: player.player_id,
          name: player.player.name || 'Unknown Player',
          team_id: player.team_id || null,
          team_name: team?.name || null,
          total_gross: 0,
          total_net: 0,
          round_scores: {},
        };
        rounds.forEach((round) => {
          if (round?.id) {
            playerScoresMap[player.player_id].round_scores[round.id] = {
              gross: null,
              net: null,
              dnf: false,
            };
          }
        });
      });

      scores.forEach((score) => {
        if (!playerScoresMap[score.player_id]) return;
        if (!score.dnf) {
          playerScoresMap[score.player_id].total_gross += score.gross_score || 0;
          playerScoresMap[score.player_id].total_net += score.net_score || 0;
        }
        playerScoresMap[score.player_id].round_scores[score.round_id] = {
          gross: score.gross_score,
          net: score.net_score,
          dnf: score.dnf,
        };
      });

      let sortedPlayerScores = Object.values(playerScoresMap);
      const playerHasScores = (p) =>
        Object.values(p.round_scores).some((rs) => rs.gross !== null || rs.net !== null);

      // For B3O4 net tournaments, net_score per player may not be stored (the B3O4 net is a
      // team-level hole-by-hole computation). Fall back to gross for individual ranking.
      const noNetData = sortedPlayerScores.every((p) => !p.total_net);
      const useGrossSort = tournament.scoring_type === 'gross' ||
        ((tournament.scoring_type === 'best_3_of_4_net' || tournament.scoring_type === 'best_3_of_4') && noNetData);

      sortedPlayerScores.sort((a, b) => {
        const aHas = playerHasScores(a), bHas = playerHasScores(b);
        if (!aHas && !bHas) return 0;
        if (!aHas) return 1;
        if (!bHas) return -1;
        return useGrossSort
          ? a.total_gross - b.total_gross
          : a.total_net - b.total_net;
      });
      sortedPlayerScores = sortedPlayerScores.map((p, i, arr) => {
        if (!playerHasScores(p)) return { ...p, position: null };
        const scoreKey = useGrossSort ? 'total_gross' : 'total_net';
        if (i > 0 && playerHasScores(arr[i - 1]) && arr[i - 1][scoreKey] === p[scoreKey])
          return { ...p, position: arr[i - 1].position };
        return { ...p, position: i + 1 };
      });
      setIndividualUseGross(useGrossSort);
      setPlayerScores(sortedPlayerScores);

      // --- Team scores ---
      if (ScoringTypeRequiresTeams(tournament.scoring_type)) {
        const teamScoresMap = {};
        teams.forEach((team) => {
          teamScoresMap[team.id] = {
            id: team.id,
            name: team.name,
            total_score: 0,
            round_scores: {},
            players: [],
          };
          rounds.forEach((round) => {
            if (round?.id) teamScoresMap[team.id].round_scores[round.id] = null;
          });
        });

        const scoringType = tournament.scoring_type;

        if (scoringType === 'scramble_6') {
          // Scores stored per-team via representative player; use team_id directly
          scores.forEach((score) => {
            const player = players.find((p) => p.player_id === score.player_id);
            const teamId = score.team_id || player?.team_id;
            if (!teamId || !teamScoresMap[teamId]) return;

            const assignedTeamIds = assignmentMap[score.round_id] || [];
            if (assignedTeamIds.length > 0 && !assignedTeamIds.includes(teamId)) {
              return;
            }

            const teamMembers = players.filter((p) => p.team_id === teamId);
            teamScoresMap[teamId].players = teamMembers.map((p) => p.player_id);

            if (!score.dnf) {
              const roundScore = score.gross_score ?? score.net_score ?? 0;
              teamScoresMap[teamId].total_score += roundScore;
              teamScoresMap[teamId].round_scores[score.round_id] = roundScore;
            }
          });
        } else if (scoringType === 'combined_net' || scoringType === 'combined_gross') {
          const playersByTeam = {};
          sortedPlayerScores.forEach((p) => {
            if (!p.team_id) return;
            if (!playersByTeam[p.team_id]) playersByTeam[p.team_id] = [];
            playersByTeam[p.team_id].push(p);
          });
          Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
            const scoreKey = scoringType === 'combined_net' ? 'total_net' : 'total_gross';
            const top4 = teamPlayers
              .filter((p) => p[scoreKey] != null)
              .sort((a, b) => a[scoreKey] - b[scoreKey])
              .slice(0, 4);
            top4.forEach((p) => {
              if (!teamScoresMap[teamId].players.includes(p.player_id))
                teamScoresMap[teamId].players.push(p.player_id);
              teamScoresMap[teamId].total_score += p[scoreKey];
              rounds.forEach((round) => {
                const rs = p.round_scores[round.id];
                if (!rs || rs.dnf) return;
                const val = scoringType === 'combined_net' ? rs.net : rs.gross;
                if (val == null) return;
                teamScoresMap[teamId].round_scores[round.id] =
                  (teamScoresMap[teamId].round_scores[round.id] ?? 0) + val;
              });
            });
          });
        } else if (scoringType === 'best_3_of_4' || scoringType === 'best_3_of_4_net') {
          // Build ghost lookup: player_id → ghost_for_team_id
          const ghostTeamMap = {};
          players.forEach((p) => {
            if (p.ghost_for_team_id) ghostTeamMap[p.player_id] = p.ghost_for_team_id;
          });

          // Build player lists per team (primary + ghost) for display in team rows
          const playersByTeam = {};
          sortedPlayerScores.forEach((p) => {
            if (p.team_id) {
              if (!playersByTeam[p.team_id]) playersByTeam[p.team_id] = [];
              playersByTeam[p.team_id].push(p);
            }
            const ghostTeamId = ghostTeamMap[p.player_id];
            if (ghostTeamId) {
              if (!playersByTeam[ghostTeamId]) playersByTeam[ghostTeamId] = [];
              playersByTeam[ghostTeamId].push(p);
            }
          });
          Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
            if (!teamScoresMap[teamId]) return;
            teamScoresMap[teamId].players = [...new Set(teamPlayers.map((p) => p.player_id))];
          });

          // Use get_b3o4_leaderboard RPC per round — it handles hole-by-hole net, ghosts,
          // and handicap correctly. Skip rounds with an explicit individual scoring override.
          const b3o4Rounds = rounds.filter((r) => {
            const explicit = r?.scoring_type && String(r.scoring_type).trim() !== '' ? r.scoring_type : null;
            return !explicit || !INDIVIDUAL_SCORING_TYPES.has(explicit);
          });
          console.log('[B3O4] rounds total:', rounds.length, 'b3o4Rounds:', b3o4Rounds.length, rounds.map(r => ({ id: r.id, scoring_type: r.scoring_type, name: r.name })));
          console.log('[B3O4] teamScoresMap keys:', Object.keys(teamScoresMap));
          const rpcResults = await Promise.all(
            b3o4Rounds.map((r) =>
              supabase.rpc('get_b3o4_leaderboard', {
                p_tournament_id: tournament.id,
                p_round_id: r.id,
              })
            )
          );
          b3o4Rounds.forEach((round, i) => {
            const rows = rpcResults[i]?.data;
            const err = rpcResults[i]?.error;
            console.log('[B3O4] round', round.name || round.id, 'error:', err, 'rows:', JSON.stringify(rows));
            if (!Array.isArray(rows)) return;
            rows.forEach((row) => {
              if (!teamScoresMap[row.team_id]) return;
              if (row.team_score != null) {
                teamScoresMap[row.team_id].round_scores[round.id] = row.team_score;
              }
            });
          });

          Object.values(teamScoresMap).forEach((t) => {
            t.total_score = Object.values(t.round_scores)
              .filter((s) => s !== null)
              .reduce((sum, s) => sum + s, 0);
          });
        } else if (scoringType === 'best_ball' || scoringType === 'scramble') {
          const playersByTeam = {};
          sortedPlayerScores.forEach((p) => {
            if (!p.team_id) return;
            if (!playersByTeam[p.team_id]) playersByTeam[p.team_id] = [];
            playersByTeam[p.team_id].push(p);
          });
          Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
            const top4 = teamPlayers
              .filter((p) => p.total_net != null)
              .sort((a, b) => a.total_net - b.total_net)
              .slice(0, 4);
            top4.forEach((p) => {
              if (!teamScoresMap[teamId].players.includes(p.player_id))
                teamScoresMap[teamId].players.push(p.player_id);
            });
            rounds.forEach((round) => {
              let best = null;
              top4.forEach((p) => {
                const rs = p.round_scores[round.id];
                if (!rs || rs.dnf) return;
                const val = scoringType === 'best_ball' ? rs.net : rs.gross;
                if (val == null) return;
                if (best === null || val < best) best = val;
              });
              teamScoresMap[teamId].round_scores[round.id] = best;
            });
          });
          Object.values(teamScoresMap).forEach((t) => {
            t.total_score = Object.values(t.round_scores)
              .filter((s) => s !== null)
              .reduce((sum, s) => sum + (s || 0), 0);
          });
        } else if (scoringType === 'best_ball_4' || scoringType === 'scramble_2' || scoringType === 'scramble_4' || scoringType === 'stableford_2' || scoringType === 'stableford_4' || scoringType === 'step_away_scramble' || scoringType === 'horse_race') {
          // Generic team aggregation for other team-based formats
          const playersByTeam = {};
          sortedPlayerScores.forEach((p) => {
            if (!p.team_id) return;
            if (!playersByTeam[p.team_id]) playersByTeam[p.team_id] = [];
            playersByTeam[p.team_id].push(p);
          });
          Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
            teamScoresMap[teamId].players = teamPlayers.map((p) => p.player_id);
            rounds.forEach((round) => {
              const roundScores = teamPlayers
                .map((p) => {
                  const rs = p.round_scores[round.id];
                  if (!rs || rs.dnf) return null;
                  // For stableford, use points; for others, use net (or gross for scramble variants)
                  if (scoringType.includes('stableford')) return rs.net; // stableford points stored in net_score
                  if (scoringType.includes('scramble')) return rs.gross;
                  return rs.net;
                })
                .filter((s) => s !== null);
              if (roundScores.length > 0) {
                // Sum all team member scores for this round
                teamScoresMap[teamId].round_scores[round.id] = roundScores.reduce((sum, s) => sum + s, 0);
              }
            });
          });
          Object.values(teamScoresMap).forEach((t) => {
            t.total_score = Object.values(t.round_scores)
              .filter((s) => s !== null)
              .reduce((sum, s) => sum + s, 0);
          });
        }

        const teamHasScores = (t) => Object.values(t.round_scores).some((s) => s !== null);
        let sortedTeamScores = Object.values(teamScoresMap).sort((a, b) => {
          const aHas = teamHasScores(a), bHas = teamHasScores(b);
          if (!aHas && !bHas) return 0;
          if (!aHas) return 1;
          if (!bHas) return -1;
          return a.total_score - b.total_score;
        });
        let tPos = 1;
        sortedTeamScores = sortedTeamScores.map((t, i, arr) => {
          if (!teamHasScores(t)) return { ...t, position: null };
          if (i > 0 && teamHasScores(arr[i - 1]) && arr[i - 1].total_score === t.total_score)
            return { ...t, position: arr[i - 1].position };
          return { ...t, position: tPos++ };
        });
        setTeamScores(sortedTeamScores);
      }
    } catch (err) {
      console.error('Error fetching tournament scores:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, isBestBall2, roundFilter, playerIds, teamIdsKey, roundIds]);

  // Initial load + re-fetch when key data changes
  useEffect(() => {
    if (tournament && rounds.length > 0) {
      initialLoadDone.current = false;
      fetchScores().finally(() => { initialLoadDone.current = true; });
    } else {
      setLoading(false);
    }
  }, [tournamentId, playerIds, teamIdsKey, roundIds]);

  // Re-fetch best_ball_2 when round filter changes
  useEffect(() => {
    if (isBestBall2 && tournamentId && rounds.length > 0) fetchScores();
  }, [roundFilter]);

  // Stable ref to latest fetchScores — lets polling / realtime / focus effects
  // call the freshest version without resetting their timers on every re-render.
  const fetchScoresRef = useRef(fetchScores);
  useEffect(() => { fetchScoresRef.current = fetchScores; }, [fetchScores]);

  // 15-second polling — primary auto-refresh path
  useEffect(() => {
    if (!tournamentId || !rounds.length) return;
    const interval = setInterval(() => fetchScoresRef.current(), 15_000);
    return () => clearInterval(interval);
  }, [tournamentId, rounds.length]);

  // Sort playerScores based on individualSort
  const sortedPlayerScores = useMemo(() => {
    const sorted = [...playerScores];
    const getSortValue = (p, field) => {
      if (field === 'total') return individualUseGross ? p.total_gross : p.total_net;
      if (field === 'gross') return p.total_gross;
      if (field === 'net') return p.total_net;
      if (field.startsWith('round_')) {
        const roundId = field.replace('round_', '');
        const rs = p.round_scores[roundId];
        if (!rs) return null;
        return individualUseGross ? rs.gross : rs.net;
      }
      return null;
    };

    sorted.sort((a, b) => {
      const valA = getSortValue(a, individualSort.field);
      const valB = getSortValue(b, individualSort.field);
      // Handle null/undefined values - push them to the end
      if (valA == null && valB == null) return 0;
      if (valA == null) return 1;
      if (valB == null) return -1;
      const comparison = valA - valB;
      return individualSort.dir === 'asc' ? comparison : -comparison;
    });

    return sorted;
  }, [playerScores, individualSort, individualUseGross]);

  // Refetch when the screen regains focus (user navigates back from scoring)
  useFocusEffect(
    useCallback(() => {
      if (tournamentId && rounds.length) fetchScoresRef.current();
    }, [tournamentId, rounds.length])
  );

  // Refetch when the app returns to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && tournamentId && rounds.length) {
        fetchScoresRef.current();
      }
    });
    return () => sub.remove();
  }, [tournamentId, rounds.length]);

  // Realtime bonus: instant update when any score row changes for this tournament
  useEffect(() => {
    if (!tournamentId) return;
    const channel = supabase
      .channel(`leaderboard-scores-${tournamentId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tournament_scores' },
        (payload) => {
          const changed = payload?.new ?? payload?.old;
          if (changed?.tournament_id === tournamentId) fetchScoresRef.current();
        })
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [tournamentId]);

  // ── best_ball_2 sorting ───────────────────────────────────────────────────────
  const handleBbTeamSort = (field) => {
    setBbTeamSort(prev => ({
      field,
      dir: prev.field === field && prev.dir === 'asc' ? 'desc' : 'asc',
    }));
  };

  const handleBbIndividualSort = (field) => {
    setBbIndividualSort(prev => ({
      field,
      dir: prev.field === field && prev.dir === 'asc' ? 'desc' : 'asc',
    }));
  };

  const sortBbTeams = (teams, sort) => {
    const { field, dir } = sort;
    const d = dir === 'asc' ? 1 : -1;
    return [...teams].sort((a, b) => {
      // Teams that haven't started sink to the bottom when sorting by score
      if (field === 'net' || field === 'gross') {
        if (a.holes_completed === 0 && b.holes_completed > 0) return 1;
        if (b.holes_completed === 0 && a.holes_completed > 0) return -1;
      }
      switch (field) {
        case 'team_name':
          return (a.team_name || '').localeCompare(b.team_name || '') * d;
        case 'thru': {
          const diff = ((a.holes_completed || 0) - (b.holes_completed || 0)) * d;
          if (diff !== 0) return diff;
          return (a.score_to_par ?? 99) - (b.score_to_par ?? 99);
        }
        case 'net': {
          const aN = a.score_to_par ?? 999;
          const bN = b.score_to_par ?? 999;
          if (aN !== bN) return (aN - bN) * d;
          return ((a.team_gross ?? 999) - (b.team_gross ?? 999)) * d;
        }
        case 'gross': {
          const aG = a.team_gross ?? 999;
          const bG = b.team_gross ?? 999;
          if (aG !== bG) return (aG - bG) * d;
          return ((a.score_to_par ?? 999) - (b.score_to_par ?? 999)) * d;
        }
        default:
          return 0;
      }
    });
  };

  const sortBbIndividuals = (individuals, sort) => {
    const { field, dir } = sort;
    const d = dir === 'asc' ? 1 : -1;
    return [...individuals].sort((a, b) => {
      if (field === 'net' || field === 'gross') {
        if (a.holes_completed === 0 && b.holes_completed > 0) return 1;
        if (b.holes_completed === 0 && a.holes_completed > 0) return -1;
      }
      switch (field) {
        case 'player_name':
          return (a.player_name || '').localeCompare(b.player_name || '') * d;
        case 'thru': {
          const diff = ((a.holes_completed || 0) - (b.holes_completed || 0)) * d;
          if (diff !== 0) return diff;
          return (a.net_to_par ?? 99) - (b.net_to_par ?? 99);
        }
        case 'net': {
          const aN = a.net_to_par ?? 999;
          const bN = b.net_to_par ?? 999;
          if (aN !== bN) return (aN - bN) * d;
          return ((a.gross_to_par ?? 999) - (b.gross_to_par ?? 999)) * d;
        }
        case 'gross': {
          const aG = a.gross_to_par ?? 999;
          const bG = b.gross_to_par ?? 999;
          if (aG !== bG) return (aG - bG) * d;
          return ((a.net_to_par ?? 999) - (b.net_to_par ?? 999)) * d;
        }
        default:
          return 0;
      }
    });
  };

  const sortedBbTeams = useMemo(() => sortBbTeams(bbTeams, bbTeamSort), [bbTeams, bbTeamSort]);
  const sortedBbIndividuals = useMemo(() => sortBbIndividuals(bbIndividuals, bbIndividualSort), [bbIndividuals, bbIndividualSort]);

  const getTeamRoundScore = (teamId, roundId) => {
    const team = teamScores.find((t) => t.id === teamId);
    return team?.round_scores[roundId] ?? null;
  };

  const getPlayerRoundScore = (playerId, roundId) => {
    const player = playerScores.find((p) => p.player_id === playerId);
    return player?.round_scores[roundId] || { gross: null, net: null, dnf: false };
  };

  const isTeamTournament = ScoringTypeRequiresTeams(tournament?.scoring_type);
  const isAssignedToRound = (teamId, roundId) => {
    if (tournament?.scoring_type !== 'scramble_6') return true;
    const assignedTeamIds = roundTeamIds[roundId] || [];
    if (assignedTeamIds.length === 0) return true;
    return assignedTeamIds.includes(teamId);
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading leaderboard...</Text>
      </View>
    );
  }

  // best_ball_2 stores its leaderboard in bbTeams / bbIndividuals; everything
  // else uses playerScores / teamScores. Skip the global empty state for
  // best_ball_2 — the per-section empty handlers below render the right copy.
  if (!isBestBall2 && playerScores.length === 0 && teamScores.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyIcon}>📊</Text>
        <Text style={styles.emptyText}>No scores recorded yet</Text>
      </View>
    );
  }

  const namedRounds = rounds.map((r, i) => ({
    ...r,
    name: r.name || `Round ${r.round_number || i + 1}`,
  }));

  return (
    <View style={styles.container}>
      {/* Round filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterRow}>
        <TouchableOpacity
          style={[styles.chip, roundFilter === 'all' && styles.chipActive]}
          onPress={() => setRoundFilter('all')}
        >
          <Text style={[styles.chipText, roundFilter === 'all' && styles.chipTextActive]}>
            All Rounds
          </Text>
        </TouchableOpacity>
        {namedRounds.map((r) => (
          <TouchableOpacity
            key={r.id}
            style={[styles.chip, roundFilter === r.id && styles.chipActive]}
            onPress={() => setRoundFilter(r.id)}
          >
            <Text style={[styles.chipText, roundFilter === r.id && styles.chipTextActive]}>
              {r.name}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Team / Individual toggle */}
      {isTeamTournament && (
        <View style={styles.toggle}>
          <TouchableOpacity
            style={[styles.toggleBtn, viewMode === 'team' && styles.toggleBtnActive]}
            onPress={() => setViewMode('team')}
          >
            <Text style={[styles.toggleText, viewMode === 'team' && styles.toggleTextActive]}>
              👥 Teams
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleBtn, viewMode === 'individual' && styles.toggleBtnActive]}
            onPress={() => setViewMode('individual')}
          >
            <Text style={[styles.toggleText, viewMode === 'individual' && styles.toggleTextActive]}>
              🏌️ Players
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ── best_ball_2 team leaderboard ── */}
      {isBestBall2 && viewMode === 'team' && (
        <View>
          <View style={styles.headerRow}>
            <Text style={[styles.hCell, styles.posCol]}>Pos</Text>
            <TouchableOpacity style={styles.nameCol} onPress={() => handleBbTeamSort('team_name')}>
              <Text style={[styles.hCell, { textAlign: 'left' }]}>Team{bbTeamSort.field === 'team_name' ? (bbTeamSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbTeamSort('gross')}>
              <Text style={[styles.hCell, styles.scoreCol]}>Gross{bbTeamSort.field === 'gross' ? (bbTeamSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbTeamSort('net')}>
              <Text style={[styles.hCell, styles.scoreCol]}>Net{bbTeamSort.field === 'net' ? (bbTeamSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbTeamSort('net')}>
              <Text style={[styles.hCell, styles.scoreCol]}>+/-{bbTeamSort.field === 'net' ? (bbTeamSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbTeamSort('thru')}>
              <Text style={[styles.hCell, styles.scoreCol]}>Thru{bbTeamSort.field === 'thru' ? (bbTeamSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
          </View>
          {sortedBbTeams.length === 0 ? (
            <View style={styles.center}>
              <Text style={styles.emptyText}>No scores recorded yet</Text>
            </View>
          ) : (
            sortedBbTeams.map((team, idx) => {
              const toPar = team.score_to_par;
              const toParLabel = toPar == null ? '—' : toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`;
              const thruText = team.holes_completed > 0
                ? (team.holes_completed >= 18 ? 'F' : `${team.holes_completed}`)
                : 'NS';
              const prevTeam = idx > 0 ? sortedBbTeams[idx - 1] : null;
              const tied =
                bbTeamSort.field === 'net' &&
                prevTeam != null &&
                prevTeam.score_to_par === team.score_to_par &&
                prevTeam.holes_completed === team.holes_completed &&
                team.holes_completed > 0;
              let pos = idx + 1;
              if (tied) {
                let i = idx - 1;
                while (
                  i >= 0 &&
                  sortedBbTeams[i].score_to_par === team.score_to_par &&
                  sortedBbTeams[i].holes_completed === team.holes_completed
                ) i--;
                pos = i + 2;
              }
              const medal = pos <= 3 && !tied ? (pos === 1 ? '�' : pos === 2 ? '🥈' : '🥉') : null;
              return (
                <View key={team.team_id} style={[styles.row, pos <= 3 && styles.topRow]}>
                  <Text style={[styles.cell, styles.posCol, styles.posText]}>
                    {medal ?? (tied ? 'T' : '') + pos}
                  </Text>
                  <View style={[styles.nameCol, { paddingHorizontal: 6 }]}>
                    <Text style={styles.nameText}>{team.team_name}</Text>
                    <Text style={styles.subText} numberOfLines={1}>
                      {(team.players ?? []).map(p => p.player_name).join(' & ')}
                    </Text>
                  </View>
                  <Text style={[styles.cell, styles.scoreCol]}>{team.team_gross ?? '—'}</Text>
                  <Text style={[styles.cell, styles.scoreCol]}>{team.team_net ?? '—'}</Text>
                  <Text style={[styles.cell, styles.scoreCol, styles.totalText,
                    toPar < 0 ? { color: Colors.success } : toPar === 0 ? { color: Colors.primary } : {}]}>
                    {toParLabel}
                  </Text>
                  <Text style={[styles.cell, styles.scoreCol, { color: colors.textSecondary }]}>
                    {thruText}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      )}

      {/* ── best_ball_2 individual leaderboard ── */}
      {isBestBall2 && viewMode === 'individual' && (
        <View>
          <View style={styles.headerRow}>
            <Text style={[styles.hCell, styles.posCol]}>Pos</Text>
            <TouchableOpacity style={styles.nameCol} onPress={() => handleBbIndividualSort('player_name')}>
              <Text style={[styles.hCell, { textAlign: 'left' }]}>Player{bbIndividualSort.field === 'player_name' ? (bbIndividualSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbIndividualSort('gross')}>
              <Text style={[styles.hCell, styles.scoreCol]}>Gross{bbIndividualSort.field === 'gross' ? (bbIndividualSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbIndividualSort('net')}>
              <Text style={[styles.hCell, styles.scoreCol]}>Net{bbIndividualSort.field === 'net' ? (bbIndividualSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbIndividualSort('net')}>
              <Text style={[styles.hCell, styles.scoreCol]}>+/-{bbIndividualSort.field === 'net' ? (bbIndividualSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleBbIndividualSort('thru')}>
              <Text style={[styles.hCell, styles.scoreCol]}>Thru{bbIndividualSort.field === 'thru' ? (bbIndividualSort.dir === 'asc' ? ' ▲' : ' ▼') : ''}</Text>
            </TouchableOpacity>
          </View>
          {sortedBbIndividuals.map((ind, idx) => {
            const toPar = ind.net_to_par;
            const toParLabel = toPar == null ? '—' : toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`;
            const isMe = ind.player_id === currentPlayerId;
            return (
              <View key={ind.player_id} style={[styles.row, idx < 3 && styles.topRow, isMe && styles.meRow]}>
                <Text style={[styles.cell, styles.posCol, styles.posText]}>{idx + 1}</Text>
                <View style={[styles.nameCol, { paddingHorizontal: 6 }]}>
                  <Text style={[styles.nameText, isMe && styles.meName]}>{ind.player_name}</Text>
                  <Text style={styles.subText}>{ind.team_name} · HCP {ind.course_handicap ?? '?'}</Text>
                </View>
                <Text style={[styles.cell, styles.scoreCol]}>{ind.gross_total ?? '—'}</Text>
                <Text style={[styles.cell, styles.scoreCol]}>{ind.net_total ?? '—'}</Text>
                <Text style={[styles.cell, styles.scoreCol, styles.totalText,
                  toPar < 0 ? { color: Colors.success } : toPar === 0 ? { color: Colors.primary } : {}]}>
                  {toParLabel}
                </Text>
                <Text style={[styles.cell, styles.scoreCol, { color: colors.textSecondary }]}>
                  {ind.holes_completed > 0 ? (ind.holes_completed >= 18 ? 'F' : `${ind.holes_completed}`) : 'NS'}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {/* Team leaderboard (non best_ball_2) */}
      {!isBestBall2 && viewMode === 'team' && isTeamTournament && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {/* Table header */}
            <View style={styles.headerRow}>
              <Text style={[styles.hCell, styles.posCol]}>Pos</Text>
              <Text style={[styles.hCell, styles.nameCol]}>Team</Text>
              <Text style={[styles.hCell, styles.scoreCol]}>Score</Text>
            </View>

            {roundFilter === 'all' ? (
              // Group by round — each team only plays one round
              namedRounds.map((r) => {
                const roundTeams = teamScores
                  .filter((t) => isAssignedToRound(t.id, r.id) && t.round_scores[r.id] != null)
                  .sort((a, b) => a.round_scores[r.id] - b.round_scores[r.id])
                  .map((t, i) => ({ ...t, roundPosition: i + 1 }));
                if (roundTeams.length === 0) return null;
                return (
                  <View key={r.id}>
                    <View style={styles.sectionHeader}>
                      <Text style={styles.sectionHeaderText}>{r.name}</Text>
                    </View>
                    {roundTeams.map((team) => (
                      <TeamRow
                        key={team.id}
                        team={team}
                        position={team.roundPosition}
                        score={team.round_scores[r.id]}
                        players={players}
                        styles={styles}
                      />
                    ))}
                  </View>
                );
              })
            ) : (
              // Single round — for combined scoring, recalculate top-4 from player scores
              (() => {
                const isCombined = tournament?.scoring_type === 'combined_net' || tournament?.scoring_type === 'combined_gross';
                const isNet = tournament?.scoring_type === 'combined_net';

                if (isCombined) {
                  // Group players by team and recalculate top-4 for this round
                  const playersByTeam = {};
                  playerScores.forEach((p) => {
                    if (!p.team_id) return;
                    if (!playersByTeam[p.team_id]) playersByTeam[p.team_id] = [];
                    playersByTeam[p.team_id].push(p);
                  });

                  const recalculated = teamScores
                    .filter((t) => isAssignedToRound(t.id, roundFilter))
                    .map((team) => {
                      const teamPlayers = playersByTeam[team.id] || [];
                      const roundScores = teamPlayers
                        .map((p) => {
                          const rs = p.round_scores[roundFilter];
                          if (!rs || rs.dnf) return null;
                          const val = isNet ? rs.net : rs.gross;
                          return val != null ? { player_id: p.player_id, score: val } : null;
                        })
                        .filter((x) => x !== null)
                        .sort((a, b) => a.score - b.score)
                        .slice(0, 4);

                      const roundTotal = roundScores.length > 0
                        ? roundScores.reduce((sum, s) => sum + s.score, 0)
                        : null;

                      return { ...team, roundTotal };
                    })
                    .filter((t) => t.roundTotal != null)
                    .sort((a, b) => a.roundTotal - b.roundTotal)
                    .map((t, i) => ({ ...t, roundPosition: i + 1 }));

                  return recalculated.map((team) => (
                    <TeamRow
                      key={team.id}
                      team={team}
                      position={team.roundPosition}
                      score={team.roundTotal}
                      players={players}
                      styles={styles}
                    />
                  ));
                }

                // For other scoring types, use pre-computed round_scores
                return teamScores
                  .filter((t) => isAssignedToRound(t.id, roundFilter) && t.round_scores[roundFilter] != null)
                  .sort((a, b) => a.round_scores[roundFilter] - b.round_scores[roundFilter])
                  .map((team, i) => (
                    <TeamRow
                      key={team.id}
                      team={team}
                      position={i + 1}
                      score={team.round_scores[roundFilter]}
                      players={players}
                      styles={styles}
                    />
                  ));
              })()
            )}

            {/* If no teams have scores yet for selected round */}
            {roundFilter !== 'all' &&
              teamScores.filter((t) => isAssignedToRound(t.id, roundFilter) && t.round_scores[roundFilter] != null).length === 0 && (
                <View style={styles.center}>
                  <Text style={styles.emptyText}>No scores recorded yet</Text>
                </View>
              )}
          </View>
        </ScrollView>
      )}

      {/* Individual leaderboard (non best_ball_2) */}
      {!isBestBall2 && (viewMode === 'individual' || !isTeamTournament) && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {/* Header */}
            <View style={styles.headerRow}>
              <Text style={[styles.hCell, styles.posCol]}>Pos</Text>
              <Text style={[styles.hCell, styles.nameCol]}>Player</Text>
              {isTeamTournament && (
                <Text style={[styles.hCell, styles.teamLabelCol]}>Team</Text>
              )}
              {roundFilter === 'all' ? (
                namedRounds.map((r) => (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => setIndividualSort({ field: `round_${r.id}`, dir: individualSort.field === `round_${r.id}` && individualSort.dir === 'asc' ? 'desc' : 'asc' })}
                  >
                    <Text style={[styles.hCell, styles.scoreCol, styles.sortableHeader]}>
                      {r.name}
                      {individualSort.field === `round_${r.id}` && (
                        <Text style={styles.sortIndicator}>{individualSort.dir === 'asc' ? ' ↑' : ' ↓'}</Text>
                      )}
                    </Text>
                  </TouchableOpacity>
                ))
              ) : (
                <>
                  <TouchableOpacity onPress={() => setIndividualSort({ field: 'gross', dir: individualSort.field === 'gross' && individualSort.dir === 'asc' ? 'desc' : 'asc' })}>
                    <Text style={[styles.hCell, styles.scoreCol, styles.sortableHeader]}>
                      Gross
                      {individualSort.field === 'gross' && (
                        <Text style={styles.sortIndicator}>{individualSort.dir === 'asc' ? ' ↑' : ' ↓'}</Text>
                      )}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setIndividualSort({ field: 'net', dir: individualSort.field === 'net' && individualSort.dir === 'asc' ? 'desc' : 'asc' })}>
                    <Text style={[styles.hCell, styles.scoreCol, styles.sortableHeader]}>
                      Net
                      {individualSort.field === 'net' && (
                        <Text style={styles.sortIndicator}>{individualSort.dir === 'asc' ? ' ↑' : ' ↓'}</Text>
                      )}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
              <TouchableOpacity onPress={() => setIndividualSort({ field: 'total', dir: individualSort.field === 'total' && individualSort.dir === 'asc' ? 'desc' : 'asc' })}>
                <Text style={[styles.hCell, styles.scoreCol, styles.sortableHeader]}>
                  Total
                  {individualSort.field === 'total' && (
                    <Text style={styles.sortIndicator}>{individualSort.dir === 'asc' ? ' ↑' : ' ↓'}</Text>
                  )}
                </Text>
              </TouchableOpacity>
            </View>
            {/* Rows */}
            {(() => {
              const allPlayerPositions = sortedPlayerScores.map((p) => p.position);
              return sortedPlayerScores.map((player) => {
              const isMe = player.player_id === currentPlayerId;
              const isTied = player.position != null &&
                allPlayerPositions.filter((p) => p === player.position).length > 1;
              return (
                <View
                  key={player.player_id}
                  style={[styles.row, player.position != null && player.position <= 3 && styles.topRow, isMe && styles.meRow]}
                >
                  <Text style={[styles.cell, styles.posCol, styles.posText]}>
                    {getOrdinalSuffix(player.position, isTied)}
                  </Text>
                  <Text
                    style={[styles.cell, styles.nameCol, styles.nameText, isMe && styles.meName]}
                    numberOfLines={1}
                  >
                    {player.name}
                  </Text>
                  {isTeamTournament && (
                    <Text style={[styles.cell, styles.teamLabelCol, styles.subText]} numberOfLines={1}>
                      {player.team_name || '—'}
                    </Text>
                  )}
                  {roundFilter === 'all' ? (
                    namedRounds.map((r) => {
                      const rs = getPlayerRoundScore(player.player_id, r.id);
                      const display = individualUseGross ? rs.gross : rs.net;
                      return (
                        <Text key={r.id} style={[styles.cell, styles.scoreCol]}>
                          {rs.dnf ? 'DNF' : (display ?? '—')}
                        </Text>
                      );
                    })
                  ) : (
                    <>
                      {(() => {
                        const rs = getPlayerRoundScore(player.player_id, roundFilter);
                        return (
                          <>
                            <Text style={[styles.cell, styles.scoreCol]}>
                              {rs.dnf ? 'DNF' : (rs.gross ?? '—')}
                            </Text>
                            <Text style={[styles.cell, styles.scoreCol]}>
                              {rs.dnf ? 'DNF' : (rs.net ?? '—')}
                            </Text>
                          </>
                        );
                      })()}
                    </>
                  )}
                  <Text style={[styles.cell, styles.scoreCol, styles.totalText]}>
                    {individualUseGross
                      ? (player.total_gross || '—')
                      : (player.total_net || '—')}
                  </Text>
                </View>
              );
              });
            })()}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const COL_POS = 36;
const COL_NAME = 130;
const COL_TEAM_LABEL = 110;
const COL_SCORE = 48;

const makeStyles = (colors) => StyleSheet.create({
  container: { flex: 1 },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.sm,
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  emptyIcon: { fontSize: 40, marginBottom: Spacing.sm },
  emptyText: { fontSize: Typography.md, color: colors.textSecondary },

  filterRow: {
    marginBottom: Spacing.sm,
    maxHeight: 36,
  },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    backgroundColor: colors.backgroundSecondary,
    borderRadius: BorderRadius.full,
    marginRight: Spacing.xs,
  },
  chipActive: { backgroundColor: Colors.primary },
  chipText: { fontSize: Typography.sm, color: colors.textSecondary },
  chipTextActive: { color: '#fff', fontWeight: '600' },

  toggle: {
    flexDirection: 'row',
    backgroundColor: colors.backgroundSecondary,
    borderRadius: BorderRadius.md,
    padding: 3,
    marginBottom: Spacing.sm,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
  },
  toggleBtnActive: { backgroundColor: colors.cardBackground },
  toggleText: { fontSize: Typography.sm, color: colors.textSecondary },
  toggleTextActive: { color: Colors.primary, fontWeight: '600' },

  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.sm,
    marginBottom: 2,
  },
  hCell: {
    color: '#fff',
    fontSize: Typography.xs,
    fontWeight: '700',
    paddingVertical: 8,
    paddingHorizontal: 4,
    textAlign: 'center',
  },
  sortableHeader: {
    textDecorationLine: 'underline',
  },
  sortIndicator: {
    fontSize: Typography.xs,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.sm,
    marginBottom: 2,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  topRow: {
    borderColor: Colors.warning,
  },
  sectionHeader: {
    backgroundColor: colors.backgroundSecondary,
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginTop: Spacing.sm,
    marginBottom: 2,
    borderRadius: BorderRadius.sm,
  },
  sectionHeaderText: {
    fontSize: Typography.sm,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  meRow: {
    backgroundColor: Colors.primaryLight || '#e8f5e9',
    borderColor: Colors.primary,
  },

  cell: {
    paddingVertical: 10,
    paddingHorizontal: 4,
    textAlign: 'center',
    fontSize: Typography.sm,
    color: colors.textPrimary,
  },

  posCol: { width: COL_POS },
  nameCol: { width: COL_NAME, paddingHorizontal: 6, justifyContent: 'center' },
  teamLabelCol: { width: COL_TEAM_LABEL },
  scoreCol: { width: COL_SCORE },

  posText: { color: colors.textSecondary, fontWeight: '600' },
  nameText: { fontSize: Typography.sm, fontWeight: '500', color: colors.textPrimary },
  meName: { fontWeight: '700', color: Colors.primary },
  subText: { fontSize: Typography.xs, color: colors.textSecondary, marginTop: 1 },
  totalText: { fontWeight: '700' },
});
