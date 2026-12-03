import React, { useState, useEffect, useMemo } from 'react';
import { useNavigation } from '@react-navigation/native';
import { formatPlayerName } from '../utils/playerNameUtils';
import { useTheme } from '../contexts/ThemeContext';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { Platform, ToastAndroid } from 'react-native';
import { Vibration } from 'react-native';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { VerticalHoleView } from '../components/golf/VerticalHoleView';
import HoleDistanceStrip from '../components/golf/HoleDistanceStrip';
import { HorizontalScorecardView } from '../components/golf/HorizontalScorecardView';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EnhancedButton from '../components/ui/EnhancedButton';
import { useAuth } from '../contexts/AuthContext';
import ScorecardPhoto from '../components/golf/ScorecardPhoto';
const { computeMatchResult, buildFinishTotals, holeAdvanceAction, HOLE_ADVANCE_DELAY_MS } = require('../utils/scoringUtils');
import { useSeasonScoring } from '../hooks/useSeasonScoring';

const makeStyles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.backgroundSecondary,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.backgroundSecondary,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: colors.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: colors.cardBackground,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingTop: 10,
  },
  closeButton: {
    padding: 8,
  },
  closeButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  matchTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    marginHorizontal: 16,
  },
  saveButton: {
    padding: 8,
  },
  saveButtonText: {
    fontSize: 16,
    color: '#007AFF',
    fontWeight: '600',
  },
  bottomActions: {
    padding: 16,
    backgroundColor: colors.cardBackground,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  finishButton: {
    backgroundColor: '#34C759',
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 8,
    alignItems: 'center',
  },
  finishButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: '600',
  },
  confirmTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
  },
  confirmRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  confirmButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#2563eb',
    alignItems: 'center',
  },
  confirmButtonDone: {
    backgroundColor: '#22c55e',
    borderColor: '#22c55e',
  },
  confirmButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  confirmButtonTextDone: {
    color: 'white',
  },
  finishButtonSecondary: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  finishButtonSecondaryText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  markAbsentButton: {
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#f97316',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  markAbsentButtonText: {
    color: '#c2410c',
    fontSize: 15,
    fontWeight: '600',
  },
  markAbsentHint: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
  },
});

// Full-handicap per-hole stroke allocation (net best ball uses each player's
// full course handicap, not the head-to-head differential). strokeIndexes is in
// hole order; returns { positionalHole(1-based) → strokes }.
const fullHandicapStrokes = (hcp, strokeIndexes) => {
  const counts = {};
  if (!hcp || hcp <= 0) return counts;
  const order = strokeIndexes
    .map((si, idx) => ({ hole: idx + 1, si: si || 99 }))
    .sort((a, b) => a.si - b.si);
  for (let i = 0; i < Math.min(9, hcp) && i < order.length; i++) counts[order[i].hole] = 1;
  if (hcp > 9) {
    for (let i = 0; i < Math.min(9, hcp - 9) && i < order.length; i++) {
      counts[order[i].hole] = (counts[order[i].hole] || 0) + 1;
    }
  }
  return counts;
};

