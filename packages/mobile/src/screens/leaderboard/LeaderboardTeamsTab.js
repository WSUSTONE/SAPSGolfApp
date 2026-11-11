import React from 'react';
import { View, Text, TouchableOpacity, Platform, ScrollView } from 'react-native';
import { CommonStyles, Colors, Spacing, Typography } from '../../styles/CommonStyles';
import EnhancedCard from '../../components/ui/EnhancedCard';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import { formatDateLocal } from '../../utils/dateUtils';

export default function LeaderboardTeamsTab({
  isLoadingTeams,
  teamLeaderboardData,
  sortedTeamLeaderboard,
  teamWeeklyData,
  expandedWeeks,
  onToggleWeek,
  colors,
  styles,
  currentSeason,
  seasonWeeks,
  halfSeasonView,
  onChangeHalfSeasonView,
  playerLeaderboardData,
  teamSortField,
  teamSortDirection,
  onChangeTeamSort,
  onChangeTeamSortDirection,
}) {
  if (isLoadingTeams) {
    return <LoadingSpinner text="Loading team standings..." color={colors.primary} />;
  }

  // Calculate split season info.
  // split_week_number is the FIRST week of the second half (matches DB view
  // logic: week_number < split_week_number => first half).
  const hasSplitSeason = currentSeason?.split_week_number != null;
  // seasonWeeks is an array of { week_number, isPlayed }. Find the latest week
  // that has actually started (in_progress or completed). Fall back to the max
  // scheduled week only if nothing has been played yet.
  const playedWeekNumbers = (seasonWeeks || [])
    .filter(w => w && w.isPlayed)
    .map(w => w.week_number);
  const scheduledWeekNumbers = (seasonWeeks || [])
    .map(w => (w && typeof w === 'object' ? w.week_number : w))
    .filter(n => typeof n === 'number');
  const currentWeek = playedWeekNumbers.length > 0
    ? Math.max(...playedWeekNumbers)
    : (scheduledWeekNumbers.length > 0 ? Math.max(...scheduledWeekNumbers) : 0);
  // Weeks remaining in the first half. If split=9 and current=8 → 0 (last week of 1st half).
  const weeksUntilSplit = hasSplitSeason
    ? (currentSeason.split_week_number - 1) - currentWeek
    : 0;
  const isInSecondHalf = hasSplitSeason && currentWeek >= currentSeason.split_week_number;

  // Compute team absence totals from player data
  const teamAbsenceMap = React.useMemo(() => {
    const map = new Map();
    (playerLeaderboardData || []).forEach(p => {
      if (!p.team_id) return;
      const cur = map.get(p.team_id) || { total: 0, first: 0, second: 0 };
      map.set(p.team_id, {
        total: cur.total + (p.times_absent || 0),
        first: cur.first + (p.first_half_absences || 0),
        second: cur.second + (p.second_half_absences || 0),
      });
    });
    return map;
  }, [playerLeaderboardData]);

  // Get display values based on view mode
  const getDisplayValues = (team) => {
    const absences = teamAbsenceMap.get(team.team_id) || { total: 0, first: 0, second: 0 };
    if (halfSeasonView === 'first') {
      return {
        rank: team.first_half_rank || '-',
        points: team.first_half_points || 0,
        matches: team.first_half_matches || 0,
        wins: team.first_half_wins || 0,
        absences: absences.first,
      };
    }
    if (halfSeasonView === 'second') {
      return {
        rank: team.second_half_rank || '-',
        points: team.second_half_points || 0,
        matches: team.second_half_matches || 0,
        wins: team.second_half_wins || 0,
        absences: absences.second,
      };
    }
    return {
      rank: team.rank || '-',
      points: team.total_points || 0,
      matches: team.matches_played || 0,
      wins: team.matches_won || 0,
      absences: absences.total,
    };
  };

  // Render minimal split-season banner: one line, e.g. "Split Season · 1st Half (1-8) · Week 8"
  const renderSplitSeasonBanner = () => {
    if (!hasSplitSeason) return null;

    const split = currentSeason.split_week_number;
    const phase = isInSecondHalf ? '2nd Half' : '1st Half';
    const maxWeek = scheduledWeekNumbers.length > 0 ? Math.max(...scheduledWeekNumbers) : split;
    const range = isInSecondHalf ? `(${split}-${maxWeek})` : `(1-${split - 1})`;
    const displayWeek = currentWeek > 0 ? currentWeek : (split === 1 ? split : 1);
    const statusText = `${phase} ${range} · Week ${displayWeek}`;

    return (
      <View
        style={{
          marginBottom: Spacing.md,
          paddingHorizontal: Spacing.sm,
          paddingVertical: Spacing.xs,
          borderLeftWidth: 4,
          borderLeftColor: colors.primary,
          borderRadius: 4,
          backgroundColor: colors.cardBackground,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Text style={{ color: colors.text, fontSize: Typography.sm }}>
          <Text style={{ fontWeight: '600' }}>Split Season</Text>
          <Text style={{ color: colors.textSecondary }}>{'  ·  '}</Text>
          {statusText}
        </Text>
      </View>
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
            backgroundColor: halfSeasonView === 'combined' ? colors.primary : colors.cardBackground,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: halfSeasonView === 'combined' ? colors.primary : colors.border,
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
            backgroundColor: halfSeasonView === 'first' ? colors.primary : colors.cardBackground,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: halfSeasonView === 'first' ? colors.primary : colors.border,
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
            backgroundColor: halfSeasonView === 'second' ? colors.primary : !hasSecondHalfData ? colors.disabled : colors.cardBackground,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: halfSeasonView === 'second' ? colors.primary : colors.border,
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

  // Available sort fields change based on the split-season view
  const getSortFields = () => {
    if (halfSeasonView === 'first') {
      return [
        { field: 'first_half_rank', label: 'Rank' },
        { field: 'team_name', label: 'Team' },
        { field: 'first_half_points', label: 'Pts' },
        { field: 'first_half_wins', label: 'Wins' },
        { field: 'first_half_matches', label: 'Played' },
      ];
    }
    if (halfSeasonView === 'second') {
      return [
        { field: 'second_half_rank', label: 'Rank' },
        { field: 'team_name', label: 'Team' },
        { field: 'second_half_points', label: 'Pts' },
        { field: 'second_half_wins', label: 'Wins' },
        { field: 'second_half_matches', label: 'Played' },
      ];
    }
    return [
      { field: 'rank', label: 'Rank' },
      { field: 'team_name', label: 'Team' },
      { field: 'total_points', label: 'Pts' },
      { field: 'matches_won', label: 'Wins' },
      { field: 'matches_played', label: 'Played' },
    ];
  };

  const handleSort = (field) => {
    if (teamSortField === field) {
      onChangeTeamSortDirection(teamSortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      onChangeTeamSort(field);
      onChangeTeamSortDirection('asc');
    }
  };

  const sortArrow = (field) => {
    if (teamSortField !== field) return '';
    return teamSortDirection === 'asc' ? ' ▲' : ' ▼';
  };

  const renderSortHeader = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: Spacing.sm,
        paddingHorizontal: Spacing.xs,
      }}
    >
      {getSortFields().map(({ field, label }) => (
        <TouchableOpacity
          key={field}
          onPress={() => handleSort(field)}
          style={{ paddingVertical: 4, paddingRight: 14 }}
        >
          <Text style={{ fontSize: Typography.xs, fontWeight: '700', color: colors.primary }}>
            {label}{sortArrow(field)}
          </Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  return (
    <>
      {hasSplitSeason && renderSplitSeasonBanner()}
      {hasSplitSeason && renderViewToggle()}
      
      {teamLeaderboardData.length > 0 && (
        <>
          <Text style={styles.sectionHeader}>{getHeaderText()}</Text>
          {renderSortHeader()}
          {sortedTeamLeaderboard.map((team, index) => {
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
                    <View style={[styles.rankBadge, { backgroundColor: index === 0 ? '#f59e0b' : colors.primary }]}>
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
                      points
                    </Text>
                    {display.absences > 0 && (
                      <Text style={[CommonStyles.cardDetail, { fontSize: Typography.xs, color: colors.error || '#ef4444' }]}>
                        {display.absences} absent
                      </Text>
                    )}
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
