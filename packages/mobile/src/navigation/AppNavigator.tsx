import React, { useCallback } from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { RootStackParamList, MainTabParamList } from './navigationTypes';
import { useAuth } from '../hooks/useAuth';
import { ActivityIndicator, Snackbar, useTheme } from 'react-native-paper';
import { View, Text, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { logComponentRender } from '../utils/debugLogger';
import NetworkAwareView from '../components/NetworkAwareView';
import { getMobileService } from '../hooks/useMobileService';

// Auth Screens
import LoginScreen from '../screens/auth/LoginScreen';
import SignupScreen from '../screens/auth/SignupScreen';
import ForgotPasswordScreen from '../screens/auth/ForgotPasswordScreen';
import VerifyEmailScreen from '../screens/auth/VerifyEmailScreen';

// Main Screens
import DashboardScreen from '../screens/dashboard/DashboardScreen';
import MatchListScreen from '../screens/matches/MatchListScreen';
import MatchDetailScreen from '../screens/matches/MatchDetailScreen';
import ScorecardScreen from '../screens/scoring/ScorecardScreen';
import LeaderboardScreen from '../screens/leaderboard/LeaderboardScreen';

import TeamScreen from '../screens/teams/TeamScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

// Main tab navigator for authenticated users
function MainTabNavigator() {
  logComponentRender('MainTabNavigator');
  const theme = useTheme();
  
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.outline,
        tabBarStyle: { paddingBottom: 5, height: 60 },
        headerShown: false,
      }}
    >
      <Tab.Screen 
        name="Dashboard" 
        component={DashboardScreen} 
        options={{
          tabBarIcon: ({ color, size }) => (
            <Icon name="view-dashboard-outline" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen 
        name="Matches" 
        component={MatchListScreen} 
        options={{
          tabBarIcon: ({ color, size }) => (
            <Icon name="golf" color={color} size={size} />
          ),
        }}
      />
      <Tab.Screen 
        name="Leaderboard" 
        component={LeaderboardScreen} 
        options={{
          tabBarIcon: ({ color, size }) => (
            <Icon name="trophy-outline" color={color} size={size} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// Main stack navigator
export default function AppNavigator() {
  logComponentRender('AppNavigator');
  const { isAuthenticated, loading, initialized } = useAuth();
  const theme = useTheme();
  const [snackbarVisible, setSnackbarVisible] = React.useState(false);
  const [snackbarMessage, setSnackbarMessage] = React.useState('');
  
  // Handle offline mode
  const handleOffline = useCallback(() => {
    // Optionally pre-load important cached data when going offline
    setSnackbarMessage('You are now offline. Limited functionality available.');
    setSnackbarVisible(true);
  }, []);
  
  // Handle coming back online
  const handleOnline = useCallback(() => {
    // Refresh data when coming back online
    const mobileService = getMobileService();
    // Clear snackbar
    setSnackbarMessage('Back online! Refreshing data...');
    setSnackbarVisible(true);
    
    // Auto-hide the snackbar after 3 seconds
    setTimeout(() => setSnackbarVisible(false), 3000);
  }, []);
  
  // Show loading screen while initializing auth
  if (loading && !initialized) {
    return (
      <View style={{
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
      }}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <NetworkAwareView onOffline={handleOffline} onOnline={handleOnline}>
      <NavigationContainer>
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
          }}
        >
        {isAuthenticated ? (
          // Authenticated screens
          <>
            <Stack.Screen name="Main" component={MainTabNavigator} />
            <Stack.Screen 
              name="MatchDetail" 
              component={MatchDetailScreen} 
              options={{
                headerShown: true,
                title: 'Match Details',
                headerTitleStyle: { fontFamily: 'System', fontSize: 18, fontWeight: '600' },
                headerTitleAlign: 'center'
              }}
            />
            <Stack.Screen 
              name="Scorecard" 
              component={ScorecardScreen}
              options={{
                headerShown: true,
                title: 'Scorecard',
                headerTitleStyle: { fontFamily: 'System', fontSize: 18, fontWeight: '600' },
                headerTitleAlign: 'center'
              }}
            />
            <Stack.Screen 
              name="TeamView" 
              component={TeamScreen}
              options={{
                headerShown: true,
                title: 'Team Details',
                headerTitleStyle: { fontFamily: 'System', fontSize: 18, fontWeight: '600' },
                headerTitleAlign: 'center'
              }}
            />
          </>
        ) : (
          // Auth screens
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Signup" component={SignupScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
          </>
        )}
        </Stack.Navigator>
        <Snackbar
          visible={snackbarVisible}
          onDismiss={() => setSnackbarVisible(false)}
          duration={3000}
          action={{
            label: 'Dismiss',
            onPress: () => setSnackbarVisible(false),
          }}
        >
          {snackbarMessage}
        </Snackbar>
      </NavigationContainer>
    </NetworkAwareView>
  );
}
