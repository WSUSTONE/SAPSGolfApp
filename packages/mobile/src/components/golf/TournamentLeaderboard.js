import React, { useState, useEffect } from 'react';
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

/**
 * Check if scoring type requires teams
 */
const ScoringTypeRequiresTeams = (scoringType) => {
  return ['combined_net', 'combined_gross', 'best_ball', 'scramble', 'scramble_6', 'team_cup'].includes(scoringType);
};

/**
 * Get ordinal suffix for position (1st, 2nd, 3rd, etc.)
 */
const getOrdinalSuffix = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

/**
 * TournamentLeaderboard - Displays tournament standings
 * 
 * @param {Object} tournament - Tournament data
 * @param {Array} players - Tournament players
 * @param {Array} teams - Tournament teams
 * @param {Array} rounds - Tournament rounds
 * @param {string} currentPlayerId - Current user's player ID for highlighting
 */
export default function TournamentLeaderboard({
  tournament,
  players = [],
  teams = [],
  rounds = [],
  currentPlayerId,
}) {
  const [loading, setLoading] = useState(true);
  const [playerScores, setPlayerScores] = useState([]);
  const [teamScores, setTeamScores] = useState([]);
  const [viewMode, setViewMode] = useState(
    ScoringTypeRequiresTeams(tournament?.scoring_type) ? 'team' : 'individual'
  );
  const [selectedRound, setSelectedRound] = useState('all');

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
      // Fetch all scores for this tournament
      const { data: scoresData, error: scoresError } = await supabase
        .from('tournament_scores')
        .select('*')
        .eq('tournament_id', tournament.id);

      if (scoresError) throw scoresError;
      const scores = scoresData || [];

      // Process player scores
      const playerScoresMap = {};

      // Initialize player scores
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

        // Initialize round scores
        rounds.forEach((round) => {
          if (round && round.id) {
            playerScoresMap[player.player_id].round_scores[round.id] = {
              gross: null,
              net: null,
              dnf: false,
            };
          }
        });
      });

      // Add scores to the player scores map
      scores.forEach((score) => {
        if (!playerScoresMap[score.player_id]) return;

        // Add to total if not DNF
        if (!score.dnf) {
          if (score.gross_score) {
            playerScoresMap[score.player_id].total_gross += score.gross_score;
          }
          if (score.net_score) {
            playerScoresMap[score.player_id].total_net += score.net_score;
          }
        }

        // Add round score
        playerScoresMap[score.player_id].round_scores[score.round_id] = {
          gross: score.gross_score,
          net: score.net_score,
          dnf: score.dnf,
        };
      });

      // Convert to array and sort
      let sortedPlayerScores = Object.values(playerScoresMap);

      // Sort based on tournament scoring type
      if (tournament.scoring_type === 'gross') {
        sortedPlayerScores.sort((a, b) => a.total_gross - b.total_gross);
      } else {
        sortedPlayerScores.sort((a, b) => a.total_net - b.total_net);
      }

      // Add position
      sortedPlayerScores = sortedPlayerScores.map((player, index) => ({
        ...player,
        position: index + 1,
      }));

      setPlayerScores(sortedPlayerScores);

      // Process team scores if it's a team tournament
      if (ScoringTypeRequiresTeams(tournament.scoring_type)) {
        const teamScoresMap = {};

        // Initialize team scores
        teams.forEach((team) => {
          teamScoresMap[team.id] = {
            id: team.id,
            name: team.name,
            total_score: 0,
            round_scores: {},
            players: [],
          };

          // Initialize round scores
          rounds.forEach((round) => {
            if (round && round.id) {
              teamScoresMap[team.id].round_scores[round.id] = null;
            }
          });
        });

        // Process team scores based on scoring type
        const scoringType = tournament.scoring_type;
        if (scoringType === 'combined_net' || scoringType === 'combined_gross') {
          // For combined scores, use only TOP 4 players per team
          const playersByTeam = {};
          sortedPlayerScores.forEach((player) => {
            if (!player.team_id) return;
            if (!playersByTeam[player.team_id]) {
              playersByTeam[player.team_id] = [];
            }
            playersByTeam[player.team_id].push(player);
          });

          // For each team, take only the top 4 players (lowest scores)
          Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
            const scoreToUse = scoringType === 'combined_net' ? 'total_net' : 'total_gross';

            // Sort players by score (lowest first) and take top 4
            const sortedTeamPlayers = teamPlayers
              .filter((p) => p[scoreToUse] !== null && p[scoreToUse] !== undefined)
              .sort((a, b) => a[scoreToUse] - b[scoreToUse])
              .slice(0, 4);

            // Add only top 4 players to team
            sortedTeamPlayers.forEach((player) => {
              if (!teamScoresMap[teamId].players.includes(player.player_id)) {
                teamScoresMap[teamId].players.push(player.player_id);
              }

              // Add to team total
              teamScoresMap[teamId].total_score += player[scoreToUse];

              // Add to round scores
              rounds.forEach((round) => {
                const roundScore = player.round_scores[round.id];
                if (!roundScore || roundScore.dnf) return;

                const scoreValue = scoringType === 'combined_net' ? roundScore.net : roundScore.gross;
                if (scoreValue === null) return;

                if (teamScoresMap[teamId].round_scores[round.id] === null) {
                  teamScoresMap[teamId].round_scores[round.id] = scoreValue;
                } else {
                  teamScoresMap[teamId].round_scores[round.id] += scoreValue;
                }
              });
            });
          });
        } else if (scoringType === 'best_ball' || scoringType === 'scramble' || scoringType === 'scramble_6') {
          // For best ball or scramble, use best score per round
          const playersByTeam = {};
          sortedPlayerScores.forEach((player) => {
            if (!player.team_id) return;
            if (!playersByTeam[player.team_id]) {
              playersByTeam[player.team_id] = [];
            }
            playersByTeam[player.team_id].push(player);
          });

          Object.entries(playersByTeam).forEach(([teamId, teamPlayers]) => {
            const top4Players = teamPlayers
              .filter((p) => p.total_net !== null && p.total_net !== undefined)
              .sort((a, b) => a.total_net - b.total_net)
              .slice(0, 4);

            top4Players.forEach((player) => {
              if (!teamScoresMap[teamId].players.includes(player.player_id)) {
                teamScoresMap[teamId].players.push(player.player_id);
              }
            });

            // For each round, find the best score among top 4 players
            rounds.forEach((round) => {
              let bestScore = null;

              top4Players.forEach((player) => {
                const roundScore = player.round_scores[round.id];
                if (!roundScore || roundScore.dnf) return;

                const scoreValue = scoringType === 'best_ball' ? roundScore.net : roundScore.gross;
                if (scoreValue === null) return;

                if (bestScore === null || scoreValue < bestScore) {
                  bestScore = scoreValue;
                }
              });

              teamScoresMap[teamId].round_scores[round.id] = bestScore;
            });
          });

          // Calculate total scores from round scores
          Object.values(teamScoresMap).forEach((team) => {
            team.total_score = Object.values(team.round_scores)
              .filter((score) => score !== null)
              .reduce((sum, score) => sum + (score || 0), 0);
          });
        }

        // Convert to array and sort
        let sortedTeamScores = Object.values(teamScoresMap).sort(
          (a, b) => a.total_score - b.total_score
        );

        // Add position
        sortedTeamScores = sortedTeamScores.map((team, index) => ({
          ...team,
          position: index + 1,
        }));

        setTeamScores(sortedTeamScores);
      }
    } catch (error) {
      console.error('Error fetching tournament scores:', error);
    } finally {
      setLoading(false);
    }
  };

  const isTeamTournament = ScoringTypeRequiresTeams(tournament?.scoring_type);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading leaderboard...</Text>
      </View>
    );
  }

  if (playerScores.length === 0 && teamScores.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}>📊</Text>
        <Text style={styles.emptyText}>No scores recorded yet</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* View Mode Toggle (for team tournaments) */}
      {isTeamTournament && (
        <View style={styles.toggleContainer}>
          <TouchableOpacity
            style={[styles.toggleButton, viewMode === 'team' && styles.toggleButtonActive]}
            onPress={() => setViewMode('team')}
          >
            <Text style={[styles.toggleText, viewMode === 'team' && styles.toggleTextActive]}>
              👥 Teams
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.toggleButton, viewMode === 'individual' && styles.toggleButtonActive]}
            onPress={() => setViewMode('individual')}
          >
            <Text style={[styles.toggleText, viewMode === 'individual' && styles.toggleTextActive]}>
              🏌️ Individual
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Round Filter */}
      {rounds.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.roundFilter}>
          <TouchableOpacity
            style={[styles.roundChip, selectedRound === 'all' && styles.roundChipActive]}
            onPress={() => setSelectedRound('all')}
          >
            <Text style={[styles.roundChipText, selectedRound === 'all' && styles.roundChipTextActive]}>
              All Rounds
            </Text>
          </TouchableOpacity>
          {rounds.map((round, index) => (
            <TouchableOpacity
              key={round.id}
              style={[styles.roundChip, selectedRound === round.id && styles.roundChipActive]}
              onPress={() => setSelectedRound(round.id)}
            >
              <Text style={[styles.roundChipText, selectedRound === round.id && styles.roundChipTextActive]}>
                Round {round.round_number || index + 1}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Leaderboard Content */}
      <ScrollView style={styles.leaderboardScroll}>
        {viewMode === 'team' && isTeamTournament ? (
          // Team Leaderboard
          teamScores.map((team) => (
            <View
              key={team.id}
              style={[styles.leaderboardRow, team.position <= 3 && styles.topThreeRow]}
            >
              <View style={styles.positionContainer}>
                {team.position === 1 && <Text style={styles.trophyIcon}>🥇</Text>}
                {team.position === 2 && <Text style={styles.trophyIcon}>🥈</Text>}
                {team.position === 3 && <Text style={styles.trophyIcon}>🥉</Text>}
                {team.position > 3 && (
                  <Text style={styles.positionText}>{getOrdinalSuffix(team.position)}</Text>
                )}
              </View>
              <View style={styles.nameContainer}>
                <Text style={styles.teamName}>{team.name}</Text>
                <Text style={styles.playerCount}>{team.players.length} players</Text>
              </View>
              <View style={styles.scoreContainer}>
                <Text style={styles.totalScore}>{team.total_score || '-'}</Text>
              </View>
            </View>
          ))
        ) : (
          // Individual Leaderboard
          playerScores.map((player) => (
            <View
              key={player.player_id}
              style={[
                styles.leaderboardRow,
                player.position <= 3 && styles.topThreeRow,
                player.player_id === currentPlayerId && styles.currentPlayerRow,
              ]}
            >
              <View style={styles.positionContainer}>
                {player.position === 1 && <Text style={styles.trophyIcon}>🥇</Text>}
                {player.position === 2 && <Text style={styles.trophyIcon}>🥈</Text>}
                {player.position === 3 && <Text style={styles.trophyIcon}>🥉</Text>}
                {player.position > 3 && (
                  <Text style={styles.positionText}>{getOrdinalSuffix(player.position)}</Text>
                )}
              </View>
              <View style={styles.nameContainer}>
                <Text
                  style={[
                    styles.playerName,
                    player.player_id === currentPlayerId && styles.currentPlayerName,
                  ]}
                >
                  {player.name}
                </Text>
                {player.team_name && <Text style={styles.teamLabel}>{player.team_name}</Text>}
              </View>
              <View style={styles.scoreContainer}>
                <Text style={styles.totalScore}>
                  {tournament.scoring_type === 'gross' ? player.total_gross : player.total_net}
                </Text>
                {tournament.scoring_type !== 'gross' && (
                  <Text style={styles.grossScore}>({player.total_gross})</Text>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.sm,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Spacing.sm,
  },
  emptyText: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
  },

  // Toggle
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: BorderRadius.md,
    padding: 4,
    marginBottom: Spacing.md,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderRadius: BorderRadius.sm,
  },
  toggleButtonActive: {
    backgroundColor: Colors.cardBackground,
  },
  toggleText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  toggleTextActive: {
    color: Colors.primary,
    fontWeight: '600',
  },

  // Round Filter
  roundFilter: {
    marginBottom: Spacing.md,
    maxHeight: 40,
  },
  roundChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.backgroundSecondary,
    borderRadius: BorderRadius.full,
    marginRight: Spacing.xs,
  },
  roundChipActive: {
    backgroundColor: Colors.primary,
  },
  roundChipText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
  },
  roundChipTextActive: {
    color: Colors.white,
    fontWeight: '600',
  },

  // Leaderboard
  leaderboardScroll: {
    flex: 1,
  },
  leaderboardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    marginBottom: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  topThreeRow: {
    borderColor: Colors.warning,
    borderWidth: 1,
  },
  currentPlayerRow: {
    backgroundColor: Colors.primaryLight,
    borderColor: Colors.primary,
  },

  // Position
  positionContainer: {
    width: 50,
    alignItems: 'center',
  },
  trophyIcon: {
    fontSize: 24,
  },
  positionText: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textSecondary,
  },

  // Name
  nameContainer: {
    flex: 1,
    marginLeft: Spacing.sm,
  },
  playerName: {
    fontSize: Typography.md,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  currentPlayerName: {
    fontWeight: '700',
    color: Colors.primary,
  },
  teamName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  teamLabel: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  playerCount: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    marginTop: 2,
  },

  // Score
  scoreContainer: {
    alignItems: 'flex-end',
    minWidth: 60,
  },
  totalScore: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  grossScore: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
  },
});
