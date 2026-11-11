import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useTheme } from '../contexts/ThemeContext';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ScorePad from '../components/golf/ScorePad';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../config/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Colors, Spacing, BorderRadius, Typography } from '../styles/CommonStyles';
import { formatDateWithWeekday } from '../utils/dateUtils';

// Default scramble handicap percentages by team size (lowest to highest index)
const DEFAULT_SCRAMBLE_PCTS = {
  6: [0.25, 0.20, 0.15, 0.10, 0.05, 0.05],
  4: [0.35, 0.25, 0.20, 0.20],
  2: [0.50, 0.50],
};

function calcTeamHandicap(members, customPcts = null) {
  if (!members || members.length === 0) return 0;
  const sorted = [...members].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
  const pcts = customPcts ?? DEFAULT_SCRAMBLE_PCTS[sorted.length] ?? DEFAULT_SCRAMBLE_PCTS[6];
  const sum = sorted.reduce((acc, p, i) => {
    const pct = pcts[i] ?? 0.05;
    return acc + (p.index_override ?? 0) * pct;
  }, 0);
  return Math.round(sum);
}


/**
 * TeamScorecardScreen - Mobile score entry for scramble_6 tournaments.
 * Params:
 *   tournamentId, roundId, tournamentName, roundName
 *   teamId (optional) - if provided, admin viewing that specific team; otherwise auto-detect from auth player
 */
