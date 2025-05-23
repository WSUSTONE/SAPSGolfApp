import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { NavigationContainer } from '@react-navigation/native';
import { RootStackParamList } from './navigationTypes';

// Screens
import LoginScreen from '../screens/auth/LoginScreen';
import MatchListScreen from '../screens/matches/MatchListScreen';
import MatchDetailScreen from '../screens/matches/MatchDetailScreen';
import ScorecardScreen from '../screens/scoring/ScorecardScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function AppNavigator() {
  // TODO: Add authentication state check
  const isAuthenticated = false;

  return (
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
            <Stack.Screen name="MatchList" component={MatchListScreen} />
            <Stack.Screen 
              name="MatchDetail" 
              component={MatchDetailScreen} 
              options={{
                headerShown: true,
                title: 'Match Details',
              }}
            />
            <Stack.Screen 
              name="Scorecard" 
              component={ScorecardScreen}
              options={{
                headerShown: true,
                title: 'Scorecard',
              }}
            />
          </>
        ) : (
          // Auth screens
          <Stack.Screen name="Login" component={LoginScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
