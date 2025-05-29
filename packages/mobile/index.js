// Make sure global is defined first
if (typeof global === 'undefined') {
  window.global = window;
}

// Set up global error handler
if (!global.ErrorUtils) {
  global.ErrorUtils = {
    setGlobalHandler: (callback) => {
      global.handleError = callback;
    },
  };
}

// Set global error handler
global.ErrorUtils.setGlobalHandler((error, isFatal) => {
  console.error('GLOBAL ERROR:', error);
  if (isFatal) {
    console.error('FATAL ERROR:', error);
  }
});

// Import polyfills - this must happen before any other imports
try {
  console.log('Loading polyfills...');
  require('./src/polyfills');
  console.log('Polyfills loaded successfully');
} catch (error) {
  console.error('Error loading polyfills:', error);
}

// Log React version for debugging
import React from 'react';
console.log('Using React version:', React.version);

// Import the required modules
import { AppRegistry, LogBox } from 'react-native';
import { registerRootComponent } from 'expo';

// Ignore non-critical warnings
LogBox.ignoreLogs([
  'Require cycle:',
  'AsyncStorage has been extracted',
  'ViewPropTypes will be removed',
]);

import App from './src/App';

// Register the app component
AppRegistry.registerComponent('main', () => App);

// Also register with Expo's method for compatibility
registerRootComponent(App);