const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  scrollContent: {
    padding: Spacing.md,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    backgroundColor: colors.backgroundSecondary,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: colors.textSecondary,
  },
  messageIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  messageTitle: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: Spacing.sm,
    textAlign: 'center',
  },
  messageBody: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  backBtn: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    backgroundColor: colors.primary,
    borderRadius: BorderRadius.md,
  },
  backBtnText: {
    color: '#fff',
    fontSize: Typography.md,
    fontWeight: '600',
  },
  headerCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  teamName: {
    fontSize: Typography.xl,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
  },
  subheader: {
    fontSize: Typography.sm,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  membersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  memberChip: {
    backgroundColor: colors.backgroundSecondary,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  memberChipText: {
    fontSize: Typography.xs,
    color: colors.textPrimary,
  },
  hcpText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.primary,
    marginTop: 4,
  },
  card: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    overflow: 'hidden',
  },
  scRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  scHoleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
    backgroundColor: colors.primary,
  },
  scParRow: {
    backgroundColor: colors.backgroundSecondary,
  },
  scLabelCell: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: colors.borderLight,
    backgroundColor: colors.primary,
  },
  scCell: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: colors.borderLight,
  },
  scTotalCell: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.backgroundSecondary,
  },
  scHeaderText: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  scParText: {
    fontSize: Typography.sm,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  scScoreLabel: {
    fontSize: Typography.xs,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
  },
  scInput: {
    height: 40,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: BorderRadius.sm,
    fontSize: Typography.sm,
    fontWeight: '700',
    textAlign: 'center',
    backgroundColor: colors.backgroundSecondary,
    padding: 0,
  },
  scScoreCell: {
    minHeight: 44,
    backgroundColor: colors.backgroundSecondary,
  },
  scScoreText: {
    fontSize: Typography.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  scTotalText: {
    fontSize: Typography.md,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  summaryCard: {
    backgroundColor: colors.cardBackground,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-start',
  },
  summaryItem: {
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  summaryValue: {
    fontSize: Typography.lg,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  netValue: {
    color: colors.primary,
  },
  underPar: {
    color: colors.success,
  },
  overPar: {
    color: colors.error,
  },
  savedNote: {
    fontSize: Typography.xs,
    color: colors.textSecondary,
    marginTop: Spacing.sm,
    textAlign: 'center',
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
  },
  saveBtnDisabled: {
    opacity: 0.6,
  },
  saveBtnText: {
    color: '#fff',
    fontSize: Typography.md,
    fontWeight: '700',
  },
});

export default function TeamScorecardScreen({ route, navigation }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { tournamentId, roundId, tournamentName, teamId: teamIdParam } = route.params;
  const { player: authPlayer, isAdmin, adminModeEnabled } = useAuth();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notInRound, setNotInRound] = useState(false);
  const [noTeam, setNoTeam] = useState(false);

  const [round, setRound] = useState(null);
  const [myTeam, setMyTeam] = useState(null);
  const [members, setMembers] = useState([]);
  const [courseHoles, setCourseHoles] = useState([]);
  const [existingScoreId, setExistingScoreId] = useState(null);
  const [holeInputs, setHoleInputs] = useState({});
  const [savedGross, setSavedGross] = useState(null);
  const [savedNet, setSavedNet] = useState(null);
  const [padVisible, setPadVisible] = useState(false);
  const [padHole, setPadHole] = useState(null);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSaveCount, setPendingSaveCount] = useState(0);
  const queueKeyRef = useRef(`teamScoreQueue:${tournamentId}:${roundId}`);
  const queueRef = useRef({});

  const [tournamentFormat, setTournamentFormat] = useState(null);
  const [scramblePcts, setScramblePcts] = useState(null);

  const teamHandicap = useMemo(() => calcTeamHandicap(members, scramblePcts), [members, scramblePcts]);
  const isScramble = tournamentFormat?.toLowerCase().includes('scramble');

  // ── Offline save queue (mirrors PlayingGroupScorecardScreen) ────────────────
  const persistQueue = useCallback(async () => {
    try {
      await AsyncStorage.setItem(queueKeyRef.current, JSON.stringify(queueRef.current));
    } catch { /* best-effort */ }
  }, []);

  const enqueueSave = useCallback(async (entry) => {
    const key = `${entry.hole}`;
    queueRef.current[key] = entry;
    await persistQueue();
    setPendingSaveCount(Object.keys(queueRef.current).length);
  }, [persistQueue]);

  const flushQueue = useCallback(async () => {
    const entries = Object.values(queueRef.current);
    for (const entry of entries) {
      try {
        const { data, error: rpcErr } = await supabase.rpc('upsert_team_score', {
          p_tournament_id: entry.tournamentId,
          p_round_id: entry.roundId,
          p_player_id: entry.playerId,
          p_team_id: entry.teamId,
          p_gross_score: entry.totalGross,
          p_net_score: entry.isScramble ? null : entry.totalNet,
          p_hole_scores: entry.allHoles,
          p_dnf: false,
          p_score_id: entry.scoreId ?? null,
        });
        if (rpcErr || !data?.success) throw new Error(data?.message ?? rpcErr?.message ?? 'Save failed');
        if (data?.id) setExistingScoreId(data.id);
        delete queueRef.current[`${entry.hole}`];
      } catch {
        // Keep in queue — retried on next connectivity check.
      }
    }
    await persistQueue();
    setPendingSaveCount(Object.keys(queueRef.current).length);
  }, [persistQueue]);

  // Monitor connectivity and flush when back online.
  useEffect(() => {
    const checkConn = async () => {
      const state = await Network.getNetworkStateAsync();
      const online = !!state.isConnected && !!state.isInternetReachable;
      setIsOnline(online);
      if (online && Object.keys(queueRef.current).length > 0) {
        flushQueue();
      }
    };
    checkConn();
    const id = setInterval(checkConn, 5000);
    return () => clearInterval(id);
  }, [flushQueue]);

  // Load any queue persisted from a previous session.
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(queueKeyRef.current);
        if (raw) {
          queueRef.current = JSON.parse(raw) || {};
          setPendingSaveCount(Object.keys(queueRef.current).length);
        }
      } catch {
        queueRef.current = {};
      }
    })();
  }, []);

  const representative = useMemo(
    () => [...members].sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99))[0] ?? null,
    [members]
  );

  // Which holes to display (front 9 / back 9 / all 18)
  const displayedHoles = useMemo(() => {
    const total = round?.num_holes ?? 18;
    if (total === 9) {
      const isBack = (round?.name || '').toLowerCase().includes('back');
      return isBack ? courseHoles.slice(9, 18) : courseHoles.slice(0, 9);
    }
    return courseHoles.slice(0, total);
  }, [courseHoles, round]);

  const gross = useMemo(() => {
    const vals = displayedHoles.map(h => {
      const v = parseInt(holeInputs[h.hole_number] ?? '', 10);
      return isNaN(v) ? null : v;
    });
    if (vals.some(v => v === null)) return null;
    return vals.reduce((s, v) => s + v, 0);
  }, [holeInputs, displayedHoles]);

  const net = gross != null ? gross - teamHandicap : null;
  const totalPar = displayedHoles.reduce((s, h) => s + h.par, 0);
  const toPar = gross != null ? gross - totalPar : null;

  const loadData = useCallback(async () => {
    if (!tournamentId || !roundId) return;
    const resolveTeamId = teamIdParam ?? null;
    if (!resolveTeamId && !authPlayer?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      // Fetch round (with course join)
      const { data: roundData, error: roundErr } = await supabase
        .from('tournament_rounds')
        .select('*, course:courses(id, name)')
        .eq('id', roundId)
        .single();

      if (roundErr || !roundData) {
        setLoading(false);
        return;
      }
      setRound(roundData);

      // Fetch tournament players (with player name)
      const { data: allPlayers, error: playersErr } = await supabase
        .from('tournament_players')
        .select('id, player_id, team_id, index_override, player:players(id, name)')
        .eq('tournament_id', tournamentId);

      if (playersErr) throw playersErr;

      // Resolve which team to show
      let resolvedTeamId = resolveTeamId;
      if (!resolvedTeamId) {
        const myEntry = (allPlayers || []).find(p => p.player_id === authPlayer.id);
        resolvedTeamId = myEntry?.team_id ?? null;
      }

      if (!resolvedTeamId) {
        setNoTeam(true);
        setLoading(false);
        return;
      }

      // For player view: verify team is assigned to this round
      if (!teamIdParam) {
        const { data: rtRows } = await supabase
          .from('tournament_round_teams')
          .select('team_id')
          .eq('round_id', roundId);
        const assignedIds = (rtRows ?? []).map(r => r.team_id);
        if (assignedIds.length > 0 && !assignedIds.includes(resolvedTeamId)) {
          setNotInRound(true);
          setLoading(false);
          return;
        }
      }

      // Fetch tournament to check format + scramble percentages (parallel)
      const [tournamentRes, cfgRes] = await Promise.all([
        supabase.from('tournaments').select('scoring_type').eq('id', tournamentId).single(),
        supabase.from('tournament_individual_configs').select('scramble_percentages').eq('tournament_id', tournamentId).maybeSingle(),
      ]);
      setTournamentFormat(tournamentRes.data?.scoring_type);
      if (cfgRes.data?.scramble_percentages) {
        setScramblePcts(cfgRes.data.scramble_percentages);
      }

      // Get team info
      const { data: teamData } = await supabase
        .from('tournament_teams')
        .select('id, name')
        .eq('id', resolvedTeamId)
        .single();
      setMyTeam(teamData ?? null);

      // Get team members
      const teamMembers = (allPlayers || [])
        .filter(p => p.team_id === resolvedTeamId)
        .sort((a, b) => (a.index_override ?? 99) - (b.index_override ?? 99));
      setMembers(teamMembers);

      // Fetch course holes via RPC
      if (roundData.course_id) {
        const { data: holesData } = await supabase.rpc('get_course_holes_by_course', {
          p_course_id: roundData.course_id,
        });
        setCourseHoles(holesData ?? []);
      }

      // Load existing score (summary row) for the representative
      const rep = teamMembers[0];
      if (rep) {
        const { data: scores } = await supabase
          .from('tournament_scores')
          .select('*')
          .eq('round_id', roundId)
          .eq('player_id', rep.player_id)
          .is('hole_number', null);

        const existing = (scores ?? []).find(s => s.hole_scores != null);
        if (existing) {
          setExistingScoreId(existing.id);
          setSavedGross(existing.gross_score ?? null);
          setSavedNet(existing.net_score ?? null);
          const inputs = {};
          for (const [hole, val] of Object.entries(existing.hole_scores ?? {})) {
            inputs[Number(hole)] = String(val);
          }
          setHoleInputs(inputs);
        }
      }
    } catch (err) {
      console.error('TeamScorecardScreen load error:', err);
      Alert.alert('Error', 'Failed to load scorecard data.');
    } finally {
      setLoading(false);
    }
  }, [tournamentId, roundId, teamIdParam, authPlayer?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (myTeam?.name) {
      navigation.setOptions({ title: myTeam.name });
    }
  }, [myTeam?.name, navigation]);

  const handleSaveHole = useCallback(async (hole, gross) => {
    if (!representative || !myTeam) return;
    // Build full hole_scores from current state + the new hole.
    const allHoles = {};
    for (const h of displayedHoles) {
      const v = h.hole_number === hole ? gross : parseInt(holeInputs[h.hole_number] ?? '', 10);
      if (!isNaN(v) && v > 0) allHoles[String(h.hole_number)] = v;
    }
    const totalGross = Object.values(allHoles).reduce((s, v) => s + v, 0);
    const totalNet = totalGross - teamHandicap;
    const entry = {
      tournamentId,
      roundId,
      playerId: representative.player_id,
      teamId: myTeam.id,
      hole,
      gross,
      allHoles,
      totalGross,
      totalNet,
      isScramble,
      scoreId: existingScoreId ?? null,
    };
    try {
      if (!isOnline) {
        await enqueueSave(entry);
        return;
      }
      const { data, error: rpcErr } = await supabase.rpc('upsert_team_score', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
        p_player_id: representative.player_id,
        p_team_id: myTeam.id,
        p_gross_score: totalGross,
        p_net_score: isScramble ? null : totalNet,
        p_hole_scores: allHoles,
        p_dnf: false,
        p_score_id: existingScoreId ?? null,
      });
      if (rpcErr || !data?.success) throw new Error(data?.message ?? rpcErr?.message ?? 'Save failed');
      if (data?.id) setExistingScoreId(data.id);
      setSavedGross(totalGross);
      setSavedNet(isScramble ? null : totalNet);
      // Clear any stale queued entry for this hole.
      const qKey = `${hole}`;
      if (queueRef.current[qKey]) {
        delete queueRef.current[qKey];
        await persistQueue();
        setPendingSaveCount(Object.keys(queueRef.current).length);
      }
    } catch {
      await enqueueSave(entry);
    }
  }, [representative, myTeam, tournamentId, roundId, existingScoreId, isOnline, enqueueSave, persistQueue, displayedHoles, holeInputs, teamHandicap, isScramble]);

  const handleSave = async () => {
    if (!representative || !myTeam) return;

    const holeScores = {};
    for (const h of displayedHoles) {
      const v = parseInt(holeInputs[h.hole_number] ?? '', 10);
      if (!isNaN(v)) holeScores[h.hole_number] = v;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase.rpc('upsert_team_score', {
        p_tournament_id: tournamentId,
        p_round_id: roundId,
        p_player_id: representative.player_id,
        p_team_id: myTeam.id,
        p_gross_score: gross,
        p_net_score: net,
        p_hole_scores: holeScores,
        p_dnf: false,
        p_score_id: existingScoreId ?? null,
      });

      if (error || !data?.success) {
        Alert.alert('Error', data?.message ?? 'Failed to save score. Please try again.');
      } else {
        setExistingScoreId(data.id ?? existingScoreId);
        setSavedGross(gross);
        setSavedNet(net);
        Alert.alert('Saved', 'Score saved successfully!');
      }
    } catch (err) {
      console.error('Save error:', err);
      Alert.alert('Error', 'Failed to save score. Check your connection.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>Loading scorecard...</Text>
      </View>
    );
  }

  if (notInRound) {
    return (
      <View style={styles.center}>
        <Text style={styles.messageIcon}>⛳</Text>
        <Text style={styles.messageTitle}>Not Your Round</Text>
        <Text style={styles.messageBody}>Your team is not assigned to this round.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (noTeam) {
    return (
      <View style={styles.center}>
        <Text style={styles.messageIcon}>👥</Text>
        <Text style={styles.messageTitle}>No Team Assigned</Text>
        <Text style={styles.messageBody}>You are not assigned to a team in this tournament.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!round || !myTeam) {
    return (
      <View style={styles.center}>
        <Text style={styles.messageIcon}>⚠️</Text>
        <Text style={styles.messageTitle}>Not Found</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (displayedHoles.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.messageIcon}>📋</Text>
        <Text style={styles.messageTitle}>No Hole Data</Text>
        <Text style={styles.messageBody}>Course hole information has not been configured for this round.</Text>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const roundLabel = round.name || `Round ${round.round_number}`;
  const dateLabel = round.date ? formatDateWithWeekday(round.date) : null;

  // Match the same sizing formula used by HorizontalScorecardView for consistent layout.
  const screenWidth = Dimensions.get('window').width;
  const marginsAndBorders = 8;
  const labelW = Math.max(64, screenWidth * 0.10);   // 10% or min 64px — "HOLE/PAR/SCORE" label
  const totalW = Math.max(52, screenWidth * 0.08);   // 8% or min 52px  — OUT/IN total
  const numHoles = displayedHoles.length;
  const availableForCells = screenWidth - labelW - totalW - marginsAndBorders;
  const cellW = numHoles > 0 ? Math.max(44, availableForCells / numHoles) : 44;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Team header */}
        <View style={styles.headerCard}>
          <Text style={styles.teamName}>{myTeam.name}</Text>
          <Text style={styles.subheader}>
            {tournamentName}
            {roundLabel ? ` · ${roundLabel}` : ''}
            {dateLabel ? ` · ${dateLabel}` : ''}
          </Text>
          {round.course?.name && (
            <Text style={styles.subheader}>{round.course.name}</Text>
          )}
          <View style={styles.membersRow}>
            {members.map(m => (
              <View key={m.player_id} style={styles.memberChip}>
                <Text style={styles.memberChipText}>
                  {m.player?.name ?? '?'} ({m.index_override?.toFixed(1) ?? '—'})
                </Text>
              </View>
            ))}
          </View>
          {!isScramble && (
            <Text style={styles.hcpText}>Team Handicap: {teamHandicap}</Text>
          )}
        </View>

        {/* Horizontal scorecard */}
        <View style={styles.card}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <View>
              {/* HOLE row */}
              <View style={styles.scHoleRow}>
                <View style={[styles.scLabelCell, { width: labelW }]}>
                  <Text style={styles.scHeaderText}>HOLE</Text>
                </View>
                {displayedHoles.map(h => (
                  <View key={h.hole_number} style={[styles.scCell, { width: cellW }]}>
                    <Text style={styles.scHeaderText}>{h.hole_number}</Text>
                  </View>
                ))}
                <View style={[styles.scTotalCell, { width: totalW }]}>
                  <Text style={styles.scHeaderText}>{(round?.name || '').toLowerCase().includes('back') ? 'IN' : 'OUT'}</Text>
                </View>
              </View>

              {/* PAR row */}
              <View style={[styles.scRow, styles.scParRow]}>
                <View style={[styles.scLabelCell, { width: labelW }]}>
                  <Text style={styles.scHeaderText}>PAR</Text>
                </View>
                {displayedHoles.map(h => (
                  <View key={h.hole_number} style={[styles.scCell, { width: cellW }]}>
                    <Text style={styles.scParText}>{h.par}</Text>
                  </View>
                ))}
                <View style={[styles.scTotalCell, { width: totalW }]}>
                  <Text style={styles.scParText}>{totalPar}</Text>
                </View>
              </View>

              {/* SCORE row */}
              <View style={styles.scRow}>
                <View style={[styles.scLabelCell, { width: labelW }]}>
                  <Text style={styles.scScoreLabel}>SCORE</Text>
                </View>
                {displayedHoles.map(h => {
                  const raw = holeInputs[h.hole_number] ?? '';
                  const val = parseInt(raw, 10);
                  const diff = !isNaN(val) ? val - h.par : null;
                  const scoreColor =
                    diff == null ? colors.textSecondary
                    : diff <= -2 ? '#b8860b'
                    : diff === -1 ? '#c0392b'
                    : diff === 0 ? colors.textPrimary
                    : diff === 1 ? colors.textSecondary
                    : colors.warning;
                  return (
                    <TouchableOpacity
                      key={h.hole_number}
                      style={[styles.scCell, styles.scScoreCell, { width: cellW }]}
                      onPress={() => { setPadHole(h.hole_number); setPadVisible(true); }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.scScoreText, { color: scoreColor }]}>
                        {raw || '—'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                <View style={[styles.scTotalCell, { width: totalW }]}>
                  <Text style={styles.scTotalText}>{gross ?? '—'}</Text>
                </View>
              </View>
            </View>
          </ScrollView>
        </View>

        {/* Summary */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Gross</Text>
              <Text style={styles.summaryValue}>{gross ?? '—'}</Text>
            </View>
            {!isScramble && (
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Handicap</Text>
                <Text style={styles.summaryValue}>{teamHandicap}</Text>
              </View>
            )}
            {!isScramble && (
              <View style={styles.summaryItem}>
                <Text style={styles.summaryLabel}>Net</Text>
                <Text style={[styles.summaryValue, styles.netValue]}>{net ?? '—'}</Text>
              </View>
            )}
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>To Par</Text>
              <Text style={[styles.summaryValue, toPar != null && toPar < 0 ? styles.underPar : toPar != null && toPar > 0 ? styles.overPar : null]}>
                {toPar == null ? '—' : toPar === 0 ? 'E' : toPar > 0 ? `+${toPar}` : `${toPar}`}
              </Text>
            </View>
          </View>
          {savedGross != null && (
            <Text style={styles.savedNote}>
              {isScramble ? `Last saved: Gross ${savedGross}` : `Last saved: Gross ${savedGross} / Net ${savedNet}`}
            </Text>
          )}
        </View>

        {/* Save button */}
        <TouchableOpacity
          style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
          onPress={handleSave}
          disabled={saving || !representative}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text style={styles.saveBtnText}>💾 Save Score</Text>
          )}
        </TouchableOpacity>
      </ScrollView>

      <ScorePad
        visible={padVisible}
        initialValue={padHole != null ? (parseInt(holeInputs[padHole] ?? '', 10) || null) : null}
        onConfirm={(strokes) => {
          if (padHole != null) {
            setHoleInputs(prev => ({ ...prev, [padHole]: String(strokes) }));
            if (strokes > 0) handleSaveHole(padHole, strokes);
          }
          setPadVisible(false);
          setPadHole(null);
        }}
        onCancel={() => {
          setPadVisible(false);
          setPadHole(null);
        }}
      />

      {pendingSaveCount > 0 && (
        <View style={{ backgroundColor: '#b45309', paddingVertical: 6, paddingHorizontal: Spacing.md, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>
            ⚠️ {pendingSaveCount} score{pendingSaveCount === 1 ? '' : 's'} waiting to sync — keep the app open
          </Text>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

