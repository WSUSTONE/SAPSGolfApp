import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { supabase } from '../../config/supabase';
import { useTheme } from '../../contexts/ThemeContext';
import { Spacing, Typography } from '../../styles/CommonStyles';
import EnhancedCard from '../../components/ui/EnhancedCard';
import { PlayerLink } from '../../components/PlayerLink';

const { formatPoints, rankByTotal } = require('../../utils/nineAndNineWeek');

// 2027 "9 and 9" season standings from finalized weeks. Players: total weekly
// score (match + division points). Teams: season total of each week's best-4.
export default function NineAndNineStandingsTab({ seasonId, view, navigation, refreshKey }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!seasonId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    const table = view === 'teams' ? 'nine_and_nine_team_season_standings' : 'nine_and_nine_player_season_standings';
    supabase
      .from(table)
      .select('*')
      .eq('season_id', seasonId)
      .then(({ data, error: err }) => {
        if (cancelled) return;
        if (err) setError(err.message);
        setRows(rankByTotal(data || []));
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [seasonId, view, refreshKey]);

  if (loading) return <ActivityIndicator style={{ marginTop: Spacing.lg }} color={colors.primary} />;
  if (error) return <Text style={styles.message}>Standings unavailable: {error}</Text>;
  if (rows.length === 0) {
    return <Text style={styles.message}>No finalized weeks yet. Standings appear once the first week is finalized.</Text>;
  }

  if (view === 'teams') {
    return (
      <EnhancedCard title="Team Standings" subtitle="Season total of each week's best 4 scores" size="sm" dense>
        <View style={styles.headerRow}>
          <Text style={[styles.place, styles.headerText]}>#</Text>
          <Text style={[styles.name, styles.headerText]}>Team</Text>
          <Text style={[styles.small, styles.headerText]}>Avg</Text>
          <Text style={[styles.total, styles.headerText]}>Total</Text>
        </View>
        {rows.map((t) => (
          <View key={t.team_id} style={styles.row}>
            <Text style={styles.place}>{t.rank}</Text>
            <View style={styles.name}>
              <Text style={styles.nameText} numberOfLines={1}>{t.team_name}</Text>
              <Text style={styles.sub}>{t.weeks} wk · {t.week_wins} week win{Number(t.week_wins) === 1 ? '' : 's'}</Text>
            </View>
            <Text style={styles.small}>{formatPoints(Number(t.avg_weekly_total))}</Text>
            <Text style={styles.total}>{formatPoints(Number(t.total_score))}</Text>
          </View>
        ))}
      </EnhancedCard>
    );
  }

  return (
    <EnhancedCard title="Player Standings" subtitle="Weekly score = match + division points" size="sm" dense>
      <View style={styles.headerRow}>
        <Text style={[styles.place, styles.headerText]}>#</Text>
        <Text style={[styles.name, styles.headerText]}>Player</Text>
        <Text style={[styles.small, styles.headerText]}>Avg</Text>
        <Text style={[styles.total, styles.headerText]}>Total</Text>
      </View>
      {rows.map((p) => (
        <View key={p.player_id} style={styles.row}>
          <Text style={styles.place}>{p.rank}</Text>
          <View style={styles.name}>
            <PlayerLink showAvatar={false} playerId={p.player_id} playerName={p.player_name} navigation={navigation} />
            <Text style={styles.sub} numberOfLines={1}>
              {p.team_name ? `${p.team_name} · ` : ''}M {formatPoints(Number(p.match_points))} · D {formatPoints(Number(p.division_points))}
              {Number(p.forfeits) ? ` · ${p.forfeits} forfeit` : ''}
            </Text>
          </View>
          <Text style={styles.small}>{p.avg_weekly_score != null ? formatPoints(Number(p.avg_weekly_score)) : '–'}</Text>
          <Text style={styles.total}>{formatPoints(Number(p.total_score))}</Text>
        </View>
      ))}
    </EnhancedCard>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  message: { fontSize: Typography.sm, color: colors.textSecondary, textAlign: 'center', marginTop: Spacing.lg },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight },
  headerText: { fontSize: Typography.xs, fontWeight: '700', color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight },
  place: { width: 28, fontSize: Typography.sm, fontWeight: '700', color: colors.textSecondary },
  name: { flex: 1 },
  nameText: { fontSize: Typography.sm, fontWeight: '600', color: colors.textPrimary },
  sub: { fontSize: Typography.xs, color: colors.textSecondary, marginTop: 1 },
  small: { width: 48, fontSize: Typography.sm, color: colors.textSecondary, textAlign: 'right' },
  total: { width: 56, fontSize: Typography.md, fontWeight: '800', color: colors.primary, textAlign: 'right' },
});
