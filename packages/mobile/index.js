// Make sure global is defined first
console.log('🚀 [APP DEBUG] Starting mobile app initialization...');
console.log('🔍 [APP DEBUG] Environment check - global defined:', typeof global !== 'undefined');
console.log('🔍 [APP DEBUG] Environment check - window defined:', typeof window !== 'undefined');
console.log('🔍 [APP DEBUG] Environment check - process defined:', typeof process !== 'undefined');
console.log('🔍 [APP DEBUG] Environment check - process.env defined:', typeof process !== 'undefined' && !!process.env);

if (typeof global === 'undefined') {
  console.log('⚠️ [APP DEBUG] Global not defined, setting window.global = window');
  window.global = window;
} else {
  console.log('✅ [APP DEBUG] Global already defined');
}

// Remove custom error handling to avoid interference with React Native rendering
console.log('🔧 [DEBUG] Skipping custom error handling to avoid rendering interference');

// Debug environment variables before loading polyfills
console.log('🔍 [APP DEBUG] Environment variables check:');
if (typeof process !== 'undefined' && process.env) {
  const expoVars = Object.keys(process.env).filter(key => key.startsWith('EXPO_PUBLIC_'));
  console.log('🔍 [APP DEBUG] EXPO_PUBLIC_* variables found:', expoVars.length);
  console.log('🔍 [APP DEBUG] EXPO_PUBLIC_* variables:', expoVars);
  
  // Check specific Supabase variables
  console.log('🔍 [APP DEBUG] EXPO_PUBLIC_SUPABASE_URL:', process.env.EXPO_PUBLIC_SUPABASE_URL ? '✅ Found' : '❌ Missing');
  console.log('🔍 [APP DEBUG] EXPO_PUBLIC_SUPABASE_ANON_KEY:', process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ? '✅ Found' : '❌ Missing');
} else {
  console.warn('⚠️ [APP DEBUG] process.env not available at app startup');
}

// Load Hermes-compatible polyfills
console.log('📦 [APP DEBUG] Loading Hermes-compatible polyfills...');
require('./src/polyfills');
console.log('✅ [APP DEBUG] Hermes-compatible polyfills loaded successfully');

// Log React version for debugging
import React from 'react';
console.log('⚛️ [APP DEBUG] Using React version:', React.version);
console.log('🔍 [APP DEBUG] React available:', !!React);
console.log('🔍 [APP DEBUG] React.createElement available:', typeof React.createElement === 'function');

// Import the required modules
import { AppRegistry, LogBox } from 'react-native';
import { registerRootComponent } from 'expo';

// Ignore non-critical warnings
LogBox.ignoreLogs([
  'Require cycle:',
  'AsyncStorage has been extracted',
  'ViewPropTypes will be removed',
]);

// Use MinimalApp to isolate crash from main App dependencies
let App;
try {
  console.log('🧪 [ISOLATION DEBUG] Importing MinimalApp for crash isolation...');
  
  const MinimalAppModule = require('./src/MinimalApp');
  
  // Handle different export patterns
  if (MinimalAppModule && MinimalAppModule.default) {
    App = MinimalAppModule.default;
  } else if (MinimalAppModule && typeof MinimalAppModule === 'function') {
    App = MinimalAppModule;
  } else {
    console.error('❌ [ISOLATION DEBUG] MinimalApp module structure:', Object.keys(MinimalAppModule || {}));
    throw new Error('Could not find MinimalApp component in module exports');
  }
  
  console.log('✅ [ISOLATION DEBUG] MinimalApp component imported successfully:', !!App);
  console.log('🔍 [ISOLATION DEBUG] MinimalApp component type:', typeof App);
} catch (error) {
  console.error('❌ [ISOLATION DEBUG] Error importing MinimalApp component:', error);
  console.error('❌ [ISOLATION DEBUG] MinimalApp import error stack:', error.stack);
  
  // Create a basic fallback App component
  const React = require('react');
  const { View, Text } = require('react-native');
  
  App = () => React.createElement(View, 
    { style: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 } },
    React.createElement(Text, 
      { style: { fontSize: 16, textAlign: 'center', color: 'red' } },
      'MinimalApp failed to load. Check console for details.'
    ),
    React.createElement(Text, 
      { style: { fontSize: 14, textAlign: 'center', marginTop: 10 } },
      error.message
    )
  );
  
  console.log('🔄 [ISOLATION DEBUG] Using basic fallback App component');
}

// Register the app component
try {
  console.log('📋 [APP DEBUG] Registering app component...');
  AppRegistry.registerComponent('main', () => App);
  console.log('✅ [APP DEBUG] App component registered successfully');
} catch (error) {
  console.error('❌ [APP DEBUG] Error registering app component:', error);
  throw error;
}

// Also register with Expo's method for compatibility
registerRootComponent(App);
