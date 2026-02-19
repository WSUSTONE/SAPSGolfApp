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
            {/* Player Profile Header Card */}
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <View style={[CommonStyles.row, { alignItems: 'center' }]}>
                <View style={{
                  width: 56,
                  height: 56,
                  borderRadius: 28,
                  backgroundColor: Colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginRight: Spacing.md,
                  flexShrink: 0,
                }}>
                  <Text style={{ color: Colors.white, fontSize: Typography.xl, fontWeight: '700' }}>
                    {playerData.name ? playerData.name.charAt(0).toUpperCase() : '?'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: Typography.lg, fontWeight: '700', color: Colors.textPrimary, marginBottom: 4 }}>
                    {playerData.name || 'Unknown Player'}
                  </Text>
                  <StatusBadge status="active" text="Active Player" size="small" />
                </View>
              </View>
            </EnhancedCard>

            {/* Player Stats Card */}
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.sm }]}>Player Info</Text>

              <View style={[CommonStyles.row, CommonStyles.spaceBetween, { paddingVertical: Spacing.xs }]}>
                <Text style={CommonStyles.cardDetail}>Handicap Index</Text>
                <Text style={[CommonStyles.cardDetail, { fontWeight: '700', color: Colors.textPrimary }]}>
                  {playerData.index != null ? Number(playerData.index).toFixed(1) : 'N/A'}
                </Text>
              </View>

              {playerData.years_active != null && playerData.years_active > 0 && (
                <View style={[CommonStyles.row, CommonStyles.spaceBetween, { paddingVertical: Spacing.xs }]}>
                  <Text style={CommonStyles.cardDetail}>Years Active</Text>
                  <Text style={[CommonStyles.cardDetail, { fontWeight: '700', color: Colors.textPrimary }]}>
                    {playerData.years_active}
                  </Text>
                </View>
              )}

              {playerData.date_of_birth && (
                <View style={[CommonStyles.row, CommonStyles.spaceBetween, { paddingVertical: Spacing.xs }]}>
                  <Text style={CommonStyles.cardDetail}>Date of Birth</Text>
                  <Text style={[CommonStyles.cardDetail, { fontWeight: '700', color: Colors.textPrimary }]}>
                    {formatDateLocal(playerData.date_of_birth)}
                  </Text>
                </View>
              )}
            </EnhancedCard>

            {/* Contact Card */}
            {(playerData.email || playerData.phone || playerData.discord_handle) && (
              <EnhancedCard style={{ marginBottom: Spacing.md }}>
                <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.sm }]}>Contact</Text>

                {playerData.email && (
                  <TouchableOpacity
                    style={[CommonStyles.row, { alignItems: 'center', paddingVertical: Spacing.xs }]}
                    onPress={() => handleEmailPress(playerData.email)}
                  >
                    <Text style={{ fontSize: Typography.md, marginRight: Spacing.sm, width: 24 }}>📧</Text>
                    <Text style={{ fontSize: Typography.sm, color: Colors.primary, textDecorationLine: 'underline', flex: 1 }}>
                      {playerData.email}
                    </Text>
                  </TouchableOpacity>
                )}

                {playerData.phone && (
                  <TouchableOpacity
                    style={[CommonStyles.row, { alignItems: 'center', paddingVertical: Spacing.xs }]}
                    onPress={() => handlePhonePress(playerData.phone)}
                  >
                    <Text style={{ fontSize: Typography.md, marginRight: Spacing.sm, width: 24 }}>📞</Text>
                    <Text style={{ fontSize: Typography.sm, color: Colors.primary, textDecorationLine: 'underline', flex: 1 }}>
                      {playerData.phone}
                    </Text>
                  </TouchableOpacity>
                )}

                {playerData.discord_handle && (
                  <View style={[CommonStyles.row, { alignItems: 'center', paddingVertical: Spacing.xs }]}>
                    <Text style={{ fontSize: Typography.md, marginRight: Spacing.sm, width: 24 }}>💬</Text>
                    <Text style={{ fontSize: Typography.sm, color: Colors.textSecondary, flex: 1 }}>
                      {playerData.discord_handle}
                    </Text>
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
