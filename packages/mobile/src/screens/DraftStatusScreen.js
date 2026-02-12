import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge from '../components/ui/StatusBadge';
import { serviceFactory } from '../config/supabase';

export default function DraftStatusScreen({ route, navigation }) {
  const { draftId } = route.params;
  const { player } = useAuth(); // Get player data from auth context
  const [draftState, setDraftState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [isRosterCollapsed, setIsRosterCollapsed] = useState(true); // Start collapsed to save space
  const [selectedPlayer, setSelectedPlayer] = useState(null); // Track selected player for confirmation

  // Load draft state
  const loadDraftState = async (isRefresh = false) => {
    if (!draftId) {
      setError('No draft ID provided');
      setLoading(false);
      return;
    }

    try {
      
      const draftService = serviceFactory.getDraftService();
      
      const result = await draftService.getDraftState(draftId);
      if (result.success) {
        // Find my team if I'm a captain
        const playerTeam = result.data.teams.find(team =>
          team.picks.some(pick => pick.player_id === player?.id)
        );
        
        // Filter available players based on current team's existing picks (matching web app behavior)
        let filteredAvailablePlayers = result.data.available_players || [];
        if (playerTeam && result.data.draft.status === 'in_progress') {
          // Get position buckets this team already has
          const takenPositions = playerTeam.picks.map(pick => pick.position_bucket);
          
          // Filter out players from position buckets the team already has
          filteredAvailablePlayers = filteredAvailablePlayers.filter(player => 
            !takenPositions.includes(player.player_position || player.position_bucket)
          );
        }
        
        // Update draft state with filtered players
        const updatedDraftState = {
          ...result.data,
          available_players: filteredAvailablePlayers
        };
        
        setDraftState(updatedDraftState);
        setMyTeam(playerTeam || null);
        
        // Run diagnostics if no available players but draft not complete
        if (filteredAvailablePlayers.length === 0 && result.data.draft.status !== 'completed') {
          console.log('🚨 No available players found but draft not complete - running diagnostics...');
          const diagnostic = await draftService.diagnoseDraftPlayers(draftId);
          if (diagnostic.success) {
            console.log('🔍 Diagnostic complete:', diagnostic.data);
          }
        }
        
        setError(null);
      } else {
        setError(result.error || 'Failed to load draft');
      }
    } catch (err) {
      console.error('Error loading draft:', err);
      setError(err.message);
    } finally {
      setLoading(false);
      if (isRefresh) setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDraftState();
    
    // Auto-refresh more frequently when not your turn, but not when user is filtering
    const refreshInterval = setInterval(() => {
      if (!isMyTurn && selectedPosition === null) {
        loadDraftState(true); // Silent refresh when not your turn and not filtering
      }
    }, 3000); // Every 3 seconds
    
    return () => clearInterval(refreshInterval);
  }, [isMyTurn, selectedPosition]);

  // Separate useEffect for initial load only
  useEffect(() => {
    loadDraftState();
  }, [draftId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDraftState(true).finally(() => setRefreshing(false));
  };

  // Handle draft pick confirmation
  const handleConfirmPick = async () => {
    if (!selectedPlayer || !myTeam || !player) return;

    try {
      const draftService = serviceFactory.getDraftService();
      
      const result = await draftService.makeDraftPick(
        draftId,
        myTeam.id,
        selectedPlayer.player_id,
        player.id
      );

      if (result.success) {
        // Notify Discord about the pick (non-blocking)
        try {
          const { DiscordService } = await import('@saps-golf/shared');
          const { supabase } = await import('../config/supabase');
          const discord = new DiscordService(supabase);
          const teams = draftState.teams || [];
          const fillingPosition = draftState.draft.current_round + 1;
          await discord.notifyDraftPick({
            teamName: myTeam?.name || 'Unknown Team',
            playerName: selectedPlayer.player_name || 'Unknown',
            round: draftState.draft.current_round,
            pickNumber: teams.reduce((sum, t) => sum + t.picks.filter(p => p.player_name && p.position_bucket > 1).length, 0) + 1,
            positionLabel: `Pos ${fillingPosition}`,
            discordHandle: selectedPlayer.discord_handle || null,
          });
        } catch (discordErr) {
          console.warn('[DraftStatus] Discord notification failed (non-blocking):', discordErr);
        }

        Alert.alert(
          'Pick Confirmed!',
          `You drafted ${selectedPlayer.player_name}`,
          [{ text: 'OK', onPress: () => {
            setSelectedPlayer(null); // Clear selection
            loadDraftState(); // Refresh draft state
          }}]
        );
      } else {
        Alert.alert('Error', result.error || 'Failed to make draft pick');
      }
    } catch (error) {
      console.error('Error confirming pick:', error);
      Alert.alert('Error', 'Failed to confirm draft pick');
    }
  };

  // Check if this player is a captain (position_bucket === 1)
  const myPick = myTeam?.picks.find(pick => pick.player_id === player?.id);
  const isTeamCaptain = myPick?.position_bucket === 1;

  // Calculate picks until my turn
  const calculatePicksUntilMyTurn = () => {
    if (!myTeam || !isTeamCaptain || !draftState || draftState.draft.status === 'completed') return null;
    
    const myTeamIndex = draftState.teams.findIndex(t => t.id === myTeam.id);
    const currentPickIndex = draftState.draft.current_pick_index;
    
    let myPositionThisRound;
    if (draftState.draft.snake_direction === 'forward') {
      myPositionThisRound = myTeamIndex;
    } else {
      myPositionThisRound = draftState.teams.length - 1 - myTeamIndex;
    }
    
    if (myPositionThisRound > currentPickIndex) {
      return myPositionThisRound - currentPickIndex;
    } else if (myPositionThisRound === currentPickIndex) {
      return 0; // It's my turn!
    } else {
      return null; // Turn has passed
    }
  };

  const picksUntilMyTurn = calculatePicksUntilMyTurn();
  const isMyTurn = picksUntilMyTurn === 0;
  const isCompleted = draftState?.draft.status === 'completed';

  if (loading && !refreshing) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={[CommonStyles.bodyText, { marginTop: Spacing.md }]}>
          Loading draft...
        </Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { padding: Spacing.lg }]}>
        {/* Removed custom back button - using native header back button */}
        
        <View style={CommonStyles.centerContent}>
          <Text style={CommonStyles.errorText}>{error}</Text>
          <EnhancedButton
            title="Try Again"
            onPress={() => loadDraftState()}
            style={{ marginTop: Spacing.lg }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={CommonStyles.container}>
      {/* Header */}
      <View style={[CommonStyles.header, { paddingHorizontal: Spacing.md }]}>
        {/* Removed custom back button - using native header back button */}
        <Text style={CommonStyles.headerTitle}>Draft - Round {draftState?.draft.current_round}/6</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: Spacing.md }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[Colors.primary]}
          />
        }
      >
        {/* Draft Complete Status */}
        {isCompleted && (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <Text style={[CommonStyles.title, { color: Colors.success, textAlign: 'center' }]}>
              🎉 Draft Complete!
            </Text>
            <Text style={[CommonStyles.bodyText, { textAlign: 'center', marginTop: Spacing.sm }]}>
              All teams have been filled. Good luck in the season!
            </Text>
          </EnhancedCard>
        )}

        {/* Primary Action Button - Make Your Pick */}
        {!isCompleted && myTeam && isTeamCaptain && isMyTurn && (
          <EnhancedButton
            title={selectedPlayer ? `✓ Draft ${selectedPlayer.player_name}` : "🎯 Select a Player Below"}
            onPress={selectedPlayer ? handleConfirmPick : () => {}}
            style={{ 
              marginBottom: Spacing.md,
              backgroundColor: selectedPlayer ? Colors.success : Colors.lightGray,
              opacity: selectedPlayer ? 1 : 0.7
            }}
            disabled={!selectedPlayer}
          />
        )}

        {/* Your Turn Indicator - Show when it's captain's turn */}
        {isTeamCaptain && isMyTurn && draftState?.available_players && draftState.available_players.length > 0 && (
          <EnhancedCard style={{ marginBottom: Spacing.sm, paddingVertical: Spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View>
                <Text style={[CommonStyles.bodyText, { fontWeight: '600', color: Colors.success }]}>
                  🎯 Your Turn - {draftState.available_players.length} Players Available
                </Text>
                <Text style={[CommonStyles.caption, { marginTop: 2 }]}>
                  Select a player below to draft
                </Text>
              </View>
              <View style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: Colors.success,
              }} />
            </View>
          </EnhancedCard>
        )}

        {/* Available Players by Position - Show when it's captain's turn */}
        {isTeamCaptain && isMyTurn && draftState?.available_players && draftState.available_players.length > 0 && (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md }}>
              <Text style={CommonStyles.subtitle}>
                Available Players by Position
              </Text>
              {selectedPosition !== null && (
                <Text style={[CommonStyles.caption, { color: Colors.warning, fontStyle: 'italic' }]}>
                  Auto-refresh paused
                </Text>
              )}
            </View>
            
            {/* Position Filter Tabs */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
              <TouchableOpacity
                style={{
                  paddingHorizontal: Spacing.md,
                  paddingVertical: Spacing.sm,
                  marginRight: Spacing.sm,
                  borderRadius: 20,
                  backgroundColor: selectedPosition === null ? Colors.primary : Colors.lightGray,
                }}
                onPress={() => setSelectedPosition(null)}
              >
                <Text style={{ color: selectedPosition === null ? '#fff' : Colors.text, fontWeight: '600' }}>
                  All
                </Text>
              </TouchableOpacity>
              {[1, 2, 3, 4, 5, 6].map(pos => {
                const positionPlayers = draftState.available_players.filter(p => 
                  (p.player_position || p.position_bucket) === pos
                );
                return (
                  <TouchableOpacity
                    key={pos}
                    style={{
                      paddingHorizontal: Spacing.md,
                      paddingVertical: Spacing.sm,
                      marginRight: Spacing.sm,
                      borderRadius: 20,
                      backgroundColor: selectedPosition === pos ? Colors.primary : Colors.lightGray,
                    }}
                    onPress={() => setSelectedPosition(pos)}
                  >
                    <Text style={{ color: selectedPosition === pos ? '#fff' : Colors.text, fontWeight: '600' }}>
                      Pos {pos} ({positionPlayers.length})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Filtered Players List */}
            <View>
              {(selectedPosition === null ? draftState.available_players : 
                draftState.available_players.filter(p => (p.player_position || p.position_bucket) === selectedPosition)
              ).slice(0, 8).map((player) => {
                const isSelected = selectedPlayer?.player_id === player.player_id;
                return (
                  <TouchableOpacity
                    key={player.player_id}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: Spacing.sm,
                      paddingHorizontal: Spacing.sm,
                      marginBottom: Spacing.xs,
                      backgroundColor: isSelected ? Colors.primaryLight : '#f8f9fa',
                      borderRadius: 8,
                      borderWidth: 2,
                      borderColor: isSelected ? Colors.primary : Colors.border,
                    }}
                    onPress={() => setSelectedPlayer(player)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[CommonStyles.bodyText, { fontWeight: '600' }]}>
                        {player.player_name}
                      </Text>
                      <Text style={CommonStyles.caption}>
                        Index: {(player.handicap_index ?? 0).toFixed(1)} • Position {player.player_position || player.position_bucket}
                      </Text>
                    </View>
                    <Text style={[CommonStyles.caption, { 
                      color: isSelected ? Colors.primary : Colors.textSecondary, 
                      fontWeight: '600' 
                    }]}>
                      {isSelected ? '✓ Selected' : 'Select'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </EnhancedCard>
        )}

        {/* Compact Current Team Picking - Only show when not your turn */}
        {!isCompleted && !isMyTurn && draftState?.current_team && (
          <EnhancedCard style={{ marginBottom: Spacing.sm, paddingVertical: Spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View>
                <Text style={[CommonStyles.bodyText, { fontWeight: '600' }]}>
                  {draftState.current_team.name} is picking...
                </Text>
                <Text style={CommonStyles.caption}>
                  Pick {draftState.draft.current_pick_index + 1} • Round {draftState.draft.current_round}/6
                </Text>
              </View>
              <View style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: Colors.warning,
              }} />
            </View>
          </EnhancedCard>
        )}

        {/* Collapsible My Team Roster */}
        {myTeam && (
          <EnhancedCard style={{ marginBottom: Spacing.md }}>
            <TouchableOpacity 
              onPress={() => setIsRosterCollapsed(!isRosterCollapsed)}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
            >
              <Text style={CommonStyles.subtitle}>{myTeam.name} - Your Roster</Text>
              <Text style={[CommonStyles.caption, { color: Colors.primary }]}>
                {isRosterCollapsed ? '▼ Show' : '▲ Hide'}
              </Text>
            </TouchableOpacity>
            
            {/* Collapsed View - Show summary */}
            {isRosterCollapsed && (
              <View style={{ marginTop: Spacing.sm }}>
                <Text style={CommonStyles.caption}>
                  {myTeam.picks.length}/6 players drafted
                  {myTeam.picks.length > 0 && ` • Positions: ${myTeam.picks.map(p => p.position_bucket).sort().join(', ')}`}
                </Text>
              </View>
            )}
            
            {/* Expanded View - Show full roster */}
            {!isRosterCollapsed && (
              <View style={{ marginTop: Spacing.md }}>
                {[1, 2, 3, 4, 5, 6].map(roundNum => {
                const pick = myTeam.picks.find(p => p.round_number === roundNum);
                const playerName = pick?.player_name || 'TBD';
                const isPicked = !!pick;
                
                return (
                  <View
                    key={roundNum}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingVertical: Spacing.sm,
                      borderBottomWidth: roundNum < 6 ? 1 : 0,
                      borderBottomColor: Colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 16,
                        backgroundColor: isPicked ? Colors.success : Colors.lightGray,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginRight: Spacing.md,
                      }}
                    >
                      <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                        {isPicked ? '✓' : roundNum}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[CommonStyles.bodyText, { fontWeight: isPicked ? 'bold' : 'normal' }]}>
                        {isPicked ? `Position ${pick.position_bucket}` : 'TBD'}
                      </Text>
                      <Text style={[CommonStyles.caption, { color: isPicked ? Colors.text : Colors.textSecondary }]}>
                        {isPicked ? playerName : 'Waiting for draft pick'}
                      </Text>
                    </View>
                    {pick && (
                      <StatusBadge
                        label={`Pos ${pick.position_bucket}`}
                        status="success"
                      />
                    )}
                  </View>
                );
              })}
              </View>
            )}
          </EnhancedCard>
        )}

        {/* Secondary Action Button */}
        {!isCompleted && (
          <EnhancedButton
            title="👁️ View Full Draft Board"
            onPress={() => navigation.navigate('DraftBoard', { draftId, draftState })}
            variant="secondary"
            style={{ marginTop: Spacing.md }}
          />
        )}

        {/* Observer Message */}
        {!myTeam && !isCompleted && (
          <EnhancedCard>
            <Text style={[CommonStyles.bodyText, { textAlign: 'center', fontStyle: 'italic' }]}>
              You're spectating this draft
            </Text>
          </EnhancedCard>
        )}
      </ScrollView>
    </View>
  );
}
