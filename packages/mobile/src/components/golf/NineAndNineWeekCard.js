import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../config/supabase';
import { useTheme } from '../../contexts/ThemeContext';
import { Spacing, Typography } from '../../styles/CommonStyles';
import EnhancedCard from '../ui/EnhancedCard';

const { buildWeekSummary, formatPoints } = require('../../utils/nineAndNineWeek');

const STATUS_NOTE = { solo: 'solo', forfeit: 'forfeit' };

// 2027 "9 and 9": the latest finalized week for the active season. Hidden in
// classic seasons and until a week is finalized.
async function loadLatestWeek(playerId) {
  const { data: season } = await supabase
    .from('seasons')
    .select('id, scoring_version')
    .eq('is_active', true)
    .limit(1)
    .maybeSingle();
  if (!season || season.scoring_version !== 'nine_and_nine') return null;

  const { data: latest } = await supabase
    .from('player_round_entries')
    .select('week_number')
    .eq('season_id', season.id)
    .not('finalized_at', 'is', null)
    .order('week_number', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!latest) return null;
  const week = latest.week_number;

  const [entriesRes, totalsRes, teamsRes] = await Promise.all([
    supabase
      .from('player_round_entries')
      .select('player_id, status, net_score, match_points, division_place, division_points, weekly_score, players!player_round_entries_player_id_fkey(name), season_divisions(division_number)')
      .eq('season_id', season.id)
      .eq('week_number', week),
    supabase
      .from('nine_and_nine_team_week_totals')
      .select('team_id, team_total, entries')
      .eq('season_id', season.id)
      .eq('week_number', week),
    supabase
      .from('teams')
      .select('id, name, team_players(player_id)')
      .eq('season_id', season.id),
  ]);

  const teamNames = {};
  let myTeamId = null;
  (teamsRes.data || []).forEach((t) => {
    teamNames[t.id] = t.name;
    if ((t.team_players || []).some((tp) => tp.player_id === playerId)) myTeamId = t.id;
  });

  return {
    week,
    summary: buildWeekSummary(entriesRes.data || [], playerId, totalsRes.data || [], teamNames, myTeamId),
  };
}

export default function NineAndNineWeekCard({ playerId }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [result, setResult] = useState(null);

  useFocusEffect(
    useCallback(() => {
      if (!playerId) return undefined;
      let cancelled = false;
      loadLatestWeek(playerId)
        .then((r) => { if (!cancelled) setResult(r); })
        .catch(() => { if (!cancelled) setResult(null); });
      return () => { cancelled = true; };
    }, [playerId])
  );

  if (!result) return null;
  const { week, summary } = result;
  const { me, division, standings, teams } = summary;

  return (
    <EnhancedCard title={`Week ${week} Results`} size="sm" dense>
      {me ? (
        <View style={styles.mine}>
          <View>
            <Text style={styles.mineLabel}>Your weekly score</Text>
            <Text style={styles.mineScore}>{formatPoints(me.weeklyScore)}</Text>
          </View>
          <View style={styles.mineDetail}>
            <Text style={styles.detailText}>Match {formatPoints(me.matchPoints)} + Division {formatPoints(me.divisionPoints)}</Text>
            <Text style={styles.detailText}>
              Division {division} · {me.place ? `${ordinal(me.place)} of ${standings.length}` : 'no place'}
              {STATUS_NOTE[me.status] ? ` · ${STATUS_NOTE[me.status]}` : ''}
            </Text>
          </View>
        </View>
      ) : (
        <Text style={styles.detailText}>You didn't have a round in week {week}.</Text>
      )}

      {standings.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Division {division}</Text>
          {standings.map((r) => (
            <View key={r.playerId} style={[styles.row, r.playerId === playerId && styles.rowMine]}>
              <Text style={styles.place}>{r.place ?? '–'}</Text>
              <Text style={styles.name} numberOfLines={1}>
                {r.name}{STATUS_NOTE[r.status] ? ` (${STATUS_NOTE[r.status]})` : ''}
              </Text>
              <Text style={styles.net}>{r.net != null ? `net ${formatPoints(r.net)}` : ''}</Text>
              <Text style={styles.points}>{formatPoints(r.weeklyScore)}</Text>
            </View>
          ))}
        </View>
      )}

      {teams.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Teams (best 4)</Text>
          {teams.map((t) => (
            <View key={t.teamId} style={[styles.row, t.isMine && styles.rowMine]}>
              <Text style={styles.place}>{t.rank}</Text>
              <Text style={styles.name} numberOfLines={1}>{t.name}</Text>
              <Text style={styles.points}>{formatPoints(t.total)}</Text>
            </View>
          ))}
        </View>
      )}
    </EnhancedCard>
  );
}

function ordinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

const makeStyles = (colors) => StyleSheet.create({
  mine: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  mineLabel: { fontSize: Typography.xs, color: colors.textSecondary, fontWeight: '600' },
  mineScore: { fontSize: 30, fontWeight: '800', color: colors.primary },
  mineDetail: { flex: 1, gap: 2 },
  detailText: { fontSize: Typography.sm, color: colors.textSecondary },
  section: { marginTop: Spacing.sm, gap: 2 },
  sectionTitle: { fontSize: Typography.sm, fontWeight: '700', color: colors.textPrimary, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 3, paddingHorizontal: 4, borderRadius: 6 },
  rowMine: { backgroundColor: colors.backgroundSecondary },
  place: { width: 24, fontSize: Typography.sm, fontWeight: '700', color: colors.textSecondary },
  name: { flex: 1, fontSize: Typography.sm, color: colors.textPrimary },
  net: { width: 60, fontSize: Typography.xs, color: colors.textSecondary, textAlign: 'right' },
  points: { width: 44, fontSize: Typography.sm, fontWeight: '700', color: colors.textPrimary, textAlign: 'right' },
});
