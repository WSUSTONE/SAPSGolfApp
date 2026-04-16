import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  RefreshControl,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFocusEffect } from '@react-navigation/native';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { supabase } from '../config/supabase';
import { useTheme } from '../contexts/ThemeContext';
import { RookieBadge } from '../components/ui/RookieBadge';

export default function PlayerDirectoryScreen({ navigation }) {
  const { colors } = useTheme();
  const [players, setPlayers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState(null);

  const resolveYearsInLeague = useCallback((player) => {
    if (!player) return null;

    const joinYear = player.year_joined != null
      ? Number(player.year_joined)
      : player.years_active != null
        ? new Date().getFullYear() - Number(player.years_active)
        : null;

    if (joinYear == null) return null;
    const currentYear = new Date().getFullYear();
    const rawYears = Math.max(0, currentYear - joinYear + 1);
    const skippedYears = Array.isArray(player.skipped_years)
      ? player.skipped_years.filter((year) => Number.isFinite(Number(year)) && Number(year) >= joinYear && Number(year) <= currentYear)
      : [];

    return Math.max(0, rawYears - skippedYears.length);
  }, []);

  const loadPlayers = useCallback(async () => {
    try {
      setError(null);
      const { data, error: fetchError } = await supabase
        .from('players')
        .select('id, name, index, year_joined, years_active, skipped_years')
        .eq('is_active', true)
        .order('name', { ascending: true });

      if (fetchError) throw fetchError;
      setPlayers(data || []);
    } catch (err) {
      console.error('Error loading players:', err);
      setError('Failed to load players. Pull to refresh.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlayers();
  }, [loadPlayers]);

  useFocusEffect(
    useCallback(() => {
      loadPlayers();
    }, [loadPlayers])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadPlayers();
    setRefreshing(false);
  }, [loadPlayers]);

  const filteredPlayers = useMemo(() => {
    if (!searchQuery.trim()) return players;
    const q = searchQuery.toLowerCase();
    return players.filter((p) => p.name?.toLowerCase().includes(q));
  }, [players, searchQuery]);

  const handlePlayerPress = (player) => {
    navigation.navigate('PlayerDetails', {
      playerId: player.id,
      playerName: player.name,
    });
  };

  const renderPlayer = ({ item }) => {
    const yearsInLeague = resolveYearsInLeague(item);
    const initials = item.name
      ? item.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
      : '?';

    return (
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={() => handlePlayerPress(item)}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: 12,
          paddingHorizontal: Spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: Colors.gray200 || '#eee',
        }}
      >
        {/* Avatar */}
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: Colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: Spacing.sm,
          }}
        >
          <Text style={{ color: Colors.white, fontSize: 14, fontWeight: '700' }}>
            {initials}
          </Text>
        </View>

        {/* Name */}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text
              style={{
                fontSize: Typography.md,
                fontWeight: '600',
                color: colors.textPrimary,
              }}
              numberOfLines={1}
            >
              {item.name}
            </Text>
            {item.year_joined === new Date().getFullYear() && <RookieBadge />}
          </View>
          {yearsInLeague != null && (
            <Text style={{ fontSize: Typography.xs, color: colors.textSecondary }}>
              {yearsInLeague} yr{yearsInLeague !== 1 ? 's' : ''} in SAPS
            </Text>
          )}
        </View>

        {/* Index */}
        <View
          style={{
            backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
            borderRadius: 8,
            paddingHorizontal: 10,
            paddingVertical: 4,
            alignItems: 'center',
            minWidth: 48,
          }}
        >
          <Text style={{ fontSize: Typography.sm, fontWeight: '800', color: Colors.primary }}>
            {item.index != null ? Number(item.index).toFixed(1) : '—'}
          </Text>
          <Text style={{ fontSize: 9, color: colors.textSecondary }}>HCP</Text>
        </View>

        {/* Chevron */}
        <Text style={{ color: colors.textSecondary, fontSize: 18, marginLeft: 8 }}>›</Text>
      </TouchableOpacity>
    );
  };

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <LoadingSpinner text="Loading players..." color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />

      {/* Search Bar */}
      <View style={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
            borderRadius: 10,
            paddingHorizontal: 12,
            height: 42,
          }}
        >
          <Text style={{ fontSize: 16, marginRight: 6, color: colors.textSecondary }}>🔍</Text>
          <TextInput
            style={{
              flex: 1,
              fontSize: Typography.md,
              color: colors.textPrimary,
              paddingVertical: 0,
            }}
            placeholder="Search players..."
            placeholderTextColor={colors.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Text style={{ fontSize: 16, color: colors.textSecondary }}>✕</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Count */}
      <View style={{ paddingHorizontal: Spacing.md, paddingBottom: 4 }}>
        <Text style={{ fontSize: Typography.xs, color: colors.textSecondary }}>
          {filteredPlayers.length} player{filteredPlayers.length !== 1 ? 's' : ''}
          {searchQuery.trim() ? ` matching "${searchQuery}"` : ''}
        </Text>
      </View>

      {error ? (
        <View style={[CommonStyles.emptyContainer, { paddingTop: Spacing.xl }]}>
          <Text style={CommonStyles.emptyText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          data={filteredPlayers}
          keyExtractor={(item) => item.id}
          renderItem={renderPlayer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
          contentContainerStyle={{ paddingBottom: Spacing.xl }}
          ListEmptyComponent={
            <View style={[CommonStyles.emptyContainer, { paddingTop: Spacing.xl }]}>
              <Text style={CommonStyles.emptyTitle}>No players found</Text>
              <Text style={CommonStyles.emptyText}>
                {searchQuery.trim()
                  ? 'Try a different search term'
                  : 'No active players available'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
