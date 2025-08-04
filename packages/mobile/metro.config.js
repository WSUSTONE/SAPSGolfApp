// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Minimal Node.js polyfills to reduce Hermes conflicts
const path = require('path');

// Only include essential polyfills to avoid property descriptor conflicts
config.resolver.extraNodeModules = {
  // Essential for React Native
  buffer: require.resolve('buffer/'),
  process: require.resolve('process/browser'),
  events: require.resolve('events/'),
  
  // Essential for Supabase
  crypto: require.resolve('crypto-browserify'),
  url: require.resolve('url/'),
  
  // Disable problematic modules
  fs: false,
  child_process: false,
  net: false,
  tls: false,
};

// Add transformer options to help with Hermes compatibility
config.transformer = {
  ...config.transformer,
  minifierConfig: {
    // Disable some optimizations that might conflict with Hermes
    keep_fnames: true,
    mangle: {
      keep_fnames: true,
    },
  },
};

module.exports = config;
