import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Network from 'expo-network';
import { serviceFactory, supabase, tournamentService } from '../config/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Colors, Spacing, BorderRadius, Typography } from '../styles/CommonStyles';
import TournamentHoleView from '../components/golf/TournamentHoleView';
import TournamentHorizontalView from '../components/golf/TournamentHorizontalView';

// Match format labels
const MatchFormatLabels = {
  'singles': 'Singles',
  'best_ball': 'Best Ball',
  'shamble': 'Shamble',
  'alternate_shot': 'Alternate Shot',
  'foursome': 'Foursome',
};

/**
 * TournamentScorecardScreen - Displays and allows editing of tournament match scores
 */
export default function TournamentScorecardScreen({ route, navigation }) {
  const { sessionMatchId, tournamentId, tournamentName } = route.params;
  const { user, playerData, isAdmin, adminModeEnabled } = useAuth();
  const insets = useSafeAreaInsets();
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('vertical'); // 'vertical' or 'horizontal'
  const [currentHoleIndex, setCurrentHoleIndex] = useState(0);
  
  // Data states
  const [sessionMatch, setSessionMatch] = useState(null);
  const [tournament, setTournament] = useState(null);
  const [courseHoles, setCourseHoles] = useState([]);
  const [players, setPlayers] = useState([]);
  const [teams, setTeams] = useState({ home: null, away: null });
  const [scores, setScores] = useState({}); // { playerId: { holeNumber: score } }
  const [hasChanges, setHasChanges] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [hasPendingSync, setHasPendingSync] = useState(false);
  
  // Real-time subscription ref
  const subscriptionRef = useRef(null);

  // Check if current user can edit
  const canEdit = isAdmin && adminModeEnabled || 
    players.some(p => p.playerId === playerData?.id);

  // Fetch all data
  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const tournamentService = serviceFactory.getTournamentService();

      // Fetch session match
      const { data: matchData, error: matchError } = 
        await tournamentService.getSessionMatchById(sessionMatchId);
      
      if (matchError || !matchData) {
        setError('Match not found');
        return;
      }
      console.log('Session match data:', JSON.stringify(matchData, null, 2));
      setSessionMatch(matchData);

      // Fetch tournament
      const { data: tournamentData } = 
        await tournamentService.getTournamentById(matchData.tournament_id);
      setTournament(tournamentData);

      // Fetch course holes
      const courseId = matchData.course_id || tournamentData?.course_id;
      if (courseId) {
        const { data: holesData } = await tournamentService.getCourseHoles(courseId);
        setCourseHoles(holesData || []);
      }

      // Fetch teams
      const { data: teamsData } = await tournamentService.getTournamentTeams(matchData.tournament_id);
      const homeTeam = teamsData?.find(t => t.id === matchData.home_team_id);
      const awayTeam = teamsData?.find(t => t.id === matchData.away_team_id);
      setTeams({ home: homeTeam, away: awayTeam });

      // Fetch players for this match from metadata or tournament_players
      const matchPlayers = [];
      
      // Get player data from match metadata
      // The metadata can have either:
      // - home_players/away_players (array of objects with player_id)
      // - home_player_ids/away_player_ids (array of IDs)
      const metadata = matchData.metadata || {};
      console.log('Match metadata:', JSON.stringify(metadata, null, 2));
      
      const homePlayers = metadata.home_players || [];
      const awayPlayers = metadata.away_players || [];
      const homePlayerIds = metadata.home_player_ids || homePlayers.map(p => p.player_id);
      const awayPlayerIds = metadata.away_player_ids || awayPlayers.map(p => p.player_id);
      const allPlayerIds = [...homePlayerIds, ...awayPlayerIds].filter(Boolean);
      
      console.log('Player IDs found:', allPlayerIds.length, allPlayerIds);

      if (allPlayerIds.length > 0) {
        // Fetch player details
        const { data: playersData } = await supabase
          .from('players')
          .select('*')
          .in('id', allPlayerIds);

        // Fetch tournament player data for handicaps
        const { data: tpData } = await supabase
          .from('tournament_players')
          .select('*')
          .eq('tournament_id', matchData.tournament_id)
          .in('player_id', allPlayerIds);

        // Build player objects
        allPlayerIds.forEach(playerId => {
          const player = playersData?.find(p => p.id === playerId);
          const tp = tpData?.find(t => t.player_id === playerId);
          const isHome = homePlayerIds.includes(playerId);
          
          // Get metadata for this player (if using home_players/away_players format)
          const playerMeta = isHome 
            ? homePlayers.find(p => p.player_id === playerId)
            : awayPlayers.find(p => p.player_id === playerId);
          
          if (player) {
            matchPlayers.push({
              playerId: player.id,
              name: playerMeta?.player_name || player.name,
              handicapIndex: playerMeta?.handicap_index || tp?.index_override || player.index || 0,
              courseHandicap: playerMeta?.course_handicap || tp?.course_handicap || Math.round(player.index || 0),
              teamId: isHome ? matchData.home_team_id : matchData.away_team_id,
              teamName: isHome ? homeTeam?.name : awayTeam?.name,
              isHome,
              scores: {},
            });
          }
        });
      } else {
        // Fallback: If no players in metadata, try to get from tournament_players by team
        console.log('No players in metadata, fetching from tournament_players');
        const { data: tpData } = await supabase
          .from('tournament_players')
          .select('*, player:players(*)')
          .eq('tournament_id', matchData.tournament_id)
          .in('team_id', [matchData.home_team_id, matchData.away_team_id].filter(Boolean));
        
        tpData?.forEach(tp => {
          if (tp.player) {
            const isHome = tp.team_id === matchData.home_team_id;
            matchPlayers.push({
              playerId: tp.player_id,
              name: tp.player.name,
              handicapIndex: tp.index_override || tp.player.index || 0,
              courseHandicap: tp.course_handicap || Math.round(tp.player.index || 0),
              teamId: tp.team_id,
              teamName: isHome ? homeTeam?.name : awayTeam?.name,
              isHome,
              scores: {},
            });
          }
        });
      }

      // Fetch existing hole scores
      const { data: holeScores } = await tournamentService.getMatchHoleScores(sessionMatchId);
      
      // Build scores object
      const scoresMap = {};
      matchPlayers.forEach(p => {
        scoresMap[p.playerId] = {};
      });
      
      holeScores?.forEach(hs => {
        if (!hs.is_team_score && scoresMap[hs.player_id]) {
          scoresMap[hs.player_id][hs.hole_number] = hs.gross_score;
        }
      });

      // Apply scores to players
      matchPlayers.forEach(p => {
        p.scores = scoresMap[p.playerId] || {};
      });

      setPlayers(matchPlayers);
      setScores(scoresMap);

    } catch (err) {
      console.error('Scorecard fetch error:', err);
      setError('Failed to load scorecard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [sessionMatchId]);

  // Initial load
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Network status monitoring
  useEffect(() => {
    const checkNetwork = async () => {
      try {
        const networkState = await Network.getNetworkStateAsync();
        setIsOnline(networkState.isConnected && networkState.isInternetReachable);
      } catch (error) {
        console.error('Network check error:', error);
      }
    };
    
    checkNetwork();
    // Check network status periodically
    const interval = setInterval(checkNetwork, 10000);
    return () => clearInterval(interval);
  }, []);

  // Sync pending scores when coming back online
  useEffect(() => {
    const syncPending = async () => {
      if (isOnline && hasPendingSync) {
        const results = await tournamentService.syncPendingScores();
        if (results.some(r => r.success)) {
          setHasPendingSync(false);
          Alert.alert('Synced', 'Offline scores have been saved.');
          fetchData(); // Refresh to get latest
        }
      }
    };
    syncPending();
  }, [isOnline, hasPendingSync, fetchData]);

  // Real-time subscription for score updates
  useEffect(() => {
    if (!sessionMatchId) return;

    // Subscribe to score changes
    subscriptionRef.current = tournamentService.subscribeToMatchScores(
      sessionMatchId,
      (payload) => {
        // Handle real-time score update
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const newScore = payload.new;
          if (newScore && newScore.player_id) {
            // Update local scores state
            setScores(prev => ({
              ...prev,
              [newScore.player_id]: {
                ...prev[newScore.player_id],
                [newScore.hole_number]: newScore.gross_score,
              }
            }));
            
            // Update players array for display
            setPlayers(prev => prev.map(p => {
              if (p.playerId === newScore.player_id) {
                return {
                  ...p,
                  scores: {
                    ...p.scores,
                    [newScore.hole_number]: newScore.gross_score,
                  }
                };
              }
              return p;
            }));
          }
        }
      }
    );

    // Cleanup subscription on unmount
    return () => {
      if (subscriptionRef.current) {
        tournamentService.unsubscribeFromMatch(subscriptionRef.current);
      }
    };
  }, [sessionMatchId]);

  // Update header title
  useEffect(() => {
    if (teams.home && teams.away) {
      navigation.setOptions({ 
        title: `${teams.home.name} vs ${teams.away.name}` 
      });
    }
  }, [teams, navigation]);

  // Handle refresh
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchData();
  }, [fetchData]);

  // Handle score change
  const handleScoreChange = (playerId, holeNumber, score) => {
    setScores(prev => ({
      ...prev,
      [playerId]: {
        ...prev[playerId],
        [holeNumber]: score,
      }
    }));
    
    // Update players array for display
    setPlayers(prev => prev.map(p => {
      if (p.playerId === playerId) {
        return {
          ...p,
          scores: {
            ...p.scores,
            [holeNumber]: score,
          }
        };
      }
      return p;
    }));
    
    setHasChanges(true);
  };

  // Save scores (with offline support)
  const handleSaveScores = async () => {
    if (!hasChanges) return;
    
    setSaving(true);
    try {
      // Build score records to save
      const scoreRecords = [];
      
      Object.entries(scores).forEach(([playerId, playerScores]) => {
        Object.entries(playerScores).forEach(([holeNumber, grossScore]) => {
          if (grossScore !== null && grossScore !== undefined) {
            const player = players.find(p => p.playerId === playerId);
            const hole = courseHoles.find(h => h.hole_number === parseInt(holeNumber));
            
            // Calculate net score
            let netScore = grossScore;
            if (player && hole) {
              const strokes = getHandicapStrokes(hole.stroke_index, player.courseHandicap);
              netScore = Math.max(0, grossScore - strokes);
            }
            
            scoreRecords.push({
              session_match_id: sessionMatchId,
              player_id: playerId,
              hole_number: parseInt(holeNumber),
              gross_score: grossScore,
              net_score: netScore,
              is_team_score: false,
            });
          }
        });
      });

      if (scoreRecords.length === 0) {
        Alert.alert('No Scores', 'No scores to save.');
        setSaving(false);
        return;
      }

      // Check if online
      if (!isOnline) {
        // Store scores locally for later sync
        await tournamentService.storePendingScores(sessionMatchId, scoreRecords);
        setHasPendingSync(true);
        setHasChanges(false);
        Alert.alert(
          'Saved Offline', 
          'Scores saved locally. They will sync when you\'re back online.'
        );
        return;
      }

      // Use batch save for efficiency
      const { error } = await tournamentService.saveHoleScoresBatch(scoreRecords);
      
      if (error) {
        console.error('Error saving scores:', error);
        // Try to save offline as fallback
        await tournamentService.storePendingScores(sessionMatchId, scoreRecords);
        setHasPendingSync(true);
        Alert.alert(
          'Saved Offline', 
          'Could not save to server. Scores saved locally for later sync.'
        );
      } else {
        setHasChanges(false);
        Alert.alert('Success', 'Scores saved successfully!');
      }
      
    } catch (err) {
      console.error('Save error:', err);
      // Try offline save as last resort
      try {
        const scoreRecords = [];
        Object.entries(scores).forEach(([playerId, playerScores]) => {
          Object.entries(playerScores).forEach(([holeNumber, grossScore]) => {
            if (grossScore !== null && grossScore !== undefined) {
              scoreRecords.push({
                session_match_id: sessionMatchId,
                player_id: playerId,
                hole_number: parseInt(holeNumber),
                gross_score: grossScore,
                net_score: grossScore,
                is_team_score: false,
              });
            }
          });
        });
        await tournamentService.storePendingScores(sessionMatchId, scoreRecords);
        setHasPendingSync(true);
        Alert.alert('Saved Offline', 'Scores saved locally for later sync.');
      } catch (offlineErr) {
        Alert.alert('Error', 'Failed to save scores. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  // Helper function for handicap strokes
  const getHandicapStrokes = (strokeIndex, courseHandicap) => {
    if (!strokeIndex || courseHandicap === undefined) return 0;
    let strokes = courseHandicap >= strokeIndex ? 1 : 0;
    if (courseHandicap > 18 && strokeIndex <= (courseHandicap - 18)) {
      strokes += 1;
    }
    return strokes;
  };

  // Render loading state
  if (loading) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Loading scorecard...</Text>
      </View>
    );
  }

  // Render error state
  if (error || !sessionMatch) {
    return (
      <View style={[styles.container, styles.centerContent]}>
        <Text style={styles.errorIcon}>⚠️</Text>
        <Text style={styles.errorText}>{error || 'Match not found'}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
          <Text style={styles.retryButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const matchFormat = MatchFormatLabels[sessionMatch.match_format] || sessionMatch.match_format;
  const currentHole = courseHoles[currentHoleIndex] || courseHoles[0];

  // Navigation handlers
  const handleNextHole = () => {
    if (currentHoleIndex < courseHoles.length - 1) {
      setCurrentHoleIndex(currentHoleIndex + 1);
    }
  };

  const handlePreviousHole = () => {
    if (currentHoleIndex > 0) {
      setCurrentHoleIndex(currentHoleIndex - 1);
    }
  };

  const handleClose = () => {
    if (hasChanges) {
      Alert.alert(
        'Unsaved Changes',
        'You have unsaved changes. Save before leaving?',
        [
          { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
          { text: 'Save', onPress: async () => { await handleSaveScores(); navigation.goBack(); } },
          { text: 'Cancel', style: 'cancel' },
        ]
      );
    } else {
      navigation.goBack();
    }
  };

  // Empty state
  if (players.length === 0) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <View style={styles.teamsRow}>
            <View style={styles.teamContainer}>
              <Text style={styles.teamLabel}>HOME</Text>
              <Text style={styles.teamName}>{teams.home?.name || 'Home Team'}</Text>
            </View>
            <Text style={styles.vsText}>vs</Text>
            <View style={styles.teamContainer}>
              <Text style={styles.teamLabel}>AWAY</Text>
              <Text style={styles.teamName}>{teams.away?.name || 'Away Team'}</Text>
            </View>
          </View>
          <Text style={styles.formatText}>{matchFormat}</Text>
        </View>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyIcon}>⛳</Text>
          <Text style={styles.emptyText}>No players assigned to this match</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => navigation.goBack()}>
            <Text style={styles.retryButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // Offline/Pending sync banner
  const renderStatusBanner = () => {
    if (!isOnline) {
      return (
        <View style={styles.offlineBanner}>
          <Text style={styles.offlineBannerText}>📡 Offline - Scores will sync when connected</Text>
        </View>
      );
    }
    if (hasPendingSync) {
      return (
        <View style={styles.syncingBanner}>
          <Text style={styles.syncingBannerText}>🔄 Syncing pending scores...</Text>
        </View>
      );
    }
    return null;
  };

  // Vertical (hole-by-hole) view
  if (viewMode === 'vertical') {
    return (
      <View style={styles.container}>
        {renderStatusBanner()}
        <TournamentHoleView
          currentHole={currentHole}
          holes={courseHoles}
          players={players}
          onScoreChange={handleScoreChange}
          onNextHole={handleNextHole}
          onPreviousHole={handlePreviousHole}
          onClose={handleClose}
          onToggleView={() => setViewMode('horizontal')}
          matchFormat={sessionMatch.match_format}
          teams={teams}
          readOnly={!canEdit}
        />
        
        {/* Save Button */}
        {canEdit && hasChanges && (
          <View style={[styles.saveContainer, { paddingBottom: insets.bottom + Spacing.md }]}>
            <TouchableOpacity
              style={[styles.saveButton, saving && styles.saveButtonDisabled]}
              onPress={handleSaveScores}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator size="small" color={Colors.textOnPrimary} />
              ) : (
                <Text style={styles.saveButtonText}>Save Scores</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  // Horizontal (full scorecard) view
  return (
    <View style={styles.container}>
      {renderStatusBanner()}
      <TournamentHorizontalView
        holes={courseHoles}
        players={players}
        onScoreChange={handleScoreChange}
        onClose={handleClose}
        onToggleView={() => setViewMode('vertical')}
        matchFormat={sessionMatch.match_format}
        teams={teams}
        readOnly={!canEdit}
      />
      
      {/* Save Button */}
      {canEdit && hasChanges && (
        <View style={[styles.saveContainer, { paddingBottom: insets.bottom + Spacing.md }]}>
          <TouchableOpacity
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={handleSaveScores}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color={Colors.textOnPrimary} />
            ) : (
              <Text style={styles.saveButtonText}>Save Scores</Text>
            )}
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContent: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: Typography.md,
    color: Colors.textSecondary,
  },
  errorIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: Typography.md,
    color: Colors.error,
    textAlign: 'center',
    marginBottom: Spacing.lg,
  },
  retryButton: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  retryButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },

  // Header
  header: {
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  teamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  teamContainer: {
    flex: 1,
    alignItems: 'center',
  },
  teamLabel: {
    fontSize: Typography.xs,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  teamName: {
    fontSize: Typography.md,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  vsText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    marginHorizontal: Spacing.md,
  },
  formatText: {
    fontSize: Typography.sm,
    color: Colors.primary,
    textAlign: 'center',
    fontWeight: '500',
  },

  // Toggle
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: Colors.cardBackground,
    padding: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    gap: Spacing.sm,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.gray100,
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: Colors.primary,
  },
  toggleText: {
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  toggleTextActive: {
    color: Colors.textOnPrimary,
  },

  // Scorecard
  scorecardContainer: {
    flex: 1,
  },
  scorecardContent: {
    padding: Spacing.md,
    paddingBottom: Spacing.xxxl,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Spacing.md,
  },
  emptyText: {
    fontSize: Typography.md,
    color: Colors.textSecondary,
  },

  // Save button
  saveContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: Colors.cardBackground,
    padding: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
  },
  saveButton: {
    backgroundColor: Colors.primary,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    color: Colors.textOnPrimary,
    fontSize: Typography.md,
    fontWeight: '600',
  },

  // Status banners
  offlineBanner: {
    backgroundColor: Colors.warning,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  offlineBannerText: {
    color: Colors.textPrimary,
    fontSize: Typography.sm,
    fontWeight: '500',
  },
  syncingBanner: {
    backgroundColor: Colors.info,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignItems: 'center',
  },
  syncingBannerText: {
    color: Colors.white,
    fontSize: Typography.sm,
    fontWeight: '500',
  },
});
