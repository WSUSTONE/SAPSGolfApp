// Import polyfills first - this must happen before any other imports
import './polyfills';

// Add a small delay to ensure polyfills are fully initialized
setTimeout(() => {
  // Now import and register the app
  const { registerRootComponent } = require('expo');
  const App = require('./src/App').default;

  // Register the main component
  registerRootComponent(App);
}, 0);
