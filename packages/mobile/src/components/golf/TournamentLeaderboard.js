import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { supabase } from '../../config/supabase';
import { Colors, Spacing, BorderRadius, Typography } from '../../styles/CommonStyles';
import { useTheme } from '../../contexts/ThemeContext';

const ScoringTypeRequiresTeams = (scoringType) =>
  ['combined_net', 'combined_gross', 'best_ball', 'scramble', 'scramble_6', 'team_cup'].includes(scoringType);

const getOrdinalSuffix = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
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
  const [viewMode, setViewMode] = useState(
    ScoringTypeRequiresTeams(tournament?.scoring_type) ? 'team' : 'individual'
  );

  useEffect(() => {
    if (tournament && rounds.length > 0) {
      fetchScores();
    } else {
      setLoading(false);
    }
  }, [tournament, players, teams, rounds]);

  const fetchScores = async () => {
    setLoading(true);
    try {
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
      if (tournament.scoring_type === 'gross') {
        sortedPlayerScores.sort((a, b) => a.total_gross - b.total_gross);
      } else {
        sortedPlayerScores.sort((a, b) => a.total_net - b.total_net);
      }
      sortedPlayerScores = sortedPlayerScores.map((p, i) => ({ ...p, position: i + 1 }));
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
        }

        let sortedTeamScores = Object.values(teamScoresMap).sort(
          (a, b) => a.total_score - b.total_score
        );
        sortedTeamScores = sortedTeamScores.map((t, i) => ({ ...t, position: i + 1 }));
        setTeamScores(sortedTeamScores);
      }
    } catch (err) {
      console.error('Error fetching tournament scores:', err);
    } finally {
      setLoading(false);
    }
  };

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

  if (playerScores.length === 0 && teamScores.length === 0) {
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

      {/* Team leaderboard */}
      {viewMode === 'team' && isTeamTournament && (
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
              // Single round — only show teams that played in it, sorted by score
              teamScores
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
                ))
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

      {/* Individual leaderboard */}
      {(viewMode === 'individual' || !isTeamTournament) && (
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
                  <Text key={r.id} style={[styles.hCell, styles.scoreCol]}>
                    {r.name}
                  </Text>
                ))
              ) : (
                <>
                  <Text style={[styles.hCell, styles.scoreCol]}>Gross</Text>
                  <Text style={[styles.hCell, styles.scoreCol]}>Net</Text>
                </>
              )}
              <Text style={[styles.hCell, styles.scoreCol]}>Total</Text>
            </View>
            {/* Rows */}
            {playerScores.map((player) => {
              const isMe = player.player_id === currentPlayerId;
              return (
                <View
                  key={player.player_id}
                  style={[styles.row, player.position <= 3 && styles.topRow, isMe && styles.meRow]}
                >
                  <Text style={[styles.cell, styles.posCol, styles.posText]}>
                    {getOrdinalSuffix(player.position)}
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
                      const display =
                        tournament.scoring_type === 'gross' ? rs.gross : rs.net;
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
                    {tournament.scoring_type === 'gross'
                      ? (player.total_gross || '—')
                      : (player.total_net || '—')}
                  </Text>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const COL_POS = 48;
const COL_NAME = 140;
const COL_TEAM_LABEL = 110;
const COL_SCORE = 72;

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
