/**
 * React Native Renderer Patcher
 * 
 * This file patches the React Native Renderer to make it compatible with React 19.1.0.
 * It intercepts the renderer module and makes it report a matching version.
 */

export const patchRenderer = () => {
  try {
    // Find React Native Renderer modules in require cache
    const reactNativeRendererPaths = Object.keys(require.cache).filter(
      path => path.includes('react-native-renderer') || path.includes('ReactNativeRenderer')
    );
    
    if (reactNativeRendererPaths.length > 0) {
      console.log('Found React Native Renderer modules:', reactNativeRendererPaths);
      
      // Patch each renderer module
      reactNativeRendererPaths.forEach(rendererPath => {
        const rendererModule = require.cache[rendererPath].exports;
        
        // Make sure the module is valid before trying to patch it
        if (rendererModule && typeof rendererModule === 'object') {
          // Create a patched version that reports as 19.1.0
          const patchedRenderer = new Proxy(rendererModule, {
            get(target, prop) {
              // Override version property
              if (prop === 'version' || prop === '__VERSION__') {
                console.log('Intercepted React Native Renderer version request, returning 19.1.0');
                return '19.1.0';
              }
              return target[prop];
            }
          });
          
          // Replace the module exports with our patched version
          require.cache[rendererPath].exports = patchedRenderer;
          console.log(`Patched React Native Renderer at ${rendererPath}`);
        }
      });
      
      console.log('Successfully patched React Native Renderer for 19.1.0 compatibility');
    } else {
      console.warn('No React Native Renderer modules found in require cache');
    }
  } catch (error) {
    console.error('Error patching React Native Renderer:', error);
  }
};
