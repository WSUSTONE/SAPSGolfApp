// Standard React import (we're now using React 19.0.0 consistently across packages)
import React, { useState, useEffect, useContext } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Provider as PaperProvider, MD3LightTheme as DefaultTheme } from 'react-native-paper';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { View, Text, StyleSheet } from 'react-native';
import AppNavigator from './navigation/AppNavigator';
import { AuthProvider, AuthContext } from './contexts/AuthContext';
import { NetInfoProvider } from './contexts/NetInfoContext';
import { logComponentRender } from './utils/debugLogger';
// AuthGate: Renders clean AppNavigator with simple screen switching
const AuthGate = () => {
  logComponentRender('AuthGate');
  return <AppNavigator />;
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
  logComponentRender('App');
  
  // Add React 19 compatible error boundary
  React.useEffect(() => {
    const errorHandler = (error: Error, isFatal?: boolean) => {
      console.error('App-level error caught:', error);
      console.error('Error stack:', error.stack);
      if (isFatal) {
        console.error('Fatal error in App component');
      }
    };

    // Set up error handling for React 19
    if (typeof ErrorUtils !== 'undefined') {
      const originalHandler = ErrorUtils.getGlobalHandler?.() || (() => {});
      ErrorUtils.setGlobalHandler(errorHandler);
      
      return () => {
        ErrorUtils.setGlobalHandler(originalHandler);
      };
    }

    // React 19 error reporting
    if (typeof global.reportError === 'function') {
      const originalReportError = global.reportError;
      global.reportError = (error) => {
        errorHandler(error, false);
        originalReportError(error);
      };
      
      return () => {
        global.reportError = originalReportError;
      };
    }
  }, []);

  return (
    <SafeAreaProvider>
      <PaperProvider theme={theme}>
        <NetInfoProvider>
          <AuthProvider>
            <View style={{ flex: 1 }}>
              <AuthGate />
            </View>
          </AuthProvider>
        </NetInfoProvider>
      </PaperProvider>
    </SafeAreaProvider>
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
