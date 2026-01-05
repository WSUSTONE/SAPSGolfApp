const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

console.log('🔧 Loading custom Metro config from packages/mobile/metro.config.js');

const config = getDefaultConfig(__dirname);

const shimPath = path.resolve(__dirname, 'src/shims/useLatestCallback.js');

config.resolver.extraNodeModules = {
  ...(config.resolver.extraNodeModules || {}),
  'use-latest-callback': shimPath,
};

config.resolver.resolverMainFields = ['react-native', 'browser', 'main'];

const originalResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'use-latest-callback') {
    return {
      type: 'sourceFile',
      filePath: shimPath,
    };
  }
  if (
    originalResolveRequest &&
    typeof originalResolveRequest === 'function'
  ) {
    return originalResolveRequest(context, moduleName, platform);
  }
  // Return undefined to let Metro use default resolution
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