const ScoringScreen = ({ match, onClose, readOnly = false }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation();
  const { user, player, isAdmin, adminModeEnabled, isLinked } = useAuth();
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  const [scores, setScores] = useState([]);
  const [holes, setHoles] = useState([]);
  const [players, setPlayers] = useState([]);
  // Combo-tee per-hole tee box: { [teeId]: { [holeNumber]: sourceTeeName } }.
  const [comboTeeSources, setComboTeeSources] = useState({});
  const [matchInfo, setMatchInfo] = useState(match);
  const [scoringSeasonId, setScoringSeasonId] = useState(match?.season_id || null);
  const scoring = useSeasonScoring(scoringSeasonId);
  const [isLoading, setIsLoading] = useState(true);
  // Resolved in loadMatchData from the DB so continuing a best-ball match from
  // the normal match flow (which doesn't pass is_best_ball) still loads 4 players.
  const [isBestBall, setIsBestBall] = useState(!!(match?.is_best_ball));
  // Map playerId → player_match row id, and playerId → home-side? (p_hole vs o_hole)
  // for best-ball save routing (6-row model: player_id=home, opponent_id=away).
  const playerMatchIdMapRef = React.useRef(new Map());
  const playerSideMapRef = React.useRef(new Map());
  const bestBallMatchIdRef = React.useRef(null); // real matches.id for best-ball finalize
  const [isSaving, setIsSaving] = useState(false);
  // Confirm scorecard state — mirrors web playerConfirmed / opponentConfirmed
  const [playerConfirmed, setPlayerConfirmed] = useState(false);
  const [opponentConfirmed, setOpponentConfirmed] = useState(false);
  const [playerAbsent, setPlayerAbsent] = useState(false);
  const [opponentAbsent, setOpponentAbsent] = useState(false);
  const [scorecardImageUrl, setScorecardImageUrl] = useState(match?.scorecard_image_url || null);
  const [isLandscape, setIsLandscape] = useState(false);
  const [currentOrientation, setCurrentOrientation] = useState('portrait');
  const [screenData, setScreenData] = useState(Dimensions.get('window'));
  // Debounce state — one timer and one pending-args slot per hole key so that
  // editing hole 3 then hole 5 within 400ms doesn't silently drop hole 3.
  const [photoModalVisible, setPhotoModalVisible] = useState(false);
  const saveTimersRef = React.useRef(new Map());   // holeKey → timer id
  const advanceTimerRef = React.useRef(null);       // pending auto-advance: { timer, holeIndex }
  const pendingSavesRef = React.useRef(new Map()); // holeKey → {holeNumber,playerId,strokes,isPlayer}
  // Offline queue state
  const [isOnline, setIsOnline] = useState(true);
  const queueRef = React.useRef([]); // in-memory queue
  const queueKey = React.useRef(null);
  const connectivityIntervalRef = React.useRef(null);
  // UI indicator state
  const [queuedKeys, setQueuedKeys] = useState([]); // ["hole-player"]
  const [savedKeys, setSavedKeys] = useState([]);   // transient ["hole-player"]
  const savedTimeoutsRef = React.useRef(new Map());
  const rowPlayerIdRef = React.useRef(match?.player_id || null);
  const rowOpponentIdRef = React.useRef(match?.opponent_id || null);

  // Permission logic - same as web app
  const canEditScores = React.useMemo(() => {
    if (!match || !user) return false;
    
    // Use admin mode toggle instead of just admin role
    const isAdminWithMode = isAdmin && adminModeEnabled;
    const isPlayerInMatch = isLinked && player?.id && 
      (match.player_id === player.id || match.opponent_id === player.id);
    
    const statusString = match.status?.toLowerCase();
    const isMatchCompleted = statusString === 'completed' || readOnly;

    // Admins can always edit (even completed matches) unless readOnly is explicitly set
    // Players can only edit if match is not completed and not in readOnly mode
    if (isAdminWithMode && !readOnly) return true;

    return !!(isPlayerInMatch) && !isMatchCompleted && !readOnly;
  }, [match, user, isAdmin, adminModeEnabled, isLinked, player?.id, readOnly]);
  const keyFor = (holeNumber, playerId) => `${holeNumber}-${playerId}`;
  const updateQueuedKeysState = () => {
    const unique = Array.from(new Set(queueRef.current.map(q => keyFor(q.holeNumber, q.playerId))));
    setQueuedKeys(unique);
  };

  const isDbPlayerSide = (playerId) => {
    // Best-ball (6-row model): a home-side player saves to p_hole (true), an
    // away-side player saves to o_hole (false) of their position row.
    if (isBestBall) return playerSideMapRef.current.get(playerId) ?? true;
    const rowPlayerId = rowPlayerIdRef.current || match?.player_id || null;
    return !!playerId && !!rowPlayerId && playerId === rowPlayerId;
  };

  // scores table uses positional columns 1-9; back nine course holes 10-18 must be offset.
  const toPositionalHole = (holeNum) => matchInfo?.nine_played === 'back' ? holeNum - 9 : holeNum;

  // Best-ball pair partner lookup: given a position and pairing set, return the
  // partner position. Set 1: (1&6)(2&5)(3&4). Set 2: (1&4)(2&5)(3&6).
  const bestBallPartnerPosition = (position, pairingSet) => {
    const pairs = pairingSet === 2
      ? { 1: 4, 4: 1, 2: 5, 5: 2, 3: 6, 6: 3 }
      : { 1: 6, 6: 1, 2: 5, 5: 2, 3: 4, 4: 3 };
    return pairs[position] || null;
  };

  // Orientation detection using Dimensions with proper change detection
  useEffect(() => {
    const updateOrientation = ({ window }) => {
      const newIsLandscape = window.width > window.height;
      setIsLandscape((previousIsLandscape) => {
        // Only update if there's actually a change
        if (newIsLandscape === previousIsLandscape) {
          return previousIsLandscape;
        }

        setCurrentOrientation(newIsLandscape ? 'landscape' : 'portrait');
        return newIsLandscape;
      });
    };
    
    // Set initial orientation
    const initialWindow = Dimensions.get('window');
    const initialIsLandscape = initialWindow.width > initialWindow.height;
    setIsLandscape(initialIsLandscape);
    setCurrentOrientation(initialIsLandscape ? 'landscape' : 'portrait');
    
    // Listen for dimension changes
    const subscription = Dimensions.addEventListener('change', updateOrientation);
    
    // Cleanup
    return () => {
      subscription?.remove();
    };
  }, []);

  // Load match data
  useEffect(() => {
    loadMatchData();
  }, [match]);

  useEffect(() => {
    rowPlayerIdRef.current = match?.player_id || null;
    rowOpponentIdRef.current = match?.opponent_id || null;
  }, [match?.id, match?.player_id, match?.opponent_id]);

  // For any player on a combo tee (name contains '/'), fetch which tee box each
  // hole plays from so the hole-by-hole badge can show the current hole's tee.
  useEffect(() => {
    const comboTeeIds = [...new Set(
      players.filter(p => p.teeId && (p.teeName || '').includes('/')).map(p => p.teeId)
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

  // Fallback: fetch scorecard image URL if not already on the match object
  // (e.g. when navigating from TeamResultsScreen which builds match manually)
  useEffect(() => {
    if (!match?.id || match?.scorecard_image_url) return;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('player_matches')
          .select('scorecard_image_url')
          .eq('id', match.id)
          .single();
        if (!error && data?.scorecard_image_url) {
          setScorecardImageUrl(data.scorecard_image_url);
        }
      } catch {}
    })();
  }, [match?.id]);

  // Initialize queue key for this match and load any persisted queue
  useEffect(() => {
    queueKey.current = `scoreQueue:${match?.id || 'unknown'}`;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(queueKey.current);
        queueRef.current = raw ? JSON.parse(raw) : [];
      } catch {
        queueRef.current = queueRef.current || [];
      }
      updateQueuedKeysState();
    })();
  }, [match?.id]);

  // Connectivity polling and auto-flush
  useEffect(() => {
    let mounted = true;
    const startPolling = async () => {
      const poll = async () => {
        try {
          const state = await Network.getNetworkStateAsync();
          const online = !!(state?.isConnected && state?.isInternetReachable !== false);
          if (mounted) setIsOnline(online);
          if (online && queueRef.current.length > 0) {
            await flushQueue();
          }
        } catch {}
      };
      // immediate check and then interval
      poll();
      connectivityIntervalRef.current = setInterval(poll, 5000);
    };
    startPolling();
    return () => {
      mounted = false;
      if (connectivityIntervalRef.current) clearInterval(connectivityIntervalRef.current);
    };
  }, [matchInfo?.nine_played]);

  const persistQueue = async () => {
    try {
      await AsyncStorage.setItem(queueKey.current, JSON.stringify(queueRef.current));
    } catch {}
  };

  const enqueueSave = async (entry) => {
    queueRef.current.push({ ...entry, ts: Date.now() });
    await persistQueue();
    updateQueuedKeysState();
  };

  const flushQueue = async () => {
    if (!queueRef.current.length) return;
    try {
      const pending = [...queueRef.current];
      const remaining = [];
      for (const item of pending) {
        try {
          const { p_hole_number, p_score, p_is_player } = {
            p_hole_number: toPositionalHole(item.holeNumber),
            p_score: item.strokes,
            p_is_player: item.isPlayer,
          };
          const { error } = await supabase.rpc('update_player_score', {
            p_player_match_id: item.pmId || match.id,
            p_hole_number,
            p_score,
            p_is_player,
          });
          if (error) throw error;
        } catch (e) {
          // keep in queue if still failing
          remaining.push(item);
        }
      }
      queueRef.current = remaining;
      await persistQueue();
      updateQueuedKeysState();
      if (remaining.length === 0 && Platform.OS === 'android') {
        ToastAndroid.show('Queued scores synced', ToastAndroid.SHORT);
      }
    } catch {
      // leave queue as-is
    }
  };

  const loadMatchData = async () => {
    try {
      setIsLoading(true);

      const effectiveReadOnly = readOnly || match?.readOnly || false;

      // Ensure we have full match data with course_id
      let effectiveMatch = match;

      // Resolve best-ball + the real match id + pairing set from the DB. The
      // route only carries is_best_ball/pairing_set when opened from BestBallCard;
      // continuing from the normal match flow doesn't, so resolve it here.
      let resolvedBestBall = !!(match?.is_best_ball);
      let realMatchId = match?.match_id || null;
      let resolvedPairingSet = match?.pairing_set || null;
      try {
        if (match?.id) {
          const { data: pmMeta } = await supabase
            .from('player_matches').select('match_id').eq('id', match.id).single();
          if (pmMeta?.match_id) {
            realMatchId = pmMeta.match_id;
            const { data: mMeta } = await supabase
              .from('matches').select('is_best_ball, week_number, season_id').eq('id', pmMeta.match_id).single();
            if (mMeta?.season_id) setScoringSeasonId(mMeta.season_id);
            if (mMeta?.is_best_ball) {
              resolvedBestBall = true;
              if (!resolvedPairingSet) {
                const { data: seasonRow } = await supabase
                  .from('seasons').select('playoff_start_week').eq('id', mMeta.season_id).single();
                resolvedPairingSet = (seasonRow?.playoff_start_week != null && mMeta.week_number > seasonRow.playoff_start_week) ? 2 : 1;
              }
            }
          }
        }
      } catch (e) {
        console.warn('[ScoringScreen] best-ball meta resolve failed:', e);
      }
      bestBallMatchIdRef.current = realMatchId;
      if (resolvedBestBall !== isBestBall) setIsBestBall(resolvedBestBall);

      if (!match.course_id && match.id) {
        const { data: fullMatch, error: matchError } = await supabase
          .from('matches')
          .select('id, course_id, course, nine_played, status, week_number, season_id')
          .eq('id', match.id)
          .single();
        if (!matchError && fullMatch) {
          effectiveMatch = { ...match, ...fullMatch };
          setMatchInfo(effectiveMatch);
        } else {
          console.error('[ScoringScreen] Failed to fetch match data:', matchError);
        }
      }

      // Get course holes data using the RPC function
      if (!effectiveMatch.course_id) {
        throw new Error('Match is missing course data. Cannot load scorecard.');
      }

      const { data: courseHoles, error: holesError } = await supabase
        .rpc('get_course_holes', {
          p_course_id: effectiveMatch.course_id,
          p_tee_id: effectiveMatch.tee_id || null
        });
      
      if (holesError) {
        throw holesError;
      }

      if (!courseHoles || courseHoles.length === 0) {
        throw new Error('No hole data found for this course. Cannot load scorecard.');
      }
      
      // Filter to only the 9 holes for this match based on nine_played field
      // Match the web app logic: front 9 (holes 1-9) or back 9 (holes 10-18)
      let filteredHoles = courseHoles;
      if (effectiveMatch.nine_played === 'front') {
        filteredHoles = filteredHoles.filter(h => h.hole_number <= 9);
      } else if (effectiveMatch.nine_played === 'back') {
        filteredHoles = filteredHoles.filter(h => h.hole_number > 9);
      }
      
      // Helper to resolve yardage across possible field names
      const resolveDistanceYards = (h) => {
        const prefer = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
        const d = prefer(h.distance)
          ?? prefer(h.yards)
          ?? prefer(h.yardage)
          ?? prefer(h.tee_distance)
          ?? prefer(h.tee_yards)
          ?? null;
        if (d !== null) return d;
        const meters = prefer(h.meters) ?? prefer(h.meterage) ?? null;
        if (meters !== null) return Math.round(meters * 1.09361);
        return 0;
      };

      // Format holes data for the scorecard components
      const holes = filteredHoles.map(hole => ({
        number: hole.hole_number,
        par: hole.par,
        strokeIndex: hole.stroke_index || hole.handicap || 1,
        distance: resolveDistanceYards(hole)
      }));

      // ── Best-ball mode: load 4 players (you + partner vs opponent 1 + opponent 2) ──
      if (resolvedBestBall) {
        // Fetch all player_matches rows for this match (12 rows: 6 positions × 2 sides)
        const { data: allPM, error: pmError } = await supabase
          .from('player_matches')
          .select(`
            id, player_id, opponent_id, position, nine_played, status,
            player_handicap, opponent_handicap,
            player_tee_id, opponent_tee_id,
            player:players!player_matches_player_id_fkey(id, name, first_name, last_name),
            opponent:players!player_matches_opponent_id_fkey(id, name, first_name, last_name)
          `)
          .eq('match_id', realMatchId || match.match_id || effectiveMatch.id);

        if (pmError) throw pmError;
        if (!allPM || allPM.length === 0) throw new Error('No player_matches found for best-ball match');

        // Determine nine_played from any row (they should all be the same)
        const ninePlayed = allPM[0]?.nine_played || match?.nine_played || 'front';
        effectiveMatch.nine_played = ninePlayed;
        setMatchInfo(effectiveMatch);

        // Fetch tee names
        const teeIds = [...new Set(allPM.flatMap(r => [r.player_tee_id, r.opponent_tee_id]).filter(Boolean))];
        let teeNameMap = {};
        if (teeIds.length > 0) {
          const { data: teeRows } = await supabase.from('tees').select('id, name').in('id', teeIds);
          for (const t of teeRows || []) teeNameMap[t.id] = t.name;
        }

        // 6-row model: one row per position (player_id = HOME → p_hole,
        // opponent_id = AWAY → o_hole). Find the caller's position row; the caller
        // may be on either side.
        const myRow = allPM.find(r => r.player_id === player?.id || r.opponent_id === player?.id);
        if (!myRow) throw new Error('Your player_match row not found in this best-ball match');
        const callerIsHome = myRow.player_id === player?.id;
        const myPosition = myRow.position;
        const pairingSet = resolvedPairingSet || match?.pairing_set || 1;
        const partnerPosition = bestBallPartnerPosition(myPosition, pairingSet);

        // One row per position — the partner's row is simply that position's row.
        const partnerRow = allPM.find(r => r.position === partnerPosition);

        const bbPlayers = [];
        const pmIdMap = new Map();   // playerId → position row id
        const sideMap = new Map();   // playerId → true if home side (p_hole)

        // Add one side (home/away) of a position row as a player.
        const addSide = (row, isHome, fallbackName) => {
          if (!row) return;
          const id = isHome ? row.player_id : row.opponent_id;
          if (!id) return;
          const person = isHome ? row.player : row.opponent;
          const teeId = isHome ? row.player_tee_id : row.opponent_tee_id;
          bbPlayers.push({
            id,
            name: formatPlayerName(person) || fallbackName,
            firstName: person?.first_name ?? null,
            lastName: person?.last_name ?? null,
            handicap: (isHome ? row.player_handicap : row.opponent_handicap) ?? 0,
            teeId: teeId ?? null,
            teeName: teeId ? (teeNameMap[teeId] ?? null) : null,
          });
          pmIdMap.set(id, row.id);
          sideMap.set(id, isHome);
        };

        // Order: [you, partner, your opponent, partner's opponent].
        addSide(myRow, callerIsHome, 'You');
        addSide(partnerRow, callerIsHome, 'Partner');
        addSide(myRow, !callerIsHome, 'Opponent');
        addSide(partnerRow, !callerIsHome, 'Opponent 2');

        playerMatchIdMapRef.current = pmIdMap;
        playerSideMapRef.current = sideMap;

        // Load existing scores: each position row holds home (p_hole) + away (o_hole).
        const bbExistingScores = [];
        const rowsToLoad = [...new Set([myRow.id, partnerRow?.id].filter(Boolean))];
        for (const pmId of rowsToLoad) {
          try {
            const { data: matchScores, error: scoresError } = await supabase
              .rpc('get_player_match_scores', { p_player_match_id: pmId });
            if (!scoresError && matchScores && matchScores.length > 0) {
              const scoreRecord = matchScores[0];
              const rowObj = allPM.find(r => r.id === pmId);
              const homeId = rowObj?.player_id;
              const awayId = rowObj?.opponent_id;
              for (let dbHoleNum = 1; dbHoleNum <= 9; dbHoleNum++) {
                const pScore = scoreRecord[`p_hole${dbHoleNum}`];
                const oScore = scoreRecord[`o_hole${dbHoleNum}`];
                const actualHoleNum = ninePlayed === 'back' ? (dbHoleNum + 9) : dbHoleNum;
                if (pScore && pScore > 0 && homeId) bbExistingScores.push({ hole_number: actualHoleNum, player_id: homeId, gross_score: pScore });
                if (oScore && oScore > 0 && awayId) bbExistingScores.push({ hole_number: actualHoleNum, player_id: awayId, gross_score: oScore });
              }
            }
          } catch (e) {
            console.warn('[ScoringScreen] Best-ball score load failed for pmId:', pmId, e);
          }
        }

        // Initialize scores array
        const bbInitialScores = [];
        holes.forEach(hole => {
          if (!hole) return;
          bbPlayers.forEach(p => {
            const existing = bbExistingScores.find(s => s.hole_number === hole.number && s.player_id === p.id);
            bbInitialScores.push({
              holeNumber: hole.number,
              playerId: p.id,
              strokes: existing?.gross_score || 0,
            });
          });
        });

        setHoles(holes);
        setPlayers(bbPlayers);
        setScores(bbInitialScores);
        setIsLoading(false);
        return; // Skip the normal 2-player flow below
      }

      // ── Normal 2-player mode ──────────────────────────────────────────────────

      // Resolve raw DB row orientation for this player_match row.
      // UI data may be perspective-normalized (player/opponent flipped),
      // but score RPC columns p_hole/o_hole are anchored to DB row orientation.
      // Also fetch latest status and player data to ensure we have complete info
      let playerMatchData = null;
      try {
        const { data: rowData, error: rowError } = await supabase
          .from('player_matches')
          .select(`
            player_id, opponent_id, status,
            player_handicap, opponent_handicap,
            player_confirmed, opponent_confirmed,
            player_absent, opponent_absent,
            player_tee_id, opponent_tee_id,
            player:players!player_matches_player_id_fkey(name, first_name, last_name),
            opponent:players!player_matches_opponent_id_fkey(name, first_name, last_name)
          `)
          .eq('id', match.id)
          .single();
        if (!rowError && rowData) {
          // Fetch tee names separately to avoid RLS issues with FK joins
          const teeIds = [...new Set([rowData.player_tee_id, rowData.opponent_tee_id].filter(Boolean))];
          let teeNameMap = {};
          if (teeIds.length > 0) {
            const { data: teeRows } = await supabase
              .from('tees')
              .select('id, name')
              .in('id', teeIds);
            for (const t of teeRows || []) teeNameMap[t.id] = t.name;
          }
          rowData.player_tee = rowData.player_tee_id ? { name: teeNameMap[rowData.player_tee_id] ?? null } : null;
          rowData.opponent_tee = rowData.opponent_tee_id ? { name: teeNameMap[rowData.opponent_tee_id] ?? null } : null;
          playerMatchData = rowData;
          rowPlayerIdRef.current = rowData.player_id || match.player_id;
          rowOpponentIdRef.current = rowData.opponent_id || match.opponent_id;
          // Update match status from database
          if (rowData.status) {
            match.status = rowData.status;
          }
          // Seed confirmation state from DB so each player sees the other's confirmation
          if (rowData.player_confirmed) setPlayerConfirmed(true);
          if (rowData.opponent_confirmed) setOpponentConfirmed(true);
          if (rowData.player_absent) setPlayerAbsent(true);
          if (rowData.opponent_absent) setOpponentAbsent(true);
        } else if (rowError) {
          console.error('[ScoringScreen] Failed to load player_match data:', rowError);
        }
      } catch (e) {
        console.error('[ScoringScreen] Error loading player_match data:', e);
      }

      const rowPlayerId = rowPlayerIdRef.current || match.player_id;
      const rowOpponentId = rowOpponentIdRef.current || match.opponent_id;
      
      // Set up players from match data (use DB data if available)
      const players = [
        {
          id: rowPlayerId,
          name: formatPlayerName(playerMatchData?.player) || match.player_name || 'You',
          firstName: playerMatchData?.player?.first_name ?? null,
          lastName: playerMatchData?.player?.last_name ?? null,
          handicap: playerMatchData?.player_handicap ?? match.player_handicap ?? 0,
          teeId: playerMatchData?.player_tee_id ?? null,
          teeName: playerMatchData?.player_tee?.name ?? playerMatchData?.tee_name ?? match.tee_name ?? null
        },
        {
          id: rowOpponentId,
          name: formatPlayerName(playerMatchData?.opponent) || match.opponent_name || 'Opponent',
          firstName: playerMatchData?.opponent?.first_name ?? null,
          lastName: playerMatchData?.opponent?.last_name ?? null,
          handicap: playerMatchData?.opponent_handicap ?? match.opponent_handicap ?? 0,
          teeId: playerMatchData?.opponent_tee_id ?? null,
          teeName: playerMatchData?.opponent_tee?.name ?? playerMatchData?.opponent_tee_name ?? match.opponent_tee_name ?? null
        }
      ];
      
      // Get existing scores using get_player_match_scores RPC function (same table as saving)
      const existingScores = [];
      
      // Load scores using mobile RPC pattern (same as TeamResultsScreen)
      try {
        // Primary method: Use get_player_match_scores RPC function (mobile pattern)
        const { data: matchScores, error: scoresError } = await supabase
          .rpc('get_player_match_scores', { p_player_match_id: match.id });
        
        if (scoresError) {
          // Fallback: Direct scores table query
          const { data: directScores, error: directError } = await supabase
            .from('scores')
            .select('hole_number, player_id, gross_score')
            .eq('player_match_id', match.id);
            
          if (!directError && directScores) {
            existingScores.push(...directScores);
          }
        } else if (matchScores && matchScores.length > 0) {
          const scoreRecord = matchScores[0]; // RPC returns array with single pivoted record
          
          // The actual schema uses p_hole1-9 and o_hole1-9 columns
          // For back nine matches, hole 10 maps to p_hole1, hole 11 to p_hole2, etc.
          for (let dbHoleNum = 1; dbHoleNum <= 9; dbHoleNum++) {
            const playerScore = scoreRecord[`p_hole${dbHoleNum}`];
            const opponentScore = scoreRecord[`o_hole${dbHoleNum}`];
            
            // Calculate actual hole number based on nine_played
            const actualHoleNum = match.nine_played === 'back' ? (dbHoleNum + 9) : dbHoleNum;
            
            if (playerScore && playerScore > 0) {
              existingScores.push({
                hole_number: actualHoleNum,
                player_id: rowPlayerId,
                gross_score: playerScore
              });
            }
            
            if (opponentScore && opponentScore > 0) {
              existingScores.push({
                hole_number: actualHoleNum,
                player_id: rowOpponentId,
                gross_score: opponentScore
              });
            }
          }
        } else {
          // Fallback: direct query
          const { data: directScores, error: directError } = await supabase
            .from('scores')
            .select('hole_number, player_id, gross_score')
            .eq('player_match_id', match.id);
            
          if (!directError && directScores) {
            existingScores.push(...directScores);
          }
        }
        
      } catch {}
      // Initialize scores array with existing data or zeros
      const initialScores = [];
      holes.forEach(hole => {
        if (!hole) return; // Guard against undefined holes
        players.forEach(player => {
          const existingScore = existingScores?.find(s =>
            s.hole_number === hole.number && s.player_id === player.id
          );

          const strokes = existingScore?.gross_score || 0;
          initialScores.push({
            holeNumber: hole.number,
            playerId: player.id,
            strokes: strokes
          });
        });
      });
      
      setHoles(holes);
      setPlayers(players);
      setScores(initialScores);
      
    } catch (error) {
      console.error('[ScoringScreen] loadMatchData error:', error);
      console.error('[ScoringScreen] Error details:', {
        message: error?.message,
        stack: error?.stack,
        match: effectiveMatchInfo,
        matchId: effectiveMatchInfo?.id,
        courseId: effectiveMatchInfo?.course_id,
        playerId: effectiveMatchInfo?.player_id,
        opponentId: effectiveMatchInfo?.opponent_id
      });
      Alert.alert('Error', `Failed to load match data: ${error?.message || 'Unknown error'}`);
    } finally {
      setIsLoading(false);
    }
  };

  const isHoleComplete = (holeNumber, entry) => players.every(player => {
    if (playerAbsent && isDbPlayerSide(player.id)) return true;
    if (opponentAbsent && !isDbPlayerSide(player.id)) return true;
    if (entry && entry.playerId === player.id) return entry.strokes > 0;
    const existing = scores.find(s => s.holeNumber === holeNumber && s.playerId === player.id);
    return (existing?.strokes || 0) > 0;
  });

  const handleScoreChange = async (holeNumber, playerId, strokes) => {
    try {
      // Move to the next hole once the current hole is complete and the
      // scorer has stopped adjusting it for a moment.
      if (holeNumber === currentHole?.number && currentHoleIndex < holes.length - 1) {
        const pending = advanceTimerRef.current?.holeIndex === currentHoleIndex;
        const action = holeAdvanceAction({
          wasComplete: isHoleComplete(holeNumber),
          isComplete: isHoleComplete(holeNumber, { playerId, strokes }),
          pending,
        });
        if (action !== 'none') cancelPendingAdvance();
        if (action === 'schedule') {
          const holeIndex = currentHoleIndex;
          advanceTimerRef.current = {
            holeIndex,
            timer: setTimeout(() => {
              advanceTimerRef.current = null;
              setCurrentHoleIndex(i => (i === holeIndex ? i + 1 : i));
            }, HOLE_ADVANCE_DELAY_MS),
          };
        }
      }

      // Update local state immediately for responsive UI
      setScores(prevScores => {
        const newScores = [...prevScores];
        const scoreIndex = newScores.findIndex(
          s => s.holeNumber === holeNumber && s.playerId === playerId
        );
        
        if (scoreIndex >= 0) {
          newScores[scoreIndex] = { holeNumber, playerId, strokes };
        } else {
          newScores.push({ holeNumber, playerId, strokes });
        }
        
        return newScores;
      });

      // Per-hole debounced save. Each (holeNumber, playerId) pair gets its own
      // 400ms timer so editing different holes in quick succession doesn't lose
      // any of them — only repeated edits to the same hole are coalesced.
      const isPlayer = isDbPlayerSide(playerId);
      // In best-ball mode, each player saves to their own player_match row
      const savePmId = isBestBall
        ? (playerMatchIdMapRef.current.get(playerId) || match.id)
        : match.id;
      const k = keyFor(holeNumber, playerId);
      pendingSavesRef.current.set(k, { holeNumber, playerId, strokes, isPlayer, pmId: savePmId });
      if (saveTimersRef.current.has(k)) clearTimeout(saveTimersRef.current.get(k));
      saveTimersRef.current.set(k, setTimeout(async () => {
        saveTimersRef.current.delete(k);
        const args = pendingSavesRef.current.get(k);
        pendingSavesRef.current.delete(k);
        if (!args) return;
        try {
          if (!isOnline) {
            await enqueueSave(args);
            if (Platform.OS === 'android') { ToastAndroid.show('Queued (offline)', ToastAndroid.SHORT); }
            return;
          }
          const { error } = await supabase.rpc('update_player_score', {
            p_player_match_id: args.pmId,
            p_hole_number: toPositionalHole(args.holeNumber),
            p_score: args.strokes,
            p_is_player: args.isPlayer,
          });

          if (error) {
            console.error('[ScoringScreen] update_player_score error:', JSON.stringify(error), { p_player_match_id: args.pmId, holeNumber: args.holeNumber, isPlayer: args.isPlayer });
            await enqueueSave(args);
            if (Platform.OS === 'android') { ToastAndroid.show('Queued (will retry)', ToastAndroid.SHORT); }
          } else {
            try { Vibration.vibrate(10); } catch {}
            if (Platform.OS === 'android') { ToastAndroid.show('Score saved', ToastAndroid.SHORT); }
            setSavedKeys(prev => (prev.includes(k) ? prev : [...prev, k]));
            if (savedTimeoutsRef.current.has(k)) { clearTimeout(savedTimeoutsRef.current.get(k)); }
            const to = setTimeout(() => {
              setSavedKeys(prev => prev.filter(x => x !== k));
              savedTimeoutsRef.current.delete(k);
            }, 2000);
            savedTimeoutsRef.current.set(k, to);
          }
        } catch (e) {
          await enqueueSave(args);
        }
      }, 400));
    } catch {}
  };

  const cancelPendingAdvance = () => {
    if (advanceTimerRef.current) {
      clearTimeout(advanceTimerRef.current.timer);
      advanceTimerRef.current = null;
    }
  };

  // Don't leave an advance timer running after the screen closes.
  useEffect(() => () => cancelPendingAdvance(), []);

  const handleNextHole = () => {
    cancelPendingAdvance();
    if (currentHoleIndex < holes.length - 1) {
      setCurrentHoleIndex(currentHoleIndex + 1);
    }
  };

  const handlePreviousHole = () => {
    cancelPendingAdvance();
    if (currentHoleIndex > 0) {
      setCurrentHoleIndex(currentHoleIndex - 1);
    }
  };

  const handleSaveAndExit = async () => {
    try {
      setIsSaving(true);
      
      // Cancel all pending debounce timers and immediately save every hole that
      // was waiting. Failures fall through to the offline queue below.
      for (const timer of saveTimersRef.current.values()) clearTimeout(timer);
      saveTimersRef.current.clear();
      for (const args of pendingSavesRef.current.values()) {
        if (!args.holeNumber || !args.playerId) continue;
        try {
          await supabase.rpc('update_player_score', {
            p_player_match_id: args.pmId || match.id,
            p_hole_number: toPositionalHole(args.holeNumber),
            p_score: args.strokes,
            p_is_player: args.isPlayer,
          });
        } catch {
          await enqueueSave(args);
        }
      }
      pendingSavesRef.current.clear();

      // Flush offline queue
      await flushQueue();
      
      Alert.alert(
        'Scores Saved',
        'Your scores have been saved successfully.',
        [{ text: 'OK', onPress: onClose }]
      );
      try { Vibration.vibrate(20); } catch {}
      if (Platform.OS === 'android') { ToastAndroid.show('Scores saved', ToastAndroid.SHORT); }
      
    } catch {
      Alert.alert('Error', 'Failed to save scores. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Finish a best-ball match: require every player to have all holes scored,
  // confirm, flush any in-flight saves, then lock in the team result.
  const handleFinishBestBall = () => {
    const playedHoles = holes.filter(h => h);
    const missing = players
      .filter(p => !playedHoles.every(h => {
        const s = scores.find(sc => sc.holeNumber === h.number && sc.playerId === p.id);
        return (s?.strokes || 0) > 0;
      }))
      .map(p => p.name);
    if (missing.length > 0) {
      Alert.alert('Scores incomplete', `Every player needs a score on all ${playedHoles.length} holes. Still missing: ${missing.join(', ')}.`);
      return;
    }
    Alert.alert(
      'Finalize round?',
      'Are you sure you want to finalize this round? This locks in the best-ball result.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Finalize', style: 'destructive', onPress: doFinishBestBall },
      ],
    );
  };

  const doFinishBestBall = async () => {
    try {
      setIsSaving(true);
      // Flush any in-flight debounced saves first.
      for (const timer of saveTimersRef.current.values()) clearTimeout(timer);
      saveTimersRef.current.clear();
      for (const args of pendingSavesRef.current.values()) {
        if (!args.holeNumber || !args.playerId) continue;
        try {
          await supabase.rpc('update_player_score', {
            p_player_match_id: args.pmId || match.id,
            p_hole_number: toPositionalHole(args.holeNumber),
            p_score: args.strokes,
            p_is_player: args.isPlayer,
          });
        } catch {
          await enqueueSave(args);
        }
      }
      pendingSavesRef.current.clear();
      await flushQueue();

      const realMatchId = bestBallMatchIdRef.current || match?.match_id;
      const { error } = await supabase.rpc('finalize_best_ball_match', { p_match_id: realMatchId });
      if (error) throw error;

      try { Vibration.vibrate(20); } catch {}
      Alert.alert('Round finalized', 'Best-ball scores are locked in.', [{ text: 'OK', onPress: onClose }]);
    } catch (err) {
      Alert.alert('Error', err?.message || 'Failed to finalize the round. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Returns a Map<positionalHole (1-9), strokeCount> for the player with the higher handicap.
  // Mirrors the web getStrokeCountsPerHole utility from @saps-golf/core.
  // skipDialog = true when triggered automatically after both players confirm —
  // no need to ask "are you sure?" again.
  const handleFinishRound = (skipDialog = false) => {
    const hasPending = (queueRef.current?.length || 0) > 0;

    const doFinish = async () => {
            try {
              setIsSaving(true);

              // Cancel all pending timers and flush every in-flight score.
              for (const timer of saveTimersRef.current.values()) clearTimeout(timer);
              saveTimersRef.current.clear();
              for (const args of pendingSavesRef.current.values()) {
                if (!args.holeNumber || !args.playerId) continue;
                try {
                  await supabase.rpc('update_player_score', {
                    p_player_match_id: args.pmId || match.id,
                    p_hole_number: toPositionalHole(args.holeNumber),
                    p_score: args.strokes,
                    p_is_player: args.isPlayer,
                  });
                } catch (saveErr) {
                  console.warn('[ScoringScreen] Failed to flush score before completion:', saveErr);
                  await enqueueSave(args);
                }
              }
              pendingSavesRef.current.clear();
              await flushQueue();

              const ninePlayed = match.nine_played || 'front';
              const pHcp = players[0]?.handicap || 0;
              const oHcp = players[1]?.handicap || 0;

              // Build totals + points with absent handling. When both present,
              // this throws on incomplete scores; when one is absent, it sums
              // the present side's gross and locks the 8/0 SAPS split.
              const { playerGross, opponentGross, playerPoints, opponentPoints } = buildFinishTotals({
                holes,
                scores,
                playerId: players[0]?.id,
                opponentId: players[1]?.id,
                playerHcp: pHcp,
                opponentHcp: oHcp,
                ninePlayed,
                playerAbsent,
                opponentAbsent,
              });

              // Save totals and mark completed
              const { data: completeData, error: completeError } = await supabase.rpc('update_player_match_totals', {
                p_player_match_id: match.id,
                p_gross_score: playerGross,
                p_net_score: Math.max(0, playerGross - pHcp),
                p_opponent_gross_score: opponentGross,
                p_opponent_net_score: Math.max(0, opponentGross - oHcp),
                p_points: playerPoints,
                p_opponent_points: opponentPoints,
                p_player_absent: playerAbsent,
                p_opponent_absent: opponentAbsent,
              });

              if (completeError) throw completeError;
              if (completeData && !completeData.success) throw new Error(completeData.error || 'Failed to complete match');

              Alert.alert(
                'Round Complete! 🏁',
                `Match has been completed and scores saved.`,
                [{ text: 'OK', onPress: onClose }]
              );
              try { Vibration.vibrate(20); } catch {}
              if (Platform.OS === 'android') { ToastAndroid.show('Round completed!', ToastAndroid.SHORT); }

            } catch (error) {
              console.error('Error finishing round:', error);
              const msg = error?.message || error?.error || 'Failed to complete the round. Your scores are saved but the match may not be marked as completed.';
              Alert.alert('Error', msg);
            } finally {
              setIsSaving(false);
            }
    };

    if (skipDialog) {
      // Triggered automatically after both players confirmed — no need to ask again
      doFinish();
    } else {
      Alert.alert(
        'Finish Round',
        hasPending
          ? "You have queued scores that haven't synced yet. Finish anyway? They will sync when you're back online."
          : 'Are you sure you want to finish this round? All scores will be saved and the match will be marked as completed.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Finish', onPress: doFinish },
        ]
      );
      try { Vibration.vibrate(15); } catch {}
    }
  };

  // Per-player confirmation — persists to DB via confirm_scorecard RPC so each
  // player sees the other's confirmation on their own device.
  // When both sides are confirmed the RPC auto-calls update_player_match_totals.
  const handleConfirmScorecard = async (side) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const ninePlayed = match.nine_played || 'front';
      const pHcp = players[0]?.handicap || 0;
      const oHcp = players[1]?.handicap || 0;

      // Compute real totals + points to pass through. When this is the second
      // confirmation, confirm_scorecard forwards these to update_player_match_totals
      // and they're written verbatim (unless an absent flag overrides via the
      // 20260526 enforcement migration). The first confirmation discards them.
      let playerGross = 0, opponentGross = 0;
      let playerPoints = 0, opponentPoints = 0;
      try {
        const result = computeMatchResult({
          holes,
          scores,
          playerId: players[0]?.id,
          opponentId: players[1]?.id,
          playerHcp: pHcp,
          opponentHcp: oHcp,
          ninePlayed,
        });
        playerGross = result.playerGross;
        opponentGross = result.opponentGross;
        playerPoints = result.playerPoints;
        opponentPoints = result.opponentPoints;
      } catch (e) {
        // Incomplete scores — only reachable on first confirmation (UI gate
        // requires all 9 holes scored before allowing second confirmation).
        console.warn('[ScoringScreen] Could not compute totals for confirmation:', e?.message);
      }

      const { data, error } = await supabase.rpc('confirm_scorecard', {
        p_player_match_id: match.id,
        p_side: side,
        p_gross_score: playerGross,
        p_net_score: Math.max(0, playerGross - pHcp),
        p_opponent_gross_score: opponentGross,
        p_opponent_net_score: Math.max(0, opponentGross - oHcp),
        p_points: playerPoints,
        p_opponent_points: opponentPoints,
        p_player_absent: playerAbsent,
        p_opponent_absent: opponentAbsent,
      });

      if (error) throw error;
      if (data && !data.success) throw new Error(data.error || 'Failed to confirm scorecard');

      if (side === 'player') setPlayerConfirmed(true);
      if (side === 'opponent') setOpponentConfirmed(true);

      if (data?.match_completed) {
        // Both sides confirmed — match is now complete via the RPC
        Alert.alert(
          'Round Complete! 🏁',
          'Match has been completed and scores saved.',
          [{ text: 'OK', onPress: onClose }]
        );
        try { Vibration.vibrate(20); } catch {}
        if (Platform.OS === 'android') { ToastAndroid.show('Round completed!', ToastAndroid.SHORT); }
      }
    } catch (error) {
      console.error('[ScoringScreen] Error confirming scorecard:', error);
      Alert.alert('Error', error?.message || 'Failed to confirm scorecard. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  // Live best-ball scoring for the pair-match on screen: players[0,1] = your pair,
  // players[2,3] = the opposing pair. Each hole, the lower pair BEST net wins the
  // point (½ tie); +3 to the lower total net once every comparable hole is in.
  // Mirrors get_best_ball_match_result so the running total matches the final.
  // (Declared before the early returns so the hook runs on every render.)
  const bestBallLive = useMemo(() => {
    if (!isBestBall || players.length < 4) return null;
    const vHoles = holes.filter(h => h);
    if (vHoles.length === 0) return null;
    const strokeIndexes = vHoles.map(h => h.strokeIndex);
    const cache = {};
    const strokesFor = (hcp) => (cache[hcp] || (cache[hcp] = fullHandicapStrokes(hcp, strokeIndexes)));
    const netOf = (p, i) => {
      const s = scores.find(sc => sc.holeNumber === vHoles[i].number && sc.playerId === p.id);
      const g = s?.strokes || 0;
      if (g <= 0) return null;
      return g - (strokesFor(p.handicap ?? 0)[i + 1] || 0);
    };
    let yourHolePts = 0, theirHolePts = 0, yourNetTot = 0, theirNetTot = 0, compared = 0;
    const perHole = [];
    vHoles.forEach((h, i) => {
      const ys = [netOf(players[0], i), netOf(players[1], i)].filter(n => n != null);
      const ts = [netOf(players[2], i), netOf(players[3], i)].filter(n => n != null);
      const yBest = ys.length ? Math.min(...ys) : null;
      const tBest = ts.length ? Math.min(...ts) : null;
      let yp = 0, tp = 0;
      if (yBest != null && tBest != null) {
        compared += 1; yourNetTot += yBest; theirNetTot += tBest;
        if (yBest < tBest) yp = 1; else if (tBest < yBest) tp = 1; else { yp = 0.5; tp = 0.5; }
        yourHolePts += yp; theirHolePts += tp;
      }
      perHole.push({ holeNumber: h.number, yBest, tBest, yourPoints: yp, theirPoints: tp });
    });
    const roundComplete = compared > 0 && compared === vHoles.length;
    let bonusY = 0, bonusT = 0;
    if (roundComplete) {
      if (yourNetTot < theirNetTot) bonusY = 3;
      else if (theirNetTot < yourNetTot) bonusT = 3;
      else { bonusY = 1.5; bonusT = 1.5; }
    }
    // Per-player full-handicap strokes keyed by course hole number, for the
    // stroke badges (+1/+2) and net on each player row.
    const strokesByPlayer = {};
    players.slice(0, 4).forEach(p => {
      const sm = strokesFor(p.handicap ?? 0);
      const byHole = {};
      vHoles.forEach((h, i) => { byHole[h.number] = sm[i + 1] || 0; });
      strokesByPlayer[p.id] = byHole;
    });
    return {
      yourPoints: yourHolePts + bonusY,
      theirPoints: theirHolePts + bonusT,
      yourHolePoints: yourHolePts,
      theirHolePoints: theirHolePts,
      perHole,
      roundComplete,
      strokesByPlayer,
    };
  }, [isBestBall, players, scores, holes]);

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <LoadingSpinner 
          text="Loading match data..."
          color={colors.primary}
        />
      </View>
    );
  }

  const currentHole = holes[currentHoleIndex];

  // Use enriched matchInfo if available, fall back to match prop
  const effectiveMatchInfo = matchInfo || match;
  
  // Check if match is completed (read-only) - consider both status and explicit readOnly prop
  const isMatchCompleted = effectiveMatchInfo?.status === 'completed' || effectiveMatchInfo?.status === 'Completed' || readOnly;

  // Use permission-based read-only instead of just match completion
  const isReadOnlyMode = !canEditScores || isMatchCompleted;

  // Best-ball: the round can only be finished once every player has a score on
  // every hole (mirrors the normal match's "confirm appears after the 9th hole").
  const bestBallPlayedHoles = holes.filter(h => h);
  const bestBallIncompletePlayers = !isBestBall ? [] : players.filter(p => !bestBallPlayedHoles.every(h => {
    const s = scores.find(sc => sc.holeNumber === h.number && sc.playerId === p.id);
    return (s?.strokes || 0) > 0;
  })).map(p => p.name);
  const bestBallComplete = isBestBall && bestBallPlayedHoles.length > 0 && players.length === 4 && bestBallIncompletePlayers.length === 0;
  const bestBallOnLastHole = holes.length > 0 && currentHoleIndex === holes.length - 1;

  return (
    <View style={styles.container}>
      {/* Conditional scoring view based on orientation */}
      {isLandscape ? (
        <HorizontalScorecardView
          holes={holes}
          players={players}
          scores={scores}
          onScorePress={canEditScores ? handleScoreChange : null}
          match={effectiveMatchInfo}
          isReadOnly={isReadOnlyMode}
          onClose={onClose}
          onSave={canEditScores ? handleSaveAndExit : null}
          isSaving={isSaving}
          queuedKeys={queuedKeys}
          savedKeys={savedKeys}
          onCameraPress={() => setPhotoModalVisible(true)}
          scorecardImageUrl={scorecardImageUrl}
          playerAbsent={playerAbsent}
          opponentAbsent={opponentAbsent}
          onShowHoleByHole={() => setIsLandscape(false)}
          isBestBall={isBestBall}
          bestBallLive={bestBallLive}
          scoring={scoring}
        />
      ) : (
        <VerticalHoleView
          currentHole={currentHole}
          holes={holes}
          players={players}
          scores={scores}
          onScoreChange={canEditScores ? handleScoreChange : null}
          onNextHole={handleNextHole}
          onPreviousHole={handlePreviousHole}
          onClose={onClose}
          match={effectiveMatchInfo}
          isReadOnly={isReadOnlyMode}
          onCameraPress={() => setPhotoModalVisible(true)}
          scorecardImageUrl={scorecardImageUrl}
          playerAbsent={playerAbsent}
          opponentAbsent={opponentAbsent}
          onShowFullScorecard={() => setIsLandscape(true)}
          isBestBall={isBestBall}
          bestBallLive={bestBallLive}
          scoring={scoring}
          comboTeeSources={comboTeeSources}
        />
      )}

      {!isLandscape && (
        <HoleDistanceStrip
          courseId={matchInfo?.course_id}
          holeNumber={currentHole?.number}
          onPress={() => navigation.navigate('HoleMap', { courseId: matchInfo?.course_id, holeNumber: currentHole?.number })}
        />
      )}

      {/* ScorecardPhoto — zero-height mount; camera button in header triggers it */}
      <View style={{ height: 0, overflow: 'hidden' }}>
        <ScorecardPhoto
          playerMatchId={effectiveMatchInfo?.id}
          existingImageUrl={scorecardImageUrl}
          canEdit={canEditScores}
          onImageChanged={(url) => setScorecardImageUrl(url)}
          triggerOpen={photoModalVisible}
          onTriggerHandled={() => setPhotoModalVisible(false)}
        />
      </View>

      {/* Mark-opponent-absent — portrait only.
          Surfaces when one side has all 9 holes scored and the other side
          has zero scores entered (neither already marked absent). Lets the
          present player flag the no-show so the Finalize section below
          unlocks. The flag persists at finish time via update_player_match_totals;
          we don't write it eagerly so a misclick can be undone by entering
          a score for that side. */}
      {!isLandscape && !isMatchCompleted && canEditScores && !isBestBall && !playerAbsent && !opponentAbsent && (() => {
        const p1 = players[0];
        const p2 = players[1];
        if (!p1 || !p2 || holes.length === 0) return null;
        const countScored = (pid) => holes.reduce((n, h) => {
          const s = scores.find(sc => sc.holeNumber === h.number && sc.playerId === pid);
          return n + ((s?.strokes || 0) > 0 ? 1 : 0);
        }, 0);
        const p1Count = countScored(p1.id);
        const p2Count = countScored(p2.id);
        const total = holes.length;

        // Only show when exactly one side is fully scored and the other is empty.
        let absentSide = null; // 'player' or 'opponent'
        if (p1Count === total && p2Count === 0) absentSide = 'opponent';
        else if (p2Count === total && p1Count === 0) absentSide = 'player';
        if (!absentSide) return null;

        const absentName = absentSide === 'player' ? (p1.name || 'Player') : (p2.name || 'Opponent');
        return (
          <View style={styles.bottomActions}>
            <TouchableOpacity
              style={styles.markAbsentButton}
              disabled={isSaving}
              onPress={() => {
                Alert.alert(
                  `Mark ${absentName} as absent?`,
                  `${absentName} will receive 0 points and the present player will receive ${scoring.absentPoints} points. You can undo this by entering a score for them before finishing.`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Mark absent',
                      style: 'destructive',
                      onPress: () => {
                        if (absentSide === 'player') setPlayerAbsent(true);
                        else setOpponentAbsent(true);
                        try { Vibration.vibrate(10); } catch {}
                      },
                    },
                  ]
                );
              }}
            >
              <Text style={styles.markAbsentButtonText}>
                Mark {absentName} as absent
              </Text>
            </TouchableOpacity>
            <Text style={styles.markAbsentHint}>
              You've scored every hole and {absentName} has no scores.
            </Text>
          </View>
        );
      })()}

      {/* Finalize Round — portrait only.
          Shows when either both players are fully scored, OR one side is
          absent and the other has all 9 scores. Per-side confirm buttons
          only make sense when both players are present (the both-confirmed
          gate in confirm_scorecard can't be reached otherwise); when one
          side is absent the present player completes via "Finish Round".
          Best-ball matches skip this — pair points are computed server-side. */}
      {!isLandscape && !isMatchCompleted && canEditScores && !isBestBall && (() => {
        const p1 = players[0];
        const p2 = players[1];
        const p1Scored = holes.length > 0 && holes.every(h =>
          h && (scores.find(s => s.holeNumber === h.number && s.playerId === p1?.id)?.strokes || 0) > 0
        );
        const p2Scored = holes.length > 0 && holes.every(h =>
          h && (scores.find(s => s.holeNumber === h.number && s.playerId === p2?.id)?.strokes || 0) > 0
        );
        const bothPresent = !playerAbsent && !opponentAbsent;
        return (
          (bothPresent && p1Scored && p2Scored) ||
          (playerAbsent && p2Scored) ||
          (opponentAbsent && p1Scored)
        );
      })() && (
        <View style={styles.bottomActions}>
          <Text style={styles.confirmTitle}>
            {playerAbsent || opponentAbsent ? 'Finish Round' : 'Confirm Scorecard'}
          </Text>
          {(playerAbsent || opponentAbsent) && (
            <Text style={[CommonStyles.caption, { textAlign: 'center', marginBottom: Spacing.sm }]}>
              {playerAbsent ? (players[0]?.name || 'Player') : (players[1]?.name || 'Opponent')} is absent —
              {' '}they receive 0 pts and the present player receives {scoring.absentPoints} pts.
            </Text>
          )}
          {!playerAbsent && !opponentAbsent && (
          <View style={styles.confirmRow}>
            {/* Player confirm button — only the player on that DB side (or admin) can tap */}
            {(() => {
              const isMyPlayerSide = (isAdmin && adminModeEnabled) ||
                (player?.id && players[0]?.id === player.id);
              return (
                <TouchableOpacity
                  style={[
                    styles.confirmButton,
                    playerConfirmed && styles.confirmButtonDone,
                    !isMyPlayerSide && !playerConfirmed && { opacity: 0.45 },
                  ]}
                  onPress={() => isMyPlayerSide && !playerConfirmed && handleConfirmScorecard('player')}
                  disabled={playerConfirmed || isSaving || !isMyPlayerSide}
                >
                  <Text style={[styles.confirmButtonText, playerConfirmed && styles.confirmButtonTextDone]}>
                    {playerConfirmed
                      ? `✓ ${players[0]?.name || 'Player'}`
                      : isMyPlayerSide
                        ? `${players[0]?.name || 'Player'}`
                        : `${players[0]?.name || 'Player'} • Pending`}
                  </Text>
                </TouchableOpacity>
              );
            })()}

            {/* Opponent confirm button — only the opponent on that DB side (or admin) can tap */}
            {(() => {
              const isMyOpponentSide = (isAdmin && adminModeEnabled) ||
                (player?.id && players[1]?.id === player.id);
              return (
                <TouchableOpacity
                  style={[
                    styles.confirmButton,
                    opponentConfirmed && styles.confirmButtonDone,
                    !isMyOpponentSide && !opponentConfirmed && { opacity: 0.45 },
                  ]}
                  onPress={() => isMyOpponentSide && !opponentConfirmed && handleConfirmScorecard('opponent')}
                  disabled={opponentConfirmed || isSaving || !isMyOpponentSide}
                >
                  <Text style={[styles.confirmButtonText, opponentConfirmed && styles.confirmButtonTextDone]}>
                    {opponentConfirmed
                      ? `✓ ${players[1]?.name || 'Opponent'}`
                      : isMyOpponentSide
                        ? `${players[1]?.name || 'Opponent'}`
                        : `${players[1]?.name || 'Opponent'} • Pending`}
                  </Text>
                </TouchableOpacity>
              );
            })()}
          </View>
          )}

          {/* Direct finish — primary action when one side is absent (can't reach
              both-confirmed gate), fallback otherwise. */}
          <TouchableOpacity
            style={styles.finishButtonSecondary}
            onPress={handleFinishRound}
            disabled={isSaving}
          >
            <Text style={styles.finishButtonSecondaryText}>
              {playerAbsent || opponentAbsent ? '🏁 Finish Round' : '🏁 Finish Round Directly'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Best-ball Finish — portrait only. Scores auto-save as you enter them;
          Finish verifies every player is complete, then locks in the result. */}
      {!isLandscape && !isMatchCompleted && canEditScores && isBestBall && bestBallComplete && (
        <View style={styles.bottomActions}>
          <Text style={styles.confirmTitle}>Best Ball Scores</Text>
          <Text style={[CommonStyles.caption, { textAlign: 'center', marginBottom: Spacing.sm, color: colors.textSecondary }]}>
            All scores are in and saved. Finish to lock in the result — pair points are calculated for you.
          </Text>
          <TouchableOpacity
            style={styles.finishButton}
            onPress={handleFinishBestBall}
            disabled={isSaving}
          >
            <Text style={styles.finishButtonText}>
              {isSaving ? 'Finalizing...' : '🏁 Finish Match'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {!isLandscape && !isMatchCompleted && canEditScores && isBestBall && !bestBallComplete && bestBallOnLastHole && (
        <View style={styles.bottomActions}>
          <Text style={[CommonStyles.caption, { textAlign: 'center', color: colors.textSecondary }]}>
            Scores save automatically. Finish appears once all 4 players have every hole in
            {bestBallIncompletePlayers.length > 0 ? ` — still need: ${bestBallIncompletePlayers.join(', ')}` : ''}.
          </Text>
        </View>
      )}


    </View>
  );
};


export default ScoringScreen;
