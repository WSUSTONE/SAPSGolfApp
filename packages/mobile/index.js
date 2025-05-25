// Make sure global is defined first
if (typeof global === 'undefined') {
  window.global = window;
}

// Import the React Native Renderer patcher before any other imports
const { patchRenderer } = require('./patchRenderer');

// Patch the React Native Renderer to be compatible with React 19.1.0
patchRenderer();

// Now import React directly - it should be version 19.1.0
const React = require('react');
console.log('Using React version:', React.version);

// Import polyfills - this must happen before any other imports
import './polyfills';

// Import the required modules
import { AppRegistry } from 'react-native';
import { registerRootComponent } from 'expo';
import App from './App';

// Register the app component
AppRegistry.registerComponent('main', () => App);

// Also register with Expo's method for compatibility
registerRootComponent(App);
