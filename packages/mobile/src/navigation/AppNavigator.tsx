import React, { useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useAuth } from '../hooks/useAuth';

// Auth Screens
import SimpleLoginScreen from '../screens/auth/SimpleLoginScreen';

// Main Screens
import ProductionDashboard from '../screens/ProductionDashboard';
import TeamScreen from '../screens/TeamScreen';
import ScheduleScreen from '../screens/ScheduleScreen';
import LeaderboardScreen from '../screens/LeaderboardScreen';
import MobileScorecardScreen from '../screens/MobileScorecardScreen';

// Simple screen types
export type AppScreen = 'dashboard' | 'team' | 'leaderboard' | 'schedule' | 'scorecard';

// Simple navigator that avoids React Navigation compatibility issues
export default function AppNavigator() {
  const { isAuthenticated, loading, initialized } = useAuth();
  const [currentScreen, setCurrentScreen] = useState<AppScreen>('dashboard');
  const [scorecardMatchId, setScorecardMatchId] = useState<string | undefined>(undefined);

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
    return <SimpleLoginScreen />;
  }

  // Show main app screens
  switch (currentScreen) {
    case 'dashboard':
      return <ProductionDashboard onNavigate={setCurrentScreen} />;
    case 'team':
      return <TeamScreen onBack={() => setCurrentScreen('dashboard')} />;
    case 'leaderboard':
      return <LeaderboardScreen onBack={() => setCurrentScreen('dashboard')} />;
    case 'schedule':
      return <ScheduleScreen 
        onBack={() => setCurrentScreen('dashboard')} 
        onNavigateToScorecard={(matchId: string) => {
          setScorecardMatchId(matchId);
          setCurrentScreen('scorecard');
        }}
      />;
    case 'scorecard':
      return <MobileScorecardScreen 
        playerMatchId={scorecardMatchId}
        onBack={() => {
          setScorecardMatchId(undefined);
          setCurrentScreen('schedule');
        }} 
      />;
    default:
      return <ProductionDashboard onNavigate={setCurrentScreen} />;
  }
}
