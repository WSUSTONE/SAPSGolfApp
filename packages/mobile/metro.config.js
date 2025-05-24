// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Add resolution for Node.js core modules
const path = require('path');

config.resolver.extraNodeModules = {
  stream: require.resolve('stream-browserify'),
  buffer: require.resolve('buffer/'),
  process: require.resolve('process/browser'),
  events: require.resolve('events/'),
  util: require.resolve('util/'),
  crypto: require.resolve('crypto-browserify'),
  fs: false,
  path: require.resolve('path-browserify'),
  zlib: require.resolve('browserify-zlib'),
  http: require.resolve('stream-http'),
  https: require.resolve('https-browserify'),
  net: path.resolve(__dirname, 'mocks/net.js'),
  tls: path.resolve(__dirname, 'mocks/tls.js'),
  child_process: false,
  os: require.resolve('os-browserify/browser'),
  url: require.resolve('url/'),
  assert: require.resolve('assert/'),
  constants: require.resolve('constants-browserify'),
  domain: require.resolve('domain-browser'),
  string_decoder: require.resolve('string_decoder/'),
  tty: require.resolve('tty-browserify'),
  vm: require.resolve('vm-browserify'),
  querystring: require.resolve('querystring-es3'),
};

module.exports = config;
