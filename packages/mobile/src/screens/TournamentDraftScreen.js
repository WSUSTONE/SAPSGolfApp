import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  StyleSheet,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { CommonStyles, Spacing, Typography } from '../styles/CommonStyles';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { PlayerAvatar } from '../components/ui/PlayerAvatar';
import { usePlayerPhotos } from '../hooks/usePlayerPhotos';
import { supabase } from '../config/supabase';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';

const POLL_MS = 4000;
const BUCKET_ORDER = ['A', 'B', 'C'];

// Live captain-driven draft board. Polls get_tournament_draft_state; when it's
// the signed-in captain's turn, shows the available players in the current
// bucket to pick from (make_tournament_draft_pick enforces turn + bucket).
export default function TournamentDraftScreen({ route, navigation }) {
  const { tournamentId, tournamentName } = route.params;
  const { colors } = useTheme();
  const { player, isAdmin, adminModeEnabled } = useAuth();
  const { getPhotoUrl } = usePlayerPhotos();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [state, setState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [selectedBucket, setSelectedBucket] = useState(null);
  const pollRef = useRef(null);

  const fetchState = useCallback(async () => {
    try {
      const { data } = await supabase.rpc('get_tournament_draft_state', { p_tournament_id: tournamentId });
      setState(data || { exists: false });
    } catch (err) {
      console.error('[TournamentDraft] fetch failed:', err);
    } finally {
      setLoading(false);
    }
  }, [tournamentId]);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  // Poll while the draft is in setup or active (so captains see order re-rolls
  // and picks as they happen).
  useEffect(() => {
    const active = state?.exists && (state?.status === 'active' || state?.status === 'setup');
    if (active && !pollRef.current) {
      pollRef.current = setInterval(fetchState, POLL_MS);
    } else if (!active && pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [state?.exists, state?.status, fetchState]);

  useEffect(() => {
    navigation.setOptions?.({ title: tournamentName ? `${tournamentName} Draft` : 'Draft' });
  }, [tournamentName, navigation]);

  const runRpc = useCallback(async (fn, params) => {
    setPicking(true);
    try {
      const { error } = await supabase.rpc(fn, params);
      if (error) throw error;
      await fetchState();
    } catch (err) {
      Alert.alert('Action failed', err.message || 'Could not complete the action.');
    } finally {
      setPicking(false);
    }
  }, [fetchState]);

  const handlePick = useCallback(async (draftPlayerId) => {
    if (!state?.draft_id) return;
    setPicking(true);
    try {
      const { error } = await supabase.rpc('make_tournament_draft_pick', {
        p_draft_id: state.draft_id,
        p_draft_player_id: draftPlayerId,
      });
      if (error) throw error;
      await fetchState();
    } catch (err) {
      Alert.alert('Pick failed', err.message || 'Could not make the pick.');
    } finally {
      setPicking(false);
    }
  }, [state?.draft_id, fetchState]);

  if (loading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <LoadingSpinner text="Loading draft…" color={colors.primary} />
      </View>
    );
  }

  if (!state?.exists) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary, padding: Spacing.lg }]}>
        <StatusBar style="auto" />
        <Text style={styles.emptyTitle}>Draft not started</Text>
        <Text style={styles.emptyBody}>
          The admin hasn't started the draft yet. Once it begins, captains pick here in turn.
        </Text>
      </View>
    );
  }

  const canAdmin = isAdmin && adminModeEnabled;

  // Setup phase — captain order review; admin can re-roll and start.
  if (state.status === 'setup') {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <StatusBar style="auto" />
        <ScrollView contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xl }}>
          <View style={styles.headerCard}>
            <Text style={styles.headerTitle}>Captain Draft Order</Text>
            <Text style={styles.headerSub}>Round 1 order (snakes each round). Locked once the draft starts.</Text>
          </View>
          <View style={styles.teamCard}>
            {(state.draft_order || []).map((o) => (
              <View key={o.team_id} style={styles.rosterRow}>
                <Text style={styles.rosterName}>
                  <Text style={{ fontWeight: '800' }}>{o.position}. </Text>
                  {o.captain_name || o.team_name}
                </Text>
              </View>
            ))}
          </View>
          {canAdmin && (
            <View style={{ flexDirection: 'row', gap: 10, marginTop: Spacing.sm }}>
              <TouchableOpacity
                style={[styles.setupBtn, { borderColor: colors.primary }]}
                disabled={picking}
                onPress={() => runRpc('randomize_tournament_draft_order', { p_draft_id: state.draft_id })}
              >
                <Text style={[styles.setupBtnText, { color: colors.primary }]}>Randomize</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.setupBtn, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                disabled={picking}
                onPress={() =>
                  Alert.alert('Start draft?', 'Captains will begin picking and the order locks.', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Start', onPress: () => runRpc('start_tournament_draft', { p_draft_id: state.draft_id }) },
                  ])
                }
              >
                <Text style={[styles.setupBtnText, { color: colors.white }]}>Start Draft</Text>
              </TouchableOpacity>
            </View>
          )}
          {canAdmin && (
            <TouchableOpacity
              style={{ marginTop: Spacing.md, alignItems: 'center' }}
              disabled={picking}
              onPress={() =>
                Alert.alert('Reset draft?', 'Deletes the teams/roster it built so you can start over.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Reset', style: 'destructive', onPress: () => runRpc('reset_tournament_draft', { p_tournament_id: tournamentId }) },
                ])
              }
            >
              <Text style={{ color: colors.error || '#c62828', fontWeight: '600' }}>Reset Draft</Text>
            </TouchableOpacity>
          )}
          {!canAdmin && (
            <Text style={styles.waitingText}>Waiting for the admin to start the draft…</Text>
          )}
        </ScrollView>
      </View>
    );
  }

  const otc = state.on_the_clock;
  const isComplete = state.status === 'complete';
  const myPlayerId = player?.id;
  const myTurn = !isComplete && otc && otc.captain_player_id === myPlayerId;
  const canPickAsAdmin = !isComplete && isAdmin && adminModeEnabled;
  const otcAvailableBuckets = otc?.available_buckets ?? [];
  const unpickedBuckets = [...new Set((state.available || []).map((p) => p.bucket))].sort();
  const availableBuckets = otcAvailableBuckets.length > 0 ? otcAvailableBuckets : unpickedBuckets;

  // Group picks by team.
  const picksByTeam = {};
  (state.picks || []).forEach((p) => {
    (picksByTeam[p.team_id] = picksByTeam[p.team_id] || []).push(p);
  });

  // Order teams by upcoming pick order (snake-aware): each team's next
  // unfilled pick slot determines its place in line. Teams with no
  // remaining picks sort last, keeping their original draft position.
  const currentPickNumber = otc?.pick_number ?? Number.MAX_SAFE_INTEGER;
  const nextPickByTeam = new Map();
  (state.picks || []).forEach((p) => {
    if (p.pick_number >= currentPickNumber && !nextPickByTeam.has(p.team_id)) {
      nextPickByTeam.set(p.team_id, p.pick_number);
    }
  });
  const orderedTeams = [...(state.teams || [])].sort((a, b) => {
    const aNext = nextPickByTeam.has(a.team_id) ? nextPickByTeam.get(a.team_id) : Number.MAX_SAFE_INTEGER;
    const bNext = nextPickByTeam.has(b.team_id) ? nextPickByTeam.get(b.team_id) : Number.MAX_SAFE_INTEGER;
    if (aNext !== bNext) return aNext - bNext;
    return (a.position ?? 0) - (b.position ?? 0);
  });

  // The player's own team (captain or drafted onto it) — mirrors the web
  // board's "your roster" highlighting.
  const myTeam = (state.teams || []).find((t) =>
    t.captain_player_id === myPlayerId
    || (picksByTeam[t.team_id] || []).some((p) => p.player_id === myPlayerId)
  );
  const picksUntilMyTurn = (myTeam && !myTurn && myTeam.captain_player_id === myPlayerId && !isComplete && nextPickByTeam.has(myTeam.team_id))
    ? nextPickByTeam.get(myTeam.team_id) - currentPickNumber
    : null;

  const bucketColor = (bucket) => (bucket === 'A' ? colors.primary : bucket === 'B' ? (colors.accent || colors.primary) : (colors.warning || '#FF9800'));

  return (
    <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
      <StatusBar style="auto" />
      <ScrollView
        contentContainerStyle={{ padding: Spacing.md, paddingBottom: Spacing.xl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => { setRefreshing(true); await fetchState(); setRefreshing(false); }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
      >
        {/* Status header */}
        <View style={styles.headerCard}>
          <Text style={styles.headerTitle}>
            {isComplete ? 'Draft Complete' : `Round ${otc?.round_number} · Buckets left: ${availableBuckets.join(', ') || '—'}`}
          </Text>
          {!isComplete && otc && (
            <Text style={styles.headerSub}>
              Pick #{otc.pick_number} · On the clock:{' '}
              <Text style={{ fontWeight: '700', color: colors.textPrimary }}>
                {(state.teams || []).find((t) => t.team_id === otc.team_id)?.team_name || 'Team'}
              </Text>
            </Text>
          )}
          {canAdmin && (
            <TouchableOpacity
              style={{ marginTop: 8 }}
              disabled={picking}
              onPress={() =>
                Alert.alert('Reset draft?', 'Deletes the teams/roster it built so you can start over.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Reset', style: 'destructive', onPress: () => runRpc('reset_tournament_draft', { p_tournament_id: tournamentId }) },
                ])
              }
            >
              <Text style={{ color: colors.error || '#c62828', fontWeight: '600', fontSize: Typography.sm }}>Reset Draft</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Your next pick — shown to a captain not currently on the clock */}
        {!isComplete && !myTurn && myTeam && picksUntilMyTurn != null && (
          <View style={[styles.turnBanner, { backgroundColor: colors.backgroundSecondary || colors.background, borderColor: colors.primary }]}>
            <Text style={[styles.turnBannerLabel, { color: colors.primary }]}>YOUR NEXT PICK</Text>
            <Text style={[styles.turnBannerValue, { color: colors.textPrimary }]}>
              {picksUntilMyTurn} pick{picksUntilMyTurn !== 1 ? 's' : ''} away
            </Text>
          </View>
        )}

        {/* Your pick */}
        {(myTurn || canPickAsAdmin) && (
          <View style={[styles.pickCard, myTurn ? styles.pickCardMine : null]}>
            {myTurn && (
              <View style={[styles.turnPill, { backgroundColor: colors.success || '#4CAF50' }]}>
                <Text style={styles.turnPillText}>🔥 YOUR TURN</Text>
              </View>
            )}
            <Text style={styles.pickTitle}>
              {myTurn ? 'Pick from any unused bucket' : 'Admin: pick for the team on the clock (any unused bucket)'}
            </Text>
            {availableBuckets.length === 0 ? (
              <Text style={styles.emptyBody}>No remaining buckets for this team.</Text>
            ) : (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                  {availableBuckets.map((bucket) => {
                    const active = selectedBucket === bucket || (selectedBucket == null && bucket === availableBuckets[0]);
                    const count = (state.available || []).filter((p) => p.bucket === bucket).length;
                    return (
                      <TouchableOpacity
                        key={bucket}
                        onPress={() => setSelectedBucket(bucket)}
                        style={[styles.bucketTab, active ? styles.bucketTabActive : null]}
                      >
                        <Text style={[styles.bucketTabText, active ? styles.bucketTabTextActive : null]}>
                          Bucket {bucket} ({count})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                {(() => {
                  const activeBucket = availableBuckets.includes(selectedBucket) ? selectedBucket : availableBuckets[0];
                  const bucketPlayers = (state.available || []).filter((p) => p.bucket === activeBucket);
                  return bucketPlayers.length === 0 ? (
                    <Text style={styles.emptyBody}>No available players in Bucket {activeBucket}.</Text>
                  ) : (
                    <ScrollView
                      style={styles.playerListScroll}
                      contentContainerStyle={{ paddingBottom: 4 }}
                      showsVerticalScrollIndicator
                      nestedScrollEnabled
                    >
                      {bucketPlayers.map((p) => (
                        <TouchableOpacity
                          key={p.draft_player_id}
                          style={styles.pickRow}
                          disabled={picking}
                          onPress={() =>
                            Alert.alert('Confirm pick', `Draft ${p.name} from Bucket ${activeBucket}?`, [
                              { text: 'Cancel', style: 'cancel' },
                              { text: 'Draft', onPress: () => handlePick(p.draft_player_id) },
                            ])
                          }
                          activeOpacity={0.7}
                        >
                          <PlayerAvatar name={p.name} photoUrl={p.is_ghost ? null : getPhotoUrl(p.player_id)} size={28} />
                          <Text style={styles.pickName}>{p.name}</Text>
                          {!p.is_ghost && p.index != null && <Text style={styles.pickIndex}>{Number(p.index).toFixed(1)}</Text>}
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  );
                })()}
              </>
            )}
          </View>
        )}

        {!isComplete && !myTurn && !canPickAsAdmin && (
          <Text style={styles.waitingText}>Waiting for the captain on the clock to pick…</Text>
        )}

        {/* Draft board — team columns with fixed Captain + A/B/C roster slots
            (bucket choice is free, so slots are keyed by bucket rather than
            pick order). Scrolls horizontally like a physical draft board. */}
        <Text style={styles.boardTitle}>Draft Board</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}>
          {orderedTeams.map((team) => {
            const picks = picksByTeam[team.team_id] || [];
            const onClock = otc?.team_id === team.team_id && !isComplete;
            const isMyTeamColumn = myTeam?.team_id === team.team_id;
            const hasUpcomingPick = nextPickByTeam.has(team.team_id);
            const nextPickNumber = nextPickByTeam.get(team.team_id);
            const pickOrderLabel = !isComplete && hasUpcomingPick && !onClock && nextPickNumber != null
              ? `PICK #${nextPickNumber}`
              : null;
            const columnBorderColor = isMyTeamColumn ? (colors.success || '#4CAF50') : onClock ? colors.primary : colors.border;
            return (
              <View key={team.team_id} style={[styles.teamColumn, { borderColor: columnBorderColor, borderWidth: isMyTeamColumn || onClock ? 2 : 1 }]}>
                <View style={[
                  styles.teamColumnHeader,
                  { backgroundColor: isMyTeamColumn ? (colors.success || '#4CAF50') : onClock ? colors.primary : (colors.backgroundSecondary || colors.background) },
                ]}>
                  <Text
                    style={[styles.teamName, (isMyTeamColumn || onClock) ? { color: '#fff' } : null]}
                    numberOfLines={1}
                  >
                    {team.team_name}{isMyTeamColumn ? ' (You)' : ''}
                  </Text>
                  {onClock && <Text style={styles.onClockBadge}>ON THE CLOCK</Text>}
                  {pickOrderLabel && <Text style={[styles.pickOrderBadge, (isMyTeamColumn || onClock) ? { color: 'rgba(255,255,255,0.85)' } : null]}>{pickOrderLabel}</Text>}
                </View>

                {/* Captain slot */}
                <View style={styles.slotCard}>
                  <Text style={styles.slotLabel}>CAPTAIN</Text>
                  <View style={styles.rosterRow}>
                    <PlayerAvatar name={team.captain_name} photoUrl={getPhotoUrl(team.captain_player_id)} size={22} />
                    <Text style={styles.rosterName} numberOfLines={1}>★ {team.captain_name || 'Captain'}</Text>
                  </View>
                </View>

                {/* Bucket A/B/C slots */}
                {BUCKET_ORDER.map((bucket) => {
                  const pick = picks.find((p) => p.bucket === bucket);
                  return (
                    <View key={bucket} style={styles.slotCard}>
                      <View style={[styles.bucketPill, { borderColor: bucketColor(bucket) }]}>
                        <Text style={[styles.bucketPillText, { color: bucketColor(bucket) }]}>BUCKET {bucket}</Text>
                      </View>
                      {pick?.player_name ? (
                        <View style={styles.rosterRow}>
                          <PlayerAvatar name={pick.player_name} photoUrl={getPhotoUrl(pick.player_id)} size={22} />
                          <Text style={styles.rosterName} numberOfLines={1}>{pick.player_name}</Text>
                        </View>
                      ) : (
                        <Text style={styles.rosterPending}>Not picked yet</Text>
                      )}
                    </View>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  emptyTitle: { fontSize: Typography.lg, fontWeight: '700', color: colors.textPrimary, marginBottom: Spacing.sm },
  emptyBody: { fontSize: Typography.sm, color: colors.textSecondary, lineHeight: 20 },
  headerCard: {
    backgroundColor: colors.cardBackground || colors.card,
    borderRadius: 12, padding: Spacing.md, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  headerTitle: { fontSize: Typography.lg, fontWeight: '800', color: colors.textPrimary },
  headerSub: { fontSize: Typography.sm, color: colors.textSecondary, marginTop: 4 },
  pickCard: {
    backgroundColor: colors.cardBackground || colors.card,
    borderRadius: 12, padding: Spacing.md, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  pickCardMine: { borderColor: colors.primary, borderWidth: 2 },
  pickTitle: { fontSize: Typography.md, fontWeight: '700', color: colors.textPrimary, marginBottom: Spacing.sm },
  bucketLabel: { fontSize: Typography.xs || 11, fontWeight: '800', color: colors.textSecondary, marginTop: Spacing.sm, textTransform: 'uppercase' },
  bucketTab: {
    paddingVertical: 8, paddingHorizontal: 14,
    borderRadius: 20, marginRight: 8,
    backgroundColor: colors.backgroundSecondary || colors.background,
    borderWidth: 1, borderColor: colors.border,
  },
  bucketTabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  bucketTabText: { fontSize: Typography.sm, fontWeight: '700', color: colors.textSecondary },
  bucketTabTextActive: { color: colors.primaryText || '#fff' },
  pickRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  playerListScroll: {
    maxHeight: 320,
  },
  pickName: { flex: 1, fontSize: Typography.md, color: colors.textPrimary },
  pickIndex: { fontSize: Typography.sm, color: colors.textSecondary, fontWeight: '600' },
  waitingText: { fontSize: Typography.sm, color: colors.textSecondary, textAlign: 'center', marginVertical: Spacing.md, fontStyle: 'italic' },
  setupBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  setupBtnText: { fontWeight: '700', fontSize: Typography.md },
  teamCard: {
    backgroundColor: colors.cardBackground || colors.card,
    borderRadius: 12, padding: Spacing.md, marginBottom: Spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  boardTitle: { fontSize: Typography.md, fontWeight: '800', color: colors.textPrimary, marginBottom: Spacing.sm, marginTop: Spacing.xs },
  teamColumn: {
    width: 200,
    backgroundColor: colors.cardBackground || colors.card,
    borderRadius: 12, overflow: 'hidden', borderColor: colors.border,
  },
  teamColumnHeader: { paddingVertical: 8, paddingHorizontal: 10 },
  teamName: { fontSize: Typography.md, fontWeight: '700', color: colors.textPrimary },
  onClockBadge: { fontSize: 10, fontWeight: '800', color: '#fff', marginTop: 2 },
  pickOrderBadge: { fontSize: 10, fontWeight: '700', color: colors.textSecondary, marginTop: 2 },
  slotCard: {
    margin: 8, marginTop: 0, marginBottom: 8, padding: 8,
    backgroundColor: colors.backgroundSecondary || colors.background,
    borderRadius: 8, borderWidth: 1, borderColor: colors.border, minHeight: 48,
  },
  slotLabel: { fontSize: 10, fontWeight: '800', color: colors.textSecondary, marginBottom: 4, letterSpacing: 0.5 },
  bucketPill: {
    alignSelf: 'flex-start', borderWidth: 1, borderRadius: 10,
    paddingHorizontal: 6, paddingVertical: 1, marginBottom: 4,
  },
  bucketPillText: { fontSize: 10, fontWeight: '800' },
  rosterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  rosterName: { fontSize: Typography.sm, color: colors.textPrimary, flexShrink: 1 },
  rosterPending: { fontSize: Typography.sm, color: colors.textSecondary, fontStyle: 'italic' },
  turnBanner: {
    borderRadius: 12, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.md, alignItems: 'center',
  },
  turnBannerLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  turnBannerValue: { fontSize: Typography.lg, fontWeight: '800', marginTop: 2 },
  turnPill: {
    alignSelf: 'flex-start', borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4, marginBottom: Spacing.sm,
  },
  turnPillText: { color: '#fff', fontWeight: '800', fontSize: Typography.sm },
});
