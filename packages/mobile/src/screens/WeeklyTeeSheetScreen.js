import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { serviceFactory, supabase } from '../config/supabase';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { formatDateLocal, formatTeeTime } from '../utils/dateUtils';
import { RookieBadge } from '../components/ui/RookieBadge';

export default function WeeklyTeeSheetScreen({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { playerData, isAdmin, adminModeEnabled } = useAuth();

  const initialWeek = route?.params?.initialWeek ?? null;
  const initialSeasonId = route?.params?.seasonId ?? null;

  const [selectedSeasonId, setSelectedSeasonId] = useState(initialSeasonId);
  const [weeks, setWeeks] = useState([]);
  const [selectedWeek, setSelectedWeek] = useState(initialWeek);
  const [searchTerm, setSearchTerm] = useState('');
  const [matches, setMatches] = useState([]);
  const [loadingWeeks, setLoadingWeeks] = useState(true);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());
  const [tournamentSections, setTournamentSections] = useState([]);

  const weekScrollRef = useRef(null);
  const weekChipXRef = useRef({});
  const weekChipWidthRef = useRef({});
  const weekScrollWidthRef = useRef(0);

  const scrollSelectedWeekIntoView = useCallback((weekNumber, animated = true) => {
    if (weekNumber == null) return;
    const x = weekChipXRef.current[weekNumber];
    const w = weekChipWidthRef.current[weekNumber];
    if (x == null || w == null || !weekScrollRef.current) return;
    const viewportW = weekScrollWidthRef.current || 0;
    // Center the chip if we know the viewport width, otherwise just bring it in.
    const target = viewportW > 0 ? Math.max(0, x - viewportW / 2 + w / 2) : Math.max(0, x - 12);
    weekScrollRef.current.scrollTo({ x: target, animated });
  }, []);

  useEffect(() => {
    // After layouts settle, scroll the selected chip into view.
    const t = setTimeout(() => scrollSelectedWeekIntoView(selectedWeek, false), 50);
    return () => clearTimeout(t);
  }, [selectedWeek, weeks.length, scrollSelectedWeekIntoView]);

  const resolveSeasonAndWeeks = useCallback(async () => {
    setLoadingWeeks(true);
    setError(null);
    try {
      let seasonId = initialSeasonId || playerData?.upcomingMatches?.[0]?.season_id || null;

      if (!seasonId) {
        const { data: seasonData } = await supabase
          .from('seasons')
          .select('id')
          .eq('is_active', true)
          .order('start_date', { ascending: false })
          .limit(1)
          .maybeSingle();

        seasonId = seasonData?.id || null;
      }

      if (!seasonId) {
        setSelectedSeasonId(null);
        setWeeks([]);
        setSelectedWeek(null);
        return;
      }

      setSelectedSeasonId(seasonId);

      const { data: seasonMatches } = await supabase
        .from('matches')
        .select('week_number, date, status')
        .eq('season_id', seasonId)
        .order('week_number', { ascending: true });

      const weekMap = new Map();
      (seasonMatches || []).forEach((match) => {
        if (match.week_number == null) return;
        const existing = weekMap.get(match.week_number);
        if (!existing) {
          weekMap.set(match.week_number, { date: match.date || null, allDone: match.status === 'completed' });
        } else {
          existing.allDone = existing.allDone && match.status === 'completed';
        }
      });

      const seasonWeeks = Array.from(weekMap.entries()).map(([weekNumber, { date, allDone }]) => ({
        week_number: weekNumber,
        label: `Week ${weekNumber}`,
        match_date: date,
        is_done: allDone,
      }));

      // Add tournament days (dates with no league week) so a tournament-only
      // week (e.g. a year-end scramble) is selectable here too.
      const { data: trounds } = await supabase
        .from('tournament_rounds')
        .select('date, tournaments!inner(name, season_id)')
        .eq('tournaments.season_id', seasonId)
        .not('date', 'is', null);
      const leagueDates = new Set(seasonWeeks.map((w) => w.match_date).filter(Boolean));
      const seenTournDates = new Set();
      let synthetic = -1;
      (trounds || []).forEach((tr) => {
        const d = tr.date;
        if (!d || leagueDates.has(d) || seenTournDates.has(d)) return;
        seenTournDates.add(d);
        seasonWeeks.push({
          week_number: synthetic--,
          label: tr.tournaments?.name || 'Tournament',
          match_date: d,
          is_done: false,
          tournament_only: true,
        });
      });
      seasonWeeks.sort((a, b) => (a.match_date || '').localeCompare(b.match_date || ''));

      setWeeks(seasonWeeks);

      const upcomingWeek = initialWeek ?? playerData?.upcomingMatches?.[0]?.week_number ?? null;
      const resolvedWeek =
        (upcomingWeek != null && seasonWeeks.some((w) => w.week_number === upcomingWeek) && upcomingWeek) ||
        seasonWeeks[0]?.week_number ||
        null;

      setSelectedWeek(resolvedWeek);
    } catch (err) {
      console.error('Error loading weekly tee sheet metadata:', err);
      setError('Failed to load tee sheet weeks. Pull down to retry.');
    } finally {
      setLoadingWeeks(false);
    }
  }, [initialSeasonId, initialWeek, playerData?.upcomingMatches]);

  const loadMatches = useCallback(async () => {
    if (!selectedSeasonId || selectedWeek == null) return;

    setLoadingMatches(true);
    setError(null);
    try {
      const matchesService = serviceFactory.getMatchesService();
      const result = await matchesService.getPlayerMatchesByWeek(selectedSeasonId, selectedWeek);

      if (result.success) {
        setMatches(result.data || []);
      } else {
        setMatches([]);
        setError(result.error || 'Failed to load tee sheet matches.');
      }
    } catch (err) {
      console.error('Error loading weekly tee sheet matches:', err);
      setMatches([]);
      setError('Failed to load tee sheet matches. Pull down to retry.');
    } finally {
      setLoadingMatches(false);
    }
  }, [selectedSeasonId, selectedWeek]);

  // Load tournament tee-time groups for the selected week's date (matched by date).
  useEffect(() => {
    const selDate = weeks.find((w) => w.week_number === selectedWeek)?.match_date || null;
    if (!selectedSeasonId || !selDate) { setTournamentSections([]); return; }
    let cancelled = false;
    (async () => {
      const { data: rounds } = await supabase
        .from('tournament_rounds')
        .select('id, tournament_id, name, round_number, tournaments!inner(name, scoring_type, season_id)')
        .eq('tournaments.season_id', selectedSeasonId)
        .eq('date', selDate);
      const roundList = rounds || [];
      if (roundList.length === 0) { if (!cancelled) setTournamentSections([]); return; }
      const sections = [];
      for (const r of roundList) {
        const { data: pg } = await supabase.rpc('get_playing_groups', {
          p_tournament_id: r.tournament_id,
          p_round_id: r.id,
        });
        const groups = (pg || [])
          .map((g) => ({
            teeTime: g.tee_time || null,
            startingHole: g.starting_hole ?? null,
            players: (g.players || []).map((p) => ({ name: p.player_name || 'Unknown', teamName: p.team_name || null })),
          }))
          .sort((a, b) => (a.teeTime || 'zz').localeCompare(b.teeTime || 'zz'));
        if (groups.length > 0) {
          sections.push({
            roundId: r.id,
            roundName: r.name || `Round ${r.round_number}`,
            tournamentId: r.tournament_id,
            tournamentName: r.tournaments?.name || 'Tournament',
            scoringType: r.tournaments?.scoring_type || '',
            groups,
          });
        }
      }
      if (!cancelled) setTournamentSections(sections);
    })();
    return () => { cancelled = true; };
  }, [selectedSeasonId, selectedWeek, weeks]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await resolveSeasonAndWeeks();
    } finally {
      setRefreshing(false);
    }
  }, [resolveSeasonAndWeeks]);

  useEffect(() => {
    resolveSeasonAndWeeks();
    const year = new Date().getFullYear();
    supabase
      .from('players')
      .select('id')
      .eq('year_joined', year)
      .then(({ data }) => setRookiePlayerIds(new Set((data ?? []).map(p => p.id))));
  }, [resolveSeasonAndWeeks]);

  useEffect(() => {
    loadMatches();
  }, [loadMatches]);

  const deduplicatedMatches = useMemo(() => {
    const seen = new Set();
    return matches.filter((pm) => {
      const ids = [pm.player_id, pm.opponent_id || ''].sort().join('|');
      const key = `${pm.match_id || pm.id}|${ids}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return deduplicatedMatches;

    return deduplicatedMatches.filter((pm) => {
      const fields = [
        pm.player_name,
        pm.opponent_name,
        pm.home_team_name,
        pm.away_team_name,
        pm.course_name,
        pm.match_name,
        pm.tee_time ? formatTeeTime(pm.tee_time) : null,
      ]
        .filter(Boolean)
        .map((value) => String(value).toLowerCase());

      return fields.some((value) => value.includes(term));
    });
  }, [deduplicatedMatches, searchTerm]);

  const teeTimeGroups = useMemo(() => {
    const groups = {};
    filteredMatches.forEach((pm) => {
      const key = pm.tee_time || 'unassigned';
      if (!groups[key]) groups[key] = [];
      groups[key].push(pm);
    });

    return Object.entries(groups)
      .sort(([a], [b]) => {
        if (a === 'unassigned') return 1;
        if (b === 'unassigned') return -1;
        return a.localeCompare(b);
      })
      .map(([teeTimeKey, groupMatches]) => ({
        teeTimeKey,
        matches: groupMatches.sort((a, b) => {
          const sideOrder = (side) => {
            if (side === 'front') return 0;
            if (side === 'back') return 1;
            return 2;
          };

          const sideCompare = sideOrder(a.nine_played) - sideOrder(b.nine_played);
          if (sideCompare !== 0) return sideCompare;

          const aCourse = a.course_name || '';
          const bCourse = b.course_name || '';
          const courseCompare = aCourse.localeCompare(bCourse);
          if (courseCompare !== 0) return courseCompare;

          return (a.player_name || '').localeCompare(b.player_name || '');
        }),
      }));
  }, [filteredMatches]);

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />
        }
      >
        <View style={styles.titleRow}>
          <Text style={styles.title}>Weekly Tee Sheet</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Schedule')} style={styles.scheduleLink}>
            <Text style={[styles.scheduleLinkText, { color: colors.primary }]}>Full Season ›</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          ref={weekScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.weekScroll}
          onLayout={(e) => { weekScrollWidthRef.current = e.nativeEvent.layout.width; }}
        >
          <View style={styles.weekRow}>
            {weeks.map((week) => {
              const selected = selectedWeek === week.week_number;
              const done = week.is_done && !selected;
              const adminActive = isAdmin && adminModeEnabled;
              const canPress = !done || adminActive;
              return (
                <TouchableOpacity
                  key={week.week_number}
                  onLayout={(e) => {
                    weekChipXRef.current[week.week_number] = e.nativeEvent.layout.x;
                    weekChipWidthRef.current[week.week_number] = e.nativeEvent.layout.width;
                    if (week.week_number === selectedWeek) {
                      scrollSelectedWeekIntoView(week.week_number, false);
                    }
                  }}
                  style={[
                    styles.weekChip,
                    selected && styles.weekChipSelected,
                    done && styles.weekChipDone,
                    !canPress && styles.weekChipDisabled
                  ]}
                  onPress={canPress ? () => setSelectedWeek(week.week_number) : undefined}
                  activeOpacity={canPress ? 0.7 : 1}
                >
                  <Text style={[styles.weekChipText, selected && styles.weekChipTextSelected, done && styles.weekChipTextDone]}>
                    {week.label}
                  </Text>
                  {week.match_date && (
                    <Text style={[styles.weekChipDate, (selected || done) && styles.weekChipTextSelected]}>
                      {formatDateLocal(week.match_date)}
                    </Text>
                  )}
                  {week.is_done && (
                    <Text style={[styles.weekChipDoneLabel, selected && styles.weekChipTextSelected]}>
                      ✓ Done
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        <TextInput
          style={styles.searchInput}
          placeholder="Search player, team, course, or tee time"
          placeholderTextColor={colors.textSecondary}
          value={searchTerm}
          onChangeText={setSearchTerm}
          autoCapitalize="none"
          autoCorrect={false}
        />

        {(loadingWeeks || loadingMatches) && (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>Loading tee sheet...</Text>
          </View>
        )}

        {!loadingWeeks && !loadingMatches && error && (
          <Text style={styles.errorText}>{error}</Text>
        )}

        {!loadingWeeks && !loadingMatches && !error && teeTimeGroups.length === 0 && (
          <Text style={styles.emptyText}>No tee times found for this week.</Text>
        )}

        {!loadingWeeks && !loadingMatches && teeTimeGroups.map((group) => {
          const courseName = group.matches[0]?.course_name || null;
          return (
            <View key={group.teeTimeKey} style={styles.groupCard}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupTitle}>
                  {group.teeTimeKey === 'unassigned' ? 'Unassigned' : formatTeeTime(group.teeTimeKey)}
                </Text>
                {courseName ? (
                  <Text style={styles.groupCourse}>{courseName}</Text>
                ) : null}
              </View>
              {group.matches.map((pm, idx) => {
                const playerHcp = pm.player_handicap != null ? Math.round(pm.player_handicap) : null;
                const oppHcp = pm.opponent_handicap != null ? Math.round(pm.opponent_handicap) : null;
                const playerSuffix = [playerHcp != null ? String(playerHcp) : null, pm.player_tee_name].filter(Boolean).join(' · ');
                const oppSuffix = [oppHcp != null ? String(oppHcp) : null, pm.opponent_tee_name].filter(Boolean).join(' · ');
                return (
                  <View key={pm.id} style={[styles.row, idx === 0 && styles.rowFirst]}>
                    <View style={styles.rowMatchup}>
                      {/* Player */}
                      <View style={styles.playerCol}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Text style={styles.playerName} numberOfLines={1} ellipsizeMode="tail">
                            {pm.player_name || 'Unknown'}
                          </Text>
                          {pm.player_id && rookiePlayerIds.has(pm.player_id) && <RookieBadge size={13} />}
                        </View>
                        {playerSuffix ? (
                          <Text style={styles.playerSuffix} numberOfLines={1}>{playerSuffix}</Text>
                        ) : null}
                      </View>

                      <Text style={styles.vsText}>vs</Text>

                      {/* Opponent */}
                      <View style={styles.playerCol}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                          <Text style={styles.playerName} numberOfLines={1} ellipsizeMode="tail">
                            {pm.opponent_name || 'TBD'}
                          </Text>
                          {pm.opponent_id && rookiePlayerIds.has(pm.opponent_id) && <RookieBadge size={13} />}
                        </View>
                        {oppSuffix ? (
                          <Text style={styles.playerSuffix} numberOfLines={1}>{oppSuffix}</Text>
                        ) : null}
                      </View>

                      {/* Nine badge — fixed width so it never competes with names */}
                      {pm.nine_played ? (
                        <View style={styles.sideBadge}>
                          <Text style={styles.sideBadgeText}>
                            {pm.nine_played === 'back' ? 'B9' : pm.nine_played === 'front' ? 'F9' : pm.nine_played}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <Text style={styles.rowSub}>
                      {(pm.home_team_name || 'Team A')} vs {(pm.away_team_name || 'Team B')}
                    </Text>
                  </View>
                );
              })}
            </View>
          );
        })}

        {/* Tournament tee times on this date (scramble / best-ball / b3o4). */}
        {!loadingWeeks && tournamentSections.map((section) => (
          <View key={section.roundId} style={[styles.groupCard, styles.tournamentCard]}>
            <View style={styles.groupHeader}>
              <Text style={styles.groupTitle}>🏆 {section.tournamentName} · {section.roundName}</Text>
              {section.scoringType ? (
                <Text style={styles.groupCourse}>{section.scoringType.replace(/_/g, ' ')}</Text>
              ) : null}
            </View>
            {section.groups.map((g, gi) => {
              const teamName = g.players.find((p) => p.teamName)?.teamName || null;
              return (
                <View key={gi} style={[styles.row, gi === 0 && styles.rowFirst]}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                    <Text style={styles.groupTitle}>{g.teeTime ? formatTeeTime(g.teeTime) : 'Unassigned'}</Text>
                    {teamName ? <Text style={styles.playerSuffix}>{teamName}</Text> : null}
                  </View>
                  <Text style={styles.rowSub}>{g.players.map((p) => p.name).join(' · ') || '—'}</Text>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  content: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  title: {
    fontSize: Typography.xl,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  scheduleLink: {
    paddingVertical: 4,
    paddingLeft: Spacing.sm,
  },
  scheduleLinkText: {
    fontSize: Typography.sm,
    fontWeight: '600',
  },
  subtitle: {
    marginTop: 4,
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginBottom: Spacing.md,
  },
  weekScroll: {
    marginBottom: Spacing.md,
  },
  weekRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  weekChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.cardBackground,
  },
  weekChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  weekChipDone: {
    borderColor: colors.success,
    backgroundColor: colors.success,
  },
  weekChipDisabled: {
    opacity: 0.5,
  },
  weekChipText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  weekChipTextSelected: {
    color: Colors.white,
  },
  weekChipTextDone: {
    color: Colors.white,
  },
  weekChipDate: {
    marginTop: 2,
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  weekChipDoneLabel: {
    marginTop: 2,
    fontSize: Typography.xs,
    fontWeight: '700',
    color: Colors.white,
  },
  searchInput: {
    backgroundColor: colors.cardBackground,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: colors.textPrimary,
    fontSize: Typography.sm,
    marginBottom: Spacing.md,
  },
  loadingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: Spacing.md,
  },
  loadingText: {
    color: colors.textSecondary,
    fontSize: Typography.sm,
  },
  errorText: {
    color: colors.error,
    fontSize: Typography.sm,
  },
  emptyText: {
    color: colors.textSecondary,
    fontSize: Typography.sm,
    textAlign: 'center',
    paddingVertical: Spacing.lg,
  },
  groupCard: {
    backgroundColor: colors.cardBackground,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: 12,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  tournamentCard: {
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  groupTitle: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.primary,
  },
  groupCourse: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  row: {
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
  },
  rowFirst: {
    borderTopWidth: 0,
  },
  // 3-col layout: [playerCol] [vsText] [playerCol] [sideBadge]
  rowMatchup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 3,
  },
  playerCol: {
    flex: 1,
    minWidth: 0, // required for text truncation inside flex
  },
  playerName: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  playerSuffix: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: 1,
  },
  vsText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: colors.textSecondary,
    flexShrink: 0,
  },
  rowSub: {
    color: colors.textSecondary,
    fontSize: Typography.xs,
    marginTop: 1,
  },
  sideBadge: {
    backgroundColor: colors.primary + '22',
    borderWidth: 1,
    borderColor: colors.primary + '66',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 3,
    flexShrink: 0,
  },
  sideBadgeText: {
    color: colors.primary,
    fontSize: Typography.xs,
    fontWeight: '700',
  },
});
