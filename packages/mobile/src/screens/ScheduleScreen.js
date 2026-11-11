import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  SectionList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { supabase } from '../config/supabase';
import { CommonStyles, Colors, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDateLocal } from '../utils/dateUtils';

export default function ScheduleScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { playerData } = useAuth();

  const myTeamId = playerData?.teamInfo?.team_id ?? null;
  const myTeamName = playerData?.teamInfo?.team_name ?? null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [weeks, setWeeks] = useState([]); // [{ week, date, isComplete, isSkipped, skipReason, matchups }]
  const [seasonId, setSeasonId] = useState(null);
  const [seasonName, setSeasonName] = useState(null);

  const fetchSchedule = useCallback(async () => {
    setError(null);
    try {
      // Resolve the active season
      let sid = playerData?.upcomingMatches?.[0]?.season_id ?? null;
      if (!sid) {
        const { data } = await supabase
          .from('seasons')
          .select('id, name')
          .eq('is_active', true)
          .order('start_date', { ascending: false })
          .limit(1)
          .maybeSingle();
        sid = data?.id ?? null;
        if (data?.name) setSeasonName(data.name);
      }
      if (!sid) { setWeeks([]); return; }
      setSeasonId(sid);

      // Fetch all team-level matches for the season (one row per unique matchup)
      const { data: matchRows, error: matchErr } = await supabase
        .from('matches')
        .select(`
          week_number,
          date,
          status,
          skip_reason,
          home_team_id,
          away_team_id,
          home_team:home_team_id(id, name),
          away_team:away_team_id(id, name),
          course:course_id(name)
        `)
        .eq('season_id', sid)
        .order('week_number', { ascending: true })
        .order('date', { ascending: true });

      if (matchErr) throw matchErr;

      // Deduplicate to one row per (week, home_team, away_team) — player_matches gives
      // multiple rows per matchup. Use a Set keyed by team pair + week.
      const seenMatchups = new Set();
      const uniqueRows = (matchRows || []).filter((m) => {
        const key = `${m.week_number}|${[m.home_team_id, m.away_team_id].sort().join('|')}`;
        if (seenMatchups.has(key)) return false;
        seenMatchups.add(key);
        return true;
      });

      // Group by week
      const weekMap = new Map();
      uniqueRows.forEach((m) => {
        const wk = m.week_number ?? 0;
        if (!weekMap.has(wk)) {
          weekMap.set(wk, { week: wk, date: m.date, matchups: [], allDone: true, isSkipped: false, skipReason: null });
        }
        const entry = weekMap.get(wk);
        if (m.date && !entry.date) entry.date = m.date;
        if (m.status !== 'completed') entry.allDone = false;
        if (m.status === 'cancelled' && m.skip_reason) {
          entry.isSkipped = true;
          entry.skipReason = m.skip_reason;
        } else {
          entry.matchups.push({
            homeTeamId: m.home_team_id,
            homeTeamName: m.home_team?.name ?? 'TBD',
            awayTeamId: m.away_team_id,
            awayTeamName: m.away_team?.name ?? 'TBD',
            courseName: m.course?.name ?? null,
            status: m.status,
          });
        }
      });

      const sorted = Array.from(weekMap.values()).sort((a, b) => a.week - b.week);
      setWeeks(sorted);
    } catch (err) {
      console.error('[ScheduleScreen] fetch failed:', err);
      setError('Failed to load schedule. Pull down to retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [playerData?.upcomingMatches]);

  useEffect(() => { fetchSchedule(); }, [fetchSchedule]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchSchedule();
  }, [fetchSchedule]);

  const goToWeek = (week) => {
    navigation.navigate('WeeklyTeeSheet', { initialWeek: week, seasonId });
  };

  if (loading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary, justifyContent: 'center', alignItems: 'center' }]}>
        <LoadingSpinner text="Loading schedule..." color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl }]}>
        <Text style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (weeks.length === 0) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl }]}>
        <Text style={styles.emptyIcon}>📅</Text>
        <Text style={styles.emptyText}>No schedule found for this season.</Text>
      </View>
    );
  }

  // SectionList: each week is a section header + matchup rows
  const sections = weeks.map((w) => ({
    week: w.week,
    date: w.date,
    isComplete: w.allDone,
    isSkipped: w.isSkipped,
    skipReason: w.skipReason,
    data: w.isSkipped ? [] : w.matchups,
  }));

  const renderSectionHeader = ({ section }) => {
    const dateStr = section.date ? formatDateLocal(section.date) : null;
    return (
      <TouchableOpacity
        style={[styles.weekHeader, section.isSkipped && styles.weekHeaderSkipped]}
        onPress={() => !section.isSkipped && goToWeek(section.week)}
        activeOpacity={section.isSkipped ? 1 : 0.6}
      >
        <View style={styles.weekHeaderLeft}>
          <Text style={styles.weekLabel}>Week {section.week}</Text>
          {dateStr ? <Text style={styles.weekDate}>{dateStr}</Text> : null}
          {section.isSkipped && section.skipReason ? (
            <Text style={styles.skipReason}>{section.skipReason}</Text>
          ) : null}
        </View>
        <View style={styles.weekHeaderRight}>
          {section.isComplete && !section.isSkipped && (
            <View style={styles.donePill}>
              <Text style={styles.donePillText}>✓ Done</Text>
            </View>
          )}
          {!section.isSkipped && (
            <Text style={styles.chevron}>›</Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderItem = ({ item: matchup, section }) => {
    const isMyMatch = myTeamId && (matchup.homeTeamId === myTeamId || matchup.awayTeamId === myTeamId);
    return (
      <TouchableOpacity
        style={[styles.matchupRow, isMyMatch && styles.matchupRowMine]}
        onPress={() => goToWeek(section.week)}
        activeOpacity={0.6}
      >
        <View style={styles.matchupTeams}>
          <Text style={[styles.teamName, matchup.homeTeamId === myTeamId && styles.teamNameMine]} numberOfLines={1}>
            {matchup.homeTeamName}
          </Text>
          <Text style={styles.vs}>vs</Text>
          <Text style={[styles.teamName, matchup.awayTeamId === myTeamId && styles.teamNameMine]} numberOfLines={1}>
            {matchup.awayTeamName}
          </Text>
        </View>
        {matchup.courseName ? (
          <Text style={styles.courseName} numberOfLines={1}>{matchup.courseName}</Text>
        ) : null}
        {matchup.status === 'in_progress' && (
          <View style={styles.livePill}>
            <Text style={styles.livePillText}>LIVE</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SectionList
      style={[styles.container]}
      contentContainerStyle={{ paddingBottom: Spacing.xl }}
      sections={sections}
      keyExtractor={(item, idx) => `${item.homeTeamId}-${item.awayTeamId}-${idx}`}
      renderSectionHeader={renderSectionHeader}
      renderItem={renderItem}
      stickySectionHeadersEnabled={false}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
      }
      ListHeaderComponent={
        seasonName ? (
          <View style={styles.seasonHeader}>
            <Text style={styles.seasonName}>{seasonName} Season</Text>
          </View>
        ) : null
      }
    />
  );
}

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  seasonHeader: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  seasonName: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.cardBackground,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
    marginTop: Spacing.sm,
  },
  weekHeaderSkipped: {
    opacity: 0.6,
  },
  weekHeaderLeft: {
    flex: 1,
  },
  weekHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  weekLabel: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  weekDate: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginTop: 1,
  },
  skipReason: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginTop: 2,
  },
  donePill: {
    backgroundColor: Colors.success + '22',
    borderRadius: 10,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  donePillText: {
    fontSize: Typography.xs,
    fontWeight: '600',
    color: Colors.success,
  },
  chevron: {
    fontSize: 20,
    color: colors.textSecondary,
    marginLeft: 2,
  },
  matchupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderLight,
  },
  matchupRowMine: {
    backgroundColor: Colors.primary + '10',
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  matchupTeams: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
  },
  teamName: {
    fontSize: Typography.sm,
    color: colors.textPrimary,
    fontWeight: '500',
    flexShrink: 1,
  },
  teamNameMine: {
    fontWeight: '700',
    color: Colors.primary,
  },
  vs: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginHorizontal: 2,
  },
  courseName: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginLeft: Spacing.sm,
    flexShrink: 0,
    maxWidth: 100,
    textAlign: 'right',
  },
  livePill: {
    backgroundColor: Colors.warning + '22',
    borderRadius: 8,
    paddingHorizontal: Spacing.xs,
    paddingVertical: 2,
    marginLeft: Spacing.xs,
  },
  livePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.warning,
  },
  errorText: {
    fontSize: Typography.md,
    color: Colors.error,
    textAlign: 'center',
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  emptyText: {
    fontSize: Typography.md,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
