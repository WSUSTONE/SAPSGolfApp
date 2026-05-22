import React from 'react';
import { View, Text, TouchableOpacity, Platform, ScrollView } from 'react-native';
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
  currentSeason,
  seasonWeeks,
  halfSeasonView,
  onChangeHalfSeasonView,
}) {
  if (isLoadingTeams) {
    return <LoadingSpinner text="Loading team standings..." color={Colors.primary} />;
  }

  // Calculate split season info
  const hasSplitSeason = currentSeason?.split_week_number != null;
  const currentWeek = seasonWeeks.length > 0 ? Math.max(...seasonWeeks) : 0;
  const weeksUntilSplit = hasSplitSeason ? currentSeason.split_week_number - currentWeek : 0;
  const isInSecondHalf = weeksUntilSplit < 0;

  // Get display values based on view mode
  const getDisplayValues = (team) => {
    if (halfSeasonView === 'first') {
      return {
        rank: team.first_half_rank || '-',
        points: team.first_half_points || 0,
        matches: team.first_half_matches || 0,
        wins: team.first_half_wins || 0,
      };
    }
    if (halfSeasonView === 'second') {
      return {
        rank: team.second_half_rank || '-',
        points: team.second_half_points || 0,
        matches: team.second_half_matches || 0,
        wins: team.second_half_wins || 0,
      };
    }
    return {
      rank: team.rank || '-',
      points: team.total_points || 0,
      matches: team.matches_played || 0,
      wins: team.matches_won || 0,
    };
  };

  // Render split season countdown banner
  const renderSplitSeasonBanner = () => {
    if (!hasSplitSeason) return null;

    let statusText = '';
    let statusColor = Colors.warning;
    
    if (weeksUntilSplit > 0) {
      statusText = `${weeksUntilSplit} week${weeksUntilSplit === 1 ? '' : 's'} until 2nd Half`;
      statusColor = '#f59e0b'; // warning orange
    } else if (weeksUntilSplit === 0) {
      statusText = 'Last week of 1st Half!';
      statusColor = '#ef4444'; // error red
    } else {
      const weeksIntoSecond = Math.abs(weeksUntilSplit);
      statusText = `Week ${weeksIntoSecond} of 2nd Half`;
      statusColor = '#22c55e'; // success green
    }

    return (
      <EnhancedCard style={{ marginBottom: Spacing.md, backgroundColor: '#667eea' }}>
        <View style={{ padding: Spacing.sm }}>
          <Text style={{ color: 'white', fontWeight: '700', fontSize: Typography.md }}>
            📅 Split Season: Week {currentSeason.split_week_number} marks 1st Half end
          </Text>
          <View style={[CommonStyles.row, { marginTop: Spacing.xs, justifyContent: 'space-between' }]}>
            <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: Typography.sm }}>
              Team standings reset after Week {currentSeason.split_week_number}
            </Text>
            <View style={{ backgroundColor: statusColor, paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: 4 }}>
              <Text style={{ color: 'white', fontWeight: '700', fontSize: Typography.xs }}>
                {statusText}
              </Text>
            </View>
          </View>
          <Text style={{ color: 'rgba(255,255,255,0.8)', fontSize: Typography.xs, marginTop: Spacing.xs }}>
            Individual player points accumulate across full season
          </Text>
        </View>
      </EnhancedCard>
    );
  };

  // Render view toggle buttons for split seasons
  const renderViewToggle = () => {
    if (!hasSplitSeason) return null;

    const hasSecondHalfData = teamLeaderboardData.some(t => (t.second_half_matches || 0) > 0);

    return (
      <View style={[CommonStyles.row, { marginBottom: Spacing.md, gap: Spacing.xs }]}>
        <TouchableOpacity
          onPress={() => onChangeHalfSeasonView('combined')}
          style={{
            flex: 1,
            paddingVertical: Spacing.sm,
            paddingHorizontal: Spacing.xs,
            backgroundColor: halfSeasonView === 'combined' ? Colors.primary : colors.cardBackground,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: halfSeasonView === 'combined' ? Colors.primary : colors.border,
          }}
        >
          <Text
            style={{
              textAlign: 'center',
              fontWeight: '600',
              fontSize: Typography.xs,
              color: halfSeasonView === 'combined' ? 'white' : colors.text,
            }}
          >
            Combined
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onChangeHalfSeasonView('first')}
          style={{
            flex: 1,
            paddingVertical: Spacing.sm,
            paddingHorizontal: Spacing.xs,
            backgroundColor: halfSeasonView === 'first' ? Colors.primary : colors.cardBackground,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: halfSeasonView === 'first' ? Colors.primary : colors.border,
          }}
        >
          <Text
            style={{
              textAlign: 'center',
              fontWeight: '600',
              fontSize: Typography.xs,
              color: halfSeasonView === 'first' ? 'white' : colors.text,
            }}
          >
            1st Half
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => onChangeHalfSeasonView('second')}
          disabled={!hasSecondHalfData}
          style={{
            flex: 1,
            paddingVertical: Spacing.sm,
            paddingHorizontal: Spacing.xs,
            backgroundColor: halfSeasonView === 'second' ? Colors.primary : !hasSecondHalfData ? colors.disabled : colors.cardBackground,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: halfSeasonView === 'second' ? Colors.primary : colors.border,
            opacity: !hasSecondHalfData ? 0.5 : 1,
          }}
        >
          <Text
            style={{
              textAlign: 'center',
              fontWeight: '600',
              fontSize: Typography.xs,
              color: halfSeasonView === 'second' ? 'white' : !hasSecondHalfData ? colors.textSecondary : colors.text,
            }}
          >
            2nd Half
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  // Get header text based on view
  const getHeaderText = () => {
    if (halfSeasonView === 'first') return '1st Half Standings';
    if (halfSeasonView === 'second') return '2nd Half Standings';
    return 'Season Standings';
  };

  return (
    <>
      {hasSplitSeason && renderSplitSeasonBanner()}
      {hasSplitSeason && renderViewToggle()}
      
      {teamLeaderboardData.length > 0 && (
        <>
          <Text style={styles.sectionHeader}>{getHeaderText()}</Text>
          {teamLeaderboardData.map((team, index) => {
            const display = getDisplayValues(team);
            return (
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
                      <Text style={styles.rankBadgeText}>#{display.rank}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[CommonStyles.listItemTitle, { fontWeight: '700' }]}>{team.team_name}</Text>
                      {hasSplitSeason && halfSeasonView === 'combined' && (
                        <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>
                          {team.first_half_points || 0} pts 1st • {team.second_half_points || 0} pts 2nd
                        </Text>
                      )}
                    </View>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[CommonStyles.listItemPointsText, { fontSize: Typography.lg, fontWeight: '700' }]}>
                      {parseFloat(display.points).toFixed(1)}
                    </Text>
                    <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs }]}>
                      {display.wins}-{display.matches - display.wins} ({display.matches} played)
                    </Text>
                  </View>
                </View>
              </EnhancedCard>
            );
          })}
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
