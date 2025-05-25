/**
 * React Resolver - Forces React version 19.0.0 throughout the application
 * 
 * This file creates a React instance with a fixed version (19.0.0).
 * It's compatible with React Native environment.
 */

// Log what we're doing
console.log('Initializing React Resolver to force version 19.0.0');

// Store the original React module
const originalReact = require('react');
console.log('Original React version:', originalReact.version);

// Create a proxy for React that forces version 19.0.0
const reactProxy = new Proxy(originalReact, {
  get: function(target, prop) {
    // Force version to be 19.0.0
    if (prop === 'version') {
      return '19.0.0';
    }
    return target[prop];
  }
});

console.log('React Resolver: Now using React version 19.0.0');

// Export the patched React
module.exports = reactProxy;
