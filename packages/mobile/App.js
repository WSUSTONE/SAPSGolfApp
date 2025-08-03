import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import LoginScreen from './src/components/LoginScreen';

// Main authenticated app content
function AuthenticatedApp() {
  const { user, player, playerData, signOut, isLoading } = useAuth();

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

        {/* Player Stats */}
        {player && playerData?.currentSeasonStats && (
          <View style={testStyles.playerStats}>
            <Text style={testStyles.statsTitle}>📊 Season Statistics</Text>
            <View style={testStyles.statsRow}>
              <View style={testStyles.statItem}>
                <Text style={testStyles.statNumber}>#{playerData.currentSeasonStats.position}</Text>
                <Text style={testStyles.statLabel}>Position</Text>
              </View>
              <View style={testStyles.statItem}>
                <Text style={testStyles.statNumber}>{playerData.currentSeasonStats.matches_played}</Text>
                <Text style={testStyles.statLabel}>Matches</Text>
              </View>
              <View style={testStyles.statItem}>
                <Text style={testStyles.statNumber}>{playerData.currentSeasonStats.average_gross_score?.toFixed(1) || 'N/A'}</Text>
                <Text style={testStyles.statLabel}>Avg Score</Text>
              </View>
            </View>
            {player.index && (
              <Text style={testStyles.handicapText}>⛳ Handicap Index: {player.index}</Text>
            )}
          </View>
        )}
        
        {/* Quick Actions */}
        <View style={testStyles.card}>
          <Text style={testStyles.cardTitle}>⚡ Quick Actions</Text>
          <View style={testStyles.buttonRow}>
            <TouchableOpacity 
              style={[testStyles.actionButton, { backgroundColor: '#34C759' }]}
              onPress={() => Alert.alert('Leaderboard', 'Opening leaderboard...')}
            >
              <Text style={testStyles.buttonText}>🏆 Leaderboard</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[testStyles.actionButton, { backgroundColor: '#007AFF' }]}
              onPress={() => Alert.alert('Teams', 'Opening teams...')}
            >
              <Text style={testStyles.buttonText}>👥 Teams</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Active Matches */}
        <View style={testStyles.card}>
          <Text style={testStyles.cardTitle}>🎯 Active Matches</Text>
          
          <View style={testStyles.matchCard}>
            <Text style={testStyles.matchTitle}>Weekly Tournament</Text>
            <Text style={testStyles.matchDetail}>📍 Pine Valley Golf Club</Text>
            <Text style={testStyles.matchDetail}>👥 4 Players | ⏰ Started 2:30 PM</Text>
            <Text style={testStyles.matchDetail}>🏌️ Hole 6 of 18</Text>
            <TouchableOpacity 
              style={testStyles.startButton}
              onPress={() => Alert.alert('Match Options', 'Choose view type:', [
                { text: 'Scorecard View', onPress: () => Alert.alert('Scorecard', 'Opening full scorecard...') },
                { text: 'Hole-by-Hole', onPress: () => Alert.alert('Hole View', 'Opening current hole...') },
                { text: 'Cancel', style: 'cancel' }
              ])}
            >
              <Text style={testStyles.buttonText}>▶️ Continue Match</Text>
            </TouchableOpacity>
          </View>

          <View style={testStyles.matchCard}>
            <Text style={testStyles.matchTitle}>Team Championship</Text>
            <Text style={testStyles.matchDetail}>📍 Oakwood Country Club</Text>
            <Text style={testStyles.matchDetail}>👥 8 Players | ⏰ Starts 4:00 PM</Text>
            <TouchableOpacity 
              style={[testStyles.startButton, { backgroundColor: '#FF9500' }]}
              onPress={() => Alert.alert('New Match', 'Starting new match...')}
            >
              <Text style={testStyles.buttonText}>🆕 Start New Match</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Activity */}
        <View style={testStyles.card}>
          <Text style={testStyles.cardTitle}>📈 Recent Activity</Text>
          <View style={testStyles.activityItem}>
            <Text style={testStyles.activityText}>🏆 John Smith shot -2 at Pine Valley</Text>
            <Text style={testStyles.activityTime}>2 hours ago</Text>
          </View>
          <View style={testStyles.activityItem}>
            <Text style={testStyles.activityText}>🎯 Eagles team won weekly tournament</Text>
            <Text style={testStyles.activityTime}>1 day ago</Text>
          </View>
          <View style={testStyles.activityItem}>
            <Text style={testStyles.activityText}>⭐ New course record set: 64 strokes</Text>
            <Text style={testStyles.activityTime}>3 days ago</Text>
          </View>
        </View>

        {/* Navigation */}
        <View style={testStyles.navSection}>
          <TouchableOpacity 
            style={testStyles.backButton} 
            onPress={() => setCurrentScreen('test')}
          >
            <Text style={testStyles.buttonText}>🔧 Back to Text Test</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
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
