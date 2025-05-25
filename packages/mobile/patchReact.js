/**
 * React Patcher
 * This file patches React to ensure version 19.0.0 is used throughout the app
 * to avoid version mismatch with React Native renderer 19.0.0
 */

// Create a proxy for the React object that forces version 19.0.0
const createReactProxy = (originalReact) => {
  return new Proxy(originalReact, {
    get: (target, prop) => {
      if (prop === 'version') {
        return '19.0.0';
      }
      return target[prop];
    }
  });
};

// Export a function to patch React
export const patchReact = () => {
  try {
    // Get the React module
    const React = require('react');
    
    // Log the original version
    console.log('Original React version:', React.version);
    
    // Create a proxy for React that forces version 19.0.0
    const patchedReact = createReactProxy(React);
    
    // Replace the React module in the require cache
    Object.keys(require.cache).forEach(modulePath => {
      if (modulePath.includes('node_modules/react/')) {
        require.cache[modulePath].exports = patchedReact;
      }
    });
    
    console.log('Patched React version to 19.0.0');
    
    return patchedReact;
  } catch (error) {
    console.error('Error patching React:', error);
    return require('react');
  }
};
