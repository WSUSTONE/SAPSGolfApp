import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { useMenu } from '../contexts/MenuContext';
import { serviceFactory } from '../config/supabase';
import { notificationService } from '../services/notificationService';
import { CommonStyles, Colors, Spacing } from '../styles/CommonStyles';
import EnhancedCard from '../components/ui/EnhancedCard';
import EnhancedButton from '../components/ui/EnhancedButton';
import LoadingSpinner from '../components/ui/LoadingSpinner';
import StatusBadge, { MATCH_STATUS, getStatusBadgeProps } from '../components/ui/StatusBadge';
import { SkeletonCard, SkeletonList } from '../components/ui/SkeletonLoader';
import DraftCard from '../components/DraftCard';
import { AdminModeToggle } from '../components/common/AdminModeToggle';
import TournamentMatchCard from '../components/golf/TournamentMatchCard';
import { formatDateLocal } from '../utils/dateUtils';

// Dashboard Screen Component
export default function DashboardScreen({ navigation }) {
  const { user, player, playerData, isLoading, isLinked } = useAuth();
  const { toggleMenu } = useMenu();
  const insets = useSafeAreaInsets();
  const [showScorecardResults, setShowScorecardResults] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [isStartingMatch, setIsStartingMatch] = useState(false);
  const [tournamentMatches, setTournamentMatches] = useState([]);
  const [loadingTournamentMatches, setLoadingTournamentMatches] = useState(false);

  // Load tournament matches when player is available
  const notificationsEnabled = false;

  useEffect(() => {
    const loadTournamentMatches = async () => {
      if (!player?.id) return;
      
      setLoadingTournamentMatches(true);
      try {
        const tournamentService = serviceFactory.getTournamentService();
        const { data, error } = await tournamentService.getPlayerTournamentMatches(player.id);
        if (!error && data) {
          setTournamentMatches(data);
          
          // Temporarily disable automatic match reminders until push support returns
          if (notificationsEnabled) {
            const prefs = await notificationService.getPreferences();
            if (prefs.matchReminders) {
              await notificationService.scheduleAllMatchReminders(data, prefs.reminderMinutes);
            }
          }
        }
      } catch (err) {
        console.log('Error loading tournament matches:', err);
      } finally {
        setLoadingTournamentMatches(false);
      }
    };

    loadTournamentMatches();
  }, [player?.id, notificationsEnabled]);

  const handleNextMatchPress = (match) => {
    if (match.status === MATCH_STATUS.IN_PROGRESS) {
      openScoringScreen(match);
    } else {
      Alert.alert(
        'Match Not Started',
        'Tap the "Start Match" button below when you are ready to begin scoring.'
      );
    }
  };


  // Component to display opponent information
  const OpponentInfo = ({ match }) => {
    // Prefer data from player_matches_extended; fetch fallback if missing
    const [contact, setContact] = useState({ email: match.opponent_email || null, phone: match.opponent_phone || null });
    const [loadingContact, setLoadingContact] = useState(false);

    useEffect(() => {
      let isMounted = true;
      const loadContact = async () => {
        try {
          // If we already have either, skip fetch
          if (match.opponent_email || match.opponent_phone) return;
          if (!match.opponent_id) return;
          setLoadingContact(true);
          console.log('Loading opponent contact for:', match.opponent_name);
          const playerService = serviceFactory.getPlayerService();
          if (!playerService) return;
          const { data, error } = await playerService.getPlayerByUserId(match.opponent_id);
          if (error) {
            console.log('Opponent contact fetch error:', error);
            return;
          }
          if (isMounted && data) {
            setContact({ email: data.email || null, phone: data.phone || null });
          }
        } catch (e) {
          console.log('Failed to load opponent contact:', e);
        } finally {
          if (isMounted) setLoadingContact(false);
        }
      };

      loadContact();
      return () => { isMounted = false; };
    }, [match.opponent_id]);

    // If we have neither a name nor contact, don't render
    const hasAny = !!(match.opponent_name || contact.email || contact.phone);
    if (!hasAny) return null;

    return (
      <View style={{ marginTop: Spacing.xs, marginBottom: Spacing.xs }}>
        {match.opponent_name ? (
          <Text style={[CommonStyles.cardDetail, { fontWeight: '600', marginBottom: Spacing.xs }]}> 
            🏌️ {match.opponent_name}
            {match.opponent_handicap && ` (HCP: ${match.opponent_handicap})`}
          </Text>
        ) : null}

        {contact.email ? (
          <View style={CommonStyles.infoRow}>
            <Text
              style={[CommonStyles.infoText, { color: Colors.link, textDecorationLine: 'underline' }]}
              onPress={() => Linking.openURL(`mailto:${contact.email}`)}
            >
              📧 Send Email
            </Text>
          </View>
        ) : null}

        {contact.phone ? (
          <View style={CommonStyles.infoRow}>
            <Text
              style={[CommonStyles.infoText, { color: Colors.link, textDecorationLine: 'underline' }]}
              onPress={() => Linking.openURL(`tel:${contact.phone}`)}
            >
              📞 {contact.phone}
            </Text>
          </View>
        ) : null}
      </View>
    );
  };

  // Function to start a scheduled match
  const startMatch = async (match) => {
    try {
      setIsStartingMatch(true);
      console.log('Starting match - full object:', match);
      console.log('Match name:', match.match_name);
      console.log('Match ID:', match.match_id || match.id);
      
      // Import the matches service from the configured serviceFactory
      const { serviceFactory } = await import('../config/supabase');
      console.log('Service factory available:', !!serviceFactory);
      const matchesService = serviceFactory.getMatchesService();
      console.log('Matches service available:', !!matchesService);
      
      if (!matchesService) {
        throw new Error('Matches service not available');
      }
      
      // Use match.id if match_id is not available
      const matchId = match.match_id || match.id;
      if (!matchId) {
        throw new Error('No match ID found in match object');
      }
      
      // Update match status to 'in_progress'
      const updatedMatch = await matchesService.updateMatchStatus(matchId, MATCH_STATUS.IN_PROGRESS);
      
      if (updatedMatch) {
        Alert.alert(
          'Match Started!',
          `${match.match_name || match.name || 'Match'} has been started. You can now enter scores.`,
          [
            {
              text: 'Enter Scores',
              onPress: () => {
                openScoringScreen(match);
              }
            },
            {
              text: 'Later',
              style: 'cancel'
            }
          ]
        );
        
        // Refresh player data to reflect the status change
        // The AuthContext should automatically refresh, but we can trigger it if needed
      } else {
        Alert.alert('Error', 'Failed to start the match. Please try again.');
      }
    } catch (error) {
      console.error('Error starting match:', error);
      Alert.alert('Error', 'Failed to start the match. Please check your connection and try again.');
    } finally {
      setIsStartingMatch(false);
    }
  };

  // Function to open the scoring screen for a match
  const openScoringScreen = (match) => {
    console.log('Opening scoring screen for match:', match.match_name || 'Unnamed match');
    navigation.navigate('ScoringScreen', { match });
  };

  // Calculate strokes given/received based on handicap difference
  // Positive = receiving strokes (you have higher handicap)
  // Negative = giving strokes (opponent has higher handicap)
  const calculateStrokesGiven = (playerHcp, opponentHcp) => {
    if (playerHcp == null || opponentHcp == null) return null;
    return playerHcp - opponentHcp; // Fixed: was backwards
  };

  // Get color for strokes display
  const getStrokesColor = (strokesGiven) => {
    if (strokesGiven > 0) return Colors.success; // Green - receiving strokes (advantage)
    if (strokesGiven < 0) return Colors.error; // Red - giving strokes (disadvantage)
    return Colors.text; // Default - even
  };

  // Function to load and show the full leaderboard
  const showFullLeaderboard = () => {
    navigation.navigate('Leaderboard');
  };

  if (isLoading) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        <LoadingSpinner 
          text="Loading SAPS Golf..."
          color={Colors.primary}
        />
      </View>
    );
  }

  // Check if user is not linked to a player
  if (user && !isLinked) {
    return (
      <View style={CommonStyles.container}>
        <StatusBar style="auto" />
        <View style={CommonStyles.emptyContainer}>
          <Text style={CommonStyles.emptyTitle}>⚠️ Account Not Linked</Text>
          <Text style={CommonStyles.emptyText}>
            Your account is not linked to a player profile. Please contact an administrator to link your account.
          </Text>
        </View>
      </View>
    );
  }

  // Production dashboard with golf features
  return (
    <View style={CommonStyles.container}>
      <StatusBar style="auto" />
      
      {/* Admin Mode Toggle - Fixed Position */}
      <View style={{
        position: 'absolute',
        top: insets.top + 8,
        right: 16,
        zIndex: 9999,
        elevation: 10,
      }}>
        <AdminModeToggle size="sm" />
      </View>
      
      {/* Hamburger Menu Button */}
      <TouchableOpacity
        onPress={toggleMenu}
        style={{
          position: 'absolute',
          left: 12,
          top: insets.top + 8,
          zIndex: 9999,
          elevation: 10,
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: 'rgba(0,0,0,0.3)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        accessibilityLabel="Open menu"
        accessibilityRole="button"
      >
        <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>☰</Text>
      </TouchableOpacity>
      <ScrollView contentContainerStyle={CommonStyles.scrollContent}>
        {/* Header with Player Name */}
        <View style={CommonStyles.header}>
          <View style={CommonStyles.headerContent}>
            <View style={CommonStyles.headerText}>
              <Text style={CommonStyles.headerTitle}>🏌️ SAPS Golf</Text>
              {player ? (
                <Text style={CommonStyles.headerSubtitle}>Welcome back, {player.name}!</Text>
              ) : (
                <Text style={CommonStyles.headerSubtitle}>Welcome back! Ready to play?</Text>
              )}
            </View>
            {/* Right placeholder to preserve centered title; sign out now in GlobalMenu */}
            <View style={{ width: 40 }} />
          </View>
        </View>

        {/* Next Match - Priority #1 */}
        {playerData?.upcomingMatches && playerData.upcomingMatches.length > 0 ? (
          <EnhancedCard
            title="🎯 Next Match"
            priority={true}
            size="md"
            dense={false}
          >
            {playerData.upcomingMatches.slice(0, 1).map((match, index) => {
              const { label: statusLabel, variant: statusVariant } = getStatusBadgeProps(match.status);
              return (
                <TouchableOpacity
                  key={match.id || index}
                  activeOpacity={0.85}
                  onPress={() => handleNextMatchPress(match)}
                  style={{ width: '100%' }}
                  accessibilityRole="button"
                  accessibilityLabel="Open match scorecard"
                >
                  <View>
                    <View style={[CommonStyles.row, CommonStyles.spaceBetween, { marginBottom: Spacing.sm }]}>                   
                      <StatusBadge status={match.status} text={statusLabel} variant={statusVariant} size="sm" />
                      {match.status === 'in_progress' && (
                        <Text style={[CommonStyles.infoText, { color: Colors.link }]}>
                          Tap to open scorecard
                        </Text>
                      )}
                    </View>
                    <View style={CommonStyles.infoRow}>
                      <Text style={CommonStyles.infoText} numberOfLines={1} ellipsizeMode="tail">
                        📍 {match.nine_played === 'back' ? 'Back 9' : 'Front 9'} {match.course_name || 'TBD'}
                      </Text>
                    </View>
                    <View style={CommonStyles.infoRow}>
                      <Text style={CommonStyles.infoText}>
                        📅 {match.tee_time
                          ? new Date(match.tee_time).toLocaleDateString()
                          : (match.match_date ? formatDateLocal(match.match_date) : '-')}
                        {" "}at{" "}
                        {match.tee_time
                          ? new Date(match.tee_time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                          : (match.tee_time_string || 'TBD')}
                      </Text>
                    </View>
                    {/* Opponent Information */}
                    <OpponentInfo match={match} />

                    {/* Strokes Given/Received */}
                    {match.player_handicap != null && match.opponent_handicap != null && (() => {
                      const strokesGiven = calculateStrokesGiven(match.player_handicap, match.opponent_handicap);
                      if (strokesGiven === null) return null;

                      console.log('🏌️ Handicap Debug:', {
                        playerHandicap: match.player_handicap,
                        opponentHandicap: match.opponent_handicap,
                        strokesGiven,
                        playerName: player?.name,
                        opponentName: match.opponent_name
                      });

                      return (
                        <View style={[CommonStyles.infoRow, { marginTop: Spacing.xs }]}> 
                          <Text style={[
                            CommonStyles.infoText,
                            {
                              color: getStrokesColor(strokesGiven),
                              fontWeight: '600'
                            }
                          ]}>
                            🏌️ {strokesGiven > 0 
                              ? `Receiving ${strokesGiven} stroke${strokesGiven !== 1 ? 's' : ''}` 
                              : strokesGiven < 0 
                                ? `Giving ${Math.abs(strokesGiven)} stroke${Math.abs(strokesGiven) !== 1 ? 's' : ''}` 
                                : 'Even strokes'}
                          </Text>
                        </View>
                      );
                    })()}
                    
                    <View style={{ marginTop: Spacing.md }}>
                      {match.status === MATCH_STATUS.IN_PROGRESS && (
                        <EnhancedButton
                          title="🚀 Continue Match"
                          onPress={() => openScoringScreen(match)}
                          variant="primary"
                          fullWidth={true}
                        />
                      )}
                      {match.status === MATCH_STATUS.SCHEDULED && (
                        <EnhancedButton
                          title="🚀 Start Match"
                          onPress={() => startMatch(match)}
                          loading={isStartingMatch}
                          disabled={isStartingMatch}
                          variant="primary"
                          fullWidth={true}
                        />
                      )}
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })}
          </EnhancedCard>
        ) : (
          <EnhancedCard 
            title="🎯 Next Match"
            priority={true}
          >
            <Text style={CommonStyles.cardDetail}>No upcoming matches scheduled</Text>
          </EnhancedCard>
        )}
        
        {/* Last Completed Match - Priority #2 */}
        {playerData?.lastCompletedMatch ? (
          <EnhancedCard 
            title="🏆 Last Match Result"
            priority={true}
            size="md"
            dense={true}
          >
            <View style={CommonStyles.infoRow}>
              <Text style={CommonStyles.infoText} numberOfLines={1} ellipsizeMode="tail">📍{playerData.lastCompletedMatch.nine_played === 'back' ? 'Back 9' : 'Front 9'} {playerData.lastCompletedMatch.course_name || 'Course'}</Text>
            </View>
            <View style={CommonStyles.infoRow}>
              <Text style={CommonStyles.infoText}>
                📅 {playerData.lastCompletedMatch.tee_time
                  ? new Date(playerData.lastCompletedMatch.tee_time).toLocaleDateString()
                  : (playerData.lastCompletedMatch.match_date
                      ? formatDateLocal(playerData.lastCompletedMatch.match_date)
                      : '-')}
                {" "}at{" "}
                {playerData.lastCompletedMatch.tee_time
                  ? new Date(playerData.lastCompletedMatch.tee_time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                  : (playerData.lastCompletedMatch.tee_time_string || 'TBD')}
              </Text>
            </View>
            {playerData.lastCompletedMatch.gross_score && (
              <Text style={CommonStyles.cardValue}>
                🏌️ Score: {playerData.lastCompletedMatch.gross_score}
                {playerData.lastCompletedMatch.points && ` (${playerData.lastCompletedMatch.points} pts)`}
              </Text>
            )}
            
            <View style={{ marginTop: Spacing.md }}>
              <EnhancedButton
                title="📊 View Full Results"
                onPress={() => {
                  // Navigate to read-only ScoringScreen for completed match
                  console.log('🔍 Navigating to read-only scorecard for completed match:', playerData.lastCompletedMatch);
                  
                  // Create match object with required data for ScoringScreen
                  const matchForScoring = {
                    ...playerData.lastCompletedMatch,
                    player_match_id: playerData.lastCompletedMatch.id,
                    match_name: playerData.lastCompletedMatch.match_name || 'Completed Match',
                    completed_date: playerData.lastCompletedMatch.match_date
                  };
                  
                  navigation.navigate('ScoringScreen', {
                    match: matchForScoring,
                    readOnly: true // Enable read-only mode
                  });
                }}
                variant="secondary"
                fullWidth={true}
              />
            </View>
          </EnhancedCard>
        ) : (
          <EnhancedCard 
            title="🏆 Last Match Result"
            priority={true}
            dense={true}
          >
            <Text style={CommonStyles.cardDetail}>No completed matches yet</Text>
          </EnhancedCard>
        )}
        
        {/* Tournament Matches Section */}
        {(tournamentMatches.length > 0 || loadingTournamentMatches) && (
          <EnhancedCard
            title="🏆 Tournament Matches"
            priority={true}
            size="md"
          >
            {loadingTournamentMatches ? (
              <View style={{ alignItems: 'center', paddingVertical: Spacing.md }}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={[CommonStyles.cardDetail, { marginTop: Spacing.xs }]}>
                  Loading tournament matches...
                </Text>
              </View>
            ) : tournamentMatches.length > 0 ? (
              <View>
                {tournamentMatches.slice(0, 3).map((match) => (
                  <TournamentMatchCard
                    key={match.id}
                    match={match}
                    onPress={() => {
                      navigation.navigate('TournamentScorecard', {
                        sessionMatchId: match.id,
                        tournamentId: match.tournament_id,
                        tournamentName: match.tournament?.name,
                      });
                    }}
                  />
                ))}
                {tournamentMatches.length > 3 && (
                  <EnhancedButton
                    title={`View All ${tournamentMatches.length} Matches`}
                    onPress={() => {
                      // Navigate to the tournament details with schedule tab
                      const firstMatch = tournamentMatches[0];
                      if (firstMatch?.tournament_id) {
                        navigation.navigate('TournamentDetails', {
                          tournamentId: firstMatch.tournament_id,
                          tournamentName: firstMatch.tournament?.name,
                          initialTab: 'schedule',
                        });
                      } else {
                        navigation.navigate('Tournaments');
                      }
                    }}
                    variant="secondary"
                    fullWidth={true}
                  />
                )}
              </View>
            ) : null}
          </EnhancedCard>
        )}

        {/* Draft Card - Load draft info and show compact version if completed */}
        <DraftCard navigation={navigation} />
        
        {/* Secondary Info - Leaderboard, Pot Games & Team */}
        <View style={CommonStyles.section}>
          <View style={CommonStyles.buttonRow}>
            {/* Leaderboard Quick Info */}
            <EnhancedCard
              title="🏆 Leaderboard"
              onPress={showFullLeaderboard}
              style={{ flex: 1, marginRight: Spacing.sm }}
            >
              {playerData?.playerLeaderboardEntry ? (
                <View style={CommonStyles.centerContent}>
                  <Text style={CommonStyles.cardValue}>#{playerData.playerLeaderboardEntry.rank}</Text>
                  <Text style={CommonStyles.cardDetail}>{playerData.playerLeaderboardEntry.total_points} pts</Text>
                </View>
              ) : (
                <Text style={[CommonStyles.cardDetail, { textAlign: 'center' }]}>Tap to View</Text>
              )}
            </EnhancedCard>
            
            {/* Pot Games Quick Info */}
            <EnhancedCard
              title="💰 Pot Games"
              onPress={() => navigation.navigate('PotGames')}
              style={{ flex: 1, marginHorizontal: Spacing.sm }}
            >
              <View style={CommonStyles.centerContent}>
                <Text style={CommonStyles.cardValue}>💵</Text>
                <Text style={CommonStyles.cardDetail}>View Status</Text>
              </View>
            </EnhancedCard>
            
            {/* Team Quick Info */}
            <EnhancedCard
              title={playerData?.teamInfo?.season_type === 'individual' ? '🏌️ Season' : '👥 Team'}
              onPress={() => {
                if (playerData?.teamInfo?.team_id) {
                  navigation.navigate('Team', {
                    teamId: playerData.teamInfo.team_id,
                    teamName: playerData.teamInfo.team_name
                  });
                } else {
                  // Navigate to team screen even without team info - it will handle historical data
                  navigation.navigate('Team');
                }
              }}
              style={{ flex: 1, marginLeft: Spacing.sm }}
            >
              {playerData?.teamInfo ? (
                <View style={CommonStyles.centerContent}>
                  {playerData.teamInfo.season_type === 'individual' ? (
                    <>
                      <Text style={CommonStyles.cardValue}>Individual</Text>
                      <Text style={CommonStyles.cardDetail}>Head-to-Head</Text>
                    </>
                  ) : (
                    <>
                      <Text style={CommonStyles.cardValue}>{playerData.teamInfo.team_name}</Text>
                      <Text style={CommonStyles.cardDetail}>Position #{playerData.teamInfo.player_position}</Text>
                    </>
                  )}
                </View>
              ) : (
                <Text style={[CommonStyles.cardDetail, { textAlign: 'center' }]}>No Team</Text>
              )}
            </EnhancedCard>
          </View>
        </View>
        
      </ScrollView>
    </View>
  );
}

// All styles have been moved to CommonStyles.js for better maintainability
