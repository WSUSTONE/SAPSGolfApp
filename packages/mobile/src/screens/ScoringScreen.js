import React, { useState, useEffect, useMemo } from 'react';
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
import { HorizontalScorecardView } from '../components/golf/HorizontalScorecardView';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EnhancedButton from '../components/ui/EnhancedButton';
import { useAuth } from '../contexts/AuthContext';
import ScorecardPhoto from '../components/golf/ScorecardPhoto';
const { computeMatchResult, buildFinishTotals } = require('../utils/scoringUtils');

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

const ScoringScreen = ({ match, onClose, readOnly = false }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user, player, isAdmin, adminModeEnabled, isLinked } = useAuth();
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  const [scores, setScores] = useState([]);
  const [holes, setHoles] = useState([]);
  const [players, setPlayers] = useState([]);
  const [matchInfo, setMatchInfo] = useState(match);
  const [isLoading, setIsLoading] = useState(true);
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
  // Debounce state
  const [photoModalVisible, setPhotoModalVisible] = useState(false);
  const saveTimerRef = React.useRef(null);
  const lastSaveArgsRef = React.useRef(null);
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
    const rowPlayerId = rowPlayerIdRef.current || match?.player_id || null;
    return !!playerId && !!rowPlayerId && playerId === rowPlayerId;
  };

  // scores table always uses positional columns 1-9; back nine course holes 10-18 must be offset.
  const toPositionalHole = (holeNum) => match?.nine_played === 'back' ? holeNum - 9 : holeNum;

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
  }, []);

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
            p_player_match_id: match.id,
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

      // Debug: Log match data to diagnose confirmation issues
      const effectiveReadOnly = readOnly || match?.readOnly || false;
      console.log('[ScoringScreen] Match data:', {
        id: match?.id,
        status: match?.status,
        readOnly: readOnly,
        matchReadOnly: match?.readOnly,
        effectiveReadOnly: effectiveReadOnly,
        isMatchCompleted: match?.status === 'completed' || match?.status === 'Completed' || effectiveReadOnly
      });

      // Ensure we have full match data with course_id
      let effectiveMatch = match;
      if (!match.course_id && match.id) {
        console.log('[ScoringScreen] Fetching full match data for:', match.id);
        const { data: fullMatch, error: matchError } = await supabase
          .from('matches')
          .select('id, course_id, course, nine_played, status, week_number, season_id')
          .eq('id', match.id)
          .single();
        if (!matchError && fullMatch) {
          effectiveMatch = { ...match, ...fullMatch };
          setMatchInfo(effectiveMatch);
          console.log('[ScoringScreen] Loaded full match data:', { course_id: fullMatch.course_id, course: fullMatch.course });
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
          console.log('[ScoringScreen] Loaded match data from DB:', {
            status: rowData.status,
            player_name: rowData.player?.name,
            opponent_name: rowData.opponent?.name,
            player_handicap: rowData.player_handicap,
            opponent_handicap: rowData.opponent_handicap,
            player_confirmed: rowData.player_confirmed,
            opponent_confirmed: rowData.opponent_confirmed,
          });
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
          teeName: playerMatchData?.player_tee?.name ?? playerMatchData?.tee_name ?? match.tee_name ?? null
        },
        {
          id: rowOpponentId,
          name: formatPlayerName(playerMatchData?.opponent) || match.opponent_name || 'Opponent',
          firstName: playerMatchData?.opponent?.first_name ?? null,
          lastName: playerMatchData?.opponent?.last_name ?? null,
          handicap: playerMatchData?.opponent_handicap ?? match.opponent_handicap ?? 0,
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

  const handleScoreChange = async (holeNumber, playerId, strokes) => {
    try {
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

      // Debounced save scheduling (auto-save). If offline or save fails, enqueue.
      lastSaveArgsRef.current = { holeNumber, playerId, strokes };
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          const { holeNumber, playerId, strokes } = lastSaveArgsRef.current || {};
          if (!holeNumber || !playerId) return;
          const isPlayer = isDbPlayerSide(playerId);
          if (!isOnline) {
            await enqueueSave({ holeNumber, playerId, strokes, isPlayer });
            if (Platform.OS === 'android') { ToastAndroid.show('Queued (offline)', ToastAndroid.SHORT); }
            return;
          }
          const { data, error } = await supabase.rpc('update_player_score', { p_player_match_id: match.id, p_hole_number: toPositionalHole(holeNumber), p_score: strokes, p_is_player: isPlayer });

          if (error) {
            console.error('[ScoringScreen] update_player_score error:', JSON.stringify(error), { p_player_match_id: match.id, holeNumber, isPlayer });
            // Enqueue on failure
            await enqueueSave({ holeNumber, playerId, strokes, isPlayer });
            if (Platform.OS === 'android') { ToastAndroid.show('Queued (will retry)', ToastAndroid.SHORT); }
          } else {
            // Haptic-like feedback (fallback)
            try { Vibration.vibrate(10); } catch {}
            if (Platform.OS === 'android') {
              ToastAndroid.show('Score saved', ToastAndroid.SHORT);
            }
            // Mark as saved (transient)
            const k = keyFor(holeNumber, playerId);
            setSavedKeys(prev => (prev.includes(k) ? prev : [...prev, k]));
            // clear after 2s
            if (savedTimeoutsRef.current.has(k)) { clearTimeout(savedTimeoutsRef.current.get(k)); }
            const to = setTimeout(() => {
              setSavedKeys(prev => prev.filter(x => x !== k));
              savedTimeoutsRef.current.delete(k);
            }, 2000);
            savedTimeoutsRef.current.set(k, to);
          }
        } catch (e) {
          // Best-effort enqueue in unexpected errors
          const { holeNumber, playerId, strokes } = lastSaveArgsRef.current || {};
          const isPlayer = playerId === players[0]?.id;
          await enqueueSave({ holeNumber, playerId, strokes, isPlayer });
        }
      }, 400);
    } catch {}
  };

  const handleNextHole = () => {
    if (currentHoleIndex < holes.length - 1) {
      setCurrentHoleIndex(currentHoleIndex + 1);
    }
  };

  const handlePreviousHole = () => {
    if (currentHoleIndex > 0) {
      setCurrentHoleIndex(currentHoleIndex - 1);
    }
  };

  const handleSaveAndExit = async () => {
    try {
      setIsSaving(true);
      
      // Flush any pending debounced save
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (lastSaveArgsRef.current) {
        const { holeNumber, playerId, strokes } = lastSaveArgsRef.current;
        if (holeNumber && playerId) {
          const isPlayer = isDbPlayerSide(playerId);
          try {
            await supabase.rpc('update_player_score', {
              p_player_match_id: match.id,
              p_hole_number: toPositionalHole(holeNumber),
              p_score: strokes,
              p_is_player: isPlayer,
            });
          } catch {}
        }
        lastSaveArgsRef.current = null;
      }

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

  // Returns a Map<positionalHole (1-9), strokeCount> for the player with the higher handicap.
  // Mirrors the web getStrokeCountsPerHole utility from @saps-golf/core.
  // skipDialog = true when triggered automatically after both players confirm —
  // no need to ask "are you sure?" again.
  const handleFinishRound = (skipDialog = false) => {
    const hasPending = (queueRef.current?.length || 0) > 0;

    const doFinish = async () => {
            try {
              setIsSaving(true);

              // Flush all pending scores first
              if (saveTimerRef.current) {
                clearTimeout(saveTimerRef.current);
                saveTimerRef.current = null;
              }
              if (lastSaveArgsRef.current) {
                const { holeNumber, playerId, strokes } = lastSaveArgsRef.current;
                if (holeNumber && playerId) {
                  const isPlayer = isDbPlayerSide(playerId);
                  try {
                    await supabase.rpc('update_player_score', {
                      p_player_match_id: match.id,
                      p_hole_number: toPositionalHole(holeNumber),
                      p_score: strokes,
                      p_is_player: isPlayer,
                    });
                  } catch (saveErr) {
                    // Bug fix: log instead of silently swallowing — a lost flush
                    // means totals would be computed from stale in-memory state.
                    console.warn('[ScoringScreen] Failed to flush last score before completion:', saveErr);
                  }
                }
                lastSaveArgsRef.current = null;
              }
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

  if (isLoading) {
    return (
      <View style={[CommonStyles.container, { backgroundColor: colors.backgroundSecondary }]}>
        <LoadingSpinner 
          text="Loading match data..."
          color={Colors.primary}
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
      {!isLandscape && !isMatchCompleted && canEditScores && !playerAbsent && !opponentAbsent && (() => {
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
                  `${absentName} will receive 0 points and the present player will receive 8 points. You can undo this by entering a score for them before finishing.`,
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
          side is absent the present player completes via "Finish Round". */}
      {!isLandscape && !isMatchCompleted && canEditScores && (() => {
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
              {' '}they receive 0 pts and the present player receives 8 pts.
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


    </View>
  );
};


export default ScoringScreen;
