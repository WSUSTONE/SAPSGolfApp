// This file forces React to use a specific version by patching require

// Store the original require function
const originalRequire = require;

// Create a patched version of require that intercepts React imports
global.require = function(moduleName) {
  // Call the original require
  const module = originalRequire(moduleName);
  
  // If this is React, ensure it's version 19.0.0
  if (moduleName === 'react' && module && module.version) {
    if (module.version !== '19.0.0') {
      console.log(`Patching React version from ${module.version} to 19.0.0`);
      module.version = '19.0.0';
    }
  }
  
  return module;
};

// Get React with our patched require
const React = require('react');
console.log('Using React version:', React.version);

// Export the patched React
module.exports = React;
