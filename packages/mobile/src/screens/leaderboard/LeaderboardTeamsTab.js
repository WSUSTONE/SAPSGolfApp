import React from 'react';
import { View, Text, TouchableOpacity, Platform } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';
import EnhancedCard from '../../components/ui/EnhancedCard';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDateLocal } from '../../utils/dateUtils';

export default function LeaderboardTeamsTab({
  isLoadingTeams,
  teamLeaderboardData,
  teamWeeklyData,
  expandedWeeks,
  onToggleWeek,
  colors,
  styles,
}) {
  if (isLoadingTeams) {
    return <LoadingSpinner text="Loading team standings..." color={Colors.primary} />;
  }

  return (
    <>
      {teamLeaderboardData.length > 0 && (
        <>
          <Text style={styles.sectionHeader}>Season Standings</Text>
          {teamLeaderboardData.map((team, index) => (
            <EnhancedCard
              key={team.team_id}
              style={[
                { marginBottom: Spacing.sm },
                Platform.OS === 'ios' ? { backgroundColor: 'rgba(255,255,255,0.62)' } : null,
              ]}
            >
              <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
                <View style={[CommonStyles.row, { flex: 1 }]}>
                  <View style={[styles.rankBadge, { backgroundColor: index === 0 ? '#f59e0b' : Colors.primary }]}>
                    <Text style={styles.rankBadgeText}>#{team.rank || index + 1}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[CommonStyles.listItemTitle, { fontWeight: '700' }]}>{team.team_name}</Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[CommonStyles.listItemPointsText, { fontSize: Typography.lg, fontWeight: '700' }]}>
                    {parseFloat(team.total_points || 0).toFixed(1)}
                  </Text>
                  <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>pts</Text>
                </View>
              </View>
            </EnhancedCard>
          ))}
        </>
      )}

      {teamWeeklyData.length > 0 && (
        <>
          <Text style={styles.sectionHeader}>Match Results</Text>
          {teamWeeklyData.map((match) => {
            const isExpanded = expandedWeeks.has(match.match_id);
            return (
              <View key={match.match_id} style={{ marginBottom: Spacing.sm }}>
                <TouchableOpacity
                  onPress={() => onToggleWeek(match.match_id)}
                  style={[styles.weekHeader, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.matchWeekLabel, { flex: 0 }]}>Week {match.week_number}</Text>
                  <Text style={[CommonStyles.cardDetail, { flex: 1, marginHorizontal: Spacing.sm }]} numberOfLines={1}>
                    {match.home_team_name} vs {match.away_team_name}
                  </Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{isExpanded ? '▲' : '▼'}</Text>
                </TouchableOpacity>

                {isExpanded && (
                  <EnhancedCard size="sm" dense={true} style={{ marginTop: 2, marginBottom: 0 }}>
                    <View style={styles.matchScoreRow}>
                      <View style={[styles.matchTeamBlock, match.winner === 'home' && styles.winnerBlock]}>
                        <Text style={styles.matchTeamName} numberOfLines={1}>{match.home_team_name}</Text>
                        <Text style={styles.matchScore}>{match.home_score.toFixed(1)}</Text>
                        {match.winner === 'home' && <Text style={styles.winBadge}>WIN</Text>}
                      </View>
                      <Text style={styles.vsText}>vs</Text>
                      <View style={[styles.matchTeamBlock, styles.matchTeamBlockRight, match.winner === 'away' && styles.winnerBlock]}>
                        <Text style={styles.matchTeamName} numberOfLines={1}>{match.away_team_name}</Text>
                        <Text style={styles.matchScore}>{match.away_score.toFixed(1)}</Text>
                        {match.winner === 'away' && <Text style={styles.winBadge}>WIN</Text>}
                      </View>
                    </View>
                    {match.winner === 'tie' && <Text style={styles.tieText}>TIE</Text>}
                    {match.date && (
                      <Text style={[CommonStyles.cardDetail, { textAlign: 'center', marginTop: Spacing.xs, fontSize: Typography.xs }]}> 
                        {formatDateLocal(match.date)}
                      </Text>
                    )}
                  </EnhancedCard>
                )}
              </View>
            );
          })}
        </>
      )}

      {teamLeaderboardData.length === 0 && teamWeeklyData.length === 0 && (
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>No Team Data Yet</Text>
          <Text style={CommonStyles.emptyText}>Team standings will appear after matches are completed.</Text>
        </View>
      )}
    </>
  );
}
