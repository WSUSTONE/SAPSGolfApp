/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  // Minimal transform: converts ES module export/import syntax to CommonJS for Node.
  // Required for dateUtils.js which uses named ES exports.
  // scoringUtils.js uses module.exports and works with or without this transform.
  transform: {
    '^.+\\.js$': ['babel-jest', { plugins: ['@babel/plugin-transform-modules-commonjs'] }],
  },
  testMatch: ['**/__tests__/**/*.test.js'],
  moduleFileExtensions: ['js', 'json'],
  testPathIgnorePatterns: ['/node_modules/'],
};
