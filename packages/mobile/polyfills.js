// Ensure global is defined first
if (typeof global === 'undefined') {
  window.global = window;
}

// Import polyfills for React Native
import 'react-native-polyfill-globals/auto';

// Define global.process if it doesn't exist
if (typeof global.process === 'undefined') {
  global.process = require('process/browser');
}

// Define global.Buffer if it doesn't exist
if (typeof global.Buffer === 'undefined') {
  global.Buffer = require('buffer/').Buffer;
}

// Define global.stream if it doesn't exist
if (typeof global.stream === 'undefined') {
  global.stream = require('stream-browserify');
}

// Handle direct 'stream' requires
if (!global.__polyfillStreamModule) {
  try {
    const streamBrowserify = require('stream-browserify');
    if (require.cache && require.resolve) {
      require.cache[require.resolve('stream')] = {
        exports: streamBrowserify
      };
    }
    global.__polyfillStreamModule = true;
  } catch (e) {
    console.warn('Failed to polyfill stream module:', e);
  }
}

// Ensure other globals are available
global.btoa = global.btoa || require('base-64').encode;
global.atob = global.atob || require('base-64').decode;

// Ensure TextEncoder/TextDecoder are available
if (typeof global.TextEncoder === 'undefined') {
  const textEncoding = require('text-encoding');
  global.TextEncoder = textEncoding.TextEncoder;
  global.TextDecoder = textEncoding.TextDecoder;
}

// Ensure URL is available
if (typeof global.URL === 'undefined') {
  require('react-native-url-polyfill/auto');
}

// Ensure crypto.getRandomValues is available
if (typeof global.crypto === 'undefined' || !global.crypto.getRandomValues) {
  require('react-native-get-random-values');
}
