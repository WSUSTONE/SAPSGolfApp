import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge from '../components/ui/StatusBadge';
import PositionBadge from '../components/golf/PositionBadge';
import { serviceFactory } from '../config/supabase';

export default function DraftPickerScreen({ navigation, route }) {
  const { colors } = useTheme();
  const { user, player } = useAuth();
  const { draftId, myTeam, draftState: initialDraftState } = route.params || {};
  
  const [draftState, setDraftState] = useState(initialDraftState);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const refreshDraftState = async () => {
    try {
      const draftService = serviceFactory.getDraftService();
      const result = await draftService.getDraftState(draftId);
      if (result.success && result.data) {
        setDraftState(result.data);
      }
    } catch (err) {
      console.error('Error refreshing draft:', err);
    }
  };

  // Reload draft state to ensure fresh data
  useEffect(() => {
    const loadDraftState = async () => {
      try {
        const draftService = serviceFactory.getDraftService();
        
        const result = await draftService.getDraftState(draftId);
        if (result.success && result.data) {
          setDraftState(result.data);
        }
      } catch (err) {
        console.error('Error loading draft:', err);
      }
    };
    
    loadDraftState();
  }, [draftId]);

  // Group players by position
  const playersByPosition = {};
  if (draftState?.available_players) {
    draftState.available_players.forEach(p => {
      const position = p.player_position || p.position_bucket; // Handle both old and new column names
      if (!playersByPosition[position]) {
        playersByPosition[position] = [];
      }
      playersByPosition[position].push(p);
    });
  }

  // Filter players by search
  const getFilteredPlayers = (position) => {
    const players = playersByPosition[position] || [];
    if (!searchQuery.trim()) return players;
    
    return players.filter(p =>
      p.player_name.toLowerCase().includes(searchQuery.toLowerCase())
    );
  };

  // Handle pick confirmation
  const handleConfirmPick = async () => {
    if (!selectedPlayer) return;

    Alert.alert(
      'Confirm Pick',
      `Select ${selectedPlayer.player_name} for your team?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              setSubmitting(true);
              
              const { serviceFactory } = await import('../config/supabase');
              const draftService = serviceFactory.getDraftService();
              
              const result = await draftService.makeDraftPick(
                draftId,
                draftState.current_team.id,
                selectedPlayer.player_id,
                user?.id || 'captain'
              );

              if (result.success) {
                // Notify Discord about the pick (non-blocking, inline call to stay decoupled from shared)
                try {
                  const { supabase } = await import('../config/supabase');
                  const teams = draftState.teams || [];
                  const fillingPosition = draftState.draft.current_round + 1;
                  const pickNumber = teams.reduce((sum, t) => sum + t.picks.filter(p => p.player_name && p.position_bucket > 1).length, 0) + 1;
                  const handle = selectedPlayer.discord_handle
                    ? (selectedPlayer.discord_handle.startsWith('@') ? selectedPlayer.discord_handle : `@${selectedPlayer.discord_handle}`)
                    : null;
                  const playerDisplay = handle
                    ? `**${selectedPlayer.player_name || 'Unknown'}** (${handle})`
                    : `**${selectedPlayer.player_name || 'Unknown'}**`;

                  await supabase.functions.invoke('discord-webhook', {
                    body: {
                      type: 'draft_pick',
                      title: `Draft Pick #${pickNumber}`,
                      body: `**${draftState.current_team?.name || 'Unknown Team'}** selected ${playerDisplay}`,
                      severity: 'info',
                      fields: [
                        { name: 'Round', value: `${draftState.draft.current_round}`, inline: true },
                        { name: 'Position', value: `Pos ${fillingPosition}`, inline: true },
                      ],
                    },
                  });
                } catch (discordErr) {
                  console.warn('[DraftPicker] Discord notification failed (non-blocking):', discordErr);
                }

                Alert.alert('Success!', 'Player picked successfully', [
                  {
                    text: 'OK',
                    onPress: () => navigation.goBack()
                  }
                ]);
              } else {
                Alert.alert('Error', result.error || 'Failed to make pick');
                setSubmitting(false);
              }
            } catch (err) {
              console.error('Error making pick:', err);
              Alert.alert('Error', err.message);
              setSubmitting(false);
            }
          }
        }
      ]
    );
  };

  const availablePositions = Object.keys(playersByPosition).sort((a, b) => parseInt(a) - parseInt(b));

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      {/* Search Bar */}
      <View style={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, backgroundColor: colors.cardBackground }}>
        <TextInput
          style={{
            height: 44,
            borderWidth: 1,
            borderColor: Colors.border,
            borderRadius: 8,
            paddingHorizontal: Spacing.md,
            fontSize: Typography.sizes.body,
            backgroundColor: Colors.background,
          }}
          placeholder="Search players..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCapitalize="words"
          editable={!submitting}
        />
      </View>

      {/* Position Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ maxHeight: 50 }}
        contentContainerStyle={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm }}
      >
        <TouchableOpacity
          style={{
            paddingHorizontal: Spacing.md,
            paddingVertical: Spacing.sm,
            borderRadius: 20,
            backgroundColor: selectedPosition === null ? Colors.primary : Colors.lightGray,
            marginRight: Spacing.sm,
          }}
          onPress={() => setSelectedPosition(null)}
          disabled={submitting}
        >
          <Text style={{ color: selectedPosition === null ? '#fff' : Colors.text, fontWeight: 'bold' }}>
            All
          </Text>
        </TouchableOpacity>
        
        {availablePositions.map(pos => (
          <TouchableOpacity
            key={pos}
            style={{
              paddingHorizontal: Spacing.md,
              paddingVertical: Spacing.sm,
              borderRadius: 20,
              backgroundColor: selectedPosition === parseInt(pos) ? Colors.primary : Colors.lightGray,
              marginRight: Spacing.sm,
            }}
            onPress={() => setSelectedPosition(parseInt(pos))}
            disabled={submitting}
          >
            <Text style={{ color: selectedPosition === parseInt(pos) ? '#fff' : Colors.text, fontWeight: 'bold' }}>
              Position {pos}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Player List */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: Spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await refreshDraftState();
              setRefreshing(false);
            }}
            colors={[Colors.primary]}
            tintColor={Colors.primary}
          />
        }
      >
        {availablePositions
          .filter(pos => selectedPosition === null || selectedPosition === parseInt(pos))
          .map(position => {
            const positionNum = parseInt(position);
            const players = getFilteredPlayers(positionNum);
            
            if (players.length === 0) return null;

            return (
              <View key={position} style={{ marginBottom: Spacing.lg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm }}>
                  <PositionBadge position={position} size="medium" />
                  <Text style={[CommonStyles.caption, { marginLeft: Spacing.sm }]}>
                    {players.length} player{players.length !== 1 ? 's' : ''}
                  </Text>
                </View>

                {players.map(p => (
                  <TouchableOpacity
                    key={p.player_id}
                    onPress={() => setSelectedPlayer(p)}
                    disabled={submitting}
                  >
                    <EnhancedCard
                      style={{
                        marginBottom: Spacing.sm,
                        borderWidth: selectedPlayer?.player_id === p.player_id ? 2 : 1,
                        borderColor: selectedPlayer?.player_id === p.player_id ? Colors.primary : Colors.border,
                        backgroundColor: selectedPlayer?.player_id === p.player_id ? Colors.primaryLight : colors.cardBackground,
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={[CommonStyles.subtitle, { marginBottom: Spacing.xs }]}>
                            {p.player_name}
                          </Text>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            <Text style={CommonStyles.caption}>
                              Index: {(p.handicap_index ?? 0).toFixed(1)} •
                            </Text>
                            <PositionBadge position={p.player_position || p.position_bucket} size="small" />
                          </View>
                        </View>
                        {selectedPlayer?.player_id === p.player_id && (
                          <View
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: 12,
                              backgroundColor: Colors.primary,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ color: '#fff', fontWeight: 'bold' }}>✓</Text>
                          </View>
                        )}
                      </View>
                    </EnhancedCard>
                  </TouchableOpacity>
                ))}
              </View>
            );
          })}
      </ScrollView>

      {/* Confirm Button - Fixed at Bottom */}
      {selectedPlayer && (
        <View
          style={{
            padding: Spacing.md,
            backgroundColor: colors.cardBackground,
            borderTopWidth: 1,
            borderTopColor: Colors.border,
          }}
        >
          <EnhancedCard
            style={{
              backgroundColor: Colors.warning,
              marginBottom: Spacing.md,
            }}
          >
            <Text style={[CommonStyles.caption, { color: '#fff' }]}>SELECTED PLAYER</Text>
            <Text style={[CommonStyles.subtitle, { color: '#fff', marginTop: Spacing.xs }]}>
              {selectedPlayer.player_name}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: Spacing.xs }}>
              <Text style={[CommonStyles.caption, { color: '#fff' }]}>
                Index: {(selectedPlayer.handicap_index ?? 0).toFixed(1)} •
              </Text>
              <PositionBadge position={selectedPlayer.player_position || selectedPlayer.position_bucket} size="small" />
            </View>
          </EnhancedCard>

          <EnhancedButton
            title={submitting ? 'Confirming...' : '✓ Confirm Pick'}
            onPress={handleConfirmPick}
            disabled={submitting}
            loading={submitting}
          />
        </View>
      )}
    </View>
  );
}
