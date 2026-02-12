import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge from '../components/ui/StatusBadge';
import { serviceFactory } from '../config/supabase';

export default function DraftPickerScreen({ navigation, route }) {
  const { user, player } = useAuth();
  const { draftId, myTeam, draftState: initialDraftState } = route.params || {};
  
  const [draftState, setDraftState] = useState(initialDraftState);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [submitting, setSubmitting] = useState(false);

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
                // Notify Discord about the pick (non-blocking)
                try {
                  const { DiscordService } = await import('@saps-golf/shared');
                  const { supabase } = await import('../config/supabase');
                  const discord = new DiscordService(supabase);
                  const teams = draftState.teams || [];
                  const fillingPosition = draftState.draft.current_round + 1;
                  const positionLabels = { 1: 'Captain', 2: 'A Player', 3: 'B Player', 4: 'C Player', 5: 'D Player', 6: 'E Player' };
                  await discord.notifyDraftPick({
                    teamName: draftState.current_team?.name || 'Unknown Team',
                    playerName: selectedPlayer.player_name || 'Unknown',
                    round: draftState.draft.current_round,
                    pickNumber: teams.reduce((sum, t) => sum + t.picks.filter(p => p.player_name && p.position_bucket > 1).length, 0) + 1,
                    positionLabel: `Pos ${fillingPosition}`,
                    discordHandle: selectedPlayer.discord_handle || null,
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
    <View style={CommonStyles.container}>
      {/* Header */}
      <View style={[CommonStyles.header, { paddingHorizontal: Spacing.md }]}>
        {/* Removed custom back button - using native header back button */}
        <Text style={CommonStyles.headerTitle}>Pick a Player</Text>
        <View style={{ width: 60 }} />
      </View>

      {/* Search Bar */}
      <View style={{ paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, backgroundColor: '#fff' }}>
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
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: Spacing.md }}>
        {availablePositions
          .filter(pos => selectedPosition === null || selectedPosition === parseInt(pos))
          .map(position => {
            const positionNum = parseInt(position);
            const players = getFilteredPlayers(positionNum);
            
            if (players.length === 0) return null;

            return (
              <View key={position} style={{ marginBottom: Spacing.lg }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.sm }}>
                  <StatusBadge label={`Position ${position}`} status="info" />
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
                        backgroundColor: selectedPlayer?.player_id === p.player_id ? Colors.primaryLight : '#fff',
                      }}
                    >
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={[CommonStyles.subtitle, { marginBottom: Spacing.xs }]}>
                            {p.player_name}
                          </Text>
                          <Text style={CommonStyles.caption}>
                            Index: {(p.handicap_index ?? 0).toFixed(1)} • Position {p.player_position || p.position_bucket}
                          </Text>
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
            backgroundColor: '#fff',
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
            <Text style={[CommonStyles.caption, { color: '#fff', marginTop: Spacing.xs }]}>
              Index: {(selectedPlayer.handicap_index ?? 0).toFixed(1)} • Position {selectedPlayer.player_position || selectedPlayer.position_bucket}
            </Text>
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
