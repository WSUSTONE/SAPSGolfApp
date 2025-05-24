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
  const streamBrowserify = require('stream-browserify');
  require.cache[require.resolve('stream')] = {
    exports: streamBrowserify
  };
  global.__polyfillStreamModule = true;
}
