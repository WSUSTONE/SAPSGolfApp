import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity, ScrollView } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../config/supabase';
import { useTheme } from '../../contexts/ThemeContext';
import { Spacing, Typography } from '../../styles/CommonStyles';
import EnhancedCard from '../../components/ui/EnhancedCard';
import { PlayerLink } from '../../components/PlayerLink';

const { formatPoints, rankDivisionBoard, formatToPar } = require('../../utils/nineAndNineWeek');

const REFRESH_MS = 60000;

// 2027 "9 and 9": this week's division board. Each division ranked by net to
// par through the holes played, refreshed every minute while on screen.
export default function DivisionBoardTab({ seasonId, navigation, refreshKey }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [weeks, setWeeks] = useState([]);
  const [week, setWeek] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!seasonId) return undefined;
    let cancelled = false;
    supabase
      .from('matches')
      .select('week_number, date')
      .eq('season_id', seasonId)
      .eq('is_playoff', false)
      .then(({ data }) => {
        if (cancelled) return;
        const byWeek = new Map();
        (data || []).forEach((m) => {
          if (m.week_number != null && (!byWeek.has(m.week_number) || m.date < byWeek.get(m.week_number))) {
            byWeek.set(m.week_number, m.date);
          }
        });
        const list = Array.from(byWeek, ([week_number, date]) => ({ week_number, date }))
          .sort((a, b) => a.week_number - b.week_number);
        setWeeks(list);
        const today = new Date().toISOString().slice(0, 10);
        const current = [...list].reverse().find((w) => w.date <= today) || list[0];
        setWeek(current ? current.week_number : null);
        if (!current) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [seasonId]);

  const load = useCallback(async (showSpinner) => {
    if (!seasonId || week == null) return;
    if (showSpinner) setLoading(true);
    const { data, error: err } = await supabase.rpc('get_nine_and_nine_division_board', {
      p_season_id: seasonId,
      p_week_number: week,
    });
    if (err) setError(err.message);
    else { setError(null); setRows(data || []); }
    setLoading(false);
  }, [seasonId, week]);

  useEffect(() => { load(true); }, [load, refreshKey]);

  // Refresh every minute while this tab is on screen.
  useFocusEffect(
    useCallback(() => {
      const t = setInterval(() => load(false), REFRESH_MS);
      return () => clearInterval(t);
    }, [load])
  );

  const divisions = useMemo(() => {
    const map = new Map();
    rows.forEach((r) => map.set(r.division, [...(map.get(r.division) || []), r]));
    return Array.from(map, ([division, list]) => ({ division, list: rankDivisionBoard(list) }))
      .sort((a, b) => a.division - b.division);
  }, [rows]);

  const finalized = rows.length > 0 && rows.every((r) => r.finalized);

  return (
    <View>
      {weeks.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.weekBar}>
          {weeks.map((w) => (
            <TouchableOpacity
              key={w.week_number}
              style={[styles.weekChip, w.week_number === week && styles.weekChipActive]}
              onPress={() => setWeek(w.week_number)}
            >
              <Text style={[styles.weekChipText, w.week_number === week && styles.weekChipTextActive]}>Wk {w.week_number}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
      <Text style={styles.note}>
        {finalized ? 'Final for this week. ' : 'Live · updates every minute. '}
        Ranked by net to par through the holes played.
      </Text>

      {loading ? (
        <ActivityIndicator style={{ marginTop: Spacing.lg }} color={colors.primary} />
      ) : error ? (
        <Text style={styles.note}>Board unavailable: {error}</Text>
      ) : divisions.length === 0 ? (
        <Text style={styles.note}>No matches for this week yet.</Text>
      ) : (
        divisions.map(({ division, list }) => (
          <EnhancedCard key={division} title={`Division ${division}`} size="sm" dense>
            <View style={styles.headerRow}>
              <Text style={[styles.pos, styles.headerText]}>#</Text>
              <Text style={[styles.name, styles.headerText]}>Player</Text>
              <Text style={[styles.num, styles.headerText]}>Thru</Text>
              <Text style={[styles.num, styles.headerText]}>Gross</Text>
              <Text style={[styles.num, styles.headerText]}>Net</Text>
              <Text style={[styles.toPar, styles.headerText]}>{finalized ? 'Pts' : 'Par'}</Text>
            </View>
            {list.map((r) => (
              <View key={r.player_id} style={styles.row}>
                <Text style={styles.pos}>{(finalized ? r.division_place : r.pos) ?? '–'}</Text>
                <View style={styles.name}>
                  <PlayerLink showAvatar={false} playerId={r.player_id} playerName={r.player_name} navigation={navigation} />
                  {(r.status === 'solo' || r.status === 'forfeit') && <Text style={styles.sub}>{r.status}</Text>}
                </View>
                <Text style={styles.num}>{r.status === 'forfeit' ? '–' : r.thru === 9 ? 'F' : (r.thru || '–')}</Text>
                <Text style={styles.num}>{r.gross ?? '–'}</Text>
                <Text style={styles.num}>{r.net != null ? formatPoints(Number(r.net)) : '–'}</Text>
                <Text style={styles.toPar}>
                  {finalized ? formatPoints(r.division_points != null ? Number(r.division_points) : null) : formatToPar(r.net_to_par)}
                </Text>
              </View>
            ))}
          </EnhancedCard>
        ))
      )}
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  weekBar: { marginBottom: Spacing.sm },
  weekChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: colors.borderLight, marginRight: 6 },
  weekChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  weekChipText: { fontSize: Typography.sm, color: colors.textPrimary },
  weekChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  note: { fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingBottom: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight },
  headerText: { fontSize: Typography.xs, fontWeight: '700', color: colors.textSecondary },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderLight },
  pos: { width: 24, fontSize: Typography.sm, fontWeight: '700', color: colors.textSecondary },
  name: { flex: 1 },
  sub: { fontSize: Typography.xs, color: colors.textSecondary },
  num: { width: 40, fontSize: Typography.sm, color: colors.textPrimary, textAlign: 'right' },
  toPar: { width: 44, fontSize: Typography.md, fontWeight: '800', color: colors.primary, textAlign: 'right' },
});
