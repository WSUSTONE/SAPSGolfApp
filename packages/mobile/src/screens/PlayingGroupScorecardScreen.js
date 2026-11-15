import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Dimensions,
  TextInput,
} from 'react-native';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../config/supabase';
import { Colors, Spacing, BorderRadius, Typography } from '../styles/CommonStyles';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import { formatTeeTime, isDateInFuture } from '../utils/dateUtils';
import GrossScore from '../components/golf/GrossScore';
import TeeBadge from '../components/golf/TeeBadge';
import ScorePad from '../components/golf/ScorePad';
import { getScoreColor as getScoreVsParColor } from '../utils/scoreVsPar';
import HoleDistanceStrip from '../components/golf/HoleDistanceStrip';

// ── Handicap helpers ────────────────────────────────────────────────────────

const courseHandicap = (player, isBestBall2 = false) => {
  const { handicap_index, tee_slope, tee_rating, tee_par_total } = player;
  if (handicap_index == null || tee_slope == null || tee_rating == null) return null;
  const par = tee_par_total ?? 72;
  // SAPS indexes are 9-hole; double to 18-hole before calculating course handicap
  const hcpIndex18 = handicap_index * 2;
  const fullCH = Math.round((hcpIndex18 * tee_slope) / 113 + (Number(tee_rating) - par));
  // best_ball_2 uses 85% of full course handicap
  return isBestBall2 ? Math.round(fullCH * 0.85) : fullCH;
};

const strokesOnHole = (courseHcp, strokeIndex) => {
  if (courseHcp == null || !strokeIndex) return 0;
  let s = courseHcp >= strokeIndex ? 1 : 0;
  if (courseHcp > 18 && strokeIndex <= courseHcp - 18) s += 1;
  return s;
};

const netScore = (gross, courseHcp, strokeIndex) => {
  return gross - strokesOnHole(courseHcp, strokeIndex);
};

// ── Styles ───────────────────────────────────────────────────────────────────

const makeStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.backgroundSecondary },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
    errorText: { fontSize: Typography.md, color: colors.error, textAlign: 'center', marginBottom: Spacing.lg },
    retryBtn: { backgroundColor: colors.primary, paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderRadius: BorderRadius.md },
    retryBtnText: { color: colors.textOnPrimary, fontWeight: '600' },

    header: { backgroundColor: colors.cardBackground, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight, flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    headerCompact: { backgroundColor: colors.cardBackground, paddingHorizontal: Spacing.md, paddingVertical: 3, borderBottomWidth: 1, borderBottomColor: colors.borderLight, flexDirection: 'row', alignItems: 'center', gap: 8 },
    headerTitle: { fontSize: Typography.md, fontWeight: '700', color: colors.textPrimary },
    headerTitleCompact: { fontSize: Typography.xs, fontWeight: '700', color: colors.textPrimary },
    headerSub: { fontSize: Typography.xs, color: colors.textSecondary, marginTop: 1 },
    headerSubCompact: { fontSize: Typography.xs, color: colors.textSecondary },

    submittedBanner: { backgroundColor: colors.success, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, alignItems: 'center' },
    submittedText: { color: Colors.white, fontWeight: '700', fontSize: Typography.sm },

    // Landscape scorecard
    scorecard: { flex: 1 },
    holeRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.borderLight },
    nameCell: { justifyContent: 'center', paddingHorizontal: Spacing.xs, backgroundColor: colors.cardBackground },
    headerCell: { justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderLeftColor: colors.borderLight },
    headerCellText: { fontSize: 10, fontWeight: '700', color: colors.textSecondary },
    parText: { fontSize: 9, color: colors.textSecondary },
    siText: { fontSize: 8, color: colors.textSecondary, opacity: 0.7 },
    playerName: { fontSize: 10, fontWeight: '700', color: colors.textPrimary },
    playerHcp: { fontSize: 9, color: colors.textSecondary },
    scoreCell: { justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderLeftColor: colors.borderLight },
    scoreInput: { textAlign: 'center', fontSize: 12, fontWeight: '600', color: colors.textPrimary, padding: 0 },
    netLabel: { fontSize: 7, color: colors.textSecondary, lineHeight: 8 },
    countingDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.success, marginTop: 1 },
    totalCell: { justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderLeftColor: colors.borderLight, backgroundColor: colors.backgroundSecondary },
    totalText: { fontSize: 11, fontWeight: '700', color: colors.textPrimary },
    teamBestRow: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: colors.borderLight, borderTopWidth: 2, borderTopColor: colors.primary },
    teamBestCell: { justifyContent: 'center', alignItems: 'center', borderLeftWidth: 1, borderLeftColor: colors.borderLight },
    teamBestText: { fontSize: 12, fontWeight: '700', color: colors.primary },

    // Portrait: hole-by-hole
    holeCard: { backgroundColor: colors.cardBackground, margin: Spacing.sm, borderRadius: BorderRadius.md, padding: Spacing.md },
    holeCardHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.sm },
    holeNum: { fontSize: Typography.xl, fontWeight: '800', color: colors.primary },
    holeMeta: { fontSize: Typography.sm, color: colors.textSecondary },

    // Green hole header bar (parity with season match scoring)
    holeHeaderBar: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
      backgroundColor: colors.primaryLight, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm,
    },
    holeHeaderNumber: { fontSize: 22, fontWeight: '700', color: '#FFFFFF' },
    holeHeaderPar: { fontSize: 16, fontWeight: '600', color: '#FFFFFF', marginTop: 2 },
    holeHeaderDetails: { alignItems: 'flex-end' },
    holeHeaderDistance: { fontSize: 15, fontWeight: '600', color: '#FFFFFF', textAlign: 'right' },
    holeHeaderStroke: { fontSize: 13, fontWeight: '400', color: 'rgba(255,255,255,0.85)', marginTop: 2, textAlign: 'right' },
    leaderboardPill: {
      flexDirection: 'row', alignItems: 'center',
      paddingVertical: 5, paddingHorizontal: 12, borderRadius: 16,
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)',
    },
    leaderboardPillText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

    // Course / context line
    contextBar: {
      flexDirection: 'column', gap: 2, paddingHorizontal: Spacing.md, paddingVertical: 6,
      backgroundColor: colors.cardBackground, borderBottomWidth: 1, borderBottomColor: colors.borderLight,
    },
    contextText: { fontSize: 12, color: colors.textSecondary },

    // Hole progress dots
    holeProgress: {
      flexDirection: 'row', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap',
      paddingVertical: 10, gap: 7, backgroundColor: colors.backgroundSecondary,
      borderBottomWidth: 1, borderBottomColor: colors.borderLight,
    },
    holeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#cbd5e1' },
    holeDotComplete: { backgroundColor: '#475569' },
    holeDotCurrent: { width: 11, height: 11, borderRadius: 5.5, backgroundColor: colors.primary },

    // Nav center display
    navCenter: { alignItems: 'center', flex: 1, marginHorizontal: Spacing.md, justifyContent: 'center' },
    navCenterText: { fontSize: 16, fontWeight: '700', textAlign: 'center', color: colors.textPrimary },
    navCenterLabel: { fontSize: 11, marginTop: 1, textAlign: 'center', color: colors.textSecondary, fontWeight: '500' },

    // Tap-to-edit score area + tee badge row
    scoreDisplayArea: { alignItems: 'center', justifyContent: 'center', minWidth: 56 },
    playerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
    playerCard: { borderWidth: 1, borderColor: colors.borderLight, borderRadius: BorderRadius.sm, padding: Spacing.sm, marginBottom: Spacing.sm },
    playerCardCompact: { padding: Spacing.xs, marginBottom: Spacing.xs },
    playerCardCounting: { borderWidth: 2, borderColor: colors.success, backgroundColor: 'rgba(46, 125, 50, 0.06)' },
    teamHeader: { flexDirection: 'row', alignItems: 'center', marginTop: Spacing.xs, marginBottom: Spacing.xs },
    teamHeaderBar: { width: 3, height: 18, borderRadius: 2, backgroundColor: colors.primary, marginRight: Spacing.sm },
    teamHeaderText: { fontSize: Typography.xs, fontWeight: '700', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 },
    playerCardName: { fontSize: Typography.sm, fontWeight: '700', color: colors.textPrimary, marginBottom: 2 },
    playerCardSub: { fontSize: Typography.xs, color: colors.textSecondary, marginBottom: Spacing.sm },
    playerCardSubCompact: { marginBottom: Spacing.xs },
    strokeChip: {
      backgroundColor: '#f59e0b', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1,
      marginLeft: 2,
    },
    strokeChipText: { fontSize: 10, fontWeight: '700', color: '#fff' },
    awayChip: {
      backgroundColor: '#0288d1', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1,
      marginLeft: 4,
    },
    awayChipText: { fontSize: 10, fontWeight: '700', color: '#fff' },
    scoreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.lg },
    scoreFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, marginTop: 4, flexWrap: 'wrap' },
    scoreFooterCompact: { marginTop: 2 },
    bigInput: {
      borderWidth: 1, borderColor: colors.primary, borderRadius: BorderRadius.sm,
      width: 56, height: 44, textAlign: 'center', fontSize: Typography.xl, fontWeight: '700',
      color: colors.textPrimary,
    },
    scoreInfo: { flex: 1 },
    scoreCenter: { alignItems: 'center', justifyContent: 'center', minWidth: 56 },
    noScoreBig: { fontSize: 28, color: colors.textSecondary, fontWeight: '300' },
    noScoreBigCompact: { fontSize: 22 },
    stepperButton: {
      width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary,
      alignItems: 'center', justifyContent: 'center',
    },
    stepperButtonCompact: { width: 38, height: 38, borderRadius: 19 },
    stepperButtonDisabled: { backgroundColor: colors.borderLight },
    stepperButtonText: { fontSize: 24, fontWeight: '300', color: '#fff', lineHeight: 28, textAlign: 'center' },
    stepperButtonTextCompact: { fontSize: 20, lineHeight: 24 },
    netLine: { fontSize: Typography.sm, color: colors.textSecondary },
    counting: { fontSize: Typography.xs, color: colors.success, fontWeight: '600' },
    navRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.md },
    navBtn: { flex: 1, backgroundColor: Colors.gray100, paddingVertical: Spacing.sm, borderRadius: BorderRadius.sm, alignItems: 'center' },
    navBtnText: { fontSize: Typography.sm, color: colors.textSecondary, fontWeight: '600' },
    navBtnPrimary: { backgroundColor: colors.primary },
    navBtnPrimaryText: { color: colors.textOnPrimary },

    submitBtn: { backgroundColor: colors.success, margin: Spacing.md, padding: Spacing.md, borderRadius: BorderRadius.md, alignItems: 'center' },
    submitBtnDisabled: { backgroundColor: colors.borderLight },
    submitBtnText: { color: colors.textOnPrimary, fontWeight: '700', fontSize: Typography.md },
    footer: {
      backgroundColor: colors.backgroundSecondary,
      borderTopWidth: 1,
      borderTopColor: colors.borderLight,
      paddingHorizontal: Spacing.md,
      paddingTop: Spacing.sm,
    },
    toggleRow: { flexDirection: 'row', backgroundColor: colors.cardBackground, paddingHorizontal: Spacing.sm, paddingVertical: 4, gap: Spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.borderLight },
    toggleBtn: { flex: 1, paddingVertical: 5, borderRadius: BorderRadius.sm, backgroundColor: Colors.gray100, alignItems: 'center' },
    toggleBtnActive: { backgroundColor: colors.primary },
    toggleBtnText: { fontSize: Typography.xs, color: colors.textSecondary, fontWeight: '600' },
    toggleBtnTextActive: { color: colors.textOnPrimary },
  });

// ── Component ─────────────────────────────────────────────────────────────────

