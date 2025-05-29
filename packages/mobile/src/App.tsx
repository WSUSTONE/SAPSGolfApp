// Standard React import (we're now using React 19.0.0 consistently across packages)
import React, { useState, useEffect, useContext } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as PaperProvider, MD3LightTheme as DefaultTheme } from 'react-native-paper';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, StyleSheet } from 'react-native';
import AppNavigator from './navigation/AppNavigator';
import { AuthProvider, AuthContext } from './contexts/AuthContext';
import { NetInfoProvider } from './contexts/NetInfoContext';
import MobileLoginScreen from './components/MobileLoginScreen';

// AuthGate: Renders AppNavigator if authenticated, otherwise MobileLoginScreen
const AuthGate = () => {
  const { user, loading } = useContext(AuthContext);
  if (loading) return null; // Optionally render a loading spinner
  return user ? <AppNavigator /> : <MobileLoginScreen />;
};

const theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: '#356935',    // Golf green
    secondary: '#3e62ad',  // Sky blue
    tertiary: '#a67c52',   // Sand bunker
    background: '#f5f8f5',
    surface: '#ffffff',
    error: '#b00020',
    success: '#3c9d4e',
  },
};

export default function App() {
  return (
    <View style={{ flex: 1 }}>
      {/* @ts-ignore - Ignoring TypeScript error for GestureHandlerRootView children prop */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <PaperProvider theme={theme}>
            <NetInfoProvider>
              <AuthProvider>
                <AuthGate />
              </AuthProvider>
            </NetInfoProvider>
          </PaperProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  errorText: {
    fontSize: 16,
    color: 'red',
    marginBottom: 16,
    textAlign: 'center',
  },
  errorDetail: {
    fontSize: 14,
    marginBottom: 16,
    textAlign: 'center',
  },
  loadingText: {
    fontSize: 16,
    marginTop: 16,
    textAlign: 'center',
  },
  toggleButton: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.8)',
    borderRadius: 8,
  },
});
