/** @type {import('jest').Config} */
module.exports = {
  projects: [
    {
      displayName: 'unit',
      testEnvironment: 'node',
      // Minimal transform: converts ES module export/import syntax to CommonJS for Node.
      // Required for dateUtils.js which uses named ES exports.
      // scoringUtils.js uses module.exports and works with or without this transform.
      transform: {
        '^.+\\.js$': ['babel-jest', { plugins: ['@babel/plugin-transform-modules-commonjs'] }],
      },
      testMatch: ['<rootDir>/src/__tests__/**/*.test.js'],
      moduleFileExtensions: ['js', 'json'],
      testPathIgnorePatterns: ['/node_modules/', '\\.rntl\\.test\\.js$'],
    },
    {
      displayName: 'component',
      preset: 'jest-expo',
      testMatch: ['<rootDir>/src/__tests__/**/*.rntl.test.{js,jsx,ts,tsx}'],
      setupFilesAfterEnv: ['<rootDir>/jest-setup.js'],
      transformIgnorePatterns: [
        'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg)',
      ],
    },
  ],
};