export default function PlayingGroupScorecardScreen({ route, navigation }) {
  const { groupId, tournamentName, roundName, teeTime: teeTTimeProp } = route.params;
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { player, isAdmin, adminModeEnabled } = useAuth();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [roundDate, setRoundDate] = useState(null); // tournament_rounds.date — scoring opens on this day
  const [callerInGroup, setCallerInGroup] = useState(false);
  const [players, setPlayers] = useState([]);
  const [courseHoles, setCourseHoles] = useState([]);
  const [scorecardCourseId, setScorecardCourseId] = useState(null);
  // scores: { [playerId]: { [hole]: gross } }
  const [scores, setScores] = useState({});
  const [companionGroupIds, setCompanionGroupIds] = useState([]); // away players' groups — realtime
  const [liveTeamIds, setLiveTeamIds] = useState([]); // teams resolved across groups (split-team live scoring)
  const [roundId, setRoundId] = useState(null);
  const [tournamentId, setTournamentId] = useState(null);
  const [tournamentScoringType, setTournamentScoringType] = useState(null);
  const [playerGroupMap, setPlayerGroupMap] = useState({}); // playerId -> groupId for saving
  const [saving, setSaving] = useState(null); // `${playerId}-${hole}`
  const [submitting, setSubmitting] = useState(false);
  const [holeIndex, setHoleIndex] = useState(0);
  const [courseName, setCourseName] = useState(null);
  const [scorePad, setScorePad] = useState({ visible: false, playerId: null, hole: null });
  // Combo-tee per-hole tee box: { [teeId]: { [holeNumber]: sourceTeeName } }.
  const [comboTeeSources, setComboTeeSources] = useState({});
  const [isLandscape, setIsLandscape] = useState(() => {
    const { width, height } = Dimensions.get('window');
    return width > height;
  });
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSaveCount, setPendingSaveCount] = useState(0);
  const queueKeyRef = useRef(`groupScoreQueue:${groupId}`);
  // Persisted offline queue for hole-score saves, keyed by
  // `${targetGroupId}:${playerId}:${hole}` so repeated edits to the same hole
  // just overwrite the queued value (latest wins) instead of piling up.
  const queueRef = useRef({});
  const connectivityIntervalRef = useRef(null);

  // ── Orientation ─────────────────────────────────────────────────────────────

  useEffect(() => {
    const sub = Dimensions.addEventListener('change', ({ window }) => {
      setIsLandscape(window.width > window.height);
    });
    return () => sub?.remove();
  }, []);

  // ── Offline save queue ───────────────────────────────────────────────────────
  // Golf courses often have weak cell signal. A single failed RPC call must not
  // silently drop a hole score — persist it to AsyncStorage and keep retrying
  // until it lands, otherwise the next scorecard reload (navigation, realtime
  // update) will overwrite local state with the server's (missing) truth.

  const persistQueue = useCallback(async () => {
    try {
      await AsyncStorage.setItem(queueKeyRef.current, JSON.stringify(queueRef.current));
    } catch { /* best-effort */ }
  }, []);

  const enqueueSave = useCallback(async (entry) => {
    const key = `${entry.targetGroupId}:${entry.playerId}:${entry.hole}`;
    queueRef.current[key] = entry;
    await persistQueue();
    setPendingSaveCount(Object.keys(queueRef.current).length);
  }, [persistQueue]);

  const flushQueue = useCallback(async () => {
    const entries = Object.entries(queueRef.current);
    if (entries.length === 0) return;
    for (const [key, entry] of entries) {
      try {
        const { data, error: rpcErr } = await supabase.rpc('upsert_b3o4_hole_score', {
          p_group_id: entry.targetGroupId,
          p_player_id: entry.playerId,
          p_hole: entry.hole,
          p_gross: entry.gross,
        });
        if (rpcErr || !data?.success) throw new Error(data?.message ?? rpcErr?.message ?? 'Save failed');
        delete queueRef.current[key];
      } catch {
        // Keep in queue — retried on the next connectivity check.
      }
    }
    await persistQueue();
    setPendingSaveCount(Object.keys(queueRef.current).length);
  }, [persistQueue]);

  // Load any queue persisted from a previous session for this group.
  useEffect(() => {
    queueKeyRef.current = `groupScoreQueue:${groupId}`;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(queueKeyRef.current);
        queueRef.current = raw ? JSON.parse(raw) : {};
      } catch {
        queueRef.current = {};
      }
      setPendingSaveCount(Object.keys(queueRef.current).length);
    })();
  }, [groupId]);

  // Poll connectivity and auto-flush the queue whenever we're back online.
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const state = await Network.getNetworkStateAsync();
        const online = !!(state?.isConnected && state?.isInternetReachable !== false);
        if (mounted) setIsOnline(online);
        if (online) await flushQueue();
      } catch { /* assume online; RPC calls will enqueue on failure */ }
    };
    poll();
    connectivityIntervalRef.current = setInterval(poll, 5000);
    return () => {
      mounted = false;
      if (connectivityIntervalRef.current) clearInterval(connectivityIntervalRef.current);
    };
  }, [flushQueue]);

  // For any player on a combo tee (name contains '/'), fetch which tee box each
  // hole plays from so the player badge can show the current hole's tee.
  useEffect(() => {
    const comboTeeIds = [...new Set(
      players.filter(p => p.tee_id && (p.tee_name || '').includes('/')).map(p => p.tee_id)
    )];
    if (comboTeeIds.length === 0) { setComboTeeSources({}); return; }
    let cancelled = false;
    (async () => {
      const map = {};
      await Promise.all(comboTeeIds.map(async (teeId) => {
        try {
          const { data } = await supabase.rpc('get_combo_tee_hole_sources', { p_tee_id: teeId });
          const byHole = {};
          (data || []).forEach(r => { byHole[Number(r.hole_number)] = r.source_tee_name; });
          map[teeId] = byHole;
        } catch { /* leave this tee unmapped */ }
      }));
      if (!cancelled) setComboTeeSources(map);
    })();
    return () => { cancelled = true; };
  }, [players]);

  // ── Load ─────────────────────────────────────────────────────────────────────

  const loadScorecard = useCallback(async () => {
    try {
      setError(null);
      const { data: initialData, error: rpcErr } = await supabase.rpc('get_playing_group_scorecard', { p_group_id: groupId });
      if (rpcErr || !initialData) throw new Error(rpcErr?.message ?? 'Failed to load scorecard');

      const initialPlayers = initialData.players ?? [];
      setIsSubmitted(!!initialData.is_submitted);

      // Check if caller is in ANY group at this tee time
      setCallerInGroup(initialPlayers.some(p => p.player_id === player?.id));

      // ── Resolve split teams across groups (best_ball_2) ─────────────────────
      // Entry table = THIS group's players (editable). For the caller's own team
      // — or every team in the group, for admins — pull teammates playing in a
      // different group via get_team_live_scorecard so a split 2-man team shows
      // one live combined best ball. Away players are read-only here.
      const pgMap = {};
      const localPlayers = initialPlayers;
      localPlayers.forEach(p => { pgMap[p.player_id] = groupId; });

      // Get group metadata
      const { data: groupRow } = await supabase
        .from('tournament_playing_groups')
        .select('round_id, tournament_id, tee_time')
        .eq('id', groupId)
        .single();
      if (groupRow?.round_id) setRoundId(groupRow.round_id);
      if (groupRow?.tournament_id) setTournamentId(groupRow.tournament_id);

      const awayPlayers = [];
      let liveTeams = [];
      let roundRow = null; // Store for reuse in course holes fetch
      if (groupRow) {
        // Fetch both tournament and round scoring_type to support per-round overrides
        const [{ data: tRow }, { data: roundData }] = await Promise.all([
          supabase.from('tournaments').select('scoring_type').eq('id', groupRow.tournament_id).single(),
          supabase.from('tournament_rounds').select('scoring_type, course_id, date').eq('id', groupRow.round_id).single(),
        ]);
        roundRow = roundData; // Store for later use

        setTournamentScoringType(tRow?.scoring_type ?? null);
        // Effective scoring type: round override takes precedence over tournament default
        const effectiveScoringType = roundRow?.scoring_type ?? tRow?.scoring_type;
        const isBB2 = effectiveScoringType === 'best_ball_2';
        if (isBB2) {
          const localTeamIds = [...new Set(localPlayers.map(p => p.team_id).filter(Boolean))];
          const myTeamId = localPlayers.find(p => p.player_id === player?.id)?.team_id ?? null;
          liveTeams = (isAdmin && adminModeEnabled) ? localTeamIds : (myTeamId ? [myTeamId] : []);

          if (liveTeams.length > 0) {
            const teamResults = await Promise.all(
              liveTeams.map(tid =>
                supabase.rpc('get_team_live_scorecard', { p_team_id: tid, p_round_id: groupRow.round_id })
              )
            );
            teamResults.forEach(res => {
              (res.data?.players ?? []).forEach(p => {
                if (pgMap[p.player_id]) return; // already a local (editable) player
                awayPlayers.push(p);
                pgMap[p.player_id] = p.playing_group_id ?? 'away';
              });
            });
          }
        }
      }

      // Away players' groups feed the realtime subscription (best-effort); the
      // periodic poll covers cases where RLS blocks cross-group delivery.
      const awayGroupIds = [...new Set(
        awayPlayers.map(p => pgMap[p.player_id]).filter(gid => gid && gid !== groupId && gid !== 'away')
      )];
      setCompanionGroupIds(awayGroupIds);
      setLiveTeamIds(liveTeams);

      // Merge local + away players + scores
      const mergedPlayers = [...localPlayers, ...awayPlayers];
      const mergedScores = {};
      mergedPlayers.forEach(p => {
        mergedScores[p.player_id] = {};
        if (p.hole_scores) {
          Object.entries(p.hole_scores).forEach(([h, g]) => {
            if (g != null) mergedScores[p.player_id][Number(h)] = g;
          });
        }
      });

      // Sort: caller's team first, then by team_id, then by player_name
      const myTeamId = mergedPlayers.find(p => p.player_id === player?.id)?.team_id ?? null;
      mergedPlayers.sort((a, b) => {
        if (myTeamId) {
          const aMine = a.team_id === myTeamId ? 0 : 1;
          const bMine = b.team_id === myTeamId ? 0 : 1;
          if (aMine !== bMine) return aMine - bMine;
        }
        if (a.team_id !== b.team_id) return (a.team_id ?? '').localeCompare(b.team_id ?? '');
        return a.player_name.localeCompare(b.player_name);
      });

      // Overlay any locally-queued (not yet synced) scores so a reload triggered
      // by a realtime event or navigation doesn't make an unsynced entry appear
      // to vanish from the UI while it's still waiting to flush.
      Object.values(queueRef.current).forEach(entry => {
        if (!mergedScores[entry.playerId]) mergedScores[entry.playerId] = {};
        mergedScores[entry.playerId][entry.hole] = entry.gross;
      });

      setPlayerGroupMap(pgMap);
      setPlayers(mergedPlayers);
      setScores(mergedScores);

      // ── Fetch course holes ──────────────────────────────────────────────────
      if (mergedPlayers.length > 0) {
        let courseId = null;
        if (groupRow && roundRow) {
          setRoundDate(roundRow?.date ?? null);
          const { data: tCourseRow } = await supabase
            .from('tournaments')
            .select('course_id')
            .eq('id', groupRow.tournament_id)
            .single();
          courseId = roundRow?.course_id ?? tCourseRow?.course_id ?? null;
        }
        setScorecardCourseId(courseId);

        if (courseId) {
          const { data: courseRow } = await supabase
            .from('courses')
            .select('name')
            .eq('id', courseId)
            .single();
          if (courseRow?.name) setCourseName(courseRow.name);
        }

        if (courseId) {
          const primaryTeeId = mergedPlayers.find(p => p.tee_id)?.tee_id;
          let teeId = primaryTeeId;
          if (!teeId) {
            const { data: tees } = await supabase.rpc('get_course_tees', { p_course_id: courseId });
            teeId = tees?.[0]?.id;
          }
          if (teeId) {
            const { data: holes } = await supabase.rpc('get_course_holes', { p_course_id: courseId, p_tee_id: teeId });
            setCourseHoles(holes ?? []);
          }
        }
      }
    } catch (err) {
      setError(err.message ?? 'Failed to load scorecard');
    } finally {
      setLoading(false);
    }
  }, [groupId, player?.id, isAdmin, adminModeEnabled]);

  useEffect(() => {
    loadScorecard();
  }, [loadScorecard]);

  // ── Real-time ─────────────────────────────────────────────────────────────────

  useEffect(() => {
    const allIds = [groupId, ...companionGroupIds];
    let channel = supabase.channel(`group-scores-${groupId}`);
    allIds.forEach(gid => {
      channel = channel.on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'tournament_scores',
        filter: `playing_group_id=eq.${gid}`,
      }, () => { loadScorecard(); });
    });
    channel.subscribe();
    return () => supabase.removeChannel(channel);
  }, [groupId, companionGroupIds, loadScorecard]);

  // Periodic refresh of away (different-group) teammates' scores — fallback for
  // when cross-group realtime isn't delivered. Only away players are updated;
  // local in-progress edits are never clobbered.
  const refreshAwayScores = useCallback(async () => {
    if (!roundId || liveTeamIds.length === 0) return;
    try {
      const teamResults = await Promise.all(
        liveTeamIds.map(tid =>
          supabase.rpc('get_team_live_scorecard', { p_team_id: tid, p_round_id: roundId })
        )
      );
      const awayUpdates = {};
      teamResults.forEach(res => {
        (res.data?.players ?? []).forEach(p => {
          if ((p.playing_group_id ?? 'away') === groupId) return; // skip local (editable) players
          const holeMap = {};
          if (p.hole_scores) {
            Object.entries(p.hole_scores).forEach(([h, g]) => {
              if (g != null) holeMap[Number(h)] = g;
            });
          }
          awayUpdates[p.player_id] = holeMap;
        });
      });
      if (Object.keys(awayUpdates).length > 0) {
        setScores(prev => ({ ...prev, ...awayUpdates }));
      }
    } catch {
      /* best-effort */
    }
  }, [roundId, groupId, liveTeamIds]);

  useEffect(() => {
    if (isSubmitted || liveTeamIds.length === 0) return;
    const hasAway = players.some(p => (playerGroupMap[p.player_id] ?? groupId) !== groupId);
    if (!hasAway) return;
    const id = setInterval(() => { refreshAwayScores(); }, 25000);
    return () => clearInterval(id);
  }, [isSubmitted, liveTeamIds, players, playerGroupMap, groupId, refreshAwayScores]);

  // ── Save a single hole score ─────────────────────────────────────────────────

  const handleSaveScore = useCallback(async (playerId, hole, rawValue) => {
    const gross = parseInt(rawValue, 10);
    if (!rawValue || isNaN(gross) || gross <= 0) return;
    const key = `${playerId}-${hole}`;
    const targetGroupId = playerGroupMap[playerId] ?? groupId;
    const entry = { targetGroupId, playerId, hole, gross };
    setSaving(key);
    try {
      if (!isOnline) {
        await enqueueSave(entry);
        return;
      }
      const { data, error: rpcErr } = await supabase.rpc('upsert_b3o4_hole_score', {
        p_group_id: targetGroupId,
        p_player_id: playerId,
        p_hole: hole,
        p_gross: gross,
      });
      if (rpcErr || !data?.success) throw new Error(data?.message ?? rpcErr?.message ?? 'Save failed');
      // Clear any stale queued entry for this hole now that it's confirmed saved.
      const qKey = `${targetGroupId}:${playerId}:${hole}`;
      if (queueRef.current[qKey]) {
        delete queueRef.current[qKey];
        await persistQueue();
        setPendingSaveCount(Object.keys(queueRef.current).length);
      }
    } catch (err) {
      // Don't drop the score — queue it for automatic retry once connectivity
      // returns, rather than silently losing it on the next reload.
      await enqueueSave(entry);
    } finally {
      setSaving(null);
    }
  }, [groupId, playerGroupMap, isOnline, enqueueSave, persistQueue]);

  const handleScoreChange = useCallback((playerId, hole, value) => {
    setScores(prev => ({
      ...prev,
      [playerId]: { ...(prev[playerId] ?? {}), [hole]: value === '' ? undefined : Number(value) },
    }));
  }, []);

  const adjustScore = useCallback((playerId, hole, par, delta) => {
    setScores(prev => {
      const current = prev[playerId]?.[hole];
      let next;
      if (current == null) {
        next = delta > 0 ? (par ?? 4) : null;
      } else {
        const n = current + delta;
        if (n <= 0) next = null;
        else if (n > 15) next = 15;
        else next = n;
      }
      const updated = {
        ...prev,
        [playerId]: { ...(prev[playerId] ?? {}), [hole]: next ?? undefined },
      };
      if (next != null) {
        handleSaveScore(playerId, hole, String(next));
      }
      return updated;
    });
  }, [handleSaveScore]);

  const openScorePad = useCallback((playerId, hole) => {
    setScorePad({ visible: true, playerId, hole });
  }, []);

  const confirmScorePad = useCallback((strokes) => {
    const { playerId, hole } = scorePad;
    setScorePad({ visible: false, playerId: null, hole: null });
    if (!playerId || hole == null) return;
    const next = strokes > 0 ? Math.min(15, strokes) : null;
    setScores(prev => ({
      ...prev,
      [playerId]: { ...(prev[playerId] ?? {}), [hole]: next ?? undefined },
    }));
    if (next != null) handleSaveScore(playerId, hole, String(next));
  }, [scorePad, handleSaveScore]);

  // ── Submit ───────────────────────────────────────────────────────────────────

  const handleSubmit = () => {
    Alert.alert(
      'Submit Scorecard',
      'Submit your scorecard? Scores will be locked and cannot be changed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            setSubmitting(true);
            try {
              // Make sure every entered score has actually reached the server
              // before locking the scorecard — otherwise a queued-but-unsynced
              // hole would be silently dropped once submission locks editing.
              await flushQueue();
              if (Object.keys(queueRef.current).length > 0) {
                Alert.alert(
                  'Scores Still Syncing',
                  'Some scores haven\'t synced yet. Check your connection and try again in a moment.'
                );
                return;
              }
              const { data, error: rpcErr } = await supabase.rpc('submit_playing_group', { p_group_id: groupId });
              if (rpcErr || !data?.success) throw new Error(data?.message ?? rpcErr?.message ?? 'Submit failed');
              setIsSubmitted(true);
              Alert.alert('Submitted!', 'Your scorecard has been submitted.');
            } catch (err) {
              Alert.alert('Submit Error', err.message ?? 'Failed to submit');
            } finally {
              setSubmitting(false);
            }
          },
        },
      ]
    );
  };

  // ── Derived ──────────────────────────────────────────────────────────────────

  const holeMap = useMemo(() => {
    const m = {};
    courseHoles.forEach(h => { m[h.hole_number] = h; });
    return m;
  }, [courseHoles]);

  // Upcoming sessions are view-only until the round's date; admins in admin mode
  // are exempt. Editable on the session date and after. (Server trigger enforces.)
  const canAdminEdit = isAdmin && adminModeEnabled;
  const sessionLocked = !!roundDate && !canAdminEdit && isDateInFuture(roundDate);
  const canEdit = !isSubmitted && !sessionLocked && (callerInGroup || canAdminEdit);

  // Away = teammate playing in a different group; read-only here (they enter
  // their own scores on their own group's card).
  const isPlayerAway = useCallback(
    (pid) => (playerGroupMap[pid] ?? groupId) !== groupId,
    [playerGroupMap, groupId]
  );

  // Best-net per team per hole (keyed by team_id)
  const bestNetByTeam = useMemo(() => {
    const result = {};
    players.forEach(p => {
      if (!p.team_id) return;
      const ch = courseHandicap(p, tournamentScoringType === 'best_ball_2');
      courseHoles.forEach(hole => {
        const gross = scores[p.player_id]?.[hole.hole_number];
        if (gross == null) return;
        const net = netScore(gross, ch, hole.stroke_index);
        if (!result[p.team_id]) result[p.team_id] = {};
        const prev = result[p.team_id][hole.hole_number];
        result[p.team_id][hole.hole_number] = prev == null ? net : Math.min(prev, net);
      });
    });
    return result;
  }, [players, scores, courseHoles, tournamentScoringType]);

  // Ordered unique team ids
  const teamIds = useMemo(() => {
    const seen = new Set();
    const ids = [];
    players.forEach(p => { if (p.team_id && !seen.has(p.team_id)) { seen.add(p.team_id); ids.push(p.team_id); } });
    return ids;
  }, [players]);

  const teamNameById = useMemo(() => {
    const m = {};
    players.forEach(p => { if (p.team_id) m[p.team_id] = p.team_name ?? 'Team'; });
    return m;
  }, [players]);

  // Running stats for the logged-in player's team (drives the top-of-screen center display)
  const myTeamId = useMemo(
    () => players.find(p => p.player_id === player?.id)?.team_id ?? null,
    [players, player?.id]
  );
  const myTeamStats = useMemo(() => {
    if (!myTeamId) return null;
    const teamHoles = bestNetByTeam[myTeamId] ?? {};
    let net = 0, par = 0, thru = 0;
    for (const h of courseHoles) {
      const v = teamHoles[h.hole_number];
      if (v != null) {
        net += v;
        par += h.par ?? 0;
        thru += 1;
      }
    }
    if (thru === 0) return { teamName: teamNameById[myTeamId], thru: 0, toPar: null, net: 0 };
    return { teamName: teamNameById[myTeamId], thru, toPar: net - par, net };
  }, [myTeamId, bestNetByTeam, courseHoles, teamNameById]);

  // Only allow submit when every local (non-away) player has a score for each hole.
  // Away teammates enter their own scores in their own group; we never block on them.
  const canSubmit = useMemo(() => {
    if (isSubmitted || players.length === 0 || courseHoles.length === 0) return false;
    return players.every(p => {
      const away = (playerGroupMap[p.player_id] ?? groupId) !== groupId;
      if (away) return true;
      return courseHoles.every(h => scores[p.player_id]?.[h.hole_number] != null);
    });
  }, [isSubmitted, players, courseHoles, scores, playerGroupMap, groupId]);

  // ── Render guards ─────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <LoadingSpinner text="Loading scorecard..." color={colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.errorText}>{error}</Text>
        <TouchableOpacity style={styles.retryBtn} onPress={() => { setLoading(true); loadScorecard(); }}>
          <Text style={styles.retryBtnText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentHole = courseHoles[holeIndex];
  const totalHoles = courseHoles.length || 9;

  // ── Portrait: hole-by-hole view ───────────────────────────────────────────────

  const renderPortrait = () => {
    if (!currentHole) return null;
    const holeNum = currentHole.hole_number;
    const isCompact = players.length >= 4;

    return (
      <ScrollView style={styles.scorecard} contentContainerStyle={{ paddingBottom: insets.bottom + 140 }}>
        <HoleDistanceStrip
          courseId={scorecardCourseId}
          holeNumber={holeNum}
          onPress={() => navigation.navigate('HoleMap', { courseId: scorecardCourseId, holeNumber: holeNum })}
        />
        {/* Green hole header bar */}
        <View style={styles.holeHeaderBar}>
          <View>
            <Text style={styles.holeHeaderNumber}>Hole {holeNum}</Text>
            <Text style={styles.holeHeaderPar}>Par {currentHole.par}</Text>
          </View>
          {tournamentId && (
            <TouchableOpacity
              onPress={() => navigation.push('TournamentDetails', { tournamentId, tournamentName, initialTab: 'leaderboard', fromScorecard: true })}
              style={styles.leaderboardPill}
              accessibilityRole="button"
              accessibilityLabel="View tournament leaderboard"
            >
              <Text style={styles.leaderboardPillText}>🏆 Leaderboard</Text>
            </TouchableOpacity>
          )}
          <View style={styles.holeHeaderDetails}>
            <Text style={styles.holeHeaderDistance}>
              {(currentHole.yardage ?? currentHole.distance) ? `${currentHole.yardage ?? currentHole.distance} yds` : ''}
            </Text>
            <Text style={styles.holeHeaderStroke}>SI: {currentHole.stroke_index}</Text>
          </View>
        </View>

        {/* Course context line — round + course (tournament title sits above the tabs). */}
        {(courseName || roundName) && (
          <View style={styles.contextBar}>
            <Text style={styles.contextText} numberOfLines={1}>
              {[roundName, courseName].filter(Boolean).join(' · ')}
            </Text>
          </View>
        )}

        {/* Hole progress dots */}
        {courseHoles.length > 1 && (
          <View style={styles.holeProgress}>
            {courseHoles.map(h => {
              const complete = players.length > 0 && players.every(
                p => scores[p.player_id]?.[h.hole_number] != null
              );
              const isCurrent = h.hole_number === holeNum;
              return (
                <View
                  key={h.hole_number}
                  style={[
                    styles.holeDot,
                    complete && styles.holeDotComplete,
                    isCurrent && styles.holeDotCurrent,
                  ]}
                />
              );
            })}
          </View>
        )}

        {/* Top navigation with team running net center */}
        <View style={[styles.navRow, { marginTop: 0, paddingHorizontal: Spacing.md, marginBottom: Spacing.sm }]}>
          <TouchableOpacity
            style={[styles.navBtn, holeIndex === 0 && { opacity: 0.4 }]}
            onPress={() => setHoleIndex(i => Math.max(0, i - 1))}
            disabled={holeIndex === 0}
          >
            <Text style={styles.navBtnText}>← Prev</Text>
          </TouchableOpacity>
          <View style={styles.navCenter}>
            <Text style={styles.navCenterText}>{holeIndex + 1} / {totalHoles}</Text>
            <Text style={styles.navCenterLabel}>Hole</Text>
          </View>
          <TouchableOpacity
            style={[styles.navBtn, holeIndex === totalHoles - 1 && { opacity: 0.4 }]}
            onPress={() => setHoleIndex(i => Math.min(totalHoles - 1, i + 1))}
            disabled={holeIndex === totalHoles - 1}
          >
            <Text style={styles.navBtnText}>Next →</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.holeCard}>
          {/* Players — grouped by team */}
          {(() => {
            const teams = [];
            const seen = new Set();
            players.forEach(p => {
              const tid = p.team_id ?? '__none';
              if (!seen.has(tid)) {
                seen.add(tid);
                teams.push({
                  teamId: tid,
                  teamName: p.team_name ?? `Team ${tid}`,
                  members: players.filter(x => (x.team_id ?? '__none') === tid),
                });
              }
            });
            return teams.map(team => (
              <View key={team.teamId}>
                {/* Team header */}
                {team.members.length > 1 && (
                  <View style={styles.teamHeader}>
                    <View style={styles.teamHeaderBar} />
                    <Text style={styles.teamHeaderText} numberOfLines={1}>
                      {team.teamName} — {team.members.map(m => m.player_name).join(' + ')}
                    </Text>
                  </View>
                )}
                {team.members.map(p => {
                  const ch = courseHandicap(p, tournamentScoringType === 'best_ball_2');
                  const strokes = strokesOnHole(ch, currentHole.stroke_index);
                  const gross = scores[p.player_id]?.[holeNum];
                  const net = gross != null ? netScore(gross, ch, currentHole.stroke_index) : null;
                  const teamBest = p.team_id ? bestNetByTeam[p.team_id]?.[holeNum] : null;
                  const isCounting = net != null && teamBest != null && net === teamBest;
                  const saveKey = `${p.player_id}-${holeNum}`;
                  const isSaving = saving === saveKey;
                  const playerAway = isPlayerAway(p.player_id);
                  const canEditPlayer = canEdit && !playerAway;

                  return (
                    <View
                      key={p.player_id}
                      style={[styles.playerCard, isCompact && styles.playerCardCompact, isCounting && styles.playerCardCounting]}
                    >
                      <View style={styles.playerNameRow}>
                        <TeeBadge teeName={comboTeeSources[p.tee_id]?.[holeNum] ?? p.tee_name} size="small" />
                        <Text style={styles.playerCardName}>{p.player_name}</Text>
                        {playerAway && (
                          <View style={styles.awayChip}>
                            <Text style={styles.awayChipText}>Away</Text>
                          </View>
                        )}
                        {strokes > 0 && (
                          <View style={styles.strokeChip}>
                            <Text style={styles.strokeChipText}>+{strokes}</Text>
                          </View>
                        )}
                      </View>
                      <Text style={[styles.playerCardSub, isCompact && styles.playerCardSubCompact]}>HCP: {ch ?? '?'}</Text>
                      <View style={styles.scoreRow}>
                        {canEditPlayer && (
                          <TouchableOpacity
                            style={[styles.stepperButton, isCompact && styles.stepperButtonCompact, (gross == null || gross <= 0) && styles.stepperButtonDisabled]}
                            onPress={() => adjustScore(p.player_id, holeNum, currentHole.par, -1)}
                            disabled={!canEditPlayer || gross == null || gross <= 0 || isSaving}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityLabel={`Decrease score for ${p.player_name}`}
                          >
                            <Text style={[styles.stepperButtonText, isCompact && styles.stepperButtonTextCompact]}>−</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.scoreCenter}
                          onPress={canEditPlayer ? () => openScorePad(p.player_id, holeNum) : undefined}
                          disabled={!canEditPlayer || isSaving}
                          accessibilityLabel={gross ? `Score ${gross}, tap to edit` : `No score, tap to enter for ${p.player_name}`}
                        >
                          {gross != null && gross > 0 ? (
                            <GrossScore
                              score={gross}
                              par={currentHole.par}
                              size={isCompact ? 36 : 44}
                              textStyle={{ fontSize: isCompact ? 22 : 26, fontWeight: '700', lineHeight: isCompact ? 24 : 28, textAlign: 'center' }}
                            />
                          ) : (
                            <Text style={[styles.noScoreBig, isCompact && styles.noScoreBigCompact]}>—</Text>
                          )}
                          {isSaving && <ActivityIndicator size="small" color={colors.primary} />}
                        </TouchableOpacity>
                        {canEditPlayer && (
                          <TouchableOpacity
                            style={[styles.stepperButton, isCompact && styles.stepperButtonCompact, gross != null && gross >= 15 && styles.stepperButtonDisabled]}
                            onPress={() => adjustScore(p.player_id, holeNum, currentHole.par, +1)}
                            disabled={!canEditPlayer || (gross != null && gross >= 15) || isSaving}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityLabel={`Increase score for ${p.player_name}`}
                          >
                            <Text style={[styles.stepperButtonText, isCompact && styles.stepperButtonTextCompact]}>+</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      {net != null && (
                        <View style={[styles.scoreFooter, isCompact && styles.scoreFooterCompact]}>
                          <Text style={styles.netLine}>Net: {net}</Text>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ));
          })()}

        </View>

      </ScrollView>
    );
  };

  // ── Landscape: full horizontal scorecard ──────────────────────────────────────

  const renderLandscape = () => {
    const holes = courseHoles;
    if (holes.length === 0) return null;

    // Calculate cell widths using current window dimensions
    const { width: sw, height: sh } = Dimensions.get('window');
    const isActuallyLandscape = sw > sh;
    const usableW = sw - insets.left - insets.right;
    const nameW = 56;
    const totalW = 32;
    // In landscape fit all 18 holes without scrolling if possible; min 22px per cell
    const naturalCellW = Math.floor((usableW - nameW - totalW) / holes.length);
    const cellW = Math.max(22, naturalCellW);

    return (
      <ScrollView style={styles.scorecard} horizontal={false}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ paddingLeft: insets.left, paddingRight: insets.right }}>

            {/* Hole number row */}
            <View style={styles.holeRow}>
              <View style={[styles.nameCell, { width: nameW, height: 22 }]}>
                <Text style={styles.headerCellText}>Hole</Text>
              </View>
              {holes.map(h => (
                <View key={h.hole_number} style={[styles.headerCell, { width: cellW, height: 22 }]}>
                  <Text style={styles.headerCellText}>{h.hole_number}</Text>
                </View>
              ))}
              <View style={[styles.headerCell, { width: totalW, height: 22 }]}>
                <Text style={styles.headerCellText}>Tot</Text>
              </View>
            </View>

            {/* Par / SI row */}
            <View style={styles.holeRow}>
              <View style={[styles.nameCell, { width: nameW, height: 22 }]}>
                <Text style={styles.parText}>Par/SI</Text>
              </View>
              {holes.map(h => (
                <View key={h.hole_number} style={[styles.headerCell, { width: cellW, height: 22 }]}>
                  <View style={{ alignItems: 'center' }}>
                    <Text style={styles.parText}>{h.par}</Text>
                    <Text style={styles.siText}>{h.stroke_index}</Text>
                  </View>
                </View>
              ))}
              <View style={[styles.headerCell, { width: totalW, height: 22 }]}>
                <Text style={styles.parText}>{holes.reduce((s, h) => s + (h.par ?? 0), 0)}</Text>
              </View>
            </View>

            {/* Team best rows */}
            {teamIds.map(teamId => {
              const teamHoles = bestNetByTeam[teamId] ?? {};
              const total = holes.every(h => teamHoles[h.hole_number] != null)
                ? holes.reduce((s, h) => s + (teamHoles[h.hole_number] ?? 0), 0)
                : null;
              // Partial = a teammate is in another group; best ball keeps filling in.
              const teamHasAway = players.some(p => p.team_id === teamId && isPlayerAway(p.player_id));
              return (
                <View key={`team-${teamId}`} style={styles.teamBestRow}>
                  <View style={[styles.nameCell, { width: nameW, height: 26, backgroundColor: '#e3f2fd' }]}>
                    <Text style={[styles.playerName, { color: colors.primary, fontSize: 9 }]} numberOfLines={1}>
                      {teamNameById[teamId]}
                    </Text>
                    <Text style={[styles.playerHcp, { fontSize: 8 }]}>{teamHasAway ? 'Best Net ✈' : 'Best Net'}</Text>
                  </View>
                  {holes.map(h => {
                    const val = teamHoles[h.hole_number];
                    return (
                      <View key={h.hole_number} style={[styles.teamBestCell, { width: cellW, height: 26 }]}>
                        <Text style={styles.teamBestText}>{val != null ? val : '-'}</Text>
                      </View>
                    );
                  })}
                  <View style={[styles.totalCell, { width: totalW, height: 26 }]}>
                    <Text style={[styles.totalText, { color: colors.primary }]}>{total ?? '-'}</Text>
                  </View>
                </View>
              );
            })}

            {/* Player rows */}
            {players.map((p, pIdx) => {
              const ch = courseHandicap(p, tournamentScoringType === 'best_ball_2');
              const canEditPlayer = canEdit && !isPlayerAway(p.player_id);
              let grossTotal = 0, hasAll = true;
              holes.forEach(h => {
                const g = scores[p.player_id]?.[h.hole_number];
                if (g == null) { hasAll = false; } else { grossTotal += g; }
              });

              return (
                <View key={p.player_id} style={[styles.holeRow, { backgroundColor: pIdx % 2 === 0 ? 'transparent' : colors.backgroundSecondary }]}>
                  <View style={[styles.nameCell, { width: nameW, height: 34 }]}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      {p.player_name?.split(' ')[0]}{isPlayerAway(p.player_id) ? ' ✈' : ''}
                    </Text>
                    <Text style={styles.playerHcp}>({ch ?? '?'})</Text>
                  </View>

                  {holes.map(h => {
                    const gross = scores[p.player_id]?.[h.hole_number];
                    const net = gross != null ? netScore(gross, ch, h.stroke_index) : null;
                    const teamBest = p.team_id ? bestNetByTeam[p.team_id]?.[h.hole_number] : null;
                    const isCounting = net != null && teamBest != null && net === teamBest;
                    const saveKey = `${p.player_id}-${h.hole_number}`;
                    const isSaving = saving === saveKey;

                    return (
                      <View key={h.hole_number} style={[styles.scoreCell, { width: cellW, height: 34, backgroundColor: isCounting ? 'rgba(46,125,50,0.10)' : undefined }]}>
                        {canEditPlayer ? (
                          <TextInput
                            style={[
                              styles.scoreInput,
                              { width: cellW - 4 },
                              gross != null && { color: getScoreVsParColor(Number(gross), h.par) ?? undefined },
                            ]}
                            keyboardType="number-pad"
                            value={gross != null ? String(gross) : ''}
                            onChangeText={v => handleScoreChange(p.player_id, h.hole_number, v)}
                            onBlur={() => gross != null && handleSaveScore(p.player_id, h.hole_number, String(gross))}
                            editable={!isSaving}
                          />
                        ) : (
                          <GrossScore score={gross} par={h.par} size={18} textStyle={{ fontSize: 12 }} emptyPlaceholder="-" />
                        )}
                        {net != null && <Text style={styles.netLabel}>{net}</Text>}
                        {isCounting && <View style={styles.countingDot} />}
                      </View>
                    );
                  })}

                  <View style={[styles.totalCell, { width: totalW, height: 34 }]}>
                    <Text style={styles.totalText}>{hasAll ? grossTotal : '-'}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>

        {/* Submit */}
        {canEdit && (
          <TouchableOpacity
            style={[styles.submitBtn, { marginBottom: insets.bottom + Spacing.md }]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting
              ? <ActivityIndicator size="small" color={colors.textOnPrimary} />
              : <Text style={styles.submitBtnText}>Submit Scorecard</Text>
            }
          </TouchableOpacity>
        )}
      </ScrollView>
    );
  };

  // ── Main render ──────────────────────────────────────────────────────────────

  return (
    <View style={[styles.container, { paddingTop: 0 }]}>
      {/* Header */}
      {isLandscape ? (
        <>
          <View style={[styles.headerCompact, { paddingLeft: insets.left + Spacing.sm }]}>
            <Text style={styles.headerTitleCompact} numberOfLines={1}>{tournamentName ?? 'Tournament'}</Text>
            <Text style={styles.headerSubCompact} numberOfLines={1}>
              {roundName ?? ''}{teeTTimeProp ? `  ·  ${formatTeeTime(teeTTimeProp)}` : ''}
            </Text>
            {isSubmitted && <Text style={{ fontSize: Typography.xs, color: colors.success, fontWeight: '700', marginLeft: 4 }}>✅ Submitted</Text>}
          </View>
          {/* View toggle — landscape (Full Scorecard active) */}
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={styles.toggleBtn}
              onPress={() => setIsLandscape(false)}
            >
              <Text style={styles.toggleBtnText}>Hole by Hole</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, styles.toggleBtnActive]}
              onPress={() => setIsLandscape(true)}
            >
              <Text style={[styles.toggleBtnText, styles.toggleBtnTextActive]}>Full Scorecard</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.headerTitle} numberOfLines={1}>{tournamentName ?? 'Tournament'}</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {roundName ?? 'Round'}
              {teeTTimeProp ? `  ·  ${formatTeeTime(teeTTimeProp)}` : ''}
            </Text>
          </View>

          {isSubmitted && (
            <View style={styles.submittedBanner}>
              <Text style={styles.submittedText}>✅ Scorecard Submitted</Text>
            </View>
          )}

          {/* View toggle — portrait (Hole by Hole active) */}
          <View style={styles.toggleRow}>
            <TouchableOpacity
              style={[styles.toggleBtn, styles.toggleBtnActive]}
              onPress={() => setIsLandscape(false)}
            >
              <Text style={[styles.toggleBtnText, styles.toggleBtnTextActive]}>Hole by Hole</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.toggleBtn}
              onPress={() => setIsLandscape(true)}
            >
              <Text style={styles.toggleBtnText}>Full Scorecard</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      {isLandscape ? renderLandscape() : renderPortrait()}

      {pendingSaveCount > 0 && (
        <View style={{ backgroundColor: '#b45309', paddingVertical: 6, paddingHorizontal: Spacing.md, alignItems: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '600', fontSize: 12 }}>
            ⚠️ {pendingSaveCount} score{pendingSaveCount === 1 ? '' : 's'} waiting to sync — keep the app open
          </Text>
        </View>
      )}

      {!isLandscape && canEdit && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.md }]}>
          <TouchableOpacity
            style={[styles.submitBtn, !canSubmit && styles.submitBtnDisabled]}
            onPress={handleSubmit}
            disabled={submitting || !canSubmit}
          >
            {submitting
              ? <ActivityIndicator size="small" color={colors.textOnPrimary} />
              : <Text style={styles.submitBtnText}>{canSubmit ? 'Submit Scorecard' : 'Enter all scores to submit'}</Text>
            }
          </TouchableOpacity>
        </View>
      )}

      <ScorePad
        visible={scorePad.visible}
        initialValue={scorePad.playerId && scorePad.hole != null ? scores[scorePad.playerId]?.[scorePad.hole] ?? null : null}
        onConfirm={confirmScorePad}
        onCancel={() => setScorePad({ visible: false, playerId: null, hole: null })}
      />
    </View>
  );
}
