import React, { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '../hooks/useAuth';
import { ActivityIndicator } from 'react-native-paper';

// Auth Screens
import LoginScreen from '../screens/auth/LoginScreen';

// Main Screens
import DashboardScreen from '../screens/DashboardScreen';

// Simple screen types
export type AppScreen = 'dashboard' | 'team' | 'leaderboard' | 'schedule' | 'scorecard';

// Simple navigator that avoids React Navigation compatibility issues
export default function AppNavigator() {
  const { isAuthenticated, loading, initialized } = useAuth();
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('dashboard');

  // Show loading screen while initializing auth
  if (loading && !initialized) {
    return (
      <View style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#f5f8f5',
      }}>
        <ActivityIndicator size="large" color="#356935" />
      </View>
    );
  }

  // Show login screen if not authenticated
  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  // Show main app screens
  switch (currentScreen) {
    case 'dashboard':
      return <DashboardScreen onNavigate={setCurrentScreen} />;
    case 'team':
      // TODO: Phase 2 - Add TeamScreen
      return <DashboardScreen onNavigate={setCurrentScreen} />;
    case 'leaderboard':
      // TODO: Phase 2 - Add LeaderboardScreen
      return <DashboardScreen onNavigate={setCurrentScreen} />;
    case 'schedule':
      // TODO: Phase 2 - Add ScheduleScreen
      return <DashboardScreen onNavigate={setCurrentScreen} />;
    case 'scorecard':
      // TODO: Phase 3 - Add ScorecardScreen integration
      return <DashboardScreen onNavigate={setCurrentScreen} />;
    default:
      return <DashboardScreen onNavigate={setCurrentScreen} />;
  }
}
