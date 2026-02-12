import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge from '../components/ui/StatusBadge';
import { serviceFactory } from '../config/supabase';
import { formatDateLocal } from '../utils/dateUtils';

// PlayerDetails Screen Component
export default function PlayerDetailsScreen({ route, navigation }) {
  const { playerId, playerName } = route.params;
  const [playerData, setPlayerData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Load player data on component mount
  useEffect(() => {
    const loadPlayerData = async () => {
      try {
        setIsLoading(true);
        setError(null);
        
        const playerService = serviceFactory.getPlayerService();
        
        // Fetch player data using mobile service method
        const { data: player, error: playerError } = await playerService.getPlayerByUserId(playerId);
        if (playerError) {
          throw playerError;
        }
        setPlayerData(player);
        
        console.log('Player data loaded:', player);
      } catch (error) {
        console.error('Error loading player data:', error);
        setError('Failed to load player details. Please try again.');
      } finally {
        setIsLoading(false);
      }
    };
    
    loadPlayerData();
  }, [playerId]);

  const handleClose = () => {
    navigation.goBack();
  };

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
        
        {/* Header */}
        <View style={CommonStyles.header}>
          <TouchableOpacity 
            style={CommonStyles.headerButton}
            onPress={handleClose}
          >
            <Text style={CommonStyles.headerButtonText}>←</Text>
          </TouchableOpacity>
          <Text style={CommonStyles.headerTitle}>Player Details</Text>
          <View style={CommonStyles.headerSpacer} />
        </View>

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
        
        {/* Header */}
        <View style={CommonStyles.header}>
          <TouchableOpacity 
            style={CommonStyles.headerButton}
            onPress={handleClose}
          >
            <Text style={CommonStyles.headerButtonText}>←</Text>
          </TouchableOpacity>
          <Text style={CommonStyles.headerTitle}>Player Details</Text>
          <View style={CommonStyles.headerSpacer} />
        </View>

        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>⚠️ Error</Text>
          <Text style={CommonStyles.emptyText}>{error}</Text>
          <EnhancedButton
            title="Try Again"
            variant="primary"
            onPress={() => {
              setError(null);
              setIsLoading(true);
              // Trigger reload
              const loadPlayerData = async () => {
                try {
                  const playerService = serviceFactory.getPlayerService();
                  const { data: player, error: playerError } = await playerService.getPlayerByUserId(playerId);
                  if (playerError) {
                    throw playerError;
                  }
                  setPlayerData(player);
                } catch (error) {
                  console.error('Error loading player data:', error);
                  setError('Failed to load player details. Please try again.');
                } finally {
                  setIsLoading(false);
                }
              };
              loadPlayerData();
            }}
            style={{ marginTop: Spacing.md }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      {/* Header */}
      <View style={CommonStyles.header}>
        <TouchableOpacity 
          style={CommonStyles.headerButton}
          onPress={handleClose}
        >
          <Text style={CommonStyles.headerButtonText}>←</Text>
        </TouchableOpacity>
        <Text style={CommonStyles.headerTitle}>Player Details</Text>
        <View style={CommonStyles.headerSpacer} />
      </View>

      <ScrollView style={CommonStyles.scrollContent}>
        {playerData && (
          <>
            {/* Player Profile Card */}
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.md }]}>
                <View style={[CommonStyles.row, { flex: 1 }]}>
                  <View style={{
                    width: 60,
                    height: 60,
                    borderRadius: 30,
                    backgroundColor: Colors.primary,
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: Spacing.md
                  }}>
                    <Text style={{
                      color: Colors.white,
                      fontSize: Typography.xl,
                      fontWeight: '600'
                    }}>
                      {playerData.name ? playerData.name.charAt(0).toUpperCase() : '?'}
                    </Text>
                  </View>
                  
                  <View style={{ flex: 1 }}>
                    <Text style={[CommonStyles.listItemName, { fontSize: Typography.lg, marginBottom: Spacing.xs }]}>
                      {playerData.name || 'Unknown Player'}
                    </Text>
                    <StatusBadge 
                      status={playerData.is_active ? 'active' : 'inactive'} 
                      text={playerData.is_active ? 'Active' : 'Inactive'}
                    />
                  </View>
                </View>
              </View>

              {/* Contact Information */}
              {(playerData.email || playerData.phone) && (
                <View style={{ marginTop: Spacing.md }}>
                  <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.sm }]}>Contact Information</Text>
                  
                  {playerData.email && (
                    <TouchableOpacity 
                      style={[CommonStyles.row, { marginBottom: Spacing.sm, alignItems: 'center' }]}
                      onPress={() => handleEmailPress(playerData.email)}
                    >
                      <Text style={{ fontSize: Typography.md, marginRight: Spacing.xs }}>📧</Text>
                      <Text style={[CommonStyles.linkText, { fontSize: Typography.md }]}>
                        {playerData.email}
                      </Text>
                    </TouchableOpacity>
                  )}
                  
                  {playerData.phone && (
                    <TouchableOpacity 
                      style={[CommonStyles.row, { alignItems: 'center' }]}
                      onPress={() => handlePhonePress(playerData.phone)}
                    >
                      <Text style={{ fontSize: Typography.md, marginRight: Spacing.xs }}>📞</Text>
                      <Text style={[CommonStyles.linkText, { fontSize: Typography.md }]}>
                        {playerData.phone}
                      </Text>
                    </TouchableOpacity>
                  )}
                  
                  {playerData.discord_handle && (
                    <View style={[CommonStyles.row, { marginTop: Spacing.sm, alignItems: 'center' }]}>
                      <Text style={{ fontSize: Typography.md, marginRight: Spacing.xs }}>💬</Text>
                      <Text style={{ fontSize: Typography.md, color: Colors.textSecondary }}>
                        {playerData.discord_handle}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </EnhancedCard>

            {/* Player Stats Card */}
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.md }]}>Player Information</Text>
              
              <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.sm }]}>
                <Text style={CommonStyles.cardDetail}>Handicap Index:</Text>
                <Text style={CommonStyles.cardValue}>
                  {playerData.index !== null ? playerData.index.toFixed(1) : 'N/A'}
                </Text>
              </View>
              
              {playerData.years_active && (
                <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.sm }]}>
                  <Text style={CommonStyles.cardDetail}>Years Active:</Text>
                  <Text style={CommonStyles.cardValue}>{playerData.years_active}</Text>
                </View>
              )}
              
              {playerData.date_of_birth && (
                <View style={[CommonStyles.row, CommonStyles.spaceBetween]}>
                  <Text style={CommonStyles.cardDetail}>Date of Birth:</Text>
                  <Text style={CommonStyles.cardValue}>
                    {formatDateLocal(playerData.date_of_birth)}
                  </Text>
                </View>
              )}
            </EnhancedCard>

            {/* Placeholder for future features */}
            <EnhancedCard>
              <Text style={[CommonStyles.sectionTitle, { marginBottom: Spacing.md }]}>Match History</Text>
              <View style={CommonStyles.emptyContainer}>
                <Text style={CommonStyles.emptyText}>
                  Match history and statistics will be available in a future update.
                </Text>
              </View>
            </EnhancedCard>
          </>
        )}
      </ScrollView>
    </View>
  );
}
