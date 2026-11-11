import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StyleSheet,
  Animated,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { CommonStyles, Colors, Spacing, BorderRadius } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import StatusBadge from '../components/ui/StatusBadge';
import PositionBadge from '../components/golf/PositionBadge';
import { serviceFactory, supabase } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';

export default function DraftStatusScreen({ route, navigation }) {
  const { colors } = useTheme();
  const { width: SCREEN_WIDTH } = useWindowDimensions();
  const TEAM_CARD_WIDTH = SCREEN_WIDTH * 0.75;
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { draftId } = route.params;
  const { user, player, isAdmin, adminModeEnabled } = useAuth();
  const [draftState, setDraftState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPosition, setSelectedPosition] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [isRosterCollapsed, setIsRosterCollapsed] = useState(true);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [activeTab, setActiveTab] = useState('pick'); // 'pick' or 'board'
  const [successMessage, setSuccessMessage] = useState(null);
  const [swipeHintVisible, setSwipeHintVisible] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [draftQueue, setDraftQueue] = useState([]);
  const [showQueue, setShowQueue] = useState(false);
  const successOpacity = useRef(new Animated.Value(0)).current;
  const loadDraftStateRef = useRef(null);

  // Admin can pick for any team
  const isAdminMode = isAdmin && adminModeEnabled;

  // Show inline success toast
  const showSuccess = useCallback((message) => {
    setSuccessMessage(message);
    Animated.sequence([
      Animated.timing(successOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.delay(2500),
      Animated.timing(successOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start(() => setSuccessMessage(null));
  }, [successOpacity]);

  // ── Queue CRUD (scoped per player via owner_player_id) ──
  // For admins: show the current picking team's captain's queue
  // For captains: show their own queue
  const queueOwnerId = useMemo(() => {
    if (isAdminMode && draftState?.current_team) {
      const fullTeam = draftState.teams?.find(t => t.id === draftState.current_team?.id);
      if (fullTeam) {
        const captainPick = fullTeam.picks?.find(p => p.position_bucket === 1);
        if (captainPick?.player_id) return captainPick.player_id;
      }
    }
    return player?.id || null;
  }, [isAdminMode, draftState, player?.id]);

  const loadQueue = useCallback(async () => {
    if (!draftId || !queueOwnerId) return;
    try {
      const { data, error: qErr } = await supabase
        .from('draft_queue')
        .select('id, player_id, queue_order')
        .eq('draft_id', draftId)
        .eq('owner_player_id', queueOwnerId)
        .order('queue_order', { ascending: true });
      if (!qErr && data) setDraftQueue(data);
    } catch { /* ignore */ }
  }, [draftId, queueOwnerId]);

  const addToQueue = useCallback(async (queuePlayerId, teamId) => {
    if (!draftId || !queueOwnerId || !teamId) return;
    const maxOrder = draftQueue.length > 0 ? Math.max(...draftQueue.map(q => q.queue_order)) : 0;
    try {
      await supabase.from('draft_queue').insert({
        draft_id: draftId,
        team_id: teamId,
        player_id: queuePlayerId,
        queue_order: maxOrder + 1,
        created_by: user?.id || null,
        owner_player_id: queueOwnerId,
      });
      await loadQueue();
    } catch { /* ignore */ }
  }, [draftId, draftQueue, queueOwnerId, user?.id, loadQueue]);

  const removeFromQueue = useCallback(async (queueId) => {
    try {
      await supabase.from('draft_queue').delete().eq('id', queueId);
      await loadQueue();
    } catch { /* ignore */ }
  }, [loadQueue]);

  const moveInQueue = useCallback(async (queueId, direction) => {
    const idx = draftQueue.findIndex(q => q.id === queueId);
    if (idx < 0) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= draftQueue.length) return;
    try {
      const a = draftQueue[idx];
      const b = draftQueue[swapIdx];
      await Promise.all([
        supabase.from('draft_queue').update({ queue_order: b.queue_order }).eq('id', a.id),
        supabase.from('draft_queue').update({ queue_order: a.queue_order }).eq('id', b.id),
      ]);
      await loadQueue();
    } catch { /* ignore */ }
  }, [draftQueue, loadQueue]);

  // Load draft state
  const loadDraftState = useCallback(async (isRefresh = false) => {
    if (!draftId) {
      setError('No draft ID provided');
      setLoading(false);
      return;
    }

    try {
      const draftService = serviceFactory.getDraftService();

      // Initial unfiltered load (observer/admin baseline)
      const result = await draftService.getDraftState(draftId, null);
      if (result.success && result.data) {
        const playerTeam = result.data.teams.find(team =>
          team.picks.some(pick => pick.player_id === player?.id)
        );

        // Determine which team context should drive available-player filtering
        let filterByTeamId = null;
        if (isAdminMode) {
          filterByTeamId = result.data.current_team?.id || null;
        } else if (playerTeam) {
          const playerPick = playerTeam.picks.find(pick => pick.player_id === player?.id);
          const isTeamCaptain = playerPick?.position_bucket === 1;
          if (isTeamCaptain) {
            filterByTeamId = playerTeam.id;
          }
        }

        let finalDraftState = result.data;
        if (filterByTeamId) {
          const filteredResult = await draftService.getDraftState(draftId, filterByTeamId);
          if (filteredResult.success && filteredResult.data) {
            finalDraftState = filteredResult.data;
          }
        }

        const finalPlayerTeam = finalDraftState.teams.find(team =>
          team.picks.some(pick => pick.player_id === player?.id)
        );

        // If draft is completed, navigate to results screen instead
        if (finalDraftState.draft.status === 'completed') {
          navigation.replace('DraftResults', { draftId });
          return;
        }

        setDraftState(finalDraftState);
        setMyTeam(finalPlayerTeam || null);

        // Load user's queue
        loadQueue();

        // Run diagnostics if no available players but draft not complete
        if ((finalDraftState.available_players?.length || 0) === 0 && finalDraftState.draft.status !== 'completed') {
          await draftService.diagnoseDraftPlayers(draftId);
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
  }, [draftId, player?.id, isAdminMode, loadQueue]);

  // Keep ref updated for realtime callback
  useEffect(() => {
    loadDraftStateRef.current = loadDraftState;
  }, [loadDraftState]);

  // Initial load
  useEffect(() => {
    loadDraftState();
  }, [draftId]);

  // Realtime subscription on draft_picks table (replaces 3s polling)
  useEffect(() => {
    if (!draftId) return;

    const channel = supabase
      .channel(`draft-picks-${draftId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'draft_picks',
          filter: `draft_id=eq.${draftId}`,
        },
        () => {
          // Reload draft state when any pick changes
          loadDraftStateRef.current?.(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [draftId]);

  // Also subscribe to drafts table for round/status changes
  useEffect(() => {
    if (!draftId) return;

    const channel = supabase
      .channel(`draft-status-${draftId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'drafts',
          filter: `id=eq.${draftId}`,
        },
        () => {
          loadDraftStateRef.current?.(true);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [draftId]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDraftState(true).finally(() => setRefreshing(false));
  };

  // Determine picking permissions
  const myPick = myTeam?.picks.find(pick => pick.player_id === player?.id);
  const isTeamCaptain = myPick?.position_bucket === 1;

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
      return 0;
    } else {
      return null;
    }
  };

  const picksUntilMyTurn = calculatePicksUntilMyTurn();
  const isMyTurn = picksUntilMyTurn === 0;
  const isCompleted = draftState?.draft.status === 'completed';
  const isPreStart = draftState?.draft.status === 'scheduled' || draftState?.draft.status === 'setup';

  const playersByPositionPreview = useMemo(() => {
    if (!draftState) return {};

    const grouped = {};
    const seen = new Set();

    (draftState.teams || []).forEach((team) => {
      (team.picks || []).forEach((pick) => {
        if (!pick?.player_id || seen.has(pick.player_id)) return;
        seen.add(pick.player_id);

        const pos = pick.position_bucket;
        if (!grouped[pos]) grouped[pos] = [];
        grouped[pos].push({
          player_id: pick.player_id,
          player_name: pick.player_name || 'Unknown',
          handicap_index: pick.handicap_index ?? 0,
          source: 'team',
          team_name: team.name,
        });
      });
    });

    (draftState.available_players || []).forEach((player) => {
      if (!player?.player_id || seen.has(player.player_id)) return;
      seen.add(player.player_id);

      const pos = player.player_position || player.position_bucket;
      if (!grouped[pos]) grouped[pos] = [];
      grouped[pos].push({
        player_id: player.player_id,
        player_name: player.player_name || 'Unknown',
        handicap_index: player.handicap_index ?? 0,
        source: 'pool',
      });
    });

    Object.values(grouped).forEach((players) => {
      players.sort((a, b) => (a.handicap_index ?? 0) - (b.handicap_index ?? 0));
    });

    return grouped;
  }, [draftState]);

  const draftedPlayerNamesById = useMemo(() => {
    const nameMap = new Map();
    (draftState?.teams || []).forEach((team) => {
      (team.picks || []).forEach((pick) => {
        if (pick?.player_id && pick?.player_name && !nameMap.has(pick.player_id)) {
          nameMap.set(pick.player_id, pick.player_name);
        }
      });
    });
    return nameMap;
  }, [draftState?.teams]);

  // Admin can always pick when draft is in progress; captain can pick on their turn
  const canPick = !isCompleted && draftState?.draft.status === 'in_progress' && (
    isAdminMode || (isTeamCaptain && isMyTurn)
  );

  // The team we're picking for (admin picks for current team, captain picks for own team)
  const pickingForTeam = canPick
    ? (isAdminMode ? draftState?.current_team : myTeam)
    : null;

  // Handle draft pick confirmation
  const handleConfirmPick = async () => {
    if (!selectedPlayer || !pickingForTeam) return;

    try {
      const draftService = serviceFactory.getDraftService();

      const result = await draftService.makeDraftPick(
        draftId,
        pickingForTeam.id,
        selectedPlayer.player_id,
        user?.id || null
      );

      if (result.success) {
        const pickedName = selectedPlayer.player_name;

        // Notify Discord about the pick via Edge Function (non-blocking)
        try {
          const teams = draftState.teams || [];
          const fillingPosition = draftState.draft.current_round + 1;
          const pickNumber = teams.reduce((sum, t) => sum + t.picks.filter(p => p.player_name && p.position_bucket > 1).length, 0) + 1;
          const discordHandle = selectedPlayer.discord_handle || null;
          const handleDisplay = discordHandle
            ? (discordHandle.startsWith('@') ? discordHandle : `@${discordHandle}`)
            : null;
          const playerDisplay = handleDisplay
            ? `**${pickedName}** (${handleDisplay})`
            : `**${pickedName}**`;

          await supabase.functions.invoke('discord-webhook', {
            body: {
              type: 'draft_pick',
              title: `Draft Pick #${pickNumber}`,
              body: `**${pickingForTeam?.name || 'Unknown Team'}** selected ${playerDisplay}`,
              severity: 'info',
              fields: [
                { name: 'Round', value: `${draftState.draft.current_round}`, inline: true },
                { name: 'Position', value: `Pos ${fillingPosition}`, inline: true },
              ],
            },
          });
        } catch (discordErr) {
          console.warn('[DraftStatus] Discord notification failed (non-blocking):', discordErr);
        }

        // Remove drafted player from queue if present
        const queueEntry = draftQueue.find(q => q.player_id === selectedPlayer.player_id);
        if (queueEntry && pickingForTeam?.id) {
          removeFromQueue(queueEntry.id);
        }
        setSelectedPlayer(null);
        showSuccess(`Drafted ${pickedName}!`);
        loadDraftState();
      } else {
        Alert.alert('Error', result.error || 'Failed to make draft pick');
      }
    } catch (err) {
      console.error('Error confirming pick:', err);
      Alert.alert('Error', 'Failed to confirm draft pick');
    }
  };

  if (loading && !refreshing) {
    return (
      <View style={[CommonStyles.container, CommonStyles.centerContent]}>
        <LoadingSpinner text="Loading draft..." color={Colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[CommonStyles.container, { padding: Spacing.lg }]}>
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

  // --- Board view helpers ---
  const isCurrentTeam = (team) => draftState?.current_team?.id === team.id;
  const isMyTeamColumn = (team) => myTeam?.id === team.id;

  // --- Render ---
  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      {/* Tab Switcher */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'pick' && styles.tabActive]}
          onPress={() => setActiveTab('pick')}
        >
          <Text style={[styles.tabText, activeTab === 'pick' && styles.tabTextActive]}>
            Draft Pick
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'board' && styles.tabActive]}
          onPress={() => setActiveTab('board')}
        >
          <Text style={[styles.tabText, activeTab === 'board' && styles.tabTextActive]}>
            Full Board
          </Text>
        </TouchableOpacity>
      </View>

      {/* Inline Success Toast */}
      {successMessage && (
        <Animated.View style={[styles.successToast, { opacity: successOpacity }]}>
          <Text style={styles.successToastText}>✓ {successMessage}</Text>
        </Animated.View>
      )}

      {/* ====== PICK TAB ====== */}
      {activeTab === 'pick' && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: Spacing.md }}
          showsVerticalScrollIndicator
          alwaysBounceVertical
          nestedScrollEnabled
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
          }
        >
          {/* Draft Complete Status */}
          {isCompleted && (
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <Text style={[CommonStyles.title, { color: Colors.success, textAlign: 'center' }]}> 
                Draft Complete!
              </Text>
              <Text style={[CommonStyles.bodyText, { textAlign: 'center', marginTop: Spacing.sm }]}> 
                All teams have been filled. Good luck in the season!
              </Text>
            </EnhancedCard>
          )}

          {isPreStart && (
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              <Text style={[CommonStyles.subtitle, { marginBottom: Spacing.xs }]}>Players by Position</Text>
              <Text style={[CommonStyles.caption, { marginBottom: Spacing.md }]}>Pre-start preview of assigned and pooled players by position.</Text>

              {[1, 2, 3, 4, 5, 6].map((pos) => {
                const players = playersByPositionPreview[pos] || [];
                return (
                  <View key={pos} style={styles.previewPositionBlock}>
                    <View style={styles.previewPositionHeader}>
                      <Text style={[CommonStyles.bodyText, { fontWeight: '700' }]}>Position {pos}</Text>
                      <Text style={CommonStyles.caption}>{players.length} players</Text>
                    </View>

                    {players.length === 0 ? (
                      <Text style={[CommonStyles.caption, { fontStyle: 'italic', color: Colors.textSecondary }]}>No players assigned yet.</Text>
                    ) : (
                      players.map((p) => (
                        <View key={p.player_id} style={styles.previewPlayerRow}>
                          <Text style={[CommonStyles.bodyText, { flex: 1 }]} numberOfLines={1}>{p.player_name}</Text>
                          <Text style={CommonStyles.caption}>
                            {(p.source === 'team' ? p.team_name : 'Draft Pool')} • Index {(p.handicap_index ?? 0).toFixed(1)}
                          </Text>
                        </View>
                      ))
                    )}
                  </View>
                );
              })}
            </EnhancedCard>
          )}

          {/* Primary Action Button - Make Your Pick */}
          {canPick && (
            <EnhancedButton
              title={selectedPlayer ? `Draft ${selectedPlayer.player_name}` : 'Select a Player Below'}
              onPress={selectedPlayer ? handleConfirmPick : () => {}}
              style={{
                marginBottom: Spacing.md,
                backgroundColor: selectedPlayer ? Colors.success : Colors.lightGray,
                opacity: selectedPlayer ? 1 : 0.7
              }}
              disabled={!selectedPlayer}
            />
          )}

          {/* Turn Indicator */}
          {canPick && draftState?.available_players && draftState.available_players.length > 0 && (
            <EnhancedCard style={{ marginBottom: Spacing.sm, paddingVertical: Spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text style={[CommonStyles.bodyText, { fontWeight: '600', color: Colors.success }]}>
                    {isAdminMode && !isMyTurn
                      ? `Admin: Picking for ${pickingForTeam?.name || 'Unknown'}`
                      : 'Your Turn'} - {draftState.available_players.length} Players Available
                  </Text>
                  <Text style={[CommonStyles.caption, { marginTop: 2 }]}>
                    Select a player below to draft
                  </Text>
                </View>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.success }} />
              </View>
            </EnhancedCard>
          )}

          {/* Queue / Available Players Toggle */}
          {canPick && draftState?.available_players && draftState.available_players.length > 0 && (
            <EnhancedCard style={{ marginBottom: Spacing.md }}>
              {/* Header with queue toggle */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md }}>
                <Text style={CommonStyles.subtitle}>
                  {showQueue ? 'My Draft Queue' : 'Available Players'}
                </Text>
                <TouchableOpacity
                  onPress={() => setShowQueue(!showQueue)}
                  style={[styles.filterChip, showQueue && styles.filterChipActive, { marginRight: 0 }]}
                >
                  <Text style={[styles.filterChipText, showQueue && styles.filterChipTextActive]}>
                    {showQueue ? 'Players' : `Queue (${draftQueue.length})`}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* ── Queue Panel ── */}
              {showQueue && (
                <View>
                  {draftQueue.length === 0 ? (
                    <Text style={[CommonStyles.caption, { textAlign: 'center', fontStyle: 'italic', paddingVertical: Spacing.lg }]}>
                      No players queued yet. Browse available players and tap + to add.
                    </Text>
                  ) : (
                    <>
                      <Text style={[CommonStyles.caption, { marginBottom: Spacing.sm, color: Colors.textSecondary }]}>
                        Tap a player to select them for drafting
                      </Text>
                      {draftQueue.map((qItem, idx) => {
                        const qPlayer = draftState.available_players.find(p => p.player_id === qItem.player_id);
                        const isAvailable = !!qPlayer;
                        const isSelected = selectedPlayer?.player_id === qItem.player_id;
                        const queuePlayerName = qPlayer?.player_name || draftedPlayerNamesById.get(qItem.player_id) || 'Unknown Player';
                        return (
                          <TouchableOpacity
                            key={qItem.id}
                            activeOpacity={isAvailable ? 0.6 : 1}
                            onPress={() => isAvailable && setSelectedPlayer(qPlayer)}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              paddingVertical: Spacing.sm,
                              paddingHorizontal: Spacing.sm,
                              marginBottom: Spacing.xs,
                              backgroundColor: isSelected ? Colors.primaryLight : (isAvailable ? '#f0f7ff' : '#f5f5f5'),
                              borderRadius: 8,
                              borderWidth: isSelected ? 2 : 0,
                              borderColor: isSelected ? Colors.primary : 'transparent',
                              opacity: isAvailable ? 1 : 0.5,
                            }}
                          >
                            <Text style={[CommonStyles.caption, { width: 24, textAlign: 'center', fontWeight: 'bold' }]}>
                              {idx + 1}
                            </Text>
                            <View style={{ flex: 1, marginLeft: Spacing.sm }}>
                              <Text style={[CommonStyles.bodyText, {
                                fontWeight: '600',
                                textDecorationLine: isAvailable ? 'none' : 'line-through',
                              }]}>
                                {queuePlayerName}
                              </Text>
                              {qPlayer && (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                  <Text style={CommonStyles.caption}>
                                    Idx: {(qPlayer.handicap_index ?? 0).toFixed(1)} •
                                  </Text>
                                  <PositionBadge position={qPlayer.position_bucket} size="small" />
                                  {isSelected ? <Text style={CommonStyles.caption}> • Selected</Text> : null}
                                </View>
                              )}
                            </View>
                            <TouchableOpacity
                              onPress={() => moveInQueue(qItem.id, 'up')}
                              disabled={idx === 0}
                              style={{ padding: 4, opacity: idx === 0 ? 0.3 : 1 }}
                            >
                              <Text style={{ fontSize: 16 }}>▲</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => moveInQueue(qItem.id, 'down')}
                              disabled={idx === draftQueue.length - 1}
                              style={{ padding: 4, opacity: idx === draftQueue.length - 1 ? 0.3 : 1 }}
                            >
                              <Text style={{ fontSize: 16 }}>▼</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => removeFromQueue(qItem.id)}
                              style={{ padding: 4, marginLeft: 4 }}
                            >
                              <Text style={{ fontSize: 16, color: Colors.error || '#d32f2f' }}>✕</Text>
                            </TouchableOpacity>
                          </TouchableOpacity>
                        );
                      })}
                    </>
                  )}
                  <TouchableOpacity
                    onPress={() => setShowQueue(false)}
                    style={{ marginTop: Spacing.sm, alignItems: 'center' }}
                  >
                    <Text style={[CommonStyles.caption, { color: Colors.primary, fontWeight: '600' }]}>
                      Browse Players to Add
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* ── Available Players Panel ── */}
              {!showQueue && (
                <>
                  {/* Search Bar */}
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search by name..."
                    placeholderTextColor={Colors.textSecondary}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    autoCorrect={false}
                  />

                  {/* Position Filter Tabs */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
                    <TouchableOpacity
                      style={[styles.filterChip, selectedPosition === null && styles.filterChipActive]}
                      onPress={() => setSelectedPosition(null)}
                    >
                      <Text style={[styles.filterChipText, selectedPosition === null && styles.filterChipTextActive]}>
                        All
                      </Text>
                    </TouchableOpacity>
                    {[1, 2, 3, 4, 5, 6].map(pos => {
                      const positionPlayers = draftState.available_players.filter(p =>
                        (p.player_position || p.position_bucket) === pos
                      );
                      if (positionPlayers.length === 0) return null;
                      return (
                        <TouchableOpacity
                          key={pos}
                          style={[styles.filterChip, selectedPosition === pos && styles.filterChipActive]}
                          onPress={() => setSelectedPosition(pos)}
                        >
                          <Text style={[styles.filterChipText, selectedPosition === pos && styles.filterChipTextActive]}>
                            Pos {pos} ({positionPlayers.length})
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  {/* Filtered Players List */}
                  <View>
                    {(() => {
                      let players = selectedPosition === null
                        ? draftState.available_players
                        : draftState.available_players.filter(p => (p.player_position || p.position_bucket) === selectedPosition);
                      if (searchQuery.trim()) {
                        const q = searchQuery.toLowerCase().trim();
                        players = players.filter(p => (p.player_name || '').toLowerCase().includes(q));
                      }
                      const queuedIds = new Set(draftQueue.map(q => q.player_id));
                      return players.map((availPlayer) => {
                        const isSelected = selectedPlayer?.player_id === availPlayer.player_id;
                        const queued = queuedIds.has(availPlayer.player_id);
                        return (
                          <TouchableOpacity
                            key={availPlayer.player_id}
                            style={[
                              styles.playerRow,
                              isSelected && styles.playerRowSelected,
                              queued && !isSelected && styles.playerRowQueued,
                            ]}
                            onPress={() => setSelectedPlayer(availPlayer)}
                          >
                            <View style={{ flex: 1 }}>
                              <Text style={[CommonStyles.bodyText, { fontWeight: '600' }]}>
                                {availPlayer.player_name}
                              </Text>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Text style={CommonStyles.caption}>
                                  Index: {(availPlayer.handicap_index ?? 0).toFixed(1)} •
                                </Text>
                                <PositionBadge position={availPlayer.player_position || availPlayer.position_bucket} size="small" />
                                {queued ? <Text style={CommonStyles.caption}> • Queued</Text> : null}
                              </View>
                            </View>
                            {!queued && (
                              <TouchableOpacity
                                onPress={() => addToQueue(availPlayer.player_id, pickingForTeam?.id)}
                                style={{ padding: 6 }}
                              >
                                <Text style={{ fontSize: 18, color: Colors.primary, fontWeight: 'bold' }}>+</Text>
                              </TouchableOpacity>
                            )}
                            <Text style={[CommonStyles.caption, {
                              color: isSelected ? Colors.primary : Colors.textSecondary,
                              fontWeight: '600',
                              marginLeft: Spacing.sm,
                            }]}>
                              {isSelected ? '✓' : 'Select'}
                            </Text>
                          </TouchableOpacity>
                        );
                      });
                    })()}
                  </View>
                </>
              )}
            </EnhancedCard>
          )}

          {/* Compact Current Team Picking - Only show when not your turn and not admin */}
          {!isCompleted && !canPick && draftState?.current_team && (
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
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.warning }} />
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

              {/* Collapsed View */}
              {isRosterCollapsed && (
                <View style={{ marginTop: Spacing.sm }}>
                  <Text style={CommonStyles.caption}>
                    {myTeam.picks.length}/6 players drafted
                    {myTeam.picks.length > 0 && ` • Positions: ${myTeam.picks.map(p => p.position_bucket).sort().join(', ')}`}
                  </Text>
                </View>
              )}

              {/* Expanded View */}
              {!isRosterCollapsed && (
                <View style={{ marginTop: Spacing.md }}>
                  {[1, 2, 3, 4, 5, 6].map(posNum => {
                    const pick = myTeam.picks.find(p => p.position_bucket === posNum);
                    const playerName = pick?.player_name || 'TBD';
                    const isPicked = !!pick;

                    return (
                      <View
                        key={posNum}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingVertical: Spacing.sm,
                          borderBottomWidth: posNum < 6 ? 1 : 0,
                          borderBottomColor: Colors.border,
                        }}
                      >
                        <View
                          style={{
                            width: 32, height: 32, borderRadius: 16,
                            backgroundColor: isPicked ? Colors.success : Colors.lightGray,
                            alignItems: 'center', justifyContent: 'center',
                            marginRight: Spacing.md,
                          }}
                        >
                          <Text style={{ color: '#fff', fontWeight: 'bold' }}>
                            {isPicked ? '✓' : posNum}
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
                          <PositionBadge position={pick.position_bucket} size="medium" />
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </EnhancedCard>
          )}

          {/* Observer Message */}
          {!myTeam && !isAdminMode && !isCompleted && (
            <EnhancedCard>
              <Text style={[CommonStyles.bodyText, { textAlign: 'center', fontStyle: 'italic' }]}>
                You're spectating this draft
              </Text>
            </EnhancedCard>
          )}
        </ScrollView>
      )}

      {/* ====== BOARD TAB ====== */}
      {activeTab === 'board' && draftState && (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: Spacing.lg }}
          showsVerticalScrollIndicator
          alwaysBounceVertical
          nestedScrollEnabled
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[Colors.primary]} />
          }
        >
          {/* Current Pick Banner */}
          {draftState.draft.status !== 'completed' && draftState.current_team && (
            <View style={[styles.bannerCard, { backgroundColor: Colors.info }]}> 
              <View style={styles.bannerMetaRow}>
                <Text style={styles.bannerLabel}>CURRENT PICK</Text>
                <Text style={styles.bannerMeta}>
                  Round {draftState.draft.current_round} · Pick {draftState.draft.current_pick_index + 1} / {draftState.teams.length}
                </Text>
              </View>
              <Text style={styles.bannerTeam}>{draftState.current_team.name}</Text>
            </View>
          )}

          {draftState.draft.status === 'completed' && (
            <View style={[styles.bannerCard, { backgroundColor: Colors.success }]}>
              <Text style={[CommonStyles.title, { color: '#fff' }]}>
                Draft Complete!
              </Text>
            </View>
          )}

          {/* Horizontal Scrolling Team Columns */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator
            snapToInterval={TEAM_CARD_WIDTH + Spacing.md}
            decelerationRate="fast"
            contentContainerStyle={styles.teamScrollContent}
            onScrollBeginDrag={() => setSwipeHintVisible(false)}
            nestedScrollEnabled
          >
            {draftState.teams.map((team, index) => {
              const isCurrent = isCurrentTeam(team);
              const isMine = isMyTeamColumn(team);

              return (
                <View
                  key={team.id}
                  style={{
                    width: TEAM_CARD_WIDTH,
                    marginLeft: index === 0 ? Spacing.md : 0,
                    marginRight: Spacing.md,
                  }}
                >
                  <EnhancedCard
                    style={{
                      borderWidth: 2,
                      borderColor: isMine ? Colors.success : (isCurrent ? Colors.primary : Colors.border),
                      backgroundColor: isMine ? Colors.successLight : (isCurrent ? Colors.primaryLight : colors.cardBackground),
                    }}
                  >
                    {/* Team Header */}
                    <View
                      style={{
                        backgroundColor: isMine ? Colors.success : (isCurrent ? Colors.primary : Colors.lightGray),
                        marginHorizontal: -Spacing.md,
                        marginTop: -Spacing.md,
                        marginBottom: Spacing.md,
                        padding: Spacing.md,
                        borderTopLeftRadius: 8,
                        borderTopRightRadius: 8,
                      }}
                    >
                      <View style={styles.teamHeaderRow}>
                        <Text
                          style={[
                            CommonStyles.subtitle,
                            { color: (isMine || isCurrent) ? '#fff' : Colors.text, fontWeight: 'bold' },
                          ]}
                        >
                          {team.name}
                        </Text>
                        {(isMine || isCurrent) && (
                          <View style={styles.teamBadge}>
                            <Text style={styles.teamBadgeText}>
                              {isCurrent ? 'Currently Picking' : 'Your Team'}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>

                    {/* Team Picks - 6 Positions */}
                    {[1, 2, 3, 4, 5, 6].map(posNum => {
                      const pick = team.picks.find(p => p.position_bucket === posNum);
                      const isPicked = !!pick;

                      return (
                        <View
                          key={posNum}
                          style={{
                            backgroundColor: isPicked ? Colors.successLight : Colors.background,
                            padding: Spacing.md,
                            borderRadius: 8,
                            marginBottom: Spacing.sm,
                            minHeight: 70,
                          }}
                        >
                          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.xs }}>
                            <View
                              style={{
                                width: 20, height: 20, borderRadius: 10,
                                backgroundColor: isPicked ? Colors.success : Colors.gray,
                                alignItems: 'center', justifyContent: 'center',
                                marginRight: Spacing.sm,
                              }}
                            >
                              <Text style={{ color: '#fff', fontSize: 12, fontWeight: 'bold' }}>
                                {isPicked ? '✓' : posNum}
                              </Text>
                            </View>
                            <Text style={CommonStyles.caption}>
                              {isPicked ? `Drafted Rd ${pick.round_number}` : `Position ${posNum}`}
                            </Text>
                          </View>

                          {pick ? (
                            <View>
                              <Text style={[CommonStyles.bodyText, { fontWeight: 'bold' }]}>
                                {pick.player_name || 'Unknown Player'}
                              </Text>
                              <View style={{ marginTop: Spacing.xs }}>
                                <PositionBadge position={pick.position_bucket} size="small" />
                              </View>
                            </View>
                          ) : (
                            <Text style={[CommonStyles.caption, { fontStyle: 'italic', color: Colors.textSecondary }]}>
                              Not picked yet
                            </Text>
                          )}
                        </View>
                      );
                    })}
                  </EnhancedCard>
                </View>
              );
            })}
          </ScrollView>

          {/* Swipe Hint - auto-dismiss on first scroll */}
          {swipeHintVisible && (
            <View style={styles.swipeHintContainer}>
              <View style={styles.swipeHintPill}>
                <Text style={styles.swipeHintText}>
                  Swipe to view all teams
                </Text>
              </View>
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );

}

const makeStyles = (colors) => StyleSheet.create({
    // Tab switcher
    tabContainer: {
      flexDirection: 'row',
      marginHorizontal: Spacing.md,
      marginTop: Spacing.sm,
      marginBottom: Spacing.xs,
      backgroundColor: colors.backgroundSecondary,
      borderRadius: 8,
      padding: 2,
    },
    tab: {
      flex: 1,
      paddingVertical: Spacing.sm,
      alignItems: 'center',
      borderRadius: 6,
    },
    tabActive: {
      backgroundColor: colors.cardBackground,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.1,
      shadowRadius: 2,
      elevation: 2,
    },
    tabText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tabTextActive: {
      color: Colors.primary,
    },
    // Success toast
    successToast: {
      backgroundColor: Colors.success,
      marginHorizontal: Spacing.md,
      marginTop: Spacing.xs,
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.md,
      borderRadius: 8,
      alignItems: 'center',
    },
    successToastText: {
      color: '#fff',
      fontWeight: '700',
      fontSize: 15,
    },
    // Filter chips
    filterChip: {
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      marginRight: Spacing.sm,
      borderRadius: 20,
      backgroundColor: colors.backgroundSecondary,
    },
    filterChipActive: {
      backgroundColor: Colors.primary,
    },
    filterChipText: {
      color: colors.textPrimary,
      fontWeight: '600',
    },
    filterChipTextActive: {
      color: '#fff',
    },
    // Player row
    playerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.sm,
      marginBottom: Spacing.xs,
      backgroundColor: colors.backgroundSecondary,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: colors.border,
    },
    playerRowSelected: {
      backgroundColor: Colors.primaryLight,
      borderColor: Colors.primary,
    },
    playerRowQueued: {
      backgroundColor: '#fff8e1',
      borderColor: '#ffb300',
    },
    // Search input
    searchInput: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: Spacing.md,
      paddingVertical: Spacing.sm,
      marginBottom: Spacing.md,
      fontSize: 14,
      color: colors.textPrimary,
      backgroundColor: colors.cardBackground,
    },
    // Board tab styles
    bannerCard: {
      marginHorizontal: Spacing.md,
      marginTop: Spacing.sm,
      borderRadius: BorderRadius?.card || 8,
      paddingVertical: Spacing.sm,
      paddingHorizontal: Spacing.md,
      alignItems: 'stretch',
    },
    bannerMetaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    bannerLabel: {
      color: '#fff',
      fontSize: 12,
      letterSpacing: 1,
    },
    bannerMeta: {
      color: '#fff',
      fontSize: 12,
      opacity: 0.85,
    },
    bannerTeam: {
      color: '#fff',
      fontSize: 18,
      fontWeight: '700',
      marginTop: Spacing.xs,
    },
    teamScrollContent: {
      paddingVertical: Spacing.md,
      paddingHorizontal: Spacing.md,
    },
    teamHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    teamBadge: {
      backgroundColor: 'rgba(255,255,255,0.2)',
      paddingHorizontal: Spacing.sm,
      paddingVertical: Spacing.xs,
      borderRadius: BorderRadius?.button || 8,
    },
    teamBadgeText: {
      color: '#fff',
      fontSize: 12,
      fontWeight: '600',
      letterSpacing: 0.5,
    },
    // Swipe hint
    swipeHintContainer: {
      position: 'absolute',
      bottom: Spacing.lg,
      left: 0,
      right: 0,
      alignItems: 'center',
    },
    swipeHintPill: {
      backgroundColor: 'rgba(0,0,0,0.7)',
      paddingHorizontal: Spacing.lg,
      paddingVertical: Spacing.sm,
      borderRadius: 20,
    },
    swipeHintText: {
      color: '#fff',
      fontSize: 12,
      fontWeight: '600',
    },
    previewPositionBlock: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: BorderRadius.md,
      padding: Spacing.sm,
      marginBottom: Spacing.sm,
      backgroundColor: colors.cardBackground,
    },
    previewPositionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: Spacing.xs,
    },
    previewPlayerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: Spacing.sm,
      paddingVertical: 4,
    },
  });
