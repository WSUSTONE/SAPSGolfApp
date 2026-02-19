import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  RefreshControl,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import { playerService } from '../config/supabase';
import { formatDateLocal } from '../utils/dateUtils';

// PlayerDetails Screen Component
export default function PlayerDetailsScreen({ route, navigation }) {
  const { playerId, playerName } = route.params;
  const [playerData, setPlayerData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadPlayerData = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const { data: player, error: playerError } = await playerService.getPlayerByUserId(playerId);
      if (playerError) {
        throw playerError;
      }
      setPlayerData(player);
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
                {playerData.years_active != null && playerData.years_active > 0 && (
                  <View style={{
                    flex: 1, backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: Colors.primary }}>
                      {playerData.years_active}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>Yrs Active</Text>
                  </View>
                )}
                {playerData.date_of_birth && (
                  <View style={{
                    flex: 1, backgroundColor: Colors.backgroundSecondary || '#f5f5f5',
                    borderRadius: 10, padding: Spacing.sm, alignItems: 'center',
                  }}>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: Colors.primary }}>
                      {new Date().getFullYear() - new Date(playerData.date_of_birth).getFullYear()}
                    </Text>
                    <Text style={{ fontSize: Typography.xs, color: Colors.textSecondary, marginTop: 2 }}>Age</Text>
                  </View>
                )}
              </View>
            </EnhancedCard>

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
