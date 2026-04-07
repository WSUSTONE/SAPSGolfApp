import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, RefreshControl, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { serviceFactory } from '../config/supabase';
import { CommonStyles, Colors, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatDateLocal } from '../utils/dateUtils';

export default function InformationScreen({ navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, player, isLinked, isAdmin } = useAuth();
  const [cardRows, setCardRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadCard = async () => {
    if (!user?.id || !isLinked || !player?.id) return;
    setLoading(true);
    setError(null);
    try {
      const handicapService = serviceFactory.getHandicapService();
      const { data, error } = await handicapService.getPlayerHandicapCard(player.id);
      if (error) throw error;
      setCardRows(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load handicap card:', err);
      setError('Unable to load handicap card. Pull to refresh or try again later.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCard();
  }, [user?.id, player?.id, isLinked]);

  // Determine which 8 differentials are the lowest (used in HI)
  const usedSet = useMemo(() => {
    const diffs = cardRows
      .map((r, i) => ({ i, d: r?.differential ?? Number.POSITIVE_INFINITY }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 8)
      .map(x => x.i);
    return new Set(diffs);
  }, [cardRows]);

  // Pad to 20 tiles (4x5) for consistent grid
  const tiles = useMemo(() => {
    const rows = (cardRows || []).slice(0, 20);
    const padCount = Math.max(0, 20 - rows.length);
    return [...rows, ...Array.from({ length: padCount }, () => ({ __empty: true }))];
  }, [cardRows]);

  if (loading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        {/* Removed custom header - using native header back button */}
        <LoadingSpinner text="Loading handicap card..." color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        {/* Removed custom header - using native header back button */}
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>⚠️ Error</Text>
          <Text style={CommonStyles.emptyText}>{error}</Text>
          <TouchableOpacity style={[CommonStyles.button, { marginTop: Spacing.md }]} onPress={loadCard}>
            <Text style={CommonStyles.buttonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />
      {/* Removed custom header - using native header back button */}

      <ScrollView
        style={CommonStyles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadCard();
              setRefreshing(false);
            }}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
      >
        {/* Handicap Index Summary */}
        <EnhancedCard style={{ marginBottom: Spacing.md }}>
          <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
            <Text style={styles.sectionTitle}>Handicap Index</Text>
            <Text style={styles.hiValue}>
              {player?.index !== null && player?.index !== undefined ? player.index.toFixed(1) : 'N/A'}
            </Text>
          </View>
          <Text style={styles.caption}>8 lowest differentials from your last 20 rounds are used.</Text>
        </EnhancedCard>

        {/* Handicap Card Grid */}
        <EnhancedCard>
          <Text style={[styles.sectionTitle, { marginBottom: Spacing.md }]}>Handicap Card (Last 20)</Text>
          <View style={styles.grid}>
            {tiles.map((row, idx) => {
              const isEmpty = row.__empty;
              const used = !isEmpty && usedSet.has(idx) && row?.differential !== null && row?.differential !== undefined;
              const wasAdjusted = !isEmpty && row?.gross_total !== null && row?.adjusted_gross_total !== null && row.gross_total !== row.adjusted_gross_total;
              return (
                <View key={idx} style={styles.tileWrapper}>
                  <View style={[
                    styles.tile, 
                    used ? styles.tileUsed : null, 
                    isEmpty ? styles.tileEmpty : null,
                    wasAdjusted ? styles.tileAdjusted : null
                  ]}>
                    {isEmpty ? (
                      <Text style={styles.emptyText}>—</Text>
                    ) : (
                      <>
                        <Text style={[styles.diffValue, used ? styles.diffUsed : null]}>
                          {row?.differential !== null && row?.differential !== undefined ? row.differential.toFixed(1) : '—'}
                        </Text>
                        <Text style={styles.metaText} numberOfLines={1}>
                          {row?.gross_total ? `Gross ${row.gross_total}` : ''}
                        </Text>
                        {wasAdjusted && (
                          <Text style={[styles.metaText, styles.adjustedText]} numberOfLines={1}>
                            Adj {row.adjusted_gross_total}
                          </Text>
                        )}
                        <Text style={styles.metaText} numberOfLines={1}>
                          {row?.tee_name || ''}
                        </Text>
                        <Text style={styles.dateText} numberOfLines={1}>
                          {row?.round_date ? formatDateLocal(row.round_date) : ''}
                        </Text>
                      </>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
          <Text style={[styles.caption, { marginTop: Spacing.md }]}>
            Green tiles are used in your current HI. Orange border indicates adjusted scores (Net Double Bogey rule applied).
          </Text>
        </EnhancedCard>

        {/* Test Button for Notifications & Calendar (Dev/Admin only) */}
        {isAdmin && (
          <EnhancedCard style={{ marginTop: Spacing.md }}>
            <TouchableOpacity
              style={[CommonStyles.button, { backgroundColor: '#FF6B00' }]}
              onPress={() => navigation.navigate('NotificationTest')}
            >
              <Text style={CommonStyles.buttonText}>🧪 Test Notifications & Calendar</Text>
            </TouchableOpacity>
          </EnhancedCard>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  sectionTitle: {
    fontSize: Typography.lg,
    fontWeight: Typography.semibold,
    color: colors.textPrimary,
  },
  hiValue: {
    fontSize: Typography.xxl,
    fontWeight: Typography.bold,
    color: Colors.primary,
  },
  caption: {
    marginTop: Spacing.xs,
    fontSize: Typography.sm,
    color: colors.textSecondary,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  tileWrapper: {
    width: '25%',
    paddingHorizontal: 4,
    marginBottom: 8,
  },
  tile: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    borderColor: colors.borderLight,
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    minHeight: 88,
  },
  tileUsed: {
    backgroundColor: Colors.successLight,
    borderColor: Colors.success,
  },
  tileAdjusted: {
    borderColor: '#FF8C00',
    borderWidth: 2,
  },
  tileEmpty: {
    opacity: 0.5,
  },
  adjustedText: {
    color: '#FF8C00',
    fontWeight: Typography.semibold,
  },
  diffValue: {
    fontSize: Typography.lg,
    fontWeight: Typography.bold,
    color: colors.textPrimary,
  },
  diffUsed: {
    color: Colors.success,
  },
  metaText: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
  },
  dateText: {
    marginTop: 2,
    fontSize: Typography.xs,
    color: colors.textLight,
  },
  emptyText: {
    fontSize: Typography.lg,
    color: colors.textLight,
  },
});
