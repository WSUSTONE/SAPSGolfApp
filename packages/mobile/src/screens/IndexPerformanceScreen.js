import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  StyleSheet,
  TouchableOpacity,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Spacing, Typography } from '../styles/CommonStyles';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { RookieBadge } from '../components/ui/RookieBadge';
import { supabase } from '../config/supabase';
import { useTheme } from '../contexts/ThemeContext';

// Index performance leaderboard: index_change_leaderboard view, sorted by
// index_performance_ratio (higher = index dropped more = better). Mirrors the
// web IndexHistory page.
export default function IndexPerformanceScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [rows, setRows] = useState([]);
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [showSeasonModal, setShowSeasonModal] = useState(false);
  const [rookiePlayerIds, setRookiePlayerIds] = useState(new Set());

  // Rookie ids (same convention as elsewhere: year_joined === current year)
  useEffect(() => {
    supabase
      .from('players')
      .select('id, year_joined')
      .eq('year_joined', new Date().getFullYear())
      .then(({ data }) => setRookiePlayerIds(new Set((data ?? []).map((p) => p.id))));
  }, []);

  // Load seasons, default to active
  useEffect(() => {
    const loadSeasons = async () => {
      const { data } = await supabase
        .from('seasons')
        .select('id, name, is_active, start_date')
        .order('start_date', { ascending: false });
      const list = data ?? [];
      setSeasons(list);
      const active = list.find((s) => s.is_active) || list[0];
      if (active) setSelectedSeasonId(active.id);
    };
    loadSeasons();
  }, []);

  const loadLeaderboard = useCallback(async (seasonId) => {
    if (!seasonId) {
      setRows([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const { data, error: qErr } = await supabase
        .from('index_change_leaderboard')
        .select('*')
        .eq('season_id', seasonId);
      if (qErr) throw qErr;
      // Sort by performance ratio desc; nulls last.
      const sorted = [...(data ?? [])].sort((a, b) => {
        const ar = a.index_performance_ratio;
        const br = b.index_performance_ratio;
        if (ar == null && br == null) return 0;
        if (ar == null) return 1;
        if (br == null) return -1;
        return br - ar;
      });
      setRows(sorted);
    } catch (err) {
      setError(err.message || 'Failed to load index performance');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLeaderboard(selectedSeasonId);
  }, [selectedSeasonId, loadLeaderboard]);

  const selectedSeasonName = seasons.find((s) => s.id === selectedSeasonId)?.name || 'Select season';

  const ratioColor = (r) => {
    if (r == null) return colors.textSecondary;
    if (r > 1) return colors.success || '#2e7d32';
    if (r < 1) return colors.error || '#c62828';
    return colors.textPrimary;
  };

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />

      <View style={styles.headerRow}>
        <TouchableOpacity style={styles.seasonSelector} onPress={() => setShowSeasonModal(true)}>
          <Text style={styles.seasonSelectorText}>{selectedSeasonName}</Text>
          <Text style={styles.seasonSelectorArrow}>▼</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.legend}>
        Performance = (starting index + C) / (current index + C). Above 1.000 means the index
        dropped (improved). Sorted best first.
      </Text>

      {loading ? (
        <LoadingSpinner />
      ) : error ? (
        <View style={{ padding: Spacing.lg }}>
          <Text style={{ color: colors.error || '#c62828' }}>{error}</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom: Spacing.xl }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await loadLeaderboard(selectedSeasonId);
                setRefreshing(false);
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
        >
          {/* Column header */}
          <View style={[styles.row, styles.headerLabels]}>
            <Text style={[styles.cellRank, styles.headerCell]}>#</Text>
            <Text style={[styles.cellName, styles.headerCell]}>Player</Text>
            <Text style={[styles.cellNum, styles.headerCell]}>Start</Text>
            <Text style={[styles.cellNum, styles.headerCell]}>Now</Text>
            <Text style={[styles.cellPerf, styles.headerCell]}>Perf</Text>
          </View>

          {rows.length === 0 ? (
            <Text style={styles.empty}>No index history found for this season.</Text>
          ) : (
            rows.map((r, idx) => (
              <TouchableOpacity
                key={r.player_id}
                style={styles.row}
                activeOpacity={0.7}
                onPress={() =>
                  navigation.navigate('PlayerDetails', {
                    playerId: r.player_id,
                    playerName: r.player_name,
                    isOwnProfile: false,
                  })
                }
              >
                <Text style={styles.cellRank}>{idx + 1}</Text>
                <View style={styles.cellName}>
                  <Text style={styles.nameText} numberOfLines={1}>{r.player_name}</Text>
                  {rookiePlayerIds.has(r.player_id) && <RookieBadge size={16} />}
                </View>
                <Text style={styles.cellNum}>{r.starting_index != null ? Number(r.starting_index).toFixed(1) : '—'}</Text>
                <Text style={styles.cellNum}>{r.current_index != null ? Number(r.current_index).toFixed(1) : '—'}</Text>
                <Text style={[styles.cellPerf, { color: ratioColor(r.index_performance_ratio), fontWeight: '700' }]}>
                  {r.index_performance_ratio != null ? Number(r.index_performance_ratio).toFixed(3) : '—'}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}

      <Modal
        visible={showSeasonModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowSeasonModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Select Season</Text>
            <ScrollView style={{ maxHeight: 320 }}>
              {seasons.map((season) => (
                <TouchableOpacity
                  key={season.id}
                  style={[styles.seasonOption, selectedSeasonId === season.id && styles.selectedSeasonOption]}
                  onPress={() => {
                    setSelectedSeasonId(season.id);
                    setShowSeasonModal(false);
                  }}
                >
                  <Text style={[styles.seasonOptionText, selectedSeasonId === season.id && styles.selectedSeasonOptionText]}>
                    {season.name}{season.is_active ? ' (Active)' : ''}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseButton} onPress={() => setShowSeasonModal(false)}>
              <Text style={styles.modalCloseButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    padding: Spacing.sm,
    alignItems: 'center',
  },
  seasonSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardBackground || colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  seasonSelectorText: { fontSize: Typography.md, color: colors.textPrimary, fontWeight: '600', marginRight: 6 },
  seasonSelectorArrow: { fontSize: 10, color: colors.textSecondary },
  legend: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerLabels: { backgroundColor: colors.cardBackground || colors.card },
  headerCell: { fontWeight: '700', color: colors.textSecondary, fontSize: Typography.xs },
  cellRank: { width: 28, color: colors.textSecondary, fontSize: Typography.sm },
  cellName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameText: { color: colors.textPrimary, fontSize: Typography.sm, flexShrink: 1 },
  cellNum: { width: 52, textAlign: 'right', color: colors.textPrimary, fontSize: Typography.sm },
  cellPerf: { width: 64, textAlign: 'right', fontSize: Typography.sm },
  empty: { padding: Spacing.lg, color: colors.textSecondary, textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  modalContent: {
    backgroundColor: colors.cardBackground || colors.card || colors.background,
    borderRadius: 12, padding: Spacing.lg, width: '80%',
  },
  modalTitle: { fontSize: Typography.lg, fontWeight: '700', color: colors.textPrimary, marginBottom: Spacing.md },
  seasonOption: { paddingVertical: 12, paddingHorizontal: 8, borderRadius: 8 },
  selectedSeasonOption: { backgroundColor: colors.primary + '22' },
  seasonOptionText: { fontSize: Typography.md, color: colors.textPrimary },
  selectedSeasonOptionText: { color: colors.primary, fontWeight: '700' },
  modalCloseButton: { marginTop: Spacing.md, paddingVertical: 10, alignItems: 'center' },
  modalCloseButtonText: { color: colors.primary, fontWeight: '600', fontSize: Typography.md },
});
