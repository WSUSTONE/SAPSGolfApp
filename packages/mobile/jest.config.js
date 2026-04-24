/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  // No babel transform needed — pure CommonJS utility files run natively on Node
  transformIgnorePatterns: ['.*'],
  testMatch: ['**/__tests__/**/*.test.js'],
  moduleFileExtensions: ['js', 'json'],
  // Exclude node_modules from test discovery
  testPathIgnorePatterns: ['/node_modules/'],
};
