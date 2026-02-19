import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Dimensions,
  Image,
} from 'react-native';
import { Platform, ToastAndroid } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import { Vibration } from 'react-native';
import * as Network from 'expo-network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { VerticalHoleView } from '../components/golf/VerticalHoleView';
import { HorizontalScorecardView } from '../components/golf/HorizontalScorecardView';
import { CommonStyles, Colors, Spacing, Typography } from '../styles/CommonStyles';
import { supabase } from '../config/supabase';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import EnhancedButton from '../components/ui/EnhancedButton';
import HamburgerButton from '../components/ui/HamburgerButton';
import GlobalMenu from '../components/ui/GlobalMenu';
import { useAuth } from '../contexts/AuthContext';
import ScorecardPhoto from '../components/golf/ScorecardPhoto';

const ScoringScreen = ({ match, onClose, readOnly = false }) => {
  const { user, player, isAdmin, adminModeEnabled, isLinked } = useAuth();
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  const [scores, setScores] = useState([]);
  const [holes, setHoles] = useState([]);
  const [players, setPlayers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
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

  // Tablet detection for watermark scaling
  const isTablet = Math.min(Dimensions.get('window').width, Dimensions.get('window').height) >= 600;

  // Permission logic - same as web app
  const canEditScores = React.useMemo(() => {
    if (!match || !user) return false;
    
    // Use admin mode toggle instead of just admin role
    const isAdminWithMode = isAdmin && adminModeEnabled;
    const isPlayerInMatch = isLinked && player?.id && 
      (match.player_id === player.id || match.opponent_id === player.id);
    
    const statusString = match.status?.toLowerCase();
    const isMatchCompleted = statusString === 'completed';
    
    // Admins can always edit (even completed matches)
    // Players can only edit if match is not completed and not in readOnly mode
    if (isAdminWithMode && !readOnly) return true;
    
    return !!(isPlayerInMatch) && !isMatchCompleted && !readOnly;
  }, [match, user, isAdmin, adminModeEnabled, isLinked, player?.id, readOnly]);
  const overlayWidth = isTablet ? '45%' : '37.5%';

  const keyFor = (holeNumber, playerId) => `${holeNumber}-${playerId}`;
  const updateQueuedKeysState = () => {
    const unique = Array.from(new Set(queueRef.current.map(q => keyFor(q.holeNumber, q.playerId))));
    setQueuedKeys(unique);
  };

  // Orientation detection using Dimensions with proper change detection
  useEffect(() => {
    const updateOrientation = ({ window }) => {
      const newIsLandscape = window.width > window.height;
      const currentIsLandscape = isLandscape;
      
      // Only update if there's actually a change
      if (newIsLandscape !== currentIsLandscape) {
        setIsLandscape(newIsLandscape);
        setCurrentOrientation(newIsLandscape ? 'landscape' : 'portrait');
      }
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
  }, [isLandscape]); // Add isLandscape as dependency

  // Load match data
  useEffect(() => {
    loadMatchData();
  }, [match]);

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
            p_hole_number: item.holeNumber,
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
      
      // Get course holes data using the RPC function
      if (!match.course_id) {
        throw new Error('Match is missing course data. Cannot load scorecard.');
      }

      const { data: courseHoles, error: holesError } = await supabase
        .rpc('get_course_holes', {
          p_course_id: match.course_id,
          p_tee_id: match.tee_id || null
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
      if (match.nine_played === 'front') {
        filteredHoles = filteredHoles.filter(h => h.hole_number <= 9);
      } else if (match.nine_played === 'back') {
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
      
      // Set up players from match data
      const players = [
        { 
          id: match.player_id, 
          name: match.player_name || 'You', 
          handicap: match.player_handicap || 0 
        },
        { 
          id: match.opponent_id, 
          name: match.opponent_name || 'Opponent', 
          handicap: match.opponent_handicap || 0 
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
                player_id: players[0]?.id, // Main player
                gross_score: playerScore
              });
            }
            
            if (opponentScore && opponentScore > 0) {
              existingScores.push({
                hole_number: actualHoleNum,
                player_id: players[1]?.id, // Opponent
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
      Alert.alert('Error', 'Failed to load match data');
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
          const isPlayer = playerId === players[0]?.id;
          if (!isOnline) {
            await enqueueSave({ holeNumber, playerId, strokes, isPlayer });
            if (Platform.OS === 'android') { ToastAndroid.show('Queued (offline)', ToastAndroid.SHORT); }
            return;
          }
          const { data, error } = await supabase.rpc('update_player_score', { p_player_match_id: match.id, p_hole_number: holeNumber, p_score: strokes, p_is_player: isPlayer });

          if (error) {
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
          const isPlayer = playerId === players[0]?.id;
          try {
            await supabase.rpc('update_player_score', {
              p_player_match_id: match.id,
              p_hole_number: holeNumber,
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

  const handleFinishRound = () => {
    const hasPending = (queueRef.current?.length || 0) > 0;
    Alert.alert(
      'Finish Round',
      hasPending
        ? 'You have queued scores that haven\'t synced yet. Finish anyway? They will sync when you\'re back online.'
        : 'Are you sure you want to finish this round? All scores will be saved and the match will be marked as completed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finish',
          onPress: async () => {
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
                  const isPlayer = playerId === players[0]?.id;
                  try {
                    await supabase.rpc('update_player_score', {
                      p_player_match_id: match.id,
                      p_hole_number: holeNumber,
                      p_score: strokes,
                      p_is_player: isPlayer,
                    });
                  } catch {}
                }
                lastSaveArgsRef.current = null;
              }
              await flushQueue();
              
              // Calculate final points
              let playerPoints = 0;
              let opponentPoints = 0;
              let playerGross = 0;
              let opponentGross = 0;
              
              holes.forEach(hole => {
                const pScore = scores.find(s => s.holeNumber === hole.number && s.playerId === players[0]?.id);
                const oScore = scores.find(s => s.holeNumber === hole.number && s.playerId === players[1]?.id);
                const ps = pScore?.strokes || 0;
                const os = oScore?.strokes || 0;
                if (ps > 0) playerGross += ps;
                if (os > 0) opponentGross += os;
                // Hole-by-hole net points (simplified — strokes not factored here since RPC handles it)
                if (ps > 0 && os > 0) {
                  if (ps < os) playerPoints += 1;
                  else if (os < ps) opponentPoints += 1;
                  else { playerPoints += 0.5; opponentPoints += 0.5; }
                }
              });
              // Bonus 3 pts for lowest gross (simplified mobile version)
              if (playerGross > 0 && opponentGross > 0) {
                if (playerGross < opponentGross) playerPoints += 3;
                else if (opponentGross < playerGross) opponentPoints += 3;
                else { playerPoints += 1.5; opponentPoints += 1.5; }
              }
              
              // Update match status to completed via RPC
              const { error: completeError } = await supabase.rpc('complete_player_match', {
                p_player_match_id: match.id,
                p_player_gross: playerGross,
                p_player_net: playerGross - (players[0]?.handicap || 0),
                p_opponent_gross: opponentGross,
                p_opponent_net: opponentGross - (players[1]?.handicap || 0),
                p_player_points: playerPoints,
                p_opponent_points: opponentPoints,
              });
              
              if (completeError) {
                // Fallback: just update status directly
                const { error: statusError } = await supabase
                  .from('player_matches')
                  .update({ status: 'completed' })
                  .eq('id', match.id);
                if (statusError) {
                  throw statusError;
                }
              }
              
              Alert.alert(
                'Round Complete! 🏁',
                `Match has been completed and scores saved.`,
                [{ text: 'OK', onPress: onClose }]
              );
              try { Vibration.vibrate(20); } catch {}
              if (Platform.OS === 'android') { ToastAndroid.show('Round completed!', ToastAndroid.SHORT); }
              
            } catch (error) {
              console.error('Error finishing round:', error);
              Alert.alert('Error', 'Failed to complete the round. Your scores are saved but the match may not be marked as completed.');
            } finally {
              setIsSaving(false);
            }
          }
        }
      ]
    );
    try { Vibration.vibrate(15); } catch {}
  };

  if (isLoading) {
    return (
      <View style={CommonStyles.container}>
        <LoadingSpinner 
          text="Loading match data..."
          color={Colors.primary}
        />
      </View>
    );
  }

  const currentHole = holes[currentHoleIndex];
  const isLastHole = currentHoleIndex === holes.length - 1;
  
  // Check if match is completed (read-only)
  const isMatchCompleted = match?.status === 'completed' || match?.status === 'Completed';
  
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
          match={match}
          isReadOnly={isReadOnlyMode}
          onClose={onClose}
          onSave={canEditScores ? handleSaveAndExit : null}
          isSaving={isSaving}
          queuedKeys={queuedKeys}
          savedKeys={savedKeys}
          onCameraPress={() => setPhotoModalVisible(true)}
          scorecardImageUrl={scorecardImageUrl}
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
          match={match}
          isReadOnly={isReadOnlyMode}
          onCameraPress={() => setPhotoModalVisible(true)}
          scorecardImageUrl={scorecardImageUrl}
        />
      )}

      {/* ScorecardPhoto — zero-height mount; camera button in header triggers it */}
      <View style={{ height: 0, overflow: 'hidden' }}>
        <ScorecardPhoto
          playerMatchId={match?.id}
          existingImageUrl={scorecardImageUrl}
          canEdit={canEditScores}
          onImageChanged={(url) => setScorecardImageUrl(url)}
          triggerOpen={photoModalVisible}
          onTriggerHandled={() => setPhotoModalVisible(false)}
        />
      </View>

      {/* Finish Round button — portrait only, last hole */}
      {!isLandscape && isLastHole && !isMatchCompleted && canEditScores && (
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={styles.finishButton}
            onPress={handleFinishRound}
          >
            <Text style={styles.finishButtonText}>🏁 Finish Round</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Local overlays to ensure visibility above native-stack fullScreenModal on iOS */}
      {Platform.OS === 'ios' && (
        <>
          {/* Subtle watermark overlay to match Android/global behavior */}
          <View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center', zIndex: 1 }]}
          >
            <Image
              source={require('../../assets/saps_512.png')}
              resizeMode="contain"
              style={{ width: overlayWidth, aspectRatio: 1, opacity: 0.05 }}
            />
          </View>
          {/* Keep UI overlays above */}
          <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: 2 }]}>
            <HamburgerButton />
            <GlobalMenu />
          </View>
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    paddingTop: 10, // Further reduced to maximize scorecard space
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
    color: '#1a1a1a',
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
    backgroundColor: 'white',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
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
});

export default ScoringScreen;
