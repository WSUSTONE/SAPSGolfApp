import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import LoginScreen from './src/components/LoginScreen';
import { HorizontalScorecardView } from './src/components/golf/HorizontalScorecardView';
import ScoringScreen from './src/screens/ScoringScreen';

// Main authenticated app content
function AuthenticatedApp() {
  const { user, player, playerData, signOut, isLoading } = useAuth();
  const [showScorecardResults, setShowScorecardResults] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [isStartingMatch, setIsStartingMatch] = useState(false);
  const [showScoringScreen, setShowScoringScreen] = useState(false);
  const [selectedMatchForScoring, setSelectedMatchForScoring] = useState(null);

  // Function to start a scheduled match
  const startMatch = async (match) => {
    try {
      setIsStartingMatch(true);
      console.log('Starting match - full object:', match);
      console.log('Match name:', match.match_name);
      console.log('Match ID:', match.match_id || match.id);
      
      // Import the matches service from the configured serviceFactory
      const { serviceFactory } = await import('./src/config/supabase');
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
      const updatedMatch = await matchesService.updateMatchStatus(matchId, 'in_progress');
      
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
    setSelectedMatchForScoring(match);
    setShowScoringScreen(true);
  };

  // Function to close the scoring screen
  const closeScoringScreen = () => {
    setShowScoringScreen(false);
    setSelectedMatchForScoring(null);
    // TODO: Refresh player data to reflect any score changes
  };

  if (isLoading) {
    return (
      <View style={testStyles.container}>
        <StatusBar style="auto" />
        <View style={testStyles.loadingContainer}>
          <ActivityIndicator size="large" color="#34C759" />
          <Text style={testStyles.loadingText}>Loading SAPS Golf...</Text>
        </View>
      </View>
    );
  }

  // Production dashboard with golf features
  return (
    <View style={testStyles.container}>
      <StatusBar style="auto" />
      <ScrollView contentContainerStyle={testStyles.scrollContent}>
        {/* Header with Player Name */}
        <View style={testStyles.header}>
          <View style={testStyles.headerContent}>
            <View style={testStyles.headerText}>
              <Text style={testStyles.title}>🏌️ SAPS Golf</Text>
              {player ? (
                <Text style={testStyles.playerWelcome}>Welcome back, {player.name}!</Text>
              ) : (
                <Text style={testStyles.subtitle}>Welcome back! Ready to play?</Text>
              )}
            </View>
            <TouchableOpacity 
              style={testStyles.headerLogoutButton}
              onPress={async () => {
                Alert.alert(
                  'Sign Out',
                  'Are you sure you want to sign out?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { 
                      text: 'Sign Out', 
                      style: 'destructive',
                      onPress: async () => {
                        const result = await signOut();
                        if (result.error) {
                          Alert.alert('Error', 'Failed to sign out');
                        }
                      }
                    }
                  ]
                );
              }}
            >
              <Text style={testStyles.headerLogoutText}>🚪</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Next Match - Priority #1 */}
        {playerData?.upcomingMatches && playerData.upcomingMatches.length > 0 ? (
          <View style={[testStyles.card, testStyles.priorityCard]}>
            <Text style={testStyles.priorityCardTitle}>🎯 Next Match</Text>
            {playerData.upcomingMatches.slice(0, 1).map((match, index) => (
              <View key={match.id || index} style={testStyles.nextMatchCard}>
                <Text style={testStyles.nextMatchTitle}>{match.match_name || 'Golf Match'}</Text>
                <Text style={testStyles.nextMatchDetail}>📍 {match.course_name || 'TBD'}</Text>
                <Text style={testStyles.nextMatchDetail}>
                  📅 {match.match_date ? new Date(match.match_date).toLocaleDateString() : 'Date TBD'}
                  {match.tee_time && ` | ⏰ ${match.tee_time}`}
                </Text>
                {match.status === 'in_progress' && (
                  <TouchableOpacity 
                    style={[testStyles.startButton, testStyles.activeMatchButton]}
                    onPress={() => openScoringScreen(match)}
                  >
                    <Text style={testStyles.buttonText}>🚀 Continue Match</Text>
                  </TouchableOpacity>
                )}
                {match.status === 'scheduled' && (
                  <TouchableOpacity 
                    style={[testStyles.startButton, testStyles.scheduledMatchButton]}
                    onPress={() => startMatch(match)}
                    disabled={isStartingMatch}
                  >
                    <Text style={testStyles.buttonText}>
                      {isStartingMatch ? '⏳ Starting...' : '🚀 Start Match'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        ) : (
          <View style={[testStyles.card, testStyles.priorityCard]}>
            <Text style={testStyles.priorityCardTitle}>🎯 Next Match</Text>
            <View style={testStyles.nextMatchCard}>
              <Text style={testStyles.nextMatchDetail}>No upcoming matches scheduled</Text>
              <Text style={testStyles.nextMatchDetail}>🏌️ Check back later for new tournaments!</Text>
            </View>
          </View>
        )}
        
        {/* Last Completed Match - Priority #2 */}
        {playerData?.lastCompletedMatch ? (
          <View style={[testStyles.card, testStyles.priorityCard]}>
            <Text style={testStyles.priorityCardTitle}>🏆 Last Match Result</Text>
            <View style={testStyles.lastMatchCard}>
              <Text style={testStyles.lastMatchTitle}>{playerData.lastCompletedMatch.match_name || 'Golf Match'}</Text>
              <Text style={testStyles.lastMatchDetail}>📍 {playerData.lastCompletedMatch.course_name || 'Course'}</Text>
              <Text style={testStyles.lastMatchDetail}>
                📅 {playerData.lastCompletedMatch.match_date ? new Date(playerData.lastCompletedMatch.match_date).toLocaleDateString() : 'Recent'}
              </Text>
              {playerData.lastCompletedMatch.gross_score && (
                <Text style={testStyles.lastMatchScore}>
                  🏌️ Score: {playerData.lastCompletedMatch.gross_score}
                  {playerData.lastCompletedMatch.points && ` (${playerData.lastCompletedMatch.points} pts)`}
                </Text>
              )}
              <TouchableOpacity 
                style={[testStyles.startButton, testStyles.viewResultsButton]}
                onPress={() => {
                  setSelectedMatch(playerData.lastCompletedMatch);
                  setShowScorecardResults(true);
                }}
              >
                <Text style={testStyles.buttonText}>📊 View Full Results</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={[testStyles.card, testStyles.priorityCard]}>
            <Text style={testStyles.priorityCardTitle}>🏆 Last Match Result</Text>
            <View style={testStyles.lastMatchCard}>
              <Text style={testStyles.lastMatchDetail}>No completed matches yet</Text>
              <Text style={testStyles.lastMatchDetail}>🏌️ Play your first match to see results!</Text>
            </View>
          </View>
        )}
        
        {/* Secondary Info - Leaderboard & Team */}
        <View style={testStyles.secondarySection}>
          <View style={testStyles.secondaryRow}>
            {/* Leaderboard Quick Info */}
            <TouchableOpacity 
              style={testStyles.secondaryCard}
              onPress={() => Alert.alert('Leaderboard', 'Opening full leaderboard...')}
            >
              <Text style={testStyles.secondaryTitle}>🏆 Leaderboard</Text>
              {playerData?.playerLeaderboardEntry ? (
                <>
                  <Text style={testStyles.secondaryValue}>#{playerData.playerLeaderboardEntry.rank}</Text>
                  <Text style={testStyles.secondaryDetail}>{playerData.playerLeaderboardEntry.total_points} pts</Text>
                </>
              ) : (
                <Text style={testStyles.secondaryDetail}>Coming Soon</Text>
              )}
            </TouchableOpacity>
            
            {/* Team Quick Info */}
            <TouchableOpacity 
              style={testStyles.secondaryCard}
              onPress={() => Alert.alert('Team', 'Opening team details...')}
            >
              <Text style={testStyles.secondaryTitle}>👥 Team</Text>
              {playerData?.teamInfo ? (
                <>
                  <Text style={testStyles.secondaryValue}>{playerData.teamInfo.team_name}</Text>
                  <Text style={testStyles.secondaryDetail}>Position #{playerData.teamInfo.player_position}</Text>
                </>
              ) : (
                <Text style={testStyles.secondaryDetail}>No Team</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>    
        
      </ScrollView>
      
      {/* Match Results Modal */}
      <Modal
        visible={showScorecardResults}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowScorecardResults(false)}
      >
        {selectedMatch && (
          <View style={testStyles.modalContainer}>
            <View style={testStyles.modalHeader}>
              <TouchableOpacity 
                onPress={() => setShowScorecardResults(false)}
                style={testStyles.closeButton}
              >
                <Text style={testStyles.closeButtonText}>✕ Close</Text>
              </TouchableOpacity>
              <Text style={testStyles.modalTitle}>Match Results</Text>
              <View style={{ width: 60 }} />
            </View>
            
            <ScrollView style={testStyles.modalContent}>
              <View style={testStyles.matchResultsCard}>
                <Text style={testStyles.matchResultsTitle}>
                  {selectedMatch.match_name || 'Golf Match'}
                </Text>
                <Text style={testStyles.matchResultsDetail}>
                  📍 {selectedMatch.course_name || 'Course'}
                </Text>
                <Text style={testStyles.matchResultsDetail}>
                  📅 {selectedMatch.match_date ? new Date(selectedMatch.match_date).toLocaleDateString() : 'Recent'}
                </Text>
                
                <View style={testStyles.scoresContainer}>
                  <View style={testStyles.playerScore}>
                    <Text style={testStyles.playerName}>🏌️ You</Text>
                    <Text style={testStyles.scoreValue}>
                      Gross: {selectedMatch.gross_score || 'N/A'}
                    </Text>
                    <Text style={testStyles.scoreValue}>
                      Net: {selectedMatch.net_score || 'N/A'}
                    </Text>
                    <Text style={testStyles.pointsValue}>
                      Points: {selectedMatch.points || 0}
                    </Text>
                  </View>
                  
                  <Text style={testStyles.vsText}>VS</Text>
                  
                  <View style={testStyles.playerScore}>
                    <Text style={testStyles.playerName}>
                      🏌️ {selectedMatch.opponent_name || 'Opponent'}
                    </Text>
                    <Text style={testStyles.scoreValue}>
                      Gross: {selectedMatch.opponent_gross_score || 'N/A'}
                    </Text>
                    <Text style={testStyles.scoreValue}>
                      Net: {selectedMatch.opponent_net_score || 'N/A'}
                    </Text>
                    <Text style={testStyles.pointsValue}>
                      Points: {selectedMatch.opponent_points || 0}
                    </Text>
                  </View>
                </View>
                
                <View style={testStyles.matchOutcome}>
                  <Text style={testStyles.outcomeText}>
                    {selectedMatch.points > selectedMatch.opponent_points 
                      ? '🏆 You Won!' 
                      : selectedMatch.points < selectedMatch.opponent_points 
                      ? '😔 You Lost' 
                      : '🤝 Tied Match'
                    }
                  </Text>
                </View>
                
                <TouchableOpacity 
                  style={testStyles.scorecardButton}
                  onPress={() => {
                    Alert.alert(
                      'Detailed Scorecard',
                      'Hole-by-hole scorecard view will be available when score data is loaded from the database.',
                      [{ text: 'OK' }]
                    );
                  }}
                >
                  <Text style={testStyles.scorecardButtonText}>📊 View Detailed Scorecard</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        )}
      </Modal>

      {/* Hole-by-Hole Scoring Screen Modal */}
      <Modal
        visible={showScoringScreen}
        animationType="slide"
        presentationStyle="fullScreen"
      >
        {selectedMatchForScoring && (
          <ScoringScreen 
            match={selectedMatchForScoring}
            onClose={closeScoringScreen}
          />
        )}
      </Modal>
    </View>
  );
}

const testStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  scrollContent: {
    padding: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#000000',
    textAlign: 'center',
    marginBottom: 20,
  },
  subtitle: {
    fontSize: 18,
    fontWeight: '400',
    color: '#333333',
    textAlign: 'center',
    marginBottom: 30,
  },
  section: {
    marginBottom: 25,
    padding: 15,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 10,
  },
  small: {
    fontSize: 14,
    color: '#000000',
    marginBottom: 5,
  },
  medium: {
    fontSize: 18,
    color: '#000000',
    marginBottom: 5,
  },
  large: {
    fontSize: 24,
    color: '#000000',
    marginBottom: 5,
  },
  xlarge: {
    fontSize: 32,
    color: '#000000',
    marginBottom: 5,
  },
  normal: {
    fontSize: 16,
    fontWeight: '400',
    color: '#000000',
    marginBottom: 5,
  },
  semibold: {
    fontSize: 16,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 5,
  },
  bold: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 5,
  },
  black: {
    fontSize: 16,
    color: '#000000',
    marginBottom: 5,
  },
  gray: {
    fontSize: 16,
    color: '#666666',
    marginBottom: 5,
  },
  blue: {
    fontSize: 16,
    color: '#0066cc',
    marginBottom: 5,
  },
  green: {
    fontSize: 16,
    color: '#00aa00',
    marginBottom: 5,
  },
  button: {
    backgroundColor: '#007AFF',
    padding: 15,
    borderRadius: 8,
    marginVertical: 10,
    alignItems: 'center',
  },
  nextButton: {
    backgroundColor: '#34C759',
    padding: 15,
    borderRadius: 8,
    marginVertical: 10,
    alignItems: 'center',
  },
  backButton: {
    backgroundColor: '#FF9500',
    padding: 15,
    borderRadius: 8,
    marginVertical: 10,
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  card: {
    backgroundColor: '#f9f9f9',
    padding: 20,
    borderRadius: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
    marginBottom: 15,
  },
  cardText: {
    fontSize: 16,
    color: '#333333',
    marginBottom: 8,
  },
  actionButton: {
    backgroundColor: '#34C759',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    alignItems: 'center',
  },
  startButton: {
    backgroundColor: '#007AFF',
    padding: 12,
    borderRadius: 8,
    marginTop: 10,
    alignItems: 'center',
  },
  // Enhanced dashboard styles
  header: {
    marginBottom: 25,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerText: {
    flex: 1,
  },
  headerLogoutButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: '#FF3B30',
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerLogoutText: {
    fontSize: 16,
    color: '#ffffff',
  },
  playerWelcome: {
    fontSize: 18,
    fontWeight: '600',
    color: '#34C759',
    marginTop: 4,
  },
  playerStats: {
    backgroundColor: '#f0f8f0',
    padding: 20,
    borderRadius: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#c8e6c8',
  },
  statsTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2d5a2d',
    marginBottom: 15,
    textAlign: 'center',
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: '700',
    color: '#34C759',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    fontWeight: '500',
  },
  handicapText: {
    fontSize: 14,
    color: '#2d5a2d',
    textAlign: 'center',
    marginTop: 10,
    fontWeight: '500',
  },
  teamInfo: {
    alignItems: 'center',
  },
  teamName: {
    fontSize: 20,
    fontWeight: '700',
    color: '#007AFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  teamDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
    textAlign: 'center',
  },
  leaderboardInfo: {
    alignItems: 'center',
  },
  leaderboardRank: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FF9500',
    marginBottom: 8,
  },
  leaderboardDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
    textAlign: 'center',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1a1a1a',
  },
  closeButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e0e0e0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#666',
  },
  modalContent: {
    flex: 1,
    padding: 16,
  },
  matchInfoCard: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  courseInfo: {
    fontSize: 16,
    color: '#333',
    marginBottom: 8,
  },
  dateInfo: {
    fontSize: 16,
    color: '#333',
    marginBottom: 8,
  },
  timeInfo: {
    fontSize: 16,
    color: '#333',
  },
  scoresCard: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  scoresTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 16,
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  scoreLabel: {
    fontSize: 16,
    color: '#666',
  },
  scoreValue: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  pointsValue: {
    color: '#007AFF',
    fontWeight: '700',
  },
  opponentSection: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
  },
  opponentTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#8b0000',
    marginBottom: 12,
  },
  resultCard: {
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  resultTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 8,
  },
  resultText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#333',
  },
  scorecardButton: {
    backgroundColor: '#007AFF',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 16,
  },
  scorecardButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  priorityCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
    backgroundColor: '#f8f9ff',
  },
  priorityCardTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#007AFF',
    marginBottom: 12,
  },
  nextMatchCard: {
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 6,
    marginTop: 8,
  },
  nextMatchTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 6,
  },
  nextMatchDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  lastMatchCard: {
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 6,
    marginTop: 8,
  },
  lastMatchTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1a1a1a',
    marginBottom: 6,
  },
  lastMatchDetail: {
    fontSize: 14,
    color: '#666',
    marginBottom: 4,
  },
  lastMatchScore: {
    fontSize: 14,
    fontWeight: '600',
    color: '#34C759',
    marginBottom: 8,
  },
  activeMatchButton: {
    backgroundColor: '#FF3B30',
  },
  scheduledMatchButton: {
    backgroundColor: '#FF9500',
  },
  viewResultsButton: {
    backgroundColor: '#34C759',
  },
  secondarySection: {
    marginTop: 8,
  },
  secondaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  secondaryCard: {
    flex: 1,
    backgroundColor: 'white',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  secondaryTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  secondaryValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  secondaryDetail: {
    fontSize: 12,
    color: '#999',
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  matchCard: {
    backgroundColor: '#ffffff',
    padding: 15,
    borderRadius: 8,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: '#34C759',
  },
  matchTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#000000',
    marginBottom: 8,
  },
  matchDetail: {
    fontSize: 14,
    color: '#666666',
    marginBottom: 4,
  },
  activityItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  activityText: {
    fontSize: 14,
    color: '#333333',
    flex: 1,
  },
  activityTime: {
    fontSize: 12,
    color: '#999999',
  },
  navSection: {
    marginTop: 20,
  },
  // Loading styles
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 18,
    color: '#34C759',
    marginTop: 10,
    fontWeight: '500',
  },
  // User info styles
  userInfo: {
    backgroundColor: '#e8f5e8',
    padding: 15,
    borderRadius: 8,
    marginBottom: 20,
    borderLeftWidth: 4,
    borderLeftColor: '#34C759',
  },
  userText: {
    fontSize: 16,
    color: '#2d5a2d',
    fontWeight: '500',
    marginBottom: 4,
  },
  userSubtext: {
    fontSize: 14,
    color: '#5a7a5a',
    marginBottom: 4,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#c8e6c8',
  },
  statText: {
    fontSize: 12,
    color: '#2d5a2d',
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  logoutButton: {
    backgroundColor: '#FF3B30',
    padding: 12,
    borderRadius: 8,
    marginTop: 10,
    alignItems: 'center',
  },
});

// Main App component that handles authentication state
function AppContent() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={testStyles.container}>
        <StatusBar style="auto" />
        <View style={testStyles.loadingContainer}>
          <ActivityIndicator size="large" color="#34C759" />
          <Text style={testStyles.loadingText}>Connecting to SAPS Golf...</Text>
        </View>
      </View>
    );
  }

  if (!user) {
    return <LoginScreen onLoginSuccess={() => {}} />;
  }

  return <AuthenticatedApp />;
}

// Root App component with AuthProvider
export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
