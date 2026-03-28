import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Linking,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography, BorderRadius } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import { playerService, supabase } from '../config/supabase';
import { formatDateLocal, parseDateLocal } from '../utils/dateUtils';

// PlayerDetails Screen Component
export default function PlayerDetailsScreen({ route, navigation }) {
  const { playerId, playerName } = route.params;
  const [playerData, setPlayerData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [indexBreakdown, setIndexBreakdown] = useState(null);
  const [tournamentCard, setTournamentCard] = useState(null);
  const [tournamentExpanded, setTournamentExpanded] = useState(false);
  const [matchPlayCard, setMatchPlayCard] = useState([]);
  const [matchPlayExpanded, setMatchPlayExpanded] = useState(false);

  const resolveYearsInLeague = (player) => {
    if (!player) return null;

    const joinYear = player.year_joined != null
      ? Number(player.year_joined)
      : player.years_active != null
        ? new Date().getFullYear() - Number(player.years_active)
        : null;

    if (joinYear == null) return null;
    return Math.max(0, new Date().getFullYear() - joinYear + 1);
  };

  const loadPlayerData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const [playerResult, breakdownResult, tournamentResult, matchPlayResult] = await Promise.all([
        playerService.getPlayerByUserId(playerId),
        supabase.rpc('get_player_index_breakdown', { p_player_id: playerId }),
        supabase.rpc('get_player_tournament_handicap_card', { p_player_id: playerId }),
        supabase.rpc('get_player_handicap_card', { p_player_id: playerId }),
      ]);

      if (playerResult.error) {
        throw playerResult.error;
      }
      setPlayerData(playerResult.data);

      if (!breakdownResult.error && breakdownResult.data) {
        setIndexBreakdown(breakdownResult.data);
      } else {
        setIndexBreakdown(null);
      }

      if (!tournamentResult.error && tournamentResult.data) {
        setTournamentCard(tournamentResult.data);
      } else {
        setTournamentCard(null);
      }

      if (!matchPlayResult.error && matchPlayResult.data) {
        setMatchPlayCard(Array.isArray(matchPlayResult.data) ? matchPlayResult.data : []);
      } else {
        setMatchPlayCard([]);
      }
    } catch (err) {
      console.error('Error loading player data:', err);
      setError('Failed to load player details. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, [playerId]);

  // Load player data on component mount
  useEffect(() => {
    loadPlayerData();
  }, [loadPlayerData]);

  // Match play handicap card: determine best 8 differentials
  const matchPlayUsedSet = useMemo(() => {
    const diffs = matchPlayCard
      .map((r, i) => ({ i, d: r?.differential ?? Number.POSITIVE_INFINITY }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 8)
      .map((x) => x.i);
    return new Set(diffs);
  }, [matchPlayCard]);

  // Pad to 20 tiles (4x5 grid)
  const matchPlayTiles = useMemo(() => {
    const rows = (matchPlayCard || []).slice(0, 20);
    const padCount = Math.max(0, 20 - rows.length);
    return [...rows, ...Array.from({ length: padCount }, () => ({ __empty: true }))];
  }, [matchPlayCard]);

  const handleEmailPress = (email) => {
    if (email) {
      Linking.openURL(`mailto:${email}`);
    }
  };

  const handlePhonePress = (phone) => {
    if (phone) {
      // Clean phone number for tel: link
      const cleanPhone = phone.replace(/[\s\-\(\)]/g, '');
      Linking.openURL(`tel:${cleanPhone}`);
    }
  };

  if (isLoading) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        
        <LoadingSpinner 
          text="Loading player details..."
          color={Colors.primary}
        />
      </View>
    );
  }

  if (error) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>⚠️ Error</Text>
          <Text style={CommonStyles.emptyText}>{error}</Text>
          <EnhancedButton
            title="Try Again"
            variant="primary"
            onPress={loadPlayerData}
            style={{ marginTop: Spacing.md }}
          />
        </View>
      </View>
    );
  }

  const initials = playerData?.name
    ? playerData.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';
  const yearsInLeague = resolveYearsInLeague(playerData);

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      <ScrollView
        style={CommonStyles.scrollContent}
        contentContainerStyle={{ paddingBottom: Spacing.xl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await loadPlayerData();
              setRefreshing(false);
            }}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
      >
        {playerData && (
          <>
            {/* Player Profile Header */}
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <View style={{ alignItems: 'center', paddingVertical: Spacing.sm }}>
                {/* Avatar */}
                <View style={{
                  width: 72,
                  height: 72,
                  borderRadius: 36,
                  backgroundColor: Colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: Spacing.sm,
                  shadowColor: '#000',
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.15,
                  shadowRadius: 4,
                  elevation: 3,
                }}>
                  <Text style={{ color: Colors.white, fontSize: 28, fontWeight: '700' }}>
                    {initials}
                  </Text>
                </View>
                <Text style={{ fontSize: Typography.xl, fontWeight: '700', color: Colors.textPrimary, marginBottom: 6 }}>
                  {playerData.name || 'Unknown Player'}
                </Text>
                <StatusBadge status="active" text="Active Player" size="small" />
              </View>

              {/* Stat tiles row */}
              <View style={{ flexDirection: 'row', marginTop: Spacing.md, gap: Spacing.sm }}>
                <View style={{
                  flex: 1, backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
                  borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: Colors.primary }}>
                    {playerData.index != null ? Number(playerData.index).toFixed(1) : '—'}
                  </Text>
                  <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>Handicap</Text>
                </View>
                {yearsInLeague != null && (
                  <View style={{
                    flex: 1, backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: Colors.primary }}>
                      {yearsInLeague}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>Years in SAPS</Text>
                  </View>
                )}
                {playerData.date_of_birth && (
                  <View style={{
                    flex: 1, backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: Colors.primary }}>
                      {new Date().getFullYear() - parseDateLocal(playerData.date_of_birth).getFullYear()}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>Age</Text>
                  </View>
                )}
              </View>
            </EnhancedCard>

            {/* Index Breakdown Card */}
            {indexBreakdown && (indexBreakdown.match_index != null || indexBreakdown.tournament_index != null) && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.sm }]}>Index Breakdown</Text>

                <View style={{ flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm }}>
                  {/* Match Index */}
                  <View style={{
                    flex: 1, backgroundColor: '#e8f5e9', borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: '#2e7d32' }}>
                      {indexBreakdown.match_index != null ? Number(indexBreakdown.match_index).toFixed(1) : 'N/A'}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>
                      Match × {(indexBreakdown.match_weight * 100).toFixed(0)}%
                    </Text>
                  </View>

                  {/* Tournament Index */}
                  <View style={{
                    flex: 1,
                    backgroundColor: indexBreakdown.tournament_source === 'historical' ? '#fff3e0' : indexBreakdown.tournament_source === 'real' ? '#e3f2fd' : '#f5f5f5',
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{
                      fontSize: 20, fontWeight: '800',
                      color: indexBreakdown.tournament_source === 'historical' ? '#e65100' : indexBreakdown.tournament_source === 'real' ? '#1565c0' : Colors.textSecondary,
                    }}>
                      {indexBreakdown.tournament_index != null ? Number(indexBreakdown.tournament_index).toFixed(1) : 'N/A'}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>
                      Tourn × {(indexBreakdown.tournament_weight * 100).toFixed(0)}%
                    </Text>
                    {indexBreakdown.tournament_source !== 'none' && (
                      <View style={{
                        marginTop: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8,
                        backgroundColor: indexBreakdown.tournament_source === 'historical' ? '#ff9800' : '#4caf50',
                      }}>
                        <Text style={{ fontSize: 9, color: '#fff', fontWeight: '700' }}>
                          {indexBreakdown.tournament_source === 'historical' ? 'HISTORICAL' : 'LIVE'}
                        </Text>
                      </View>
                    )}
                  </View>

                  {/* Combined */}
                  <View style={{
                    flex: 1, backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                    borderWidth: 2, borderColor: Colors.primary,
                  }}>
                    <Text style={{ fontSize: 20, fontWeight: '800', color: Colors.primary }}>
                      {indexBreakdown.stored_index != null ? Number(indexBreakdown.stored_index).toFixed(1) : 'N/A'}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>Combined</Text>
                  </View>
                </View>

                {indexBreakdown.tournament_count > 0 && (
                  <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, textAlign: 'center' }}>
                    Based on {indexBreakdown.tournament_count} tournament round{indexBreakdown.tournament_count !== 1 ? 's' : ''}
                  </Text>
                )}
              </EnhancedCard>
            )}

            {/* Match Play Rounds Card (collapsible) */}
            {matchPlayCard.length > 0 && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setMatchPlayExpanded((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[CommonStyles.sectionTitle, { flex: 1, marginBottom: 0 }]}>Match Play Rounds</Text>
                  <Text style={{ fontSize: 18, color: Colors.textSecondary }}>
                    {matchPlayExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {!matchPlayExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 4 }}>
                    {matchPlayCard.length} round{matchPlayCard.length !== 1 ? 's' : ''} · Tap to expand
                  </Text>
                )}

                {matchPlayExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: Spacing.sm }}>
                      Best 8 differentials highlighted in green. Orange border = adjusted score.
                    </Text>
                    <View style={mpStyles.grid}>
                      {matchPlayTiles.map((row, idx) => {
                        const isEmpty = row.__empty;
                        const used = !isEmpty && matchPlayUsedSet.has(idx) && row?.differential != null;
                        const wasAdjusted = !isEmpty && row?.gross_total != null && row?.adjusted_gross_total != null && row.gross_total !== row.adjusted_gross_total;
                        return (
                          <View key={idx} style={mpStyles.tileWrapper}>
                            <View style={[
                              mpStyles.tile,
                              used ? mpStyles.tileUsed : null,
                              isEmpty ? mpStyles.tileEmpty : null,
                              wasAdjusted ? mpStyles.tileAdjusted : null,
                            ]}>
                              {isEmpty ? (
                                <Text style={mpStyles.emptyText}>—</Text>
                              ) : (
                                <>
                                  <Text style={[mpStyles.diffValue, used ? mpStyles.diffUsed : null]}>
                                    {row?.differential != null ? row.differential.toFixed(1) : '—'}
                                  </Text>
                                  <Text style={mpStyles.metaText} numberOfLines={1}>
                                    {row?.gross_total ? `Gross ${row.gross_total}` : ''}
                                  </Text>
                                  {wasAdjusted && (
                                    <Text style={[mpStyles.metaText, mpStyles.adjustedText]} numberOfLines={1}>
                                      Adj {row.adjusted_gross_total}
                                    </Text>
                                  )}
                                  <Text style={mpStyles.metaText} numberOfLines={1}>
                                    {row?.tee_name || ''}
                                  </Text>
                                  <Text style={mpStyles.dateText} numberOfLines={1}>
                                    {row?.round_date ? formatDateLocal(row.round_date) : ''}
                                  </Text>
                                </>
                              )}
                            </View>
                          </View>
                        );
                      })}
                    </View>
                  </View>
                )}
              </EnhancedCard>
            )}

            {/* Tournament Rounds Card (collapsible) */}
            {tournamentCard && tournamentCard.length > 0 && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setTournamentExpanded((prev) => !prev)}
                  style={{ flexDirection: 'row', alignItems: 'center' }}
                >
                  <Text style={[CommonStyles.sectionTitle, { flex: 1, marginBottom: 0 }]}>Tournament Rounds</Text>
                  {indexBreakdown?.tournament_source === 'historical' && (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: '#ff9800', marginRight: 8 }}>
                      <Text style={{ fontSize: 10, color: '#fff', fontWeight: '700' }}>HISTORICAL</Text>
                    </View>
                  )}
                  {indexBreakdown?.tournament_source === 'real' && (
                    <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, backgroundColor: '#4caf50', marginRight: 8 }}>
                      <Text style={{ fontSize: 10, color: '#fff', fontWeight: '700' }}>LIVE</Text>
                    </View>
                  )}
                  <Text style={{ fontSize: 18, color: Colors.textSecondary }}>
                    {tournamentExpanded ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>

                {!tournamentExpanded && (
                  <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 4 }}>
                    {tournamentCard.length} round{tournamentCard.length !== 1 ? 's' : ''} · Tap to expand
                  </Text>
                )}

                {tournamentExpanded && (
                  <View style={{ marginTop: Spacing.sm }}>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: Spacing.sm }}>
                      Best 8 differentials highlighted. {indexBreakdown?.tournament_source === 'historical' ? 'Historical rounds shown in chronological order.' : ''}
                    </Text>
                    <View style={mpStyles.grid}>
                      {tournamentCard.map((row, idx) => (
                        <View key={`t-${row.row_id}-${idx}`} style={mpStyles.tileWrapper}>
                          <View style={[
                            mpStyles.tile,
                            row.is_used ? mpStyles.tileUsed : null,
                          ]}>
                            <Text style={[mpStyles.diffValue, row.is_used ? mpStyles.diffUsed : null]}>
                              {row.differential_9h != null ? Number(row.differential_9h).toFixed(1) : '—'}
                            </Text>
                            <Text style={mpStyles.metaText} numberOfLines={1}>
                              Gross {row.gross_score}
                            </Text>
                            <Text style={mpStyles.metaText} numberOfLines={1}>
                              {row.rating}/{row.slope}
                            </Text>
                            <Text style={mpStyles.metaText} numberOfLines={1}>
                              {row.source === 'historical' ? row.course_nickname : row.tournament_name}
                            </Text>
                            {row.round_date && row.source !== 'historical' && (
                              <Text style={mpStyles.dateText} numberOfLines={1}>
                                {formatDateLocal(row.round_date)}
                              </Text>
                            )}
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                )}
              </EnhancedCard>
            )}

            {/* Contact Card */}
            {(playerData.email || playerData.phone || playerData.discord_handle) && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.sm }]}>Contact</Text>

                {playerData.email && (
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row', alignItems: 'center',
                      paddingVertical: 12, borderBottomWidth: playerData.phone || playerData.discord_handle ? 1 : 0,
                      borderBottomColor: Colors.gray200 || '#eee',
                    }}
                    onPress={() => handleEmailPress(playerData.email)}
                    activeOpacity={0.6}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#e8f5e9', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm }}>
                      <Text style={{ fontSize: 18 }}>📧</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: 1 }}>Email</Text>
                      <Text style={{ fontSize: Typography.sm, color: Colors.primary, textDecorationLine: 'underline' }}>
                        {playerData.email}
                      </Text>
                    </View>
                    <Text style={{ color: Colors.textSecondary, fontSize: 18 }}>›</Text>
                  </TouchableOpacity>
                )}

                {playerData.phone && (
                  <TouchableOpacity
                    style={{
                      flexDirection: 'row', alignItems: 'center',
                      paddingVertical: 12, borderBottomWidth: playerData.discord_handle ? 1 : 0,
                      borderBottomColor: Colors.gray200 || '#eee',
                    }}
                    onPress={() => handlePhonePress(playerData.phone)}
                    activeOpacity={0.6}
                  >
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#e8f5e9', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm }}>
                      <Text style={{ fontSize: 18 }}>📞</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: 1 }}>Phone</Text>
                      <Text style={{ fontSize: Typography.sm, color: Colors.primary, textDecorationLine: 'underline' }}>
                        {playerData.phone}
                      </Text>
                    </View>
                    <Text style={{ color: Colors.textSecondary, fontSize: 18 }}>›</Text>
                  </TouchableOpacity>
                )}

                {playerData.discord_handle && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 12 }}>
                    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: '#e8eaf6', alignItems: 'center', justifyContent: 'center', marginRight: Spacing.sm }}>
                      <Text style={{ fontSize: 18 }}>💬</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginBottom: 1 }}>Discord</Text>
                      <Text style={{ fontSize: Typography.sm, color: Colors.textPrimary }}>
                        {playerData.discord_handle}
                      </Text>
                    </View>
                  </View>
                )}
              </EnhancedCard>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const mpStyles = StyleSheet.create({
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
    backgroundColor: Colors.backgroundCard || '#fff',
    borderRadius: BorderRadius?.card || 8,
    borderWidth: 1,
    borderColor: Colors.borderLight || '#ddd',
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: 'center',
    minHeight: 88,
  },
  tileUsed: {
    backgroundColor: Colors.successLight || '#e8f5e9',
    borderColor: Colors.success || '#4caf50',
  },
  tileAdjusted: {
    borderColor: '#FF8C00',
    borderWidth: 2,
  },
  tileEmpty: {
    opacity: 0.5,
  },
  diffValue: {
    fontSize: Typography.lg || 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  diffUsed: {
    color: Colors.success || '#4caf50',
  },
  metaText: {
    fontSize: Typography.xs || 10,
    color: Colors.textSecondary,
  },
  adjustedText: {
    color: '#FF8C00',
    fontWeight: '600',
  },
  dateText: {
    marginTop: 2,
    fontSize: Typography.xs || 10,
    color: Colors.textMuted || Colors.textSecondary,
  },
  emptyText: {
    fontSize: Typography.lg || 16,
    color: Colors.textLight || '#ccc',
  },
});
